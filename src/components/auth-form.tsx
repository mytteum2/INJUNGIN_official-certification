"use client";
import { signIn } from 'next-auth/react';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
export function LoginForm({ callbackUrl = '/mypage' }: { callbackUrl?: string }) {
    const router = useRouter();
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
    const [showPassword, setShowPassword] = useState(false);
    const [challenge, setChallenge] = useState<{ id: string; maskedPhone: string } | null>(null);
    const [credentials, setCredentials] = useState<{ accountId: string; password: string } | null>(null);

    async function finishLogin(accountId: string, password: string, adminChallengeId?: string, adminCode?: string) {
        const result = await signIn('credentials', {
            accountId,
            password,
            ...(adminChallengeId ? { adminChallengeId, adminCode } : {}),
            redirect: false,
            callbackUrl,
        });
        if (result?.error) {
            if (result.code === 'incorrect_password') setError('비밀번호가 틀렸습니다.');
            else if (result.code === 'admin_verification_invalid') setError('인증번호가 올바르지 않거나 만료되었습니다. 다시 인증해 주세요.');
            else setError('아이디·연락처 또는 비밀번호를 확인해 주세요.');
            if (adminChallengeId && result.code === 'admin_verification_invalid') setChallenge(null);
            return;
        }
        router.push(callbackUrl);
        router.refresh();
    }

    return <form className="action-form" onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError('');
        const fd = new FormData(e.currentTarget);
        try {
            if (challenge && credentials) {
                const code = String(fd.get('adminCode') ?? '').trim();
                await finishLogin(credentials.accountId, credentials.password, challenge.id, code);
            } else {
                const accountId = String(fd.get('accountId') ?? '').trim();
                const password = String(fd.get('password') ?? '');
                const response = await fetch('/api/admin-auth/start', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ accountId, password }),
                });
                const result = await response.json();
                if (!response.ok) {
                    setError(result.code === 'incorrect_password' ? '비밀번호가 틀렸습니다.' : result.error ?? '로그인 정보를 확인해 주세요.');
                    return;
                }
                if (result.requiresSms) {
                    setCredentials({ accountId, password });
                    setChallenge({ id: result.challengeId, maskedPhone: result.maskedPhone });
                    return;
                }
                await finishLogin(accountId, password);
            }
        } catch {
            setError('로그인할 수 없습니다. 연결 상태를 확인해 주세요.');
        } finally {
            setBusy(false);
        }
    }}>
        {challenge
            ? <>
                <p className="notice">보안을 위해 등록된 휴대폰 {challenge.maskedPhone}(으)로 인증번호를 보냈습니다.</p>
                <label>SMS 인증번호<input name="adminCode" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" minLength={6} maxLength={6} required /></label>
                <button type="submit" disabled={busy}>{busy ? '확인 중…' : '인증하고 로그인'}</button>
                <button className="button-secondary" type="button" disabled={busy} onClick={() => { setChallenge(null); setCredentials(null); setError(''); }}>로그인 정보 다시 입력</button>
            </>
            : <>
                <label>아이디 또는 이메일·휴대폰<input name="accountId" autoComplete="username" required /></label>
                <label htmlFor="login-password">비밀번호</label>
                <span className="password-field">
                    <input id="login-password" name="password" type={showPassword ? 'text' : 'password'} autoComplete="current-password" required />
                    <button
                        className="password-toggle"
                        type="button"
                        aria-label={showPassword ? '비밀번호 숨기기' : '비밀번호 보기'}
                        aria-pressed={showPassword}
                        onClick={() => setShowPassword((visible) => !visible)}
                    >
                        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            {showPassword
                                ? <><path d="M3 3l18 18" /><path d="M10.6 10.6a2 2 0 002.8 2.8" /><path d="M9.9 5.2A10.8 10.8 0 0112 5c5 0 8.3 4.5 9 7-.3 1.1-1 2.2-2 3.2" /><path d="M6.2 6.2C4.4 7.4 3.3 9.3 3 12c.4 1.4 1.3 2.8 2.7 4" /></>
                                : <><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></>}
                        </svg>
                    </button>
                </span>
                <button type="submit" disabled={busy}>{busy ? '로그인 중…' : '로그인'}</button>
            </>}
        <p role="alert">{error}</p>
    </form>;
}
