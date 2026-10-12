'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';

export function WishlistButton({
  productId,
  initialSaved,
}: {
  productId: string;
  initialSaved: boolean;
}) {
  const [saved, setSaved] = useState(initialSaved);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const router = useRouter();

  async function toggle() {
    setBusy(true);
    setMessage('');
    try {
      const response = await fetch('/api/shop/wishlist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ productId, saved: !saved }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || '관심상품을 변경하지 못했습니다.');
      setSaved(result.saved);
      setMessage(result.saved ? '관심상품에 저장했습니다.' : '관심상품에서 삭제했습니다.');
      router.refresh();
    } catch (error) {
      const reason = error instanceof Error ? error.message : '다시 시도해 주세요.';
      if (reason.includes('로그인이 필요')) {
        router.push(`/login?callbackUrl=${encodeURIComponent(window.location.pathname)}`);
        return;
      }
      setMessage(reason);
    } finally {
      setBusy(false);
    }
  }

  return <div className="wishlist-control">
    <button type="button" className="wishlist-button" aria-pressed={saved} disabled={busy} onClick={() => void toggle()}>
      {saved ? '♥ 관심상품 저장됨' : '♡ 관심상품'}
    </button>
    <span role="status" aria-live="polite">{message}</span>
  </div>;
}
