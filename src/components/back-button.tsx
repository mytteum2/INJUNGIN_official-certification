'use client';

import { useRouter } from 'next/navigation';

export function BackButton({ fallbackHref = '/' }: { fallbackHref?: string }) {
  const router = useRouter();

  function goBack() {
    const hasSameOriginHistory = document.referrer.startsWith(window.location.origin) &&
      window.history.length > 1;
    if (hasSameOriginHistory) {
      router.back();
      return;
    }
    router.push(fallbackHref);
  }

  return <button className="back-button" type="button" onClick={goBack}>
    <span aria-hidden="true">←</span> 뒤로가기
  </button>;
}
