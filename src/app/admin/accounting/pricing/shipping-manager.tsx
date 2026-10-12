'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { won } from '@/lib/format';

type ShippingField = 'baseFee' | 'freeThreshold' | 'jejuSurcharge' | 'remoteSurcharge' | 'returnFee' | 'exchangeFee';
type Policy = Record<ShippingField, number>;
type HistoryRow = { id: string; description: string; status: string; createdAt: string; actor: string; values: Policy };
type Preview = {
  id: string; expiresAt: string; description: string; before: Policy; after: Policy;
  last30DayOrders: number; shippingIncomeBefore: number; shippingIncomeAfter: number;
};
const definitions: Array<{ field: ShippingField; label: string; help: string }> = [
  { field: 'baseFee', label: '기본 배송비', help: '신규 주문 중 무료배송 기준 미달 주문에 적용됩니다.' },
  { field: 'freeThreshold', label: '무료배송 기준 금액', help: '상품 합계가 이 금액 이상이면 기본 배송비를 면제합니다.' },
  { field: 'jejuSurcharge', label: '제주 추가배송비', help: '주소별 제주 배송지 판별은 아직 연결되지 않았습니다.' },
  { field: 'remoteSurcharge', label: '도서산간 추가배송비', help: '우편번호 기반 도서산간 분류가 아직 연결되지 않았습니다.' },
  { field: 'returnFee', label: '반품 배송비', help: '반품 PG/주문 처리와 연동되기 전까지 회계 참고 설정입니다.' },
  { field: 'exchangeFee', label: '교환 배송비', help: '교환 주문 처리와 연동되기 전까지 회계 참고 설정입니다.' },
];

export function ShippingManager({ policy, history }: { policy: Policy; history: HistoryRow[] }) {
  const router = useRouter();
  const [field, setField] = useState<ShippingField>('baseFee');
  const [operation, setOperation] = useState<'amount' | 'percent' | 'set'>('amount');
  const [amount, setAmount] = useState('500');
  const [preview, setPreview] = useState<Preview | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  async function post(action: string, data: unknown) {
    const response = await fetch(`/api/admin/accounting/${action}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error ?? '요청을 처리하지 못했습니다.');
    return result;
  }

  async function makePreview(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage('');
    setPreview(null);
    try {
      const result = await post('shipping-preview', { field, operation, amount: Number(amount) });
      setPreview(result.summary as Preview);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : '미리보기를 만들지 못했습니다.');
    } finally {
      setBusy(false);
    }
  }

  async function finish(action: 'shipping-apply' | 'shipping-revert', changeId: string) {
    const isRevert = action === 'shipping-revert';
    if (!window.confirm(isRevert ? '변경 전에 저장한 배송 정책으로 되돌릴까요?' : 'Preview된 배송 정책을 적용할까요? 기존 주문의 배송료는 변경되지 않습니다.')) return;
    setBusy(true);
    setMessage('');
    try {
      const result = await post(action, { changeId, confirmation: isRevert ? '배송 정책 복구' : '배송 정책 적용' });
      setMessage(result.message);
      setPreview(null);
      router.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : '배송 정책을 저장하지 못했습니다.');
    } finally {
      setBusy(false);
    }
  }

  return <>
    <section className="admin-card"><h2>1. 정책 변경 Preview</h2>
      <p className="muted">배송료 및 무료배송 기준 변경은 전체 쇼핑몰의 신규 주문에 적용됩니다. Preview → 관리자 재확인 → 적용 순서이며 적용 전 정책 snapshot으로 복구할 수 있습니다.</p>
      <form className="bulk-price-form" onSubmit={makePreview}>
        <label>변경 정책<select value={field} onChange={event => { setField(event.target.value as ShippingField); setPreview(null); }}>{definitions.map(item => <option key={item.field} value={item.field}>{item.label}</option>)}</select></label>
        <p className="muted">{definitions.find(item => item.field === field)?.help}</p>
        <p>현재 설정: <strong>{won(policy[field])}</strong></p>
        <label>변경 방식<select value={operation} onChange={event => { setOperation(event.target.value as typeof operation); setPreview(null); }}><option value="amount">금액 증감 (+ / - 원)</option><option value="percent">비율 증감 (+ / - %)</option><option value="set">특정 금액으로 지정</option></select></label>
        <label>{operation === 'amount' ? '증감액 (원)' : operation === 'percent' ? '변경률 (%)' : '변경할 금액 (원)'}<input type="number" step={operation === 'percent' ? '0.1' : '1'} value={amount} onChange={event => { setAmount(event.target.value); setPreview(null); }} required /></label>
        <button disabled={busy}>{busy ? '미리보기 생성 중…' : 'Preview 계산'}</button>
      </form>
    </section>
    {message && <p className="notice" role="status">{message}</p>}
    {preview && <section className="admin-card">
      <h2>2. 적용 전 예상 영향</h2>
      <p><strong>{preview.description}</strong> · 최근 30일 완료/진행 주문 {preview.last30DayOrders}건 기준</p>
      <p>정책 값 {won(preview.before[field])} → {won(preview.after[field])}</p>
      <p>현재 배송 정책을 과거 주문에 다시 적용한 배송 수입 추정: {won(preview.shippingIncomeBefore)} → {won(preview.shippingIncomeAfter)}</p>
      <p className="muted">과거 주문의 청구 배송비/결제금액은 변하지 않습니다. 최근 30일 상품 합계에 새 배송 정책을 가정해 계산한 참고치이며, 고객 주소 지역 surcharge는 대상 주문에 재적용하지 않습니다.</p>
      <button disabled={busy} onClick={() => finish('shipping-apply', preview.id)}>3. Preview 정책 적용</button>
    </section>}
    <section className="admin-card"><h2>현재 배송 정책</h2><div className="table-wrap"><table><thead><tr><th>항목</th><th>금액</th><th>신규 주문 적용 상태</th></tr></thead><tbody>
      {definitions.map(item => <tr key={item.field}><td>{item.label}</td><td>{won(policy[item.field])}</td><td>{item.field === 'baseFee' || item.field === 'freeThreshold' ? '적용 중' : '설정값만 저장 · 목적지/반품 workflow 미연동'}</td></tr>)}
    </tbody></table></div></section>
    <section className="admin-card"><h2>변경 이력 및 복구</h2>
      {!history.length ? <p className="admin-empty">배송 정책 변경 이력이 없습니다.</p> : <div className="table-wrap"><table><thead><tr><th>변경일</th><th>변경자</th><th>변경내용</th><th>상태</th><th>작업</th></tr></thead><tbody>
        {history.map(item => <tr key={item.id}><td>{new Date(item.createdAt).toLocaleString('ko-KR')}</td><td>{item.actor}</td><td>{item.description}<small className="admin-date">{definitions.map(def => `${def.label} ${won(item.values[def.field])}`).join(' · ')}</small></td><td>{item.status === 'APPLIED' ? '적용 완료' : item.status === 'REVERTED' ? '복구 완료' : item.status}</td><td>{item.status === 'APPLIED' && <button disabled={busy} onClick={() => finish('shipping-revert', item.id)}>복구</button>}</td></tr>)}
      </tbody></table></div>}
    </section>
  </>;
}
