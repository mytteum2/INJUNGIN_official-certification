import 'server-only';
import { createHmac, randomInt, randomUUID, timingSafeEqual } from 'node:crypto';
import type { Prisma } from '@prisma/client';
import { hash } from 'bcryptjs';
import { z } from 'zod';
import { db } from './db';
import { rateLimit } from './rate-limit';
import { sendEmail } from './email-provider';
import { sendSms, SmsProviderUnavailableError } from './sms-provider';
import { maskAccountId, normalizeContact, type ContactType } from './account-utils';

export const verificationPurposes = ['SIGNUP', 'ACCOUNT_RECOVERY', 'PASSWORD_RESET'] as const;
export type VerificationPurpose = typeof verificationPurposes[number] | 'ADMIN_LOGIN';
const CODE_TTL_MS = 10 * 60 * 1000;
const MAX_CODE_ATTEMPTS = 5;
const RATE_LIMIT_EXCEEDED = '요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.';
const contactValueSchema = z.union([
  z.string().email().max(254),
  z.string().regex(/^01[016789]\d{7,8}$/),
]);
const passwordSchema = z.string().min(10).max(72).refine(value => Buffer.byteLength(value, 'utf8') <= 72, '비밀번호는 UTF-8 72바이트 이내로 입력해 주세요.');
const accountIdSchema = z.string().trim().toLowerCase().regex(/^[a-z][a-z0-9._-]{3,19}$/);

export class AccountError extends Error {
  constructor(message: string, readonly status = 400) {
    super(message);
  }
}

function keyedHash(value: string) {
  const secret = process.env.AUTH_SECRET;
  if (!secret || secret.length < 32) throw new AccountError('AUTH_SECRET 설정이 필요합니다.', 503);
  return createHmac('sha256', secret).update(value).digest('hex');
}

function codeHash(id: string, code: string) {
  return keyedHash(`code:${id}:${code}`);
}

function contactHash(contact: string) {
  return keyedHash(`contact:${contact}`);
}

function matchesCode(stored: string, supplied: string) {
  const expected = Buffer.from(stored, 'hex');
  const received = Buffer.from(supplied, 'hex');
  return expected.length === received.length && timingSafeEqual(expected, received);
}

function accountContact(type: ContactType, raw: string) {
  const normalized = normalizeContact(type, raw);
  const parsed = contactValueSchema.safeParse(normalized);
  if (!parsed.success || (type === 'email') !== normalized.includes('@')) {
    throw new AccountError(type === 'email' ? '이메일 주소를 확인해 주세요.' : '휴대폰 번호를 확인해 주세요.');
  }
  return normalized;
}

async function deliver(type: ContactType, contact: string, code: string) {
  const message = `헤이피피 인증번호는 ${code}입니다. 10분 이내에 입력해 주세요. 다른 사람에게 인증번호를 알려주지 마세요.`;
  try {
    if (type === 'email') {
      await sendEmail({ to: contact, subject: '[헤이피피] 인증번호 안내', text: message });
    } else {
      await sendSms({ to: contact, text: message });
    }
  } catch (error) {
    const safeProviderMessage = error instanceof SmsProviderUnavailableError
      ? error.message
      : error instanceof Error && /^(Google Gmail (API 설정|발신 주소 설정))/.test(error.message)
      ? error.message
      : '인증 메시지 발송에 실패했습니다. 이메일 또는 SMS 제공자 설정을 확인해 주세요.';
    throw new AccountError(safeProviderMessage, 503);
  }
}

async function limitVerificationAttempts(ip: string) {
  await enforceRateLimit('verification-attempt-ip', ip, 30, 15 * 60 * 1000);
}

async function enforceRateLimit(scope: string, identity: string, limit: number, windowMs: number) {
  try {
    await rateLimit(scope, identity, limit, windowMs);
  } catch (error) {
    if (error instanceof Error && error.message === RATE_LIMIT_EXCEEDED) {
      throw new AccountError(RATE_LIMIT_EXCEEDED, 429);
    }
    throw new AccountError('요청 제한을 확인할 수 없습니다. 잠시 후 다시 시도해 주세요.', 503);
  }
}

export async function requestVerification({
  type, value, purpose, ip,
}: { type: ContactType; value: string; purpose: VerificationPurpose; ip: string }) {
  const contact = accountContact(type, value);
  await enforceRateLimit('verification-contact', `${purpose}:${contact}`, 3, 60 * 60 * 1000);
  await enforceRateLimit('verification-ip', ip, 15, 60 * 60 * 1000);

  const accountId = await db.user.findFirst({
    where: type === 'email' ? { email: contact } : { phone: contact },
    select: { id: true },
  });
  if (purpose === 'SIGNUP' && accountId) {
    throw new AccountError(`이미 가입된 ${type === 'email' ? '이메일' : '휴대폰 번호'}입니다. 로그인 또는 계정 복구를 이용해 주세요.`, 409);
  }

  const shouldDeliver = purpose === 'SIGNUP' || Boolean(accountId);
  const id = randomUUID();
  const code = randomInt(0, 1_000_000).toString().padStart(6, '0');
  const now = new Date();
  await db.verificationCode.deleteMany({ where: { expiresAt: { lt: now } } });
  await db.verificationCode.updateMany({
    where: { contactHash: contactHash(contact), purpose, consumedAt: null, expiresAt: { gt: now } },
    data: { consumedAt: now },
  });
  await db.verificationCode.create({
    data: { id, contactHash: contactHash(contact), purpose, codeHash: codeHash(id, code), expiresAt: new Date(now.getTime() + CODE_TTL_MS) },
  });

  if (shouldDeliver) {
    try {
      await deliver(type, contact, code);
    } catch (error) {
      await db.verificationCode.delete({ where: { id } }).catch(() => undefined);
      throw error;
    }
  }
  return { challengeId: id, expiresInSeconds: CODE_TTL_MS / 1000 };
}

export async function requestAdminLoginVerification(userId: string, ip: string) {
  const user = await db.user.findFirst({
    where: { id: userId, role: { in: ['ADMIN', 'STAFF'] }, phoneVerifiedAt: { not: null } },
    select: { phone: true },
  });
  if (!user?.phone) throw new AccountError('관리자 보안용 휴대폰 번호를 등록하고 인증해 주세요.', 403);
  const challenge = await requestVerification({ type: 'phone', value: user.phone, purpose: 'ADMIN_LOGIN', ip });
  return { ...challenge, maskedPhone: `${user.phone.slice(0, 3)}-****-${user.phone.slice(-4)}` };
}

async function consumeCode<T>(args: {
  challengeId: string;
  code: string;
  contact: string;
  purpose: VerificationPurpose;
  ip: string;
  perform: (tx: Prisma.TransactionClient, now: Date) => Promise<T>;
}) {
  const result = await db.$transaction(async (tx) => {
    const challenge = await tx.verificationCode.findUnique({ where: { id: args.challengeId } });
    const now = new Date();
    if (!challenge || challenge.purpose !== args.purpose || challenge.contactHash !== contactHash(args.contact) ||
      challenge.consumedAt || challenge.expiresAt <= now || challenge.attempts >= MAX_CODE_ATTEMPTS) {
      return { error: '인증번호가 만료되었거나 사용할 수 없습니다.' as const };
    }
    if (!/^\d{6}$/.test(args.code) || !matchesCode(challenge.codeHash, codeHash(challenge.id, args.code))) {
      await tx.verificationCode.updateMany({
        where: { id: challenge.id, consumedAt: null, attempts: { lt: MAX_CODE_ATTEMPTS } },
        data: { attempts: { increment: 1 } },
      });
      return { error: '인증번호가 올바르지 않습니다.' as const };
    }
    const consumed = await tx.verificationCode.updateMany({
      where: { id: challenge.id, consumedAt: null, expiresAt: { gt: now }, attempts: { lt: MAX_CODE_ATTEMPTS } },
      data: { consumedAt: now },
    });
    if (consumed.count !== 1) return { error: '인증번호가 만료되었거나 이미 사용되었습니다.' as const };
    return { value: await args.perform(tx, now) };
  }, { isolationLevel: 'Serializable' });
  if ('error' in result && typeof result.error === 'string') throw new AccountError(result.error, 400);
  return result.value as T;
}

export async function completeSignup(input: {
  challengeId: string; code: string; type: ContactType; contact: string; accountId: string; name: string;
  password: string; termsAccepted: boolean; privacyAccepted: boolean; age14Attested: boolean;
  marketingConsent: boolean; emailConsent: boolean; smsConsent: boolean; pushConsent: boolean;
  ip: string;
}) {
  const contact = accountContact(input.type, input.contact);
  const accountId = accountIdSchema.parse(input.accountId);
  const name = z.string().trim().min(1).max(60).parse(input.name);
  const password = passwordSchema.parse(input.password);
  if (!input.termsAccepted || !input.privacyAccepted || !input.age14Attested) {
    throw new AccountError('이용약관·개인정보 처리방침 동의 및 만 14세 이상 확인이 필요합니다.');
  }
  await limitVerificationAttempts(input.ip);
  const passwordHash = await hash(password, 12);
  return consumeCode({
    challengeId: input.challengeId, code: input.code, contact, purpose: 'SIGNUP', ip: input.ip,
    perform: async (tx, now) => {
      const duplicate = await tx.user.findFirst({
        where: { OR: [{ accountId }, ...(input.type === 'email' ? [{ email: contact }] : [{ phone: contact }])] },
        select: { id: true },
      });
      if (duplicate) throw new AccountError('이미 사용 중인 아이디 또는 연락처입니다.', 409);
      return tx.user.create({
        data: {
          accountId, name, passwordHash,
          email: input.type === 'email' ? contact : null,
          phone: input.type === 'phone' ? contact : null,
          emailVerifiedAt: input.type === 'email' ? now : null,
          phoneVerifiedAt: input.type === 'phone' ? now : null,
          termsAcceptedAt: now, privacyAcceptedAt: now, age14AttestedAt: now,
          marketingConsent: input.marketingConsent,
          emailConsent: input.emailConsent,
          smsConsent: input.smsConsent,
          pushConsent: input.pushConsent,
        },
        select: { id: true },
      });
    },
  });
}

export async function recoverAccountId(input: {
  challengeId: string; code: string; type: ContactType; contact: string; ip: string;
}) {
  await limitVerificationAttempts(input.ip);
  const contact = accountContact(input.type, input.contact);
  return consumeCode({
    challengeId: input.challengeId, code: input.code, contact, purpose: 'ACCOUNT_RECOVERY', ip: input.ip,
    perform: async (tx) => {
      const user = await tx.user.findFirst({
        where: input.type === 'email' ? { email: contact } : { phone: contact },
        select: { accountId: true },
      });
      if (!user) throw new AccountError('계정을 확인할 수 없습니다. 연락처를 확인하고 다시 시도해 주세요.');
      return { maskedAccountId: maskAccountId(user.accountId ?? contact) };
    },
  });
}

export async function resetPassword(input: {
  challengeId: string; code: string; type: ContactType; contact: string; password: string; ip: string;
}) {
  await limitVerificationAttempts(input.ip);
  const contact = accountContact(input.type, input.contact);
  const password = passwordSchema.parse(input.password);
  return consumeCode({
    challengeId: input.challengeId, code: input.code, contact, purpose: 'PASSWORD_RESET', ip: input.ip,
    perform: async (tx, now) => {
      const where = input.type === 'email' ? { email: contact } : { phone: contact };
      const user = await tx.user.findFirst({ where, select: { id: true } });
      if (!user) throw new AccountError('계정을 확인할 수 없습니다. 연락처를 확인하고 다시 시도해 주세요.');
      await tx.user.update({
        where: { id: user.id },
        data: {
          passwordHash: await hash(password, 12),
          ...(input.type === 'email' ? { emailVerifiedAt: now } : { phoneVerifiedAt: now }),
        },
      });
      return { ok: true as const };
    },
  });
}

export async function consumeAdminLoginVerification(input: {
  challengeId: string;
  code: string;
  userId: string;
  phone: string;
  ip: string;
}) {
  await limitVerificationAttempts(input.ip);
  const contact = accountContact('phone', input.phone);
  return consumeCode({
    challengeId: input.challengeId,
    code: input.code,
    contact,
    purpose: 'ADMIN_LOGIN',
    ip: input.ip,
    perform: async (tx) => {
      const user = await tx.user.findFirst({
        where: { id: input.userId, phone: contact, phoneVerifiedAt: { not: null }, role: { in: ['ADMIN', 'STAFF'] } },
        select: { id: true },
      });
      if (!user) throw new AccountError('관리자 보안 인증을 완료할 수 없습니다.', 403);
      return user;
    },
  });
}
