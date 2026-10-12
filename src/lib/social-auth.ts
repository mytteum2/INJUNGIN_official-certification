import 'server-only';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import { db } from './db';

export const socialProviders = ['naver', 'kakao', 'google'] as const;
export type SocialProvider = (typeof socialProviders)[number];

export const socialConsentSchema = z.object({
  termsAccepted: z.literal(true),
  privacyAccepted: z.literal(true),
  age14Attested: z.literal(true),
  marketingConsent: z.boolean(),
  emailConsent: z.boolean(),
  smsConsent: z.boolean(),
  pushConsent: z.boolean(),
});

export type SocialConsent = z.infer<typeof socialConsentSchema>;

const CONSENT_COOKIE = 'heypp-social-signup-consent';
const CONSENT_TTL_MS = 10 * 60 * 1000;

function signingKey() {
  const secret = process.env.AUTH_SECRET;
  if (!secret || secret.length < 32) throw new Error('AUTH_SECRET 설정이 필요합니다.');
  return secret;
}

function signature(payload: string) {
  return createHmac('sha256', signingKey()).update(payload).digest();
}

export function createSocialConsentToken(consent: SocialConsent) {
  const payload = Buffer.from(JSON.stringify({ ...consent, issuedAt: Date.now() })).toString('base64url');
  return `${payload}.${signature(payload).toString('base64url')}`;
}

export function verifySocialConsentToken(token: string | undefined): SocialConsent | null {
  if (!token || token.length > 2_048) return null;
  const [payload, encodedSignature, extra] = token.split('.');
  if (!payload || !encodedSignature || extra !== undefined) return null;
  let supplied: Buffer;
  let decoded: unknown;
  try {
    supplied = Buffer.from(encodedSignature, 'base64url');
    const expected = signature(payload);
    if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) return null;
    decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
  } catch {
    return null;
  }
  const parsed = z.object({
    issuedAt: z.number().int(),
    termsAccepted: z.literal(true),
    privacyAccepted: z.literal(true),
    age14Attested: z.literal(true),
    marketingConsent: z.boolean(),
    emailConsent: z.boolean(),
    smsConsent: z.boolean(),
    pushConsent: z.boolean(),
  }).safeParse(decoded);
  if (!parsed.success || Date.now() - parsed.data.issuedAt > CONSENT_TTL_MS || parsed.data.issuedAt > Date.now() + 60_000) {
    return null;
  }
  return {
    termsAccepted: parsed.data.termsAccepted,
    privacyAccepted: parsed.data.privacyAccepted,
    age14Attested: parsed.data.age14Attested,
    marketingConsent: parsed.data.marketingConsent,
    emailConsent: parsed.data.emailConsent,
    smsConsent: parsed.data.smsConsent,
    pushConsent: parsed.data.pushConsent,
  };
}

export function socialConsentCookieName() {
  return CONSENT_COOKIE;
}

export async function authenticateSocialAccount(input: {
  provider: SocialProvider;
  providerAccountId: string;
  email: string | null;
  name: string | null;
  consent: SocialConsent | null;
}) {
  const providerAccountId = input.providerAccountId.trim();
  if (!providerAccountId || providerAccountId.length > 255) return { kind: 'INVALID' as const };
  const linked = await db.oAuthAccount.findUnique({
    where: { provider_providerAccountId: { provider: input.provider, providerAccountId } },
  });
  if (linked) {
    await db.oAuthAccount.update({
      where: { id: linked.id },
      data: { lastLoginAt: new Date() },
    });
    return { kind: 'AUTHENTICATED' as const, userId: linked.userId };
  }

  const email = input.email?.trim().toLowerCase() || null;
  if (email) {
    const existing = await db.user.findUnique({ where: { email }, select: { id: true } });
    if (existing) return { kind: 'ACCOUNT_EXISTS' as const };
  }
  const consent = input.consent;
  if (!consent) return { kind: 'CONSENT_REQUIRED' as const };
  const now = new Date();
  const user = await db.$transaction(async (tx) => {
    const created = await tx.user.create({
      data: {
        email,
        name: input.name?.trim().slice(0, 60) || '헤이피피 고객',
        passwordHash: null,
        termsAcceptedAt: now,
        privacyAcceptedAt: now,
        age14AttestedAt: now,
        marketingConsent: consent.marketingConsent,
        emailConsent: consent.emailConsent,
        smsConsent: consent.smsConsent,
        pushConsent: consent.pushConsent,
      },
    });
    await tx.oAuthAccount.create({
      data: { provider: input.provider, providerAccountId, userId: created.id },
    });
    return created;
  }, { isolationLevel: 'Serializable' });
  return { kind: 'AUTHENTICATED' as const, userId: user.id };
}
