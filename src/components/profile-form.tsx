"use client";
import { useState } from 'react';
import { useRouter } from 'next/navigation';

export function ProfileForm({ name }: { name: string }) {
  const router = useRouter();
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage('');
    const form = new FormData(event.currentTarget);
    try {
      const response = await fetch('/api/shop/profile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: form.get('name') }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? '회원정보를 수정하지 못했습니다.');
      setMessage(result.message);
      router.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : '회원정보를 수정하지 못했습니다.');
    } finally {
      setBusy(false);
    }
  }

  return <form className="action-form" onSubmit={submit}>
    <label>이름<input name="name" defaultValue={name} autoComplete="name" maxLength={60} required /></label>
    <button disabled={busy}>{busy ? '저장 중…' : '개인정보 수정'}</button>
    <p role="status">{message}</p>
  </form>;
}
