import Link from 'next/link';
import { pageUser } from '@/lib/page-user';
import { db } from '@/lib/db';
import { won } from '@/lib/catalog';
import { ActionForm } from '@/components/action-form';
import { dateString, daysBefore, orderProfitability, ordersBetween } from '@/lib/accounting';

export const dynamic = 'force-dynamic';
const PAGE_SIZE = 30;

export default async function AccountingOrdersPage({ searchParams }: {
  searchParams: Promise<{ from?: string; to?: string; q?: string; loss?: string; page?: string }>;
}) {
  await pageUser('ADMIN');
  const query = await searchParams;
  const [{ now }] = await db.$queryRaw<Array<{ now: Date }>>`SELECT CURRENT_TIMESTAMP AS now`;
  const to = query.to && /^\d{4}-\d{2}-\d{2}$/.test(query.to) ? new Date(`${query.to}T23:59:59.999Z`) : now;
  const from = query.from && /^\d{4}-\d{2}-\d{2}$/.test(query.from) ? new Date(`${query.from}T00:00:00.000Z`) : daysBefore(to, 29);
  const search = query.q?.trim().slice(0, 100) ?? '';
  const page = Math.max(1, Math.min(10_000, Number.parseInt(query.page ?? '1', 10) || 1));
  const source = (await ordersBetween(from, to)).map(orderProfitability);
  const matching = source.filter(row =>
    !search || row.order.id.toLowerCase().includes(search.toLowerCase()) ||
    row.order.user.name.toLowerCase().includes(search.toLowerCase()) ||
    row.order.items.some(item => item.name.toLowerCase().includes(search.toLowerCase())));
  const filtered = query.loss === '1' ? matching.filter(row => row.margin !== null && row.margin < 0) : matching;
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const rows = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const params = new URLSearchParams({
    ...(query.from ? { from: query.from } : {}),
    ...(query.to ? { to: query.to } : {}),
    ...(search ? { q: search } : {}),
    ...(query.loss === '1' ? { loss: '1' } : {}),
  }).toString();
  const pageHref = (next: number) => `/admin/accounting/orders?${params ? `${params}&` : ''}page=${next}`;
  const statusLabel: Record<string, string> = { PAID: '결제 완료', SHIPPING: '배송 중', DELIVERED: '배송 완료', REFUNDED: '환불' };
  const zeroFields = [
    ['jejuShippingCost', '제주 추가 택배비'],
    ['remoteShippingCost', '도서산간 추가 택배비'],
    ['returnShippingCost', '반품 택배비'],
    ['exchangeShippingCost', '교환 택배비'],
    ['platformFee', '판매 채널 수수료'],
    ['otherVariableCost', '기타 변동비'],
    ['refundedAmount', '환불 금액'],
    ['refundCostReturned', '회수된 원가'],
  ] as const;

  return <>
    <div className="admin-heading"><div><p className="eyebrow">ORDER PROFITABILITY</p><h1>주문별 손익</h1><p className="muted">원가 snapshot 및 주문별 배송·수수료 보정 내역을 확인합니다.</p></div>
      <Link className="button" href={`/api/admin/accounting/export?type=orders&${params}`}>CSV 다운로드</Link>
    </div>
    <form className="admin-history-filter" method="get">
      <label>시작일<input type="date" name="from" defaultValue={dateString(from)} /></label>
      <label>종료일<input type="date" name="to" defaultValue={dateString(to)} /></label>
      <label>주문·고객·상품 검색<input name="q" type="search" maxLength={100} defaultValue={search} placeholder="주문번호, 고객명, 상품명" /></label>
      <label className="accounting-checkbox"><input type="checkbox" name="loss" value="1" defaultChecked={query.loss === '1'} /> 적자 주문만 보기</label>
      <button>조회</button>
    </form>
    <p className="muted">검색 결과 {filtered.length.toLocaleString('ko-KR')}건{source.length === 10_000 ? ' · 조회 한도 10,000건에 도달했을 수 있습니다.' : ''} · 주문 비용 수정은 사유와 함께 감사 이력에 기록됩니다.</p>
    {rows.length ? <div className="table-wrap"><table>
      <thead><tr><th>주문일 / 번호</th><th>고객 / 상품</th><th>판매 / 할인</th><th>순매출</th><th>원가</th><th>배송원가</th><th>PG 수수료</th><th>총비용</th><th>마진 / 비율</th><th>상태</th></tr></thead>
      <tbody>{rows.map(row => <tr key={row.order.id}>
        <td>{row.order.createdAt.toLocaleDateString('ko-KR')}<small className="admin-date">{row.order.id}</small></td>
        <td>{row.order.user.name}<small className="admin-date">{row.order.items.map(item => `${item.name} ${item.label} ×${item.quantity}`).join(', ')}</small>
          <details className="accounting-edit"><summary>상품 원가 보정</summary>{row.order.items.map(item => <div className="accounting-item-cost" key={item.id}>
            <strong>{item.name} · {item.label} × {item.quantity}</strong>
            <ActionForm endpoint="/api/admin/accounting/order-item-cost" hidden={{ itemId: item.id }} fields={[
              { name: 'purchaseCostSnapshot', label: '1개 매입원가', type: 'number', value: item.purchaseCostSnapshot ?? undefined, required: false },
              { name: 'manufacturingCostSnapshot', label: '1개 제조원가', type: 'number', value: item.manufacturingCostSnapshot ?? undefined, required: false },
              { name: 'packagingCostSnapshot', label: '1개 포장원가', type: 'number', value: item.packagingCostSnapshot ?? undefined, required: false },
              { name: 'additionalCostSnapshot', label: '1개 추가원가', type: 'number', value: item.additionalCostSnapshot ?? undefined, required: false },
              { name: 'costEffectiveAtSnapshot', label: '원가 적용 시작일', type: 'date', value: item.costEffectiveAtSnapshot?.toISOString().slice(0, 10) ?? row.order.createdAt.toISOString().slice(0, 10) },
              { name: 'reason', label: '수정 사유', maxLength: 500 },
            ]} label="주문 원가 저장" />
          </div>)}</details>
        </td>
        <td>{won(row.grossSales + row.order.shippingFee)}<small className="admin-date">할인 {won(row.discount)}</small></td>
        <td>{won(row.netSales)}</td>
        <td>{row.productCost === null ? '미등록' : won(row.productCost + (row.packagingCost ?? 0))}</td>
        <td>{row.actualShippingCost === null ? '미입력' : won(row.actualShippingCost)}</td>
        <td>{row.paymentFee === null ? '미설정' : won(row.paymentFee)}</td>
        <td>{row.totalCost === null ? '미산출' : won(row.totalCost)}</td>
        <td className={row.margin !== null && row.margin < 0 ? 'accounting-negative' : ''}>{row.margin === null ? '미산출' : <>{won(row.margin)}<small className="admin-date">{row.marginRate?.toFixed(1)}%</small></>}</td>
        <td><span className="admin-status">{statusLabel[row.order.status] ?? row.order.status}</span><details className="accounting-edit"><summary>비용 보정</summary>
          <ActionForm endpoint="/api/admin/accounting/order-cost" hidden={{ orderId: row.order.id }}
            fields={[
              { name: 'actualShippingCost', label: '실제 기본 택배비', type: 'number', value: row.actualShippingCost ?? undefined },
              ...zeroFields.map(([name, label]) => ({ name, label, type: 'number', value: row.order.accounting?.[name] ?? 0 })),
              { name: 'reason', label: '수정 사유', maxLength: 500 },
            ]} label="보정 저장" />
        </details></td>
      </tr>)}</tbody>
    </table></div> : <p className="admin-empty">조건에 맞는 주문이 없습니다.</p>}
    <div className="admin-history-pagination">{page > 1 && <a href={pageHref(page - 1)}>이전</a>}<span>{page} / {pages}</span>{page < pages && <a href={pageHref(page + 1)}>다음</a>}</div>
    <p className="muted">실제 환불 처리는 기존 결제 기능에 연동되어 있지 않습니다. 이 화면의 환불액은 외부 PG 처리 후 회계 기록을 위한 수동 입력이며, 주문 상태나 PG를 변경하지 않습니다.</p>
  </>;
}
