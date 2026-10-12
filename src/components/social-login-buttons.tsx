"use client";

import { signIn } from 'next-auth/react';
import { useState } from 'react';
import Link from 'next/link';

export type SocialProviderId = 'naver' | 'kakao' | 'google';
export type SocialProviderAvailability = Record<SocialProviderId, boolean>;

const providerLabels: Record<SocialProviderId, string> = {
  naver: '네이버',
  kakao: '카카오톡',
  google: 'Google',
};

function providerActionLabel(provider: SocialProviderId, action: string) {
  const particle = provider === 'kakao' ? '으로' : '로';
  return `${providerLabels[provider]}${particle} ${action}`;
}

export function SocialLoginButtons({
  available,
  mode = 'login',
  callbackUrl = '/mypage',
}: {
  available: SocialProviderAvailability;
  mode?: 'login' | 'signup';
  callbackUrl?: string;
}) {
  const [error, setError] = useState('');
  const [busyProvider, setBusyProvider] = useState<SocialProviderId | null>(null);
  const [consents, setConsents] = useState({
    termsAccepted: false,
    privacyAccepted: false,
    age14Attested: false,
    marketingConsent: false,
    emailConsent: false,
    smsConsent: false,
    pushConsent: false,
  });
  const consentKeys = Object.keys(consents) as (keyof typeof consents)[];
  const allConsentsSelected = consentKeys.every((key) => consents[key]);
  function toggleAllConsents() {
    const checked = !allConsentsSelected;
    setConsents(Object.fromEntries(consentKeys.map((key) => [key, checked])) as typeof consents);
  }

  async function continueWith(provider: SocialProviderId) {
    setError('');
    setBusyProvider(provider);
    try {
      if (mode === 'signup') {
        const response = await fetch('/api/account/social-consent', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(consents),
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || '필수 동의 내용을 확인해 주세요.');
      }
      await signIn(provider, { callbackUrl });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'SNS 로그인을 시작하지 못했습니다.');
      setBusyProvider(null);
    }
  }

  return <section className={`social-auth social-auth--${mode}`} aria-labelledby={`social-auth-${mode}`}>
    <h2 id={`social-auth-${mode}`} className="social-auth-sr-only">{mode === 'signup' ? 'SNS 간편 회원가입' : 'SNS 간편 로그인'}</h2>
    <div className="social-auth-divider"><span>{mode === 'signup' ? 'SNS로 간편하게 가입' : '간편 로그인'}</span></div>
    {mode === 'signup' && <fieldset className="social-consent">
      <legend>간편 가입 약관 동의</legend>
      <button className="consent-toggle" type="button" aria-pressed={allConsentsSelected} onClick={toggleAllConsents}>
        {allConsentsSelected ? '전체 동의 해제' : '전체 동의'}
      </button>
      <label><input type="checkbox" checked={consents.termsAccepted} onChange={(event) => setConsents((current) => ({ ...current, termsAccepted: event.target.checked }))} />
        <Link href="/policies/terms" target="_blank" rel="noreferrer">이용약관</Link> 동의 (필수)
      </label>
      <label><input type="checkbox" checked={consents.privacyAccepted} onChange={(event) => setConsents((current) => ({ ...current, privacyAccepted: event.target.checked }))} />
        <Link href="/policies/privacy" target="_blank" rel="noreferrer">개인정보 처리방침</Link> 동의 (필수)
      </label>
      <label><input type="checkbox" checked={consents.age14Attested} onChange={(event) => setConsents((current) => ({ ...current, age14Attested: event.target.checked }))} />
        만 14세 이상입니다. (필수)
      </label>
      <label><input type="checkbox" checked={consents.marketingConsent} onChange={(event) => setConsents((current) => ({ ...current, marketingConsent: event.target.checked }))} />
        마케팅 정보 수신에 동의합니다. (선택)
      </label>
      <div className="social-consent-optional">
        <label><input type="checkbox" checked={consents.emailConsent} onChange={(event) => setConsents((current) => ({ ...current, emailConsent: event.target.checked }))} />
          이메일 안내 수신 (선택)
        </label>
        <label><input type="checkbox" checked={consents.smsConsent} onChange={(event) => setConsents((current) => ({ ...current, smsConsent: event.target.checked }))} />
          SMS 안내 수신 (선택)
        </label>
        <label><input type="checkbox" checked={consents.pushConsent} onChange={(event) => setConsents((current) => ({ ...current, pushConsent: event.target.checked }))} />
          푸시 알림 수신 (선택)
        </label>
      </div>
    </fieldset>}
    <div className="social-auth-buttons">
      {(['naver', 'kakao', 'google'] as const).map((provider) => <button
        className={`social-auth-button social-auth-button--${provider}${available[provider] ? '' : ' is-unavailable'}`}
        type="button"
        key={provider}
        disabled={!available[provider] || busyProvider !== null}
        onClick={() => void continueWith(provider)}
        aria-label={available[provider] ? providerActionLabel(provider, mode === 'signup' ? '가입하기' : '로그인') : `${providerLabels[provider]} 로그인 설정 필요`}
      >
        <span className="social-auth-symbol" aria-hidden="true">{provider === 'naver' ? 'N' : provider === 'kakao' ? 'K' : 'G'}</span>
        <span>{busyProvider === provider ? '연결 중…' : providerActionLabel(provider, mode === 'signup' ? '가입하기' : '로그인')}</span>
        {!available[provider] && <small>설정 필요</small>}
      </button>)}
    </div>
    {!Object.values(available).some(Boolean) && <p className="social-auth-setup">SNS 로그인을 사용하려면 각 서비스 개발자 콘솔의 OAuth 키를 서버 환경변수에 설정해 주세요.</p>}
    <p className="social-auth-error" role="alert">{error}</p>
  </section>;
}
