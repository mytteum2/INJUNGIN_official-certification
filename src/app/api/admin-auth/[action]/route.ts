import { NextResponse } from 'next/server';
import { compare } from 'bcryptjs';
import { z } from 'zod';
import { db } from '@/lib/db';
import { clientIp } from '@/lib/admin-ip';
import { AccountError, requestAdminLoginVerification } from '@/lib/account-service';
import { rateLimit } from '@/lib/rate-limit';

const startSchema = z.object({
  accountId: z.string().trim().min(1).max(254),
  password: z.string().min(8).max(128),
});

export async function POST(request: Request, { params }: { params: Promise<{ action: string }> }) {
  try {
    if (request.headers.get('origin') !== new URL(request.url).origin) {
      return NextResponse.json({ error: '허용되지 않은 요청입니다.' }, { status: 403 });
    }
    if (!process.env.DATABASE_URL) {
      return NextResponse.json({ error: '서비스 DB 설정이 필요합니다.' }, { status: 503 });
    }
    const { action } = await params;
    if (action !== 'start') return NextResponse.json({ error: '지원하지 않는 요청입니다.' }, { status: 404 });
    const raw = await request.json();
    const data = startSchema.parse(raw);
    if (Buffer.byteLength(data.password, 'utf8') > 72) {
      return NextResponse.json({ error: '아이디·연락처 또는 비밀번호를 확인해 주세요.' }, { status: 401 });
    }

    const identifier = data.accountId.toLowerCase();
    const phoneIdentifier = identifier.replace(/[\s()-]/g, '');
    const ip = clientIp(request.headers) ?? 'unknown';
    await rateLimit('login', identifier, 10, 15 * 60 * 1000);
    await rateLimit('admin-login-ip', ip, 30, 15 * 60 * 1000);
    const user = await db.user.findFirst({
      where: { OR: [{ accountId: identifier }, { email: identifier }, { phone: phoneIdentifier }] },
      select: { id: true, passwordHash: true, role: true, adminLoginOtpSkip: true, phone: true, phoneVerifiedAt: true },
    });
    if (!user?.passwordHash) {
      return NextResponse.json({ error: '아이디·연락처 또는 비밀번호를 확인해 주세요.' }, { status: 401 });
    }
    if (!await compare(data.password, user.passwordHash)) {
      return NextResponse.json({ error: '비밀번호가 틀렸습니다.', code: 'incorrect_password' }, { status: 401 });
    }
    if (user.role === 'CUSTOMER' || user.adminLoginOtpSkip) {
      return NextResponse.json({ requiresSms: false });
    }

    const challenge = await requestAdminLoginVerification(user.id, ip);
    return NextResponse.json({ requiresSms: true, ...challenge });
  } catch (error) {
    if (error instanceof AccountError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: '로그인 정보를 확인해 주세요.' }, { status: 400 });
    }
    if (error instanceof Error && error.message === '요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.') {
      return NextResponse.json({ error: error.message }, { status: 429 });
    }
    return NextResponse.json({ error: '보안 인증을 시작하지 못했습니다. 잠시 후 다시 시도해 주세요.' }, { status: 503 });
  }
}
