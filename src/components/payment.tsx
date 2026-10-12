"use client";
import { loadTossPayments } from '@tosspayments/tosspayments-sdk';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
export function CheckoutForm({ addresses }: {
    addresses: {
        id: string;
        recipient: string;
        phone: string;
        postalCode: string;
        address: string;
        deliveryRequest: string;
        isDefault: boolean;
    }[];
}) {
    const [key] = useState(() => crypto.randomUUID());
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
    const router = useRouter();
    const [selected, setSelected] = useState(addresses.find(a => a.isDefault)?.id ?? addresses[0]?.id ?? '');
    const address = addresses.find(a => a.id === selected);
    return <form className="action-form" onSubmit={async (e) => { e.preventDefault(); setBusy(true); try {
        const fd = new FormData(e.currentTarget);
        const response = await fetch('/api/shop/order', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...Object.fromEntries(fd), requestKey: key }) });
        const result = await response.json();
        if (!response.ok)
            throw new Error(result.error);
        router.push('/checkout/' + result.orderId);
    }
    catch (e) {
        setError(e instanceof Error ? e.message : '주문 생성 실패');
    }
    finally {
        setBusy(false);
    } }}>
 {addresses.length > 0 && <label>저장된 배송지<select value={selected} onChange={e => setSelected(e.target.value)}><option value="">직접 입력</option>{addresses.map(a => <option key={a.id} value={a.id}>{a.recipient} · {a.address}</option>)}</select></label>}
 <div key={selected}>
   {[{ name: 'recipient', label: '받는 사람', value: address?.recipient }, { name: 'postalCode', label: '우편번호', value: address?.postalCode }, { name: 'phone', label: '휴대폰 번호', value: address?.phone }, { name: 'address', label: '주소', value: address?.address }, { name: 'deliveryRequest', label: '배송 요청사항', value: address?.deliveryRequest }].map(field => <label key={field.name}>{field.label}<input name={field.name} required={field.name !== 'deliveryRequest'} defaultValue={field.value}/></label>)}
 </div>
 <p>5만원 이상 무료배송 · 기본 배송비 3,500원</p><button disabled={busy}>주문 생성 후 결제</button><p role="alert">{error}</p></form>;
}
export function PayButton({ orderId, amount, userId, orderName }: {
    orderId: string;
    amount: number;
    userId: string;
    orderName: string;
}) { const [error, setError] = useState(''); const [busy, setBusy] = useState(false); return <><button disabled={busy || !process.env.NEXT_PUBLIC_TOSS_CLIENT_KEY} onClick={async () => { setBusy(true); try {
    const toss = await loadTossPayments(process.env.NEXT_PUBLIC_TOSS_CLIENT_KEY!);
    await toss.payment({ customerKey: userId }).requestPayment({ method: 'CARD', amount: { currency: 'KRW', value: amount }, orderId, orderName, successUrl: location.origin + '/payment/success', failUrl: location.origin + '/payment/fail' });
}
catch {
    setError('결제를 시작하지 못했습니다. 다시 시도해 주세요.');
}
finally {
    setBusy(false);
} }}>카드로 결제하기</button>{!process.env.NEXT_PUBLIC_TOSS_CLIENT_KEY && <p>결제 키 설정 후 이용할 수 있습니다.</p>}<p role="alert">{error}</p></>; }
export function ConfirmPayment({ orderId, paymentKey, amount }: {
    orderId: string;
    paymentKey: string;
    amount: number;
}) { const [message, setMessage] = useState('결제 승인을 완료해 주세요.'); const [busy, setBusy] = useState(false); const router = useRouter(); return <><p role="status">{message}</p><button disabled={busy} onClick={async () => { setBusy(true); try {
    const res = await fetch('/api/payments/confirm', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ orderId, paymentKey, amount }) });
    const data = await res.json();
    if (!res.ok)
        throw new Error(data.error);
    router.replace('/mypage/orders');
}
catch (e) {
    setMessage(e instanceof Error ? e.message : '승인 실패');
}
finally {
    setBusy(false);
} }}>결제 승인 확인</button></>; }
