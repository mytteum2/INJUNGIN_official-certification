import { NextResponse } from 'next/server';
import { z } from 'zod';
import {
  AccountError,
  completeSignup,
  recoverAccountId,
  requestVerification,
  resetPassword,
  verificationPurposes,
} from '@/lib/account-service';
import { createSocialConsentToken, socialConsentSchema, socialConsentCookieName } from '@/lib/social-auth';

const contactTypeSchema = z.enum(['email', 'phone']);

function requestIp(request: Request) {
  return request.headers.get('x-real-ip')?.trim() ||
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    'unknown';
}

function errorResponse(error: unknown) {
  if (error instanceof AccountError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }
  if (error && typeof error === 'object' && 'code' in error && error.code === 'P2002') {
    return NextResponse.json({ error: '이미 사용 중인 아이디 또는 연락처입니다.' }, { status: 409 });
  }
  if (error instanceof z.ZodError) {
    return NextResponse.json({ error: '입력 내용을 확인해 주세요.' }, { status: 400 });
  }
  return NextResponse.json({ error: '요청을 처리하지 못했습니다. 잠시 후 다시 시도해 주세요.' }, { status: 500 });
}

export async function POST(request: Request, { params }: { params: Promise<{ action: string }> }) {
  try {
    const origin = request.headers.get('origin');
    if (!origin || origin !== new URL(request.url).origin) {
      return NextResponse.json({ error: '허용되지 않은 요청입니다.' }, { status: 403 });
    }
    if (Number(request.headers.get('content-length') ?? 0) > 12_000) {
      return NextResponse.json({ error: '요청 크기를 확인해 주세요.' }, { status: 413 });
    }
    const { action } = await params;
    let raw: unknown;
    try {
      raw = await request.json();
    } catch {
      return NextResponse.json({ error: '요청 형식이 올바르지 않습니다.' }, { status: 400 });
    }
    const ip = requestIp(request);

    if (action === 'social-consent') {
      const consent = socialConsentSchema.parse(raw);
      const response = NextResponse.json({ ok: true });
      response.cookies.set({
        name: socialConsentCookieName(),
        value: createSocialConsentToken(consent),
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        path: '/api/auth/callback',
        maxAge: 10 * 60,
      });
      return response;
    }

    if (action === 'verification') {
      const data = z.object({
        type: contactTypeSchema,
        contact: z.string().trim().min(1).max(254),
        purpose: z.enum(verificationPurposes),
      }).parse(raw);
      const result = await requestVerification({ type: data.type, value: data.contact, purpose: data.purpose, ip });
      return NextResponse.json({
        ...result,
        message: data.purpose === 'SIGNUP'
          ? '인증번호를 발송했습니다.'
          : '등록된 연락처라면 인증번호를 발송했습니다.',
      });
    }

    if (action === 'signup') {
      const data = z.object({
        challengeId: z.string().uuid(),
        code: z.string().regex(/^\d{6}$/),
        type: contactTypeSchema,
        contact: z.string().trim().min(1).max(254),
        accountId: z.string().min(1).max(30),
        name: z.string().min(1).max(60),
        password: z.string().min(1).max(128),
        termsAccepted: z.boolean(),
        privacyAccepted: z.boolean(),
        age14Attested: z.boolean(),
        marketingConsent: z.boolean(),
        emailConsent: z.boolean(),
        smsConsent: z.boolean(),
        pushConsent: z.boolean(),
      }).parse(raw);
      await completeSignup({ ...data, ip });
      return NextResponse.json({ ok: true });
    }

    if (action === 'recover-id') {
      const data = z.object({
        challengeId: z.string().uuid(),
        code: z.string().regex(/^\d{6}$/),
        type: contactTypeSchema,
        contact: z.string().trim().min(1).max(254),
      }).parse(raw);
      return NextResponse.json(await recoverAccountId({ ...data, ip }));
    }

    if (action === 'reset-password') {
      const data = z.object({
        challengeId: z.string().uuid(),
        code: z.string().regex(/^\d{6}$/),
        type: contactTypeSchema,
        contact: z.string().trim().min(1).max(254),
        password: z.string().min(1).max(128),
      }).parse(raw);
      return NextResponse.json(await resetPassword({ ...data, ip }));
    }

    return NextResponse.json({ error: '지원하지 않는 요청입니다.' }, { status: 404 });
  } catch (error) {
    return errorResponse(error);
  }
}
