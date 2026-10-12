'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

export function MonthCloseActions({ month, status }: { month: string; status: 'EXPECTED' | 'IN_PROGRESS' | 'CLOSED' }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  async function submit(action: 'month-close' | 'month-reopen') {
    const isReopen = action === 'month-reopen';
    const reason = isReopen ? window.prompt(`${month} 마감 취소 사유를 입력해 주세요.`)?.trim() : undefined;
    if (isReopen && (!reason || reason.length < 3)) return;
    const confirmed = window.confirm(isReopen
      ? `${month} 마감을 취소합니다. 이후 수정 사항은 감사 이력에 남습니다. 계속할까요?`
      : `${month} 월 회계를 마감합니다. 주문 원가, 실제 배송비, 실제 PG 수수료와 정산액이 확정되어야 합니다. 계속할까요?`);
    if (!confirmed) return;
    setBusy(true);
    setMessage('');
    try {
      const response = await fetch(`/api/admin/accounting/${action}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(isReopen
          ? { month, confirmation: '월 마감 취소', reason }
          : { month }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? '요청을 처리하지 못했습니다.');
      setMessage(result.message);
      router.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : '월 마감을 처리하지 못했습니다.');
    } finally {
      setBusy(false);
    }
  }

  return <div className="month-close-actions">
    {status === 'CLOSED'
      ? <button disabled={busy} onClick={() => submit('month-reopen')}>{busy ? '처리 중…' : '마감 취소'}</button>
      : <button disabled={busy} onClick={() => submit('month-close')}>{busy ? '처리 중…' : '월 마감'}</button>}
    {message && <p role="status">{message}</p>}
  </div>;
}
