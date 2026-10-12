'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { won } from '@/lib/format';

type ProductOption = { id: string; sku: string; label: string; price: number };
type ProductChoice = { id: string; name: string; categoryId: string; categoryName: string; variants: ProductOption[] };
type PreviewItem = { variantId: string; productName: string; sku: string; oldPrice: number; newPrice: number; cost: number | null; oldMargin: number | null; newMargin: number | null; soldQuantity30d: number };
type Preview = {
  id: string; expiresAt: string; description: string; count: number; skipped: number;
  averagePriceBefore: number; averagePriceAfter: number;
  monthlyRevenueBefore: number; monthlyRevenueAfter: number;
  monthlyContributionBefore: number; monthlyContributionAfter: number;
  knownCostOptions: number;
  averageMarginBefore: number | null; averageMarginAfter: number | null;
  items: PreviewItem[];
};
type HistoryRow = { id: string; description: string; status: string; createdAt: string; count: number };

export function BulkPriceManager({ products, categories, history }: { products: ProductChoice[]; categories: { id: string; name: string }[]; history: HistoryRow[] }) {
  const router = useRouter();
  const [scope, setScope] = useState('all');
  const [operation, setOperation] = useState('percent');
  const [amount, setAmount] = useState('5');
  const [rounding, setRounding] = useState('100');
  const [categoryId, setCategoryId] = useState('');
  const [query, setQuery] = useState('');
  const [threshold, setThreshold] = useState('10');
  const [minimumMargin, setMinimumMargin] = useState('');
  const [maximumIncrease, setMaximumIncrease] = useState('');
  const [selected, setSelected] = useState<string[]>([]);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  const visibleProducts = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase();
    return products.filter(product => !normalized || `${product.name} ${product.categoryName} ${product.variants.map(item => `${item.sku} ${item.label}`).join(' ')}`.toLocaleLowerCase().includes(normalized));
  }, [products, query]);

  async function post(action: string, data: unknown) {
    const response = await fetch(`/api/admin/accounting/${action}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error ?? '요청을 처리하지 못했습니다.');
    return result;
  }

  async function createPreview(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage('');
    setPreview(null);
    try {
      const result = await post('bulk-price-preview', {
        scope,
        categoryId: scope === 'category' ? categoryId : undefined,
        query: scope === 'search' ? query : '',
        selectedProductIds: scope === 'selected' ? selected : [],
        operation,
        amount: Number(amount),
        rounding,
        marginThreshold: ['margin-below', 'margin-above', 'loss'].includes(scope) ? Number(threshold) : undefined,
        minimumMarginPercent: minimumMargin === '' ? undefined : Number(minimumMargin),
        maximumIncreasePercent: maximumIncrease === '' ? undefined : Number(maximumIncrease),
      });
      setPreview(result.summary as Preview);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : '미리보기를 생성하지 못했습니다.');
    } finally {
      setBusy(false);
    }
  }

  async function applyPreview() {
    if (!preview || !window.confirm(`${preview.count}개 옵션의 판매가격을 적용합니다. 현재 판매량 유지 기준 예상치이며 실제 실적을 보장하지 않습니다. 적용하시겠습니까?`)) return;
    setBusy(true);
    setMessage('');
    try {
      const result = await post('bulk-price-apply', { changeId: preview.id, confirmation: '가격 변경 적용' });
      setMessage(result.message);
      setPreview(null);
      router.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : '가격을 변경하지 못했습니다.');
    } finally {
      setBusy(false);
    }
  }

  async function revert(change: HistoryRow) {
    if (!window.confirm(`${change.count}개 옵션을 변경 전 가격으로 복구합니다. 복구 이후 다시 바뀐 상품이 있으면 작업 전체가 취소됩니다. 진행할까요?`)) return;
    setBusy(true);
    setMessage('');
    try {
      const result = await post('bulk-price-revert', { changeId: change.id, confirmation: '가격 변경 복구' });
      setMessage(result.message);
      router.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : '가격을 복구하지 못했습니다.');
    } finally {
      setBusy(false);
    }
  }

  const toggleProduct = (id: string) => setSelected(current => current.includes(id) ? current.filter(item => item !== id) : [...current, id]);
  const shownItems = preview?.items ?? [];

  return <>
    <section className="admin-card">
      <h2>1. 변경 조건</h2>
      <p className="muted">판매가격은 옵션 단위로 변경됩니다. 미리보기는 최대 5,000개 옵션까지 지원합니다.</p>
      <form className="bulk-price-form" onSubmit={createPreview}>
        <label>적용 범위<select value={scope} onChange={event => { setScope(event.target.value); setPreview(null); }}>
          <option value="all">전체 활성 상품</option>
          <option value="category">특정 카테고리</option>
          <option value="search">검색된 상품</option>
          <option value="selected">체크한 상품</option>
          <option value="margin-below">마진율 미만 상품</option>
          <option value="margin-above">마진율 이상 상품</option>
          <option value="loss">적자 상품만</option>
        </select></label>
        {scope === 'category' && <label>카테고리<select value={categoryId} onChange={event => { setCategoryId(event.target.value); setPreview(null); }} required><option value="">카테고리 선택</option>{categories.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>}
        {scope === 'search' &&         <label>검색어<input value={query} onChange={event => { setQuery(event.target.value); setPreview(null); }} placeholder="상품명, SKU, 옵션" required /></label>}
        {['margin-below', 'margin-above', 'loss'].includes(scope) && <label>기준 마진율 (%)<input type="number" min="0" max="100" step="0.1" value={threshold} onChange={event => { setThreshold(event.target.value); setPreview(null); }} /></label>}
        <label>변경 방식<select value={operation} onChange={event => setOperation(event.target.value)}>
          <option value="percent">가격 비율 변경 (%)</option>
          <option value="amount">가격 증감 (원)</option>
          <option value="margin-increase">상품 마진율 인상 (%p)</option>
          <option value="margin">목표 상품 마진율 (%)</option>
          <option value="set">가격 직접 지정 (원)</option>
        </select></label>
        <label>{operation === 'percent' ? '변경률 (인상 + / 인하 -)' : operation === 'amount' ? '가격 증감액 (+ / -)' : operation === 'margin-increase' ? '마진율 인상폭 (+%p)' : operation === 'margin' ? '목표 상품 마진율' : '지정 판매가격'}<input type="number" step={operation === 'percent' || operation.startsWith('margin') ? '0.1' : '1'} value={amount} onChange={event => { setAmount(event.target.value); setPreview(null); }} required /></label>
        <label>끝자리 정리<select value={rounding} onChange={event => { setRounding(event.target.value); setPreview(null); }}>
          <option value="none">정리 안 함</option><option value="10">10원 단위</option><option value="100">100원 단위</option>
          <option value="500">500원 단위</option><option value="1000">1,000원 단위</option><option value="ending900">100원 단위 900원 끝자리 (올림)</option>
        </select></label>
        <label>최소 상품 마진 보호 (%)<input type="number" min="0" max="99" step="0.1" placeholder="선택 입력" value={minimumMargin} onChange={event => { setMinimumMargin(event.target.value); setPreview(null); }} /></label>
        <label>최대 가격 인상폭 (%)<input type="number" min="0" max="500" step="0.1" placeholder="제한 없음" value={maximumIncrease} onChange={event => { setMaximumIncrease(event.target.value); setPreview(null); }} /></label>
        {scope === 'selected' && <div className="bulk-product-select">
          <label>상품 찾기<input type="search" value={query} onChange={event => { setQuery(event.target.value); setPreview(null); }} placeholder="상품명, 카테고리, SKU 검색" /></label>
          <div className="bulk-product-list">{visibleProducts.map(product => <label key={product.id} className="bulk-product-choice"><input type="checkbox" checked={selected.includes(product.id)} onChange={() => { toggleProduct(product.id); setPreview(null); }} /><span>{product.name}<small>{product.categoryName} · {product.variants.length}개 옵션</small></span></label>)}</div>
          <p className="muted">선택 상품 {selected.length}개</p>
        </div>}
        <button disabled={busy}>{busy ? '미리보기 생성 중…' : 'Preview 계산'}</button>
      </form>
    </section>

    {message && <p role="status" className="notice">{message}</p>}
    {preview && <section className="admin-card">
      <h2>2. Preview · 적용 전 확인</h2>
      <p className="notice">{preview.description} · {preview.count.toLocaleString('ko-KR')}개 옵션 변경 · 변경 불가/마진 미등록 {preview.skipped.toLocaleString('ko-KR')}개 제외 · 만료 {new Date(preview.expiresAt).toLocaleTimeString('ko-KR')}</p>
      <p className="muted">예상 월액은 최근 30일 주문 수량이 유지된다고 가정한 상품 판매액 및 원가 기준 기여액입니다. 수요 변화, 배송비, PG/판매 수수료, 환불, 판촉비는 반영하지 않으며 실제 매출·이익을 보장하지 않습니다.</p>
      <div className="accounting-kpis">
        <article className="accounting-kpi"><span>평균 판매가</span><strong>{won(preview.averagePriceBefore)} → {won(preview.averagePriceAfter)}</strong></article>
        <article className="accounting-kpi"><span>평균 상품 마진율</span><strong>{preview.averageMarginBefore === null ? '원가 미등록' : `${preview.averageMarginBefore.toFixed(1)}% → ${(preview.averageMarginAfter ?? 0).toFixed(1)}%`}</strong></article>
        <article className="accounting-kpi"><span>현재 판매량 유지 기준 월 예상 매출</span><strong>{won(preview.monthlyRevenueBefore)} → {won(preview.monthlyRevenueAfter)}</strong></article>
        <article className="accounting-kpi"><span>원가 입력 옵션 기준 월 상품 기여액</span><strong>{won(preview.monthlyContributionBefore)} → {won(preview.monthlyContributionAfter)}</strong><small>{preview.knownCostOptions}개 옵션 원가 기준 · 변화 {won(preview.monthlyContributionAfter - preview.monthlyContributionBefore)}</small></article>
      </div>
      <div className="table-wrap"><table><thead><tr><th>상품 / SKU</th><th>기존가격</th><th>변경가격</th><th>가격 차이</th><th>변동률</th><th>기존 상품 마진</th><th>예상 상품 마진</th><th>최근 30일 수량</th></tr></thead><tbody>
        {shownItems.map(item => <tr key={item.variantId}><td>{item.productName}<small className="admin-date">{item.sku}</small></td><td>{won(item.oldPrice)}</td><td>{won(item.newPrice)}</td><td>{won(item.newPrice - item.oldPrice)}</td><td>{((item.newPrice - item.oldPrice) / item.oldPrice * 100).toFixed(1)}%</td><td>{item.oldMargin === null ? '원가 미등록' : `${item.oldMargin.toFixed(1)}%`}</td><td>{item.newMargin === null ? '원가 미등록' : `${item.newMargin.toFixed(1)}%`}</td><td>{item.soldQuantity30d}</td></tr>)}
      </tbody></table></div>
      {preview.count > shownItems.length && <p className="muted">미리보기 상세는 처음 {shownItems.length}개 옵션까지 표시합니다. 서버에는 전체 대상 변경 전 snapshot을 보관합니다.</p>}
      <button disabled={busy} onClick={applyPreview}>{busy ? '처리 중…' : `3. ${preview.count}개 옵션 가격 변경 적용`}</button>
    </section>}

    <section className="admin-card">
      <h2>최근 일괄 가격 변경 및 복구</h2>
      {!history.length ? <p className="admin-empty">일괄 변경 이력이 없습니다.</p> : <div className="table-wrap"><table><thead><tr><th>요청일</th><th>변경 조건</th><th>대상</th><th>상태</th><th>작업</th></tr></thead><tbody>
        {history.map(item => <tr key={item.id}><td>{new Date(item.createdAt).toLocaleString('ko-KR')}</td><td>{item.description}</td><td>{item.count}개 옵션</td><td>{item.status === 'APPLIED' ? '적용 완료' : item.status === 'REVERTED' ? '복구 완료' : item.status === 'PREVIEW' ? '미리보기' : item.status}</td><td>{item.status === 'APPLIED' && <button disabled={busy} onClick={() => revert(item)}>변경 복구</button>}</td></tr>)}
      </tbody></table></div>}
    </section>
  </>;
}
