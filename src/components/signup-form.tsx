"use client";

import Link from 'next/link';
import { useState } from 'react';
import { useRouter } from 'next/navigation';

type ContactType = 'email' | 'phone';
type ConsentKey =
  | 'termsAccepted'
  | 'privacyAccepted'
  | 'age14Attested'
  | 'marketingConsent'
  | 'emailConsent'
  | 'smsConsent'
  | 'pushConsent';

const requiredConsents: ConsentKey[] = ['termsAccepted', 'privacyAccepted', 'age14Attested'];
const optionalConsents: ConsentKey[] = ['marketingConsent', 'emailConsent', 'smsConsent', 'pushConsent'];

export function SignupForm() {
  const router = useRouter();
  const [type, setType] = useState<ContactType>('email');
  const [contact, setContact] = useState('');
  const [challengeId, setChallengeId] = useState('');
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [consents, setConsents] = useState<Record<ConsentKey, boolean>>({
    termsAccepted: false,
    privacyAccepted: false,
    age14Attested: false,
    marketingConsent: false,
    emailConsent: false,
    smsConsent: false,
    pushConsent: false,
  });

  function toggleConsentGroup(keys: ConsentKey[]) {
    setConsents((current) => {
      const accepted = !keys.every((key) => current[key]);
      return {
        ...current,
        ...Object.fromEntries(keys.map((key) => [key, accepted])),
      };
    });
  }

  async function sendCode() {
    setBusy(true);
    setError('');
    setStatus('');
    try {
      const response = await fetch('/api/account/verification', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type, contact, purpose: 'SIGNUP' }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || '인증번호를 발송하지 못했습니다.');
      setChallengeId(result.challengeId);
      setStatus(`${result.message} 인증번호는 10분 동안 유효합니다.`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '인증번호를 발송하지 못했습니다.');
    } finally {
      setBusy(false);
    }
  }

  return <form className="action-form" onSubmit={async (event) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    const form = new FormData(event.currentTarget);
    try {
      if (!challengeId) throw new Error('먼저 연락처 인증번호를 요청해 주세요.');
      const response = await fetch('/api/account/signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          challengeId,
          code: form.get('code'),
          type,
          contact,
          accountId: form.get('accountId'),
          name: form.get('name'),
          password: form.get('password'),
          termsAccepted: form.has('termsAccepted'),
          privacyAccepted: form.has('privacyAccepted'),
          age14Attested: form.has('age14Attested'),
          marketingConsent: form.has('marketingConsent'),
          emailConsent: form.has('emailConsent'),
          smsConsent: form.has('smsConsent'),
          pushConsent: form.has('pushConsent'),
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || '회원가입을 완료하지 못했습니다.');
      router.push('/login?registered=1');
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '회원가입을 완료하지 못했습니다.');
    } finally {
      setBusy(false);
    }
  }}>
    <label>아이디<input name="accountId" autoComplete="username" minLength={4} maxLength={20} pattern="[A-Za-z][A-Za-z0-9._-]{3,19}" required /></label>
    <p className="muted">영문으로 시작하는 4~20자의 영문, 숫자, 점, 밑줄, 하이픈</p>
    <label>이름<input name="name" autoComplete="name" maxLength={60} required /></label>
    <label>인증할 연락처 유형
      <select value={type} onChange={(event) => {
        setType(event.target.value as ContactType);
        setContact('');
        setChallengeId('');
        setStatus('');
      }}>
        <option value="email">이메일</option>
        <option value="phone">휴대폰</option>
      </select>
    </label>
    <label>{type === 'email' ? '이메일' : '휴대폰 번호'}
      <input
        name="contact"
        type={type === 'email' ? 'email' : 'tel'}
        autoComplete={type === 'email' ? 'email' : 'tel'}
        value={contact}
        onChange={(event) => {
          setContact(event.target.value);
          setChallengeId('');
          setStatus('');
        }}
        maxLength={254}
        required
      />
    </label>
    <button type="button" onClick={sendCode} disabled={busy || !contact}>인증번호 받기</button>
    {challengeId && <label>인증번호<input name="code" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} autoComplete="one-time-code" required /></label>}
    <label htmlFor="signup-password">비밀번호</label>
    <span className="password-field">
      <input id="signup-password" name="password" type={showPassword ? 'text' : 'password'} autoComplete="new-password" minLength={10} maxLength={72} required />
      <button
        className="password-toggle"
        type="button"
        aria-label={showPassword ? '비밀번호 숨기기' : '비밀번호 보기'}
        aria-pressed={showPassword}
        onClick={() => setShowPassword(visible => !visible)}
      >
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          {showPassword
            ? <><path d="M3 3l18 18" /><path d="M10.6 10.6a2 2 0 002.8 2.8" /><path d="M9.9 5.2A10.8 10.8 0 0112 5c5 0 8.3 4.5 9 7-.3 1.1-1 2.2-2 3.2" /><path d="M6.2 6.2C4.4 7.4 3.3 9.3 3 12c.4 1.4 1.3 2.8 2.7 4" /></>
            : <><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></>}
        </svg>
      </button>
    </span>
    <p className="muted">비밀번호는 10자 이상, UTF-8 72바이트 이내로 입력하세요.</p>
    <fieldset className="consent-list">
      <legend>약관 동의</legend>
      <div className="consent-group">
        <div className="consent-heading">
          <strong>필수 동의</strong>
          <div className="consent-actions">
            <button type="button" aria-pressed={requiredConsents.every((key) => consents[key])} onClick={() => toggleConsentGroup(requiredConsents)}>
              {requiredConsents.every((key) => consents[key]) ? '전체 해제' : '전체 선택'}
            </button>
          </div>
        </div>
        <label><input name="termsAccepted" type="checkbox" required checked={consents.termsAccepted} onChange={(event) => setConsents((current) => ({ ...current, termsAccepted: event.target.checked }))} /> <Link href="/policies/terms" target="_blank" rel="noreferrer">이용약관 초안</Link>에 동의합니다. (필수)</label>
        <label><input name="privacyAccepted" type="checkbox" required checked={consents.privacyAccepted} onChange={(event) => setConsents((current) => ({ ...current, privacyAccepted: event.target.checked }))} /> <Link href="/policies/privacy" target="_blank" rel="noreferrer">개인정보 처리방침 초안</Link>에 동의합니다. (필수)</label>
        <label><input name="age14Attested" type="checkbox" required checked={consents.age14Attested} onChange={(event) => setConsents((current) => ({ ...current, age14Attested: event.target.checked }))} /> 만 14세 이상입니다. (필수)</label>
      </div>
      <div className="consent-group">
        <div className="consent-heading">
          <strong>선택 동의</strong>
          <div className="consent-actions">
            <button type="button" aria-pressed={optionalConsents.every((key) => consents[key])} onClick={() => toggleConsentGroup(optionalConsents)}>
              {optionalConsents.every((key) => consents[key]) ? '전체 해제' : '전체 선택'}
            </button>
          </div>
        </div>
        <label><input name="marketingConsent" type="checkbox" checked={consents.marketingConsent} onChange={(event) => setConsents((current) => ({ ...current, marketingConsent: event.target.checked }))} /> 마케팅 정보 수신에 동의합니다. (선택)</label>
        <label><input name="emailConsent" type="checkbox" checked={consents.emailConsent} onChange={(event) => setConsents((current) => ({ ...current, emailConsent: event.target.checked }))} /> 이메일 안내 수신에 동의합니다. (선택)</label>
        <label><input name="smsConsent" type="checkbox" checked={consents.smsConsent} onChange={(event) => setConsents((current) => ({ ...current, smsConsent: event.target.checked }))} /> SMS 안내 수신에 동의합니다. (선택)</label>
        <label><input name="pushConsent" type="checkbox" checked={consents.pushConsent} onChange={(event) => setConsents((current) => ({ ...current, pushConsent: event.target.checked }))} /> 푸시 알림 수신에 동의합니다. (선택)</label>
      </div>
    </fieldset>
    <button type="submit" disabled={busy}>{busy ? '처리 중…' : '회원가입'}</button>
    <p role="status">{status}</p>
    <p role="alert">{error}</p>
  </form>;
}
