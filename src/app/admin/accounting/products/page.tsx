import Link from 'next/link';
import { pageUser } from '@/lib/page-user';
import { db } from '@/lib/db';
import { won } from '@/lib/catalog';
import { dateString, daysBefore, orderProfitability, ordersBetween } from '@/lib/accounting';

export const dynamic = 'force-dynamic';

export default async function ProductProfitabilityPage({ searchParams }: {
  searchParams: Promise<{ from?: string; to?: string; q?: string; category?: string; view?: string }>;
}) {
  await pageUser('ADMIN');
  const query = await searchParams;
  const [{ now }] = await db.$queryRaw<Array<{ now: Date }>>`SELECT CURRENT_TIMESTAMP AS now`;
  const to = query.to && /^\d{4}-\d{2}-\d{2}$/.test(query.to) ? new Date(`${query.to}T23:59:59.999Z`) : now;
  const from = query.from && /^\d{4}-\d{2}-\d{2}$/.test(query.from) ? new Date(`${query.from}T00:00:00.000Z`) : daysBefore(to, 29);
  const search = query.q?.trim().slice(0, 100).toLowerCase() ?? '';
  const rows = (await ordersBetween(from, to)).map(orderProfitability);
  const productMap = new Map<string, {
    name: string; category: string; quantity: number; gross: number; net: number; cost: number | null;
    allocatedShipping: number | null; fee: number | null; margin: number | null; refund: number; incomplete: number;
  }>();
  const categoryMap = new Map<string, { name: string; quantity: number; gross: number; net: number; cost: number | null; margin: number | null; orders: Set<string>; refunds: number }>();
  for (const row of rows) {
    for (const item of row.order.items) {
      const category = item.categoryNameSnapshot ?? item.variant.product.category.name;
      const gross = item.price * item.quantity;
      const share = gross / Math.max(1, row.grossSales);
      const existing = productMap.get(item.name) ?? { name: item.name, category, quantity: 0, gross: 0, net: 0, cost: 0, allocatedShipping: 0, fee: 0, margin: 0, refund: 0, incomplete: 0 };
      existing.quantity += item.quantity;
      existing.gross += gross;
      existing.net += (gross - row.discount * share - row.refunded * share);
      existing.refund += row.refunded * share;
      if (!row.costsComplete) {
        existing.cost = null;
        existing.allocatedShipping = null;
        existing.fee = null;
        existing.margin = null;
        existing.incomplete += 1;
      } else if (existing.cost !== null && existing.allocatedShipping !== null && existing.fee !== null && existing.margin !== null) {
        existing.cost += ((row.productCost ?? 0) + (row.packagingCost ?? 0)) * share;
        existing.allocatedShipping += ((row.actualShippingCost ?? 0) + (row.order.accounting?.jejuShippingCost ?? 0) + (row.order.accounting?.remoteShippingCost ?? 0)) * share;
        existing.fee += (row.paymentFee ?? 0) * share;
        existing.margin += (row.margin ?? 0) * share;
      }
      productMap.set(item.name, existing);
      const categoryRow = categoryMap.get(category) ?? { name: category, quantity: 0, gross: 0, net: 0, cost: 0, margin: 0, orders: new Set<string>(), refunds: 0 };
      categoryRow.quantity += item.quantity;
      categoryRow.gross += gross;
      categoryRow.net += gross - row.discount * share - row.refunded * share;
      categoryRow.refunds += row.refunded * share;
      categoryRow.orders.add(row.order.id);
      if (!row.costsComplete) {
        categoryRow.cost = null;
        categoryRow.margin = null;
      } else if (categoryRow.cost !== null && categoryRow.margin !== null) {
        categoryRow.cost += (row.totalCost ?? 0) * share;
        categoryRow.margin += (row.margin ?? 0) * share;
      }
      categoryMap.set(category, categoryRow);
    }
  }
  const category = query.category ?? '';
  const view = query.view === 'categories' ? 'categories' : 'products';
  const products = [...productMap.values()].filter(item => (!search || `${item.name} ${item.category}`.toLowerCase().includes(search)) && (!category || item.category === category))
    .sort((a, b) => (b.margin ?? -Infinity) - (a.margin ?? -Infinity));
  const categories = [...categoryMap.values()].sort((a, b) => b.gross - a.gross);
  const categoryNames = [...categoryMap.keys()].sort((a, b) => a.localeCompare(b, 'ko'));
  const exportParams = new URLSearchParams({ type: 'products', ...(query.from ? { from: query.from } : {}), ...(query.to ? { to: query.to } : {}), ...(search ? { q: search } : {}), ...(category ? { category } : {}) });

  return <>
    <div className="admin-heading"><div><p className="eyebrow">PRODUCT PROFITABILITY</p><h1>상품 · 카테고리 손익</h1><p className="muted">주문 상품별 매출·원가 snapshot·비용배부와 환불 기록을 비교합니다.</p></div><Link className="button" href={`/api/admin/accounting/export?${exportParams}`}>CSV 다운로드</Link></div>
    <p className="muted">기간 내 주문 조회는 최대 10,000건입니다. 주문 수가 이 한도에 도달한 경우 결과가 일부만 포함될 수 있습니다.</p>
    <form className="admin-history-filter" method="get">
      <label>시작일<input type="date" name="from" defaultValue={dateString(from)} /></label>
      <label>종료일<input type="date" name="to" defaultValue={dateString(to)} /></label>
      <label>상품 검색<input type="search" name="q" defaultValue={query.q} placeholder="상품명 또는 카테고리" /></label>
      <label>카테고리<select name="category" defaultValue={category}><option value="">전체 카테고리</option>{categoryNames.map(name => <option value={name} key={name}>{name}</option>)}</select></label>
      <input type="hidden" name="view" value={view} />
      <button>조회</button>
    </form>
    <div className="accounting-links">
      <Link href={`/admin/accounting/products?${new URLSearchParams({ from: dateString(from), to: dateString(to), view: 'products' })}`}>상품별</Link>
      <Link href={`/admin/accounting/products?${new URLSearchParams({ from: dateString(from), to: dateString(to), view: 'categories' })}`}>카테고리별</Link>
      <Link href="/admin/accounting/costs">원가 설정 →</Link>
    </div>
    {view === 'categories' ? <div className="table-wrap"><table><thead><tr><th>카테고리</th><th>판매수량</th><th>매출</th><th>순매출</th><th>원가·비용</th><th>마진</th><th>마진율</th><th>환불률</th><th>평균 주문금액</th></tr></thead><tbody>
      {categories.map(item => <tr key={item.name}><td>{item.name}</td><td>{item.quantity}</td><td>{won(item.gross)}</td><td>{won(item.net)}</td><td>{item.cost === null ? '미산출' : won(item.cost)}</td><td className={item.margin !== null && item.margin < 0 ? 'accounting-negative' : ''}>{item.margin === null ? '미산출' : won(item.margin)}</td><td>{item.margin === null || !item.net ? '—' : `${(item.margin / item.net * 100).toFixed(1)}%`}</td><td>{item.gross ? `${(item.refunds / item.gross * 100).toFixed(1)}%` : '—'}</td><td>{item.orders.size ? won(Math.round(item.net / item.orders.size)) : '—'}</td></tr>)}
    </tbody></table></div> : <div className="table-wrap"><table><thead><tr><th>상품</th><th>카테고리</th><th>판매수량</th><th>총매출</th><th>순매출</th><th>평균 판매가</th><th>상품·포장 원가</th><th>배송비 배부</th><th>PG 수수료 배부</th><th>마진</th><th>마진율</th><th>환불률</th></tr></thead><tbody>
      {products.map(item => <tr key={item.name}><td>{item.name}{item.incomplete > 0 && <small className="admin-date">{item.incomplete}건 원가 미완비</small>}</td><td>{item.category}</td><td>{item.quantity}</td><td>{won(item.gross)}</td><td>{won(item.net)}</td><td>{won(Math.round(item.gross / Math.max(1, item.quantity)))}</td><td>{item.cost === null ? '미산출' : won(item.cost)}</td><td>{item.allocatedShipping === null ? '미산출' : won(item.allocatedShipping)}</td><td>{item.fee === null ? '미산출' : won(item.fee)}</td><td className={item.margin !== null && item.margin < 0 ? 'accounting-negative' : ''}>{item.margin === null ? '미산출' : won(item.margin)}</td><td>{item.margin === null || !item.net ? '—' : `${(item.margin / item.net * 100).toFixed(1)}%`}</td><td>{item.gross ? `${(item.refund / item.gross * 100).toFixed(1)}%` : '—'}</td></tr>)}
    </tbody></table></div>}
    <p className="muted">배송비·수수료·주문 마진은 상품 판매금액 비율로 배부한 추정치입니다. 원가가 없는 주문이 한 건이라도 포함된 상품/카테고리의 총 마진은 미산출 처리합니다.</p>
  </>;
}
