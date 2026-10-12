"use client";

import { useState } from 'react';

type ContactType = 'email' | 'phone';
type RecoveryMode = 'recover-id' | 'reset-password';

export function RecoveryForm() {
  const [mode, setMode] = useState<RecoveryMode>('recover-id');
  const [type, setType] = useState<ContactType>('email');
  const [contact, setContact] = useState('');
  const [challengeId, setChallengeId] = useState('');
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  function clearChallenge() {
    setChallengeId('');
    setStatus('');
    setError('');
  }

  async function sendCode() {
    setBusy(true);
    clearChallenge();
    try {
      const response = await fetch('/api/account/verification', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type, contact, purpose: mode === 'recover-id' ? 'ACCOUNT_RECOVERY' : 'PASSWORD_RESET' }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || '인증번호 요청을 처리하지 못했습니다.');
      setChallengeId(result.challengeId);
      setStatus(`${result.message} 인증번호는 10분 동안 유효합니다.`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '인증번호 요청을 처리하지 못했습니다.');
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
      if (!challengeId) throw new Error('먼저 인증번호를 요청해 주세요.');
      const response = await fetch(`/api/account/${mode}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          challengeId,
          code: form.get('code'),
          type,
          contact,
          ...(mode === 'reset-password' ? { password: form.get('password') } : {}),
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || '요청을 완료하지 못했습니다.');
      setStatus(mode === 'recover-id'
        ? `확인된 아이디: ${result.maskedAccountId}`
        : '비밀번호를 변경했습니다. 새 비밀번호로 로그인해 주세요.');
      setChallengeId('');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '요청을 완료하지 못했습니다.');
    } finally {
      setBusy(false);
    }
  }}>
    <fieldset className="recovery-mode">
      <legend>원하는 작업</legend>
      <label><input type="radio" name="mode" checked={mode === 'recover-id'} onChange={() => { setMode('recover-id'); clearChallenge(); }} /> 아이디 찾기</label>
      <label><input type="radio" name="mode" checked={mode === 'reset-password'} onChange={() => { setMode('reset-password'); clearChallenge(); }} /> 비밀번호 재설정</label>
    </fieldset>
    <label>인증할 연락처 유형
      <select value={type} onChange={(event) => { setType(event.target.value as ContactType); setContact(''); clearChallenge(); }}>
        <option value="email">이메일</option>
        <option value="phone">휴대폰</option>
      </select>
    </label>
    <label>{type === 'email' ? '이메일' : '휴대폰 번호'}
      <input
        type={type === 'email' ? 'email' : 'tel'}
        autoComplete={type === 'email' ? 'email' : 'tel'}
        value={contact}
        onChange={(event) => { setContact(event.target.value); clearChallenge(); }}
        maxLength={254}
        required
      />
    </label>
    <button type="button" onClick={sendCode} disabled={busy || !contact}>인증번호 받기</button>
    {challengeId && <>
      <label>인증번호<input name="code" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} autoComplete="one-time-code" required /></label>
      {mode === 'reset-password' && <label>새 비밀번호<input name="password" type="password" autoComplete="new-password" minLength={10} maxLength={72} required /></label>}
      <button type="submit" disabled={busy}>{busy ? '처리 중…' : mode === 'recover-id' ? '아이디 확인' : '비밀번호 변경'}</button>
    </>}
    <p role="status">{status}</p>
    <p role="alert">{error}</p>
  </form>;
}
