import NextAuth from 'next-auth';
import Credentials from 'next-auth/providers/credentials';
import Google from 'next-auth/providers/google';
import Kakao from 'next-auth/providers/kakao';
import Naver from 'next-auth/providers/naver';
import { CredentialsSignin } from 'next-auth';
import { compare } from 'bcryptjs';
import { cookies } from 'next/headers';
import { z } from 'zod';
import { db } from '@/lib/db';
import { rateLimit } from '@/lib/rate-limit';
import { consumeAdminLoginVerification } from '@/lib/account-service';
import { clientIp } from '@/lib/admin-ip';
import {
    authenticateSocialAccount,
    socialConsentCookieName,
    socialProviders,
    verifySocialConsentToken,
} from '@/lib/social-auth';

class IncorrectPasswordError extends CredentialsSignin {
    code = 'incorrect_password';
}

class AdminVerificationError extends CredentialsSignin {
    code = 'admin_verification_invalid';
}

const providers = [
    Credentials({ credentials: { accountId: {}, email: {}, password: {} }, async authorize(raw, request) {
        const parsed = z.object({
            accountId: z.string().trim().min(1).max(254).optional(),
            email: z.string().trim().min(1).max(254).optional(),
            password: z.string().min(8).max(128),
            adminChallengeId: z.preprocess(value => value === '' || value === 'undefined' ? undefined : value, z.string().uuid().optional()),
            adminCode: z.preprocess(value => value === '' || value === 'undefined' ? undefined : value, z.string().regex(/^\d{6}$/).optional()),
        }).safeParse(raw);
        if (!parsed.success || Buffer.byteLength(parsed.data.password, 'utf8') > 72 || !process.env.DATABASE_URL) return null;
        const identifier = (parsed.data.accountId ?? parsed.data.email ?? '').trim().toLowerCase();
        const phoneIdentifier = identifier.replace(/[\s()-]/g, '');
        if (!identifier) return null;
        try {
            const rateIdentity = /^01[016789][\d\s()-]{7,14}$/.test(identifier) ? phoneIdentifier : identifier;
            await rateLimit('login', rateIdentity, 10, 15 * 60 * 1000);
        } catch {
            return null;
        }
        const user = await db.user.findFirst({
            where: { OR: [{ accountId: identifier }, { email: identifier }, { phone: phoneIdentifier }] },
        });
        if (!user?.passwordHash) return null;
        if (!await compare(parsed.data.password, user.passwordHash)) throw new IncorrectPasswordError();
        if (user.role !== 'CUSTOMER' && !user.adminLoginOtpSkip) {
            if (!parsed.data.adminChallengeId || !parsed.data.adminCode || !user.phone || !user.phoneVerifiedAt) return null;
            try {
                await consumeAdminLoginVerification({
                    challengeId: parsed.data.adminChallengeId,
                    code: parsed.data.adminCode,
                    userId: user.id,
                    phone: user.phone,
                    ip: clientIp(request.headers) ?? 'unknown',
                });
            } catch {
                throw new AdminVerificationError();
            }
        }
        if (user.role !== 'CUSTOMER') {
            const userAgent = request.headers.get('user-agent')?.slice(0, 1_000) ?? '';
            const environment = /android|iphone|ipad|mobile/i.test(userAgent) ? '모바일' : 'PC';
            await db.adminLoginHistory.create({
                data: {
                    userId: user.id,
                    ip: clientIp(request.headers),
                    userAgent,
                    environment,
                },
            });
            await db.adminLoginHistory.deleteMany({ where: { createdAt: { lt: new Date(Date.now() - 90 * 24 * 60 * 60 * 1000) } } });
        }
        return { id: user.id, email: user.email, name: user.name };
    } }),
    ...(process.env.NAVER_CLIENT_ID?.trim() && process.env.NAVER_CLIENT_SECRET?.trim()
        ? [Naver({ clientId: process.env.NAVER_CLIENT_ID.trim(), clientSecret: process.env.NAVER_CLIENT_SECRET.trim() })]
        : []),
    ...(process.env.KAKAO_CLIENT_ID?.trim() && process.env.KAKAO_CLIENT_SECRET?.trim()
        ? [Kakao({ clientId: process.env.KAKAO_CLIENT_ID.trim(), clientSecret: process.env.KAKAO_CLIENT_SECRET.trim() })]
        : []),
    ...(process.env.GOOGLE_CLIENT_ID?.trim() && process.env.GOOGLE_CLIENT_SECRET?.trim()
        ? [Google({ clientId: process.env.GOOGLE_CLIENT_ID.trim(), clientSecret: process.env.GOOGLE_CLIENT_SECRET.trim() })]
        : []),
];

export const { handlers, auth, signIn, signOut } = NextAuth({
    session: { strategy: 'jwt', maxAge: 60 * 60 * 8 },
    pages: { signIn: '/login' },
    providers,
    callbacks: {
        async signIn({ user, account }) {
            if (!account || account.type === 'credentials') return true;
            if (!socialProviders.includes(account.provider as (typeof socialProviders)[number])) return false;
            const cookieStore = await cookies();
            const consentCookie = socialConsentCookieName();
            const consent = verifySocialConsentToken(cookieStore.get(consentCookie)?.value);
            if (consent) cookieStore.delete({ name: consentCookie, path: '/api/auth/callback' });
            const result = await authenticateSocialAccount({
                provider: account.provider as (typeof socialProviders)[number],
                providerAccountId: account.providerAccountId,
                email: user.email ?? null,
                name: user.name ?? null,
                consent,
            });
            if (result.kind === 'AUTHENTICATED') {
                const linkedUser = await db.user.findUnique({ where: { id: result.userId }, select: { role: true } });
                if (linkedUser && linkedUser.role !== 'CUSTOMER') {
                    return '/login?error=admin-password-required';
                }
                user.id = result.userId;
                return true;
            }
            const destination = result.kind === 'ACCOUNT_EXISTS'
                ? '/login?error=social-account-link'
                : '/signup?error=social-consent-required';
            return destination;
        },
        jwt({ token, user }) {
            if (user) token.sub = user.id;
            return token;
        },
        session({ session, token }) {
            if (session.user && token.sub) session.user.id = token.sub;
            return session;
        },
    },
});
