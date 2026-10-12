import Link from 'next/link';
import { pageUser } from '@/lib/page-user';
import { db } from '@/lib/db';
import { won } from '@/lib/catalog';
import { daysBefore, expenseCategoryLabels, expensesBetween, orderProfitability, ordersBetween, resolveAccountingPeriod } from '@/lib/accounting';

export const dynamic = 'force-dynamic';

const presets = [
  ['today', '오늘'], ['yesterday', '어제'], ['7d', '최근 7일'], ['30d', '최근 30일'],
  ['this-week', '이번 주'], ['last-week', '지난주'], ['this-month', '이번 달'], ['last-month', '지난달'],
  ['year', '올해'], ['custom', '사용자 지정'],
];

function metrics(rows: ReturnType<typeof orderProfitability>[], expenses: { amount: number }[], canceledAmount: number) {
  const total = (select: (row: ReturnType<typeof orderProfitability>) => number) => rows.reduce((sum, row) => sum + select(row), 0);
  const recognizedOrders = rows.filter(row => row.order.payment);
  const complete = rows.filter(row => row.costsComplete);
  const totalMargin = complete.reduce((sum, row) => sum + (row.margin ?? 0), 0) - expenses.reduce((sum, expense) => sum + expense.amount, 0);
  const gross = total(row => row.grossSales);
  const net = total(row => row.netSales);
  return [
    { label: '총 주문금액', value: recognizedOrders.reduce((sum, row) => sum + row.order.amount, 0) },
    { label: '취소 주문금액', value: canceledAmount },
    { label: '순매출', value: net },
    { label: '총 원가', value: total(row => (row.productCost ?? 0) + (row.packagingCost ?? 0)) },
    { label: '배송비 원가', value: total(row => (row.actualShippingCost ?? 0) + (row.order.accounting?.jejuShippingCost ?? 0) + (row.order.accounting?.remoteShippingCost ?? 0)) },
    { label: 'PG 수수료', value: total(row => row.paymentFee ?? 0) },
    { label: '총 비용', value: total(row => row.totalCost ?? 0) + expenses.reduce((sum, expense) => sum + expense.amount, 0) },
    { label: '추정 순이익', value: totalMargin },
    { label: '마진율', value: `${net ? (totalMargin / net * 100).toFixed(1) : '0.0'}%`, numeric: net ? totalMargin / net * 100 : 0 },
    { label: '주문건수', value: recognizedOrders.length, suffix: '건' },
    { label: '평균 주문금액', value: recognizedOrders.length ? Math.round(recognizedOrders.reduce((sum, row) => sum + row.order.amount, 0) / recognizedOrders.length) : 0 },
    { label: '주문당 평균 이익', value: complete.length ? Math.round(complete.reduce((sum, row) => sum + (row.margin ?? 0), 0) / complete.length) : null },
    { label: '환불률', value: `${gross ? (total(row => row.refunded) / gross * 100).toFixed(1) : '0.0'}%`, numeric: gross ? total(row => row.refunded) / gross * 100 : 0 },
  ];
}

export default async function AccountingDashboard({ searchParams }: {
  searchParams: Promise<{ preset?: string; from?: string; to?: string }>;
}) {
  await pageUser('ADMIN');
  const query = await searchParams;
  const [{ now }] = await db.$queryRaw<Array<{ now: Date }>>`SELECT CURRENT_TIMESTAMP AS now`;
  const period = resolveAccountingPeriod(query.preset, query.from, query.to, now);
  const [currentOrders, previousOrders, currentExpenses, previousExpenses, currentCanceled, previousCanceled] = await Promise.all([
    ordersBetween(period.from, period.to),
    ordersBetween(period.previousFrom, period.previousTo),
    expensesBetween(period.from, period.to),
    expensesBetween(period.previousFrom, period.previousTo),
    db.order.aggregate({ where: { status: 'CANCELLED', createdAt: { gte: period.from, lte: period.to } }, _sum: { amount: true } }),
    db.order.aggregate({ where: { status: 'CANCELLED', createdAt: { gte: period.previousFrom, lte: period.previousTo } }, _sum: { amount: true } }),
  ]);
  const currentRows = currentOrders.map(orderProfitability);
  const previousRows = previousOrders.map(orderProfitability);
  const currentMetrics = metrics(currentRows, currentExpenses, currentCanceled._sum.amount ?? 0);
  const previousMetrics = metrics(previousRows, previousExpenses, previousCanceled._sum.amount ?? 0);
  const completeCount = currentRows.filter(row => row.costsComplete).length;
  const marginRows = currentRows.filter(row => row.margin !== null).sort((a, b) => (a.margin ?? 0) - (b.margin ?? 0));
  const products = new Map<string, { name: string; quantity: number; revenue: number; margin: number }>();
  const categories = new Map<string, { name: string; revenue: number; quantity: number }>();
  for (const row of currentRows) {
    for (const item of row.order.items) {
      const product = products.get(item.variantId) ?? { name: item.name, quantity: 0, revenue: 0, margin: 0 };
      product.quantity += item.quantity;
      product.revenue += item.price * item.quantity;
      if (row.margin !== null) product.margin += row.margin * item.price * item.quantity / Math.max(1, row.grossSales);
      products.set(item.variantId, product);
      const categoryName = item.categoryNameSnapshot ?? item.variant.product.category.name;
      const category = categories.get(categoryName) ?? { name: categoryName, revenue: 0, quantity: 0 };
      category.revenue += item.price * item.quantity;
      category.quantity += item.quantity;
      categories.set(categoryName, category);
    }
  }
  const totalRefunded = currentRows.reduce((sum, row) => sum + row.refunded, 0);
  const gross = currentRows.reduce((sum, row) => sum + row.grossSales, 0);
  const queryString = `preset=${period.preset}&from=${period.from.toISOString().slice(0, 10)}&to=${period.to.toISOString().slice(0, 10)}`;
  const bars = Array.from({ length: Math.min(30, Math.ceil((period.to.getTime() - period.from.getTime() + 1) / 86_400_000)) }, (_, index) => {
    const date = daysBefore(period.to, Math.min(29, Math.ceil((period.to.getTime() - period.from.getTime() + 1) / 86_400_000) - index - 1));
    const rows = currentRows.filter(row => row.order.createdAt.toISOString().slice(0, 10) === date.toISOString().slice(0, 10));
    return { date, sales: rows.reduce((sum, row) => sum + row.netSales, 0), margin: rows.reduce((sum, row) => sum + (row.margin ?? 0), 0) };
  });
  const maxChart = Math.max(1, ...bars.map(bar => Math.max(bar.sales, bar.margin)));
  const topProducts = [...products.values()].sort((a, b) => b.margin - a.margin).slice(0, 5);
  const topCategories = [...categories.values()].sort((a, b) => b.revenue - a.revenue).slice(0, 5);

  return <>
    <div className="admin-heading"><div><p className="eyebrow">ACCOUNTING OVERVIEW</p><h1>회계 · 손익관리</h1><p className="muted">주문 시점 원가 snapshot과 등록된 실제 비용을 기준으로 집계합니다.</p></div>
      <Link className="button" href={`/api/admin/accounting/export?type=daily&${queryString}`}>CSV 다운로드</Link>
    </div>
    <form className="admin-history-filter" method="get">
      <label>기간<select name="preset" defaultValue={period.preset}>{presets.map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select></label>
      <label>시작일<input type="date" name="from" defaultValue={period.from.toISOString().slice(0, 10)} /></label>
      <label>종료일<input type="date" name="to" defaultValue={period.to.toISOString().slice(0, 10)} /></label>
      <button>조회</button>
    </form>
    <p className="muted">{period.from.toLocaleDateString('ko-KR')} ~ {period.to.toLocaleDateString('ko-KR')} · 이전 동일 기간과 비교</p>
    <div className="accounting-kpis">{currentMetrics.map((metric, index) => {
      const previous = previousMetrics[index];
      const currentNumber = typeof metric.value === 'number' ? metric.value : metric.numeric ?? 0;
      const previousNumber = typeof previous.value === 'number' ? previous.value : previous.numeric ?? 0;
      const change = currentNumber - previousNumber;
      const rate = previousNumber === 0 ? null : change / Math.abs(previousNumber) * 100;
      return <article className="accounting-kpi" key={metric.label}>
        <span>{metric.label}</span>
        <strong>{metric.value === null ? '원가 미등록' : metric.suffix ? `${metric.value}${metric.suffix}` : typeof metric.value === 'string' ? metric.value : won(metric.value)}</strong>
        <small>이전 {typeof previous.value === 'number' ? (previous.suffix ? `${previous.value}${previous.suffix}` : won(previous.value)) : String(previous.value)}</small>
        <small className={change > 0 ? 'accounting-up' : change < 0 ? 'accounting-down' : ''}>증감 {change > 0 ? '+' : ''}{won(change)}{rate === null ? ' · 비교 불가' : ` (${rate > 0 ? '+' : ''}${rate.toFixed(1)}%)`}</small>
      </article>;
    })}</div>
    <p className="notice">손익 데이터 완전성: {completeCount}/{currentRows.length}건. 원가, 택배 실제비용, PG 수수료가 빠진 주문은 주문 마진에서 제외됩니다. 원천 주문과 비용 조회는 각각 최대 10,000건입니다. 추정 PG 수수료는 설정된 수수료 규칙을 사용하며 실제 정산액과 구분됩니다. 비용 입력 전 데이터로 세무·정산 확정값을 대신하지 마세요.</p>
    <div className="accounting-grid">
      <section className="admin-card"><div className="section-heading"><h2>일별 매출 · 추정이익</h2><Link href={`/admin/accounting/orders?${queryString}`}>주문 손익 →</Link></div>
        <div className="accounting-chart" role="img" aria-label="일자별 순매출과 추정이익 비교">
          {bars.map(bar => <a key={bar.date.toISOString()} href={`/admin/accounting/orders?from=${bar.date.toISOString().slice(0, 10)}&to=${bar.date.toISOString().slice(0, 10)}`} title={`${bar.date.toLocaleDateString('ko-KR')} · 순매출 ${won(bar.sales)} · 이익 ${won(bar.margin)}`}>
            <span className="accounting-bar-sales" style={{ height: `${Math.max(2, bar.sales / maxChart * 100)}%` }} />
            <span className="accounting-bar-margin" style={{ height: `${Math.max(2, Math.max(0, bar.margin) / maxChart * 100)}%` }} />
          </a>)}
        </div>
        <div className="accounting-legend"><span>순매출</span><span>원가 반영 추정이익</span></div>
      </section>
      <section className="admin-card"><h2>비용 구성</h2>{Object.entries(expenseCategoryLabels).map(([category, label]) => {
        const amount = currentExpenses.filter(expense => expense.category === category).reduce((sum, expense) => sum + expense.amount, 0);
        return amount ? <div className="accounting-cost-row" key={category}><span>{label}</span><strong>{won(amount)}</strong></div> : null;
      })}<Link href="/admin/accounting/expenses">비용 관리 →</Link></section>
    </div>
    <div className="accounting-grid">
      <section className="admin-card"><div className="section-heading"><h2>상품 이익 TOP 5</h2><Link href={`/admin/accounting/products?${queryString}`}>상품별 손익 →</Link></div>
        {topProducts.length ? <div className="table-wrap"><table><thead><tr><th>상품/옵션</th><th>수량</th><th>매출</th><th>추정 마진 배부</th></tr></thead><tbody>{topProducts.map(product => <tr key={product.name}><td>{product.name}</td><td>{product.quantity}</td><td>{won(product.revenue)}</td><td>{won(product.margin)}</td></tr>)}</tbody></table></div> : <p className="admin-empty">분석할 주문이 없습니다.</p>}
      </section>
      <section className="admin-card"><div className="section-heading"><h2>카테고리 매출</h2><Link href={`/admin/accounting/products?${queryString}`}>카테고리별 상세 →</Link></div>
        {topCategories.length ? <div className="table-wrap"><table><thead><tr><th>카테고리</th><th>수량</th><th>매출</th></tr></thead><tbody>{topCategories.map(category => <tr key={category.name}><td>{category.name}</td><td>{category.quantity}</td><td>{won(category.revenue)}</td></tr>)}</tbody></table></div> : <p className="admin-empty">분석할 주문이 없습니다.</p>}
      </section>
    </div>
    <section className="admin-card"><div className="section-heading"><h2>기간 내 적자 주문</h2><Link href={`/admin/accounting/orders?loss=1&${queryString}`}>적자 주문만 보기 →</Link></div>
      {marginRows.some(row => (row.margin ?? 0) < 0) ? <div className="table-wrap"><table><thead><tr><th>일자</th><th>주문번호</th><th>고객</th><th>순매출</th><th>마진</th></tr></thead><tbody>{marginRows.filter(row => (row.margin ?? 0) < 0).slice(0, 8).map(row => <tr key={row.order.id}><td>{row.order.createdAt.toLocaleDateString('ko-KR')}</td><td>{row.order.id}</td><td>{row.order.user.name}</td><td>{won(row.netSales)}</td><td className="accounting-negative">{won(row.margin ?? 0)}</td></tr>)}</tbody></table></div> : <p className="admin-empty">원가 정보가 완비된 적자 주문이 없습니다.</p>}
      <p className="muted">환불 등록액 합계 {won(totalRefunded)} · 매출 대비 {(gross ? totalRefunded / gross * 100 : 0).toFixed(1)}%</p>
    </section>
    <section className="admin-card"><h2>회계 관리 바로가기</h2><div className="accounting-links">{[
      ['주문별 손익', '/admin/accounting/orders'], ['상품별 손익', '/admin/accounting/products'], ['월별 손익', '/admin/accounting/monthly'],
      ['상품 원가 설정', '/admin/accounting/costs'], ['비용 관리', '/admin/accounting/expenses'], ['PG 정산 관리', '/admin/accounting/settlements'],
    ].map(([label, href]) => <Link key={href} href={href}>{label} →</Link>)}</div></section>
  </>;
}
