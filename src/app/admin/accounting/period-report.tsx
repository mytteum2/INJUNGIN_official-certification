import Link from 'next/link';
import { pageUser } from '@/lib/page-user';
import { db } from '@/lib/db';
import { won } from '@/lib/catalog';
import { expenseCategoryLabels, expensesBetween, orderProfitability, ordersBetween } from '@/lib/accounting';

type ReportKind = 'month' | 'quarter' | 'annual';
type MetricRow = {
  month: number; orderCount: number; gross: number; shippingIncome: number; discounts: number; coupons: number; points: number;
  refunds: number; net: number; productCost: number; shippingCost: number; shippingMissing: number; pgFee: number;
  platformFee: number; otherVariableCost: number; expenses: number; advertising: number; profit: number; marginRate: number;
  completeOrders: number; cancellations: number;
};
type LedgerFilter = 'sales' | 'discount' | 'refund' | 'cost' | 'shipping' | 'pg' | 'advertising' | 'expense';

function dateBounds(year: number, month: number) {
  return { from: new Date(Date.UTC(year, month, 1)), to: new Date(Date.UTC(year, month + 1, 1)) };
}

function sumRows(rows: MetricRow[]) {
  return rows.reduce((total, row) => ({
    orderCount: total.orderCount + row.orderCount,
    gross: total.gross + row.gross,
    shippingIncome: total.shippingIncome + row.shippingIncome,
    discounts: total.discounts + row.discounts,
    coupons: total.coupons + row.coupons,
    points: total.points + row.points,
    refunds: total.refunds + row.refunds,
    net: total.net + row.net,
    productCost: total.productCost + row.productCost,
    shippingCost: total.shippingCost + row.shippingCost,
    shippingMissing: total.shippingMissing + row.shippingMissing,
    pgFee: total.pgFee + row.pgFee,
    platformFee: total.platformFee + row.platformFee,
    otherVariableCost: total.otherVariableCost + row.otherVariableCost,
    expenses: total.expenses + row.expenses,
    advertising: total.advertising + row.advertising,
    profit: total.profit + row.profit,
    completeOrders: total.completeOrders + row.completeOrders,
    cancellations: total.cancellations + row.cancellations,
  }), {
    orderCount: 0, gross: 0, shippingIncome: 0, discounts: 0, coupons: 0, points: 0, refunds: 0, net: 0,
    productCost: 0, shippingCost: 0, shippingMissing: 0, pgFee: 0, platformFee: 0, otherVariableCost: 0,
    expenses: 0, advertising: 0, profit: 0, completeOrders: 0, cancellations: 0,
  });
}

function change(current: number, previous: number) {
  return previous ? `${((current - previous) / Math.abs(previous) * 100).toFixed(1)}%` : '—';
}

export async function PeriodReport({ kind, searchParams }: {
  kind: ReportKind;
  searchParams: Promise<{ year?: string; quarter?: string; month?: string; view?: string; type?: string; detail?: LedgerFilter }>;
}) {
  await pageUser('ADMIN');
  const query = await searchParams;
  const [{ now }] = await db.$queryRaw<Array<{ now: Date }>>`SELECT CURRENT_TIMESTAMP AS now`;
  const monthYear = query.month && /^\d{4}-(0[1-9]|1[0-2])$/.test(query.month) ? Number(query.month.slice(0, 4)) : undefined;
  const requestedYear = Number.parseInt(query.year ?? '', 10);
  const year = monthYear && monthYear >= 2000 && monthYear <= now.getUTCFullYear()
    ? monthYear
    : Number.isInteger(requestedYear) && requestedYear >= 2000 && requestedYear <= now.getUTCFullYear() ? requestedYear : now.getUTCFullYear();
  const requestedQuarter = Number.parseInt(query.quarter ?? '', 10);
  const quarter = Number.isInteger(requestedQuarter) && requestedQuarter >= 1 && requestedQuarter <= 4 ? requestedQuarter : Math.floor(now.getUTCMonth() / 3) + 1;
  const selectedMonth = query.month && /^\d{4}-(0[1-9]|1[0-2])$/.test(query.month)
    ? query.month
    : query.view === 'ledger' ? `${year}-${String(now.getUTCMonth() + 1).padStart(2, '0')}` : null;
  const yearFrom = new Date(Date.UTC(year, 0, 1));
  const yearTo = year === now.getUTCFullYear() ? now : new Date(Date.UTC(year + 1, 0, 1) - 1);
  const [orders, expenses, cancellations, closes] = await Promise.all([
    ordersBetween(yearFrom, yearTo),
    expensesBetween(yearFrom, yearTo),
    db.order.findMany({ where: { createdAt: { gte: yearFrom, lte: yearTo }, status: 'CANCELLED' }, select: { createdAt: true, amount: true }, take: 10_000 }),
    db.accountingPeriodClose.findMany({ where: { month: { startsWith: String(year) } }, select: { month: true, status: true } }),
  ]);
  const previousYearFrom = new Date(Date.UTC(year - 1, 0, 1));
  const previousYearTo = year === now.getUTCFullYear()
    ? new Date(Date.UTC(year - 1, now.getUTCMonth(), now.getUTCDate(), now.getUTCHours(), now.getUTCMinutes(), now.getUTCSeconds()))
    : new Date(Date.UTC(year, 0, 1) - 1);
  const [previousYearOrders, previousYearExpenses] = year > 2000
    ? await Promise.all([ordersBetween(previousYearFrom, previousYearTo), expensesBetween(previousYearFrom, previousYearTo)])
    : [[], []];
  const rows = orders.map(orderProfitability);
  const months: MetricRow[] = Array.from({ length: 12 }, (_, month) => {
    const monthRows = rows.filter(row => row.order.createdAt.getUTCMonth() === month);
    const monthExpenses = expenses.filter(item => item.occurredAt.getUTCMonth() === month);
    const monthCancellations = cancellations.filter(item => item.createdAt.getUTCMonth() === month);
    const complete = monthRows.filter(row => row.costsComplete);
    const sum = (value: (row: typeof rows[number]) => number) => monthRows.reduce((total, row) => total + value(row), 0);
    const revenue = sum(row => row.grossSales);
    const shippingIncome = sum(row => row.shippingIncome);
    const net = sum(row => row.netSales);
    const productCost = complete.reduce((total, row) => total + (row.productCost ?? 0) + (row.packagingCost ?? 0), 0);
    const shippingCost = complete.reduce((total, row) => total + (row.actualShippingCost ?? 0) +
      (row.order.accounting?.jejuShippingCost ?? 0) + (row.order.accounting?.remoteShippingCost ?? 0) +
      (row.order.accounting?.returnShippingCost ?? 0) + (row.order.accounting?.exchangeShippingCost ?? 0), 0);
    const monthExpenseTotal = monthExpenses.reduce((total, item) => total + item.amount, 0);
    const advertising = monthExpenses.filter(item => item.category === 'ADVERTISING').reduce((total, item) => total + item.amount, 0);
    const profit = complete.reduce((total, row) => total + (row.margin ?? 0), 0) - monthExpenseTotal;
    return {
      month, orderCount: monthRows.length, gross: revenue, shippingIncome,
      discounts: sum(row => row.discount), coupons: sum(row => row.order.couponAmount), points: sum(row => row.order.pointUsed),
      refunds: sum(row => row.refunded), net, productCost, shippingCost,
      shippingMissing: monthRows.filter(row => row.actualShippingCost === null).length,
      pgFee: sum(row => row.paymentFee ?? 0), platformFee: sum(row => row.platformFee),
      otherVariableCost: sum(row => row.otherVariableCost), expenses: monthExpenseTotal, advertising,
      profit, marginRate: net ? profit / net * 100 : 0, completeOrders: complete.length,
      cancellations: monthCancellations.reduce((total, item) => total + item.amount, 0),
    };
  });
  const yearTotal = sumRows(months);
  const previousYearRows = previousYearOrders.map(orderProfitability);
  const previousYearGross = previousYearRows.reduce((sum, row) => sum + row.grossSales + row.shippingIncome, 0);
  const previousYearProfit = previousYearRows.filter(row => row.costsComplete).reduce((sum, row) => sum + (row.margin ?? 0), 0) -
    previousYearExpenses.reduce((sum, item) => sum + item.amount, 0);
  const previousQuarterFrom = new Date(Date.UTC(year, (quarter - 1) * 3 - 3, 1));
  const previousQuarterTo = new Date(Date.UTC(year, (quarter - 1) * 3, 1) - 1);
  const previousQuarter = await ordersBetween(previousQuarterFrom, previousQuarterTo);
  const previousQuarterExpenses = await expensesBetween(previousQuarterFrom, previousQuarterTo);
  const selectedQuarterRows = months.slice((quarter - 1) * 3, quarter * 3);
  const previousQuarterMetric = quarter === 1
    ? previousQuarter.map(orderProfitability).reduce((total, row) => ({
      revenue: total.revenue + row.grossSales + row.shippingIncome,
      shipping: total.shipping + (row.actualShippingCost ?? 0),
      net: total.net + row.netSales,
      profit: total.profit + (row.margin ?? 0),
    }), { revenue: 0, shipping: 0, net: 0, profit: 0 })
    : (() => {
      const prior = sumRows(months.slice((quarter - 2) * 3, (quarter - 1) * 3));
      return { revenue: prior.gross + prior.shippingIncome, shipping: prior.shippingCost, net: prior.net, profit: prior.profit };
    })();
  if (quarter === 1) previousQuarterMetric.profit -= previousQuarterExpenses.reduce((sum, expense) => sum + expense.amount, 0);
  const quarterTotal = sumRows(selectedQuarterRows);
  const periodTitle = kind === 'quarter' ? `${year}년 ${quarter}분기` : `${year}년`;
  const selectedMonthIndex = selectedMonth ? Number(selectedMonth.slice(5)) - 1 : null;
  const monthBounds = selectedMonthIndex === null ? null : dateBounds(year, selectedMonthIndex);
  const isLedger = query.view === 'ledger' && monthBounds !== null;
  const ledgerRows: Array<{ date: Date; type: string; memo: string; revenue: number; cost: number; profit: number; orderId: string; note: string; detail: LedgerFilter }> = [];
  if (isLedger && monthBounds) {
    for (const row of rows.filter(item => item.order.createdAt >= monthBounds.from && item.order.createdAt < monthBounds.to)) {
      const date = row.order.createdAt;
      const add = (type: string, memo: string, revenue: number, cost: number, detail: LedgerFilter, note = '') => ledgerRows.push({ date, type, memo, revenue, cost, profit: revenue - cost, orderId: row.order.id, note, detail });
      add('상품매출', row.order.items.map(item => item.name).join(', '), row.grossSales, 0, 'sales');
      if (row.shippingIncome) add('고객 배송비 수입', '주문 배송비', row.shippingIncome, 0, 'sales');
      if (row.discount) add('할인', '할인·쿠폰·포인트', -row.discount, 0, 'discount');
      if (row.refunded) add('환불', '기록된 환불액', -row.refunded, 0, 'refund');
      if (row.costsComplete) {
        add('상품 원가', '상품·포장 원가', 0, (row.productCost ?? 0) + (row.packagingCost ?? 0), 'cost');
        add('실제 배송비', row.order.shipment?.carrier ?? '택배사 미등록', 0, (row.actualShippingCost ?? 0) +
          (row.order.accounting?.jejuShippingCost ?? 0) + (row.order.accounting?.remoteShippingCost ?? 0) +
          (row.order.accounting?.returnShippingCost ?? 0) + (row.order.accounting?.exchangeShippingCost ?? 0),
        'shipping', row.actualShippingCost === null ? '실제 배송비 미입력' : '');
        add('PG 수수료', row.order.payment?.method ?? '결제수단 미등록', 0, row.paymentFee ?? 0, 'pg',
          row.order.payment?.actualFee === null ? '예상 수수료' : '');
        add('기타 주문 비용', '판매 수수료·기타 변동비', 0, row.platformFee + row.otherVariableCost, 'cost');
      } else {
        add('원가 미완비', '손익 미산출 주문', 0, 0, 'cost', '원가 미등록');
      }
    }
    for (const item of expenses.filter(expense => expense.occurredAt >= monthBounds.from && expense.occurredAt < monthBounds.to)) {
      ledgerRows.push({ date: item.occurredAt, type: expenseCategoryLabels[item.category], memo: item.name, revenue: 0, cost: item.amount, profit: -item.amount, orderId: '', note: item.memo, detail: item.category === 'ADVERTISING' ? 'advertising' : 'expense' });
    }
    ledgerRows.sort((a, b) => a.date.getTime() - b.date.getTime() || a.type.localeCompare(b.type, 'ko'));
  }
  const validLedgerFilters: LedgerFilter[] = ['sales', 'discount', 'refund', 'cost', 'shipping', 'pg', 'advertising', 'expense'];
  const selectedLedgerRows = query.detail && validLedgerFilters.includes(query.detail)
    ? ledgerRows.filter(row => row.detail === query.detail)
    : ledgerRows;

  const closeByMonth = new Map(closes.map(item => [item.month, item.status]));
  const csvHref = kind === 'quarter'
    ? `/api/admin/accounting/export?type=quarterly&year=${year}&quarter=${quarter}`
    : `/api/admin/accounting/export?type=${kind === 'annual' ? 'annual' : 'monthly'}&year=${year}`;
  const monthKey = selectedMonth ?? `${year}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
  const detailMonth = selectedMonthIndex ?? now.getUTCMonth();
  const detail = months[detailMonth];
  const reportRows = kind === 'quarter' ? selectedQuarterRows : months;
  const previousMonthRows = detailMonth === 0
    ? previousYearRows.filter(row => row.order.createdAt.getUTCMonth() === 11)
    : rows.filter(row => row.order.createdAt.getUTCMonth() === detailMonth - 1);
  const previousMonthExpenses = detailMonth === 0
    ? previousYearExpenses.filter(item => item.occurredAt.getUTCMonth() === 11)
    : expenses.filter(item => item.occurredAt.getUTCMonth() === detailMonth - 1);
  const previousMonthRevenue = previousMonthRows.reduce((sum, row) => sum + row.grossSales + row.shippingIncome, 0);
  const previousMonthProfit = previousMonthRows.filter(row => row.costsComplete).reduce((sum, row) => sum + (row.margin ?? 0), 0) -
    previousMonthExpenses.reduce((sum, expense) => sum + expense.amount, 0);
  const marginRate = yearTotal.net ? yearTotal.profit / yearTotal.net * 100 : 0;
  const title = isLedger ? '회계장부' : kind === 'month' ? '월별 정산표' : kind === 'quarter' ? '분기별 정산표' : '연간 정산표';

  return <>
    <div className="admin-heading"><div><p className="eyebrow">ACCOUNTING STATEMENTS</p><h1>{title}</h1><p className="muted">{periodTitle} · 원가 미완비 데이터를 분리 표시합니다.</p></div><Link className="button" href={isLedger ? `/api/admin/accounting/export?type=ledger&month=${monthKey}${query.detail ? `&detail=${query.detail}` : ''}` : csvHref}>CSV 다운로드</Link></div>
    <div className="accounting-links">
      <Link href="/admin/accounting/monthly">손익계산서 View</Link><Link href={`/admin/accounting/ledger?month=${monthKey}`}>회계장부 View</Link>
      <Link href="/admin/accounting/quarterly">분기별 정산표</Link><Link href="/admin/accounting/annual">연간 정산표</Link><Link href="/admin/accounting/close">월 마감</Link>
    </div>
    <form className="admin-history-filter" method="get">
      <label>연도<input type="number" name="year" min="2000" max={now.getUTCFullYear()} defaultValue={year} /></label>
      {kind === 'quarter' && <label>분기<select name="quarter" defaultValue={quarter}>{[1, 2, 3, 4].map(value => <option key={value} value={value}>{value}분기</option>)}</select></label>}
      <button>조회</button>
    </form>
    <p className="muted">연도별 원천 데이터 조회는 주문 및 비용별 최대 10,000건입니다. 판매비용 원가 등 미입력 항목은 확정 값으로 간주하지 않습니다.</p>

    {isLedger ? <>
      <section className="accounting-kpis">
        <article className="accounting-kpi"><span>{monthKey} 순매출</span><strong>{won(detail.net)}</strong></article>
        <article className="accounting-kpi"><span>기록된 비용</span><strong>{won(detail.productCost + detail.shippingCost + detail.pgFee + detail.platformFee + detail.otherVariableCost + detail.expenses)}</strong></article>
        <article className="accounting-kpi"><span>추정 수익</span><strong>{won(detail.profit)}</strong></article>
        <article className="accounting-kpi"><span>회계 상태</span><strong>{closeByMonth.get(monthKey) === 'CLOSED' ? '확정' : '정산중'}</strong></article>
      </section>
      <div className="accounting-links">{months.map(row => <Link key={row.month} href={`/admin/accounting/ledger?month=${year}-${String(row.month + 1).padStart(2, '0')}`}>{row.month + 1}월 장부</Link>)}</div>
      <div className="accounting-links">{([
        ['전체', undefined], ['매출', 'sales'], ['할인', 'discount'], ['환불', 'refund'], ['원가', 'cost'],
        ['배송비', 'shipping'], ['PG 수수료', 'pg'], ['광고비', 'advertising'], ['기타비용', 'expense'],
      ] as const).map(([label, filter]) => <Link key={label} href={`/admin/accounting/ledger?month=${monthKey}${filter ? `&detail=${filter}` : ''}`}>{label}</Link>)}</div>
      <div className="table-wrap"><table><thead><tr><th>날짜</th><th>구분</th><th>적요</th><th>매출</th><th>비용</th><th>수익</th><th>주문번호</th><th>비고</th></tr></thead><tbody>
        {selectedLedgerRows.map((item, index) => <tr key={`${item.orderId}-${item.type}-${index}`}><td>{item.date.toLocaleDateString('ko-KR')}</td><td>{item.type}</td><td>{item.memo}</td><td>{item.revenue ? won(item.revenue) : '—'}</td><td>{item.cost ? won(item.cost) : '—'}</td><td className={item.profit < 0 ? 'accounting-negative' : ''}>{won(item.profit)}</td><td>{item.orderId || '—'}</td><td>{item.note || '—'}</td></tr>)}
      </tbody></table></div>
      {!selectedLedgerRows.length && <p className="admin-empty">선택한 조건의 상세 내역이 없습니다.</p>}
    </> : kind === 'quarter' ? <>
      <div className="accounting-kpis">
        <article className="accounting-kpi"><span>분기 매출</span><strong>{won(quarterTotal.gross + quarterTotal.shippingIncome)}</strong><small>전분기 {change(quarterTotal.gross + quarterTotal.shippingIncome, previousQuarterMetric.revenue)}</small></article>
        <article className="accounting-kpi"><span>분기 추정 수익</span><strong>{won(quarterTotal.profit)}</strong><small>전분기 {change(quarterTotal.profit, previousQuarterMetric.profit)}</small></article>
        <article className="accounting-kpi"><span>분기 배송비 / 전분기 증감</span><strong>{won(quarterTotal.shippingCost)}</strong><small>전분기 {change(quarterTotal.shippingCost, previousQuarterMetric.shipping)}</small></article>
        <article className="accounting-kpi"><span>분기 마진율</span><strong>{quarterTotal.net ? `${(quarterTotal.profit / quarterTotal.net * 100).toFixed(1)}%` : '—'}</strong><small>전분기 대비 {previousQuarterMetric.net ? `${(quarterTotal.profit / quarterTotal.net * 100 - previousQuarterMetric.profit / previousQuarterMetric.net * 100).toFixed(1)}%p` : '—'}</small></article>
        <article className="accounting-kpi"><span>주문수 / 평균 주문금액</span><strong>{quarterTotal.orderCount}건 / {won(quarterTotal.orderCount ? Math.round(quarterTotal.net / quarterTotal.orderCount) : 0)}</strong></article>
      </div>
      <div className="table-wrap"><table><thead><tr><th>항목</th>{selectedQuarterRows.map(row => <th key={row.month}>{row.month + 1}월</th>)}<th>분기합계</th></tr></thead><tbody>
        {([
          ['매출', (row: MetricRow) => row.gross + row.shippingIncome],
          ['순매출', (row: MetricRow) => row.net],
          ['상품 원가', (row: MetricRow) => row.productCost],
          ['배송비 원가', (row: MetricRow) => row.shippingCost],
          ['PG 수수료', (row: MetricRow) => row.pgFee],
          ['광고비', (row: MetricRow) => row.advertising],
          ['기타 비용', (row: MetricRow) => row.platformFee + row.otherVariableCost + row.expenses - row.advertising],
          ['추정 수익', (row: MetricRow) => row.profit],
        ] as const).map(([label, pick]) => <tr key={label}><td>{label}</td>{selectedQuarterRows.map(row => <td key={row.month}>{won(pick(row))}</td>)}<td><strong>{won(pick(quarterTotal as MetricRow))}</strong></td></tr>)}
      </tbody></table></div>
      <p className="muted">전분기 비교는 직전 분기 주문별 이익 합계 기준입니다. 비용 등록액·원가 완전성은 원천 자료 상태를 확인하세요.</p>
    </> : <>
      {kind === 'annual' && <div className="accounting-kpis">
        <article className="accounting-kpi"><span>연간 누적 매출</span><strong>{won(yearTotal.gross + yearTotal.shippingIncome)}</strong></article>
        <article className="accounting-kpi"><span>연간 순매출</span><strong>{won(yearTotal.net)}</strong></article>
        <article className="accounting-kpi"><span>기록된 추정 수익</span><strong>{won(yearTotal.profit)}</strong></article>
        <article className="accounting-kpi"><span>평균 마진율 / 주문</span><strong>{marginRate.toFixed(1)}% / {yearTotal.orderCount}건</strong><small>평균 주문금액 {won(yearTotal.orderCount ? Math.round(yearTotal.net / yearTotal.orderCount) : 0)}</small></article>
      </div>}
      {kind === 'annual' && <p className="notice">전년 동기간 대비 · 매출 {change(yearTotal.gross + yearTotal.shippingIncome, previousYearGross)} · 수익 {change(yearTotal.profit, previousYearProfit)} · 전년 매출 {won(previousYearGross)} / 수익 {won(previousYearProfit)}</p>}
      <div className="accounting-chart accounting-month-chart" aria-label="월별 매출과 추정 수익">
        {reportRows.map(row => {
          const cost = row.productCost + row.shippingCost + row.pgFee + row.platformFee + row.otherVariableCost + row.expenses;
          const maximum = Math.max(1, ...reportRows.map(item => Math.max(item.gross + item.shippingIncome, item.productCost + item.shippingCost + item.pgFee + item.platformFee + item.otherVariableCost + item.expenses, Math.max(0, item.profit))));
          return <Link key={row.month} href={`/admin/accounting/monthly?month=${year}-${String(row.month + 1).padStart(2, '0')}`} title={`${row.month + 1}월 매출 ${won(row.gross + row.shippingIncome)} · 수익 ${won(row.profit)}`}>
            <span className="accounting-bar-sales" style={{ height: `${Math.max(2, (row.gross + row.shippingIncome) / maximum * 100)}%` }} />
            <span className="accounting-bar-cost" style={{ height: `${Math.max(2, cost / maximum * 100)}%` }} />
            <span className="accounting-bar-margin" style={{ height: `${Math.max(2, Math.max(0, row.profit) / maximum * 100)}%` }} />
            <small>{row.month + 1}</small>
          </Link>;
        })}
      </div>
      <div className="accounting-legend"><span>매출</span><span>비용</span><span>기록된 추정 수익</span></div>
      <div className="table-wrap"><table><thead><tr><th>{kind === 'annual' ? '월' : '월별 정산'}</th><th>상품매출</th><th>배송비 수입</th><th>할인</th><th>환불</th><th>취소 참고액</th><th>순매출</th><th>상품원가</th><th>배송비원가</th><th>PG</th><th>광고비</th><th>총 비용</th><th>추정 수익</th><th>마진율</th><th>주문</th><th>상태</th></tr></thead><tbody>
        {reportRows.map(row => {
          const key = `${year}-${String(row.month + 1).padStart(2, '0')}`;
          const costTotal = row.productCost + row.shippingCost + row.pgFee + row.platformFee + row.otherVariableCost + row.expenses;
          return <tr key={row.month}><td><Link href={`/admin/accounting/monthly?month=${key}`}>{kind === 'annual' ? `${year}년 ${row.month + 1}월` : `${row.month + 1}월`}</Link></td>
            <td>{won(row.gross)}</td><td>{won(row.shippingIncome)}</td><td>-{won(row.discounts)}</td><td>-{won(row.refunds)}</td><td>{won(row.cancellations)}</td>
            <td>{won(row.net)}</td><td>{won(row.productCost)}</td><td>{won(row.shippingCost)}{row.shippingMissing > 0 && <small className="admin-date">{row.shippingMissing}건 배송비 미입력</small>}</td>
            <td>{won(row.pgFee)}</td><td>{won(row.advertising)}</td><td>{won(costTotal)}</td><td className={row.profit < 0 ? 'accounting-negative' : ''}>{won(row.profit)}</td>
            <td>{row.net ? `${row.marginRate.toFixed(1)}%` : '—'}</td><td>{row.orderCount}</td><td>{closeByMonth.get(key) === 'CLOSED' ? '확정' : row.completeOrders ? '정산중' : '예상'}</td>
          </tr>;
        })}
        {kind === 'annual' && <tr><th>연간 합계</th><th>{won(yearTotal.gross)}</th><th>{won(yearTotal.shippingIncome)}</th><th>-{won(yearTotal.discounts)}</th><th>-{won(yearTotal.refunds)}</th><th>{won(yearTotal.cancellations)}</th><th>{won(yearTotal.net)}</th><th>{won(yearTotal.productCost)}</th><th>{won(yearTotal.shippingCost)}</th><th>{won(yearTotal.pgFee)}</th><th>{won(yearTotal.advertising)}</th><th>{won(yearTotal.productCost + yearTotal.shippingCost + yearTotal.pgFee + yearTotal.platformFee + yearTotal.otherVariableCost + yearTotal.expenses)}</th><th>{won(yearTotal.profit)}</th><th>{marginRate.toFixed(1)}%</th><th>{yearTotal.orderCount}</th><th>집계</th></tr>}
      </tbody></table></div>
      {selectedMonth && <section className="admin-card"><div className="section-heading"><h2>{selectedMonth} 손익계산서</h2><Link href={`/admin/accounting/ledger?month=${selectedMonth}`}>회계장부 상세 →</Link></div>
        <p className="muted">전월 대비 매출 {change(detail.gross + detail.shippingIncome, previousMonthRevenue)} · 수익 {change(detail.profit, previousMonthProfit)} · 전월 매출 {won(previousMonthRevenue)} / 추정 수익 {won(previousMonthProfit)}</p>
        <div className="table-wrap"><table><tbody>
          <tr><th>매출</th><td><Link href={`/admin/accounting/ledger?month=${monthKey}&detail=sales`}>{won(detail.gross + detail.shippingIncome)}</Link></td></tr>
          <tr><td>상품 매출</td><td><Link href={`/admin/accounting/ledger?month=${monthKey}&detail=sales`}>{won(detail.gross)}</Link></td></tr><tr><td>고객 배송비 수입</td><td><Link href={`/admin/accounting/ledger?month=${monthKey}&detail=sales`}>{won(detail.shippingIncome)}</Link></td></tr>
          <tr><th>매출 차감</th><td>-{won(detail.discounts + detail.refunds)}</td></tr><tr><td>할인·쿠폰·적립금</td><td><Link href={`/admin/accounting/ledger?month=${monthKey}&detail=discount`}>-{won(detail.discounts)}</Link></td></tr><tr><td>기록 환불</td><td><Link href={`/admin/accounting/ledger?month=${monthKey}&detail=refund`}>-{won(detail.refunds)}</Link></td></tr>
          <tr><th>순매출</th><td>{won(detail.net)}</td></tr><tr><th>기록된 비용</th><td><Link href={`/admin/accounting/ledger?month=${monthKey}&detail=cost`}>-{won(detail.productCost + detail.shippingCost + detail.pgFee + detail.platformFee + detail.otherVariableCost + detail.expenses)}</Link></td></tr>
          <tr><td>상품 원가</td><td><Link href={`/admin/accounting/ledger?month=${monthKey}&detail=cost`}>{won(detail.productCost)}</Link></td></tr>
          <tr><td>실제 배송비</td><td><Link href={`/admin/accounting/ledger?month=${monthKey}&detail=shipping`}>{won(detail.shippingCost)}</Link></td></tr>
          <tr><td>PG 수수료</td><td><Link href={`/admin/accounting/ledger?month=${monthKey}&detail=pg`}>{won(detail.pgFee)}</Link></td></tr>
          <tr><td>판매/기타 주문 비용</td><td><Link href={`/admin/accounting/ledger?month=${monthKey}&detail=cost`}>{won(detail.platformFee + detail.otherVariableCost)}</Link></td></tr>
          {Object.entries(expenseCategoryLabels).map(([category, label]) => {
            const amount = expenses.filter(item => item.occurredAt.getUTCMonth() === detailMonth && item.category === category).reduce((sum, item) => sum + item.amount, 0);
            const filter = category === 'ADVERTISING' ? 'advertising' : 'expense';
            return amount ? <tr key={category}><td><Link href={`/admin/accounting/ledger?month=${monthKey}&detail=${filter}`}>{label}</Link></td><td>-{won(amount)}</td></tr> : null;
          })}
          <tr><th>기록된 추정 수익</th><td>{won(detail.profit)}</td></tr><tr><th>마진율</th><td>{detail.net ? `${(detail.profit / detail.net * 100).toFixed(1)}%` : '—'}</td></tr>
        </tbody></table></div>
        <p className="muted">취소 주문액 {won(detail.cancellations)}은 결제 완료 매출에 포함하지 않은 참고 금액입니다. 마진 미완비 주문 {detail.orderCount - detail.completeOrders}건은 추정 수익에서 제외됩니다.</p>
      </section>}
    </>}
  </>;
}
