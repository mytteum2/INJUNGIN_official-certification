import { NextResponse } from 'next/server';
import { currentUser } from '@/lib/security';
import { db } from '@/lib/db';
import { daysBefore, expenseCategoryLabels, expensesBetween, orderProfitability, ordersBetween } from '@/lib/accounting';

export const dynamic = 'force-dynamic';

function escapeCsv(value: unknown) {
  let text = value === null || value === undefined ? '' : String(value);
  if (/^[\s]*[=+\-@]/.test(text)) text = `'${text}`;
  return `"${text.replaceAll('"', '""')}"`;
}

function csv(rows: unknown[][]) {
  return `\uFEFF${rows.map(row => row.map(escapeCsv).join(',')).join('\r\n')}`;
}

function bounds(params: URLSearchParams, now: Date) {
  const yearValue = params.get('year');
  if (['monthly', 'annual'].includes(params.get('type') ?? '') && yearValue && /^\d{4}$/.test(yearValue)) {
    const year = Number(yearValue);
    if (year >= 2000 && year <= now.getUTCFullYear() + 1) {
      return { from: new Date(Date.UTC(year, 0, 1)), to: year === now.getUTCFullYear() ? now : new Date(Date.UTC(year + 1, 0, 1) - 1) };
    }
  }
  if (params.get('type') === 'quarterly' && yearValue && /^\d{4}$/.test(yearValue)) {
    const year = Number(yearValue);
    const quarter = Number(params.get('quarter'));
    if (year >= 2000 && year <= now.getUTCFullYear() + 1 && quarter >= 1 && quarter <= 4) {
      const from = new Date(Date.UTC(year, (quarter - 1) * 3, 1));
      const periodEnd = new Date(Date.UTC(year, quarter * 3, 1) - 1);
      return { from, to: periodEnd > now ? now : periodEnd };
    }
  }
  if (params.get('type') === 'ledger') {
    const monthValue = params.get('month');
    if (monthValue && /^\d{4}-(0[1-9]|1[0-2])$/.test(monthValue)) {
      const [year, month] = monthValue.split('-').map(Number);
      const from = new Date(Date.UTC(year, month - 1, 1));
      const monthEnd = new Date(Date.UTC(year, month, 1) - 1);
      return { from, to: monthEnd > now ? now : monthEnd };
    }
  }
  const toValue = params.get('to');
  const fromValue = params.get('from');
  const to = toValue && /^\d{4}-\d{2}-\d{2}$/.test(toValue) ? new Date(`${toValue}T23:59:59.999Z`) : now;
  const from = fromValue && /^\d{4}-\d{2}-\d{2}$/.test(fromValue) ? new Date(`${fromValue}T00:00:00.000Z`) : daysBefore(to, 29);
  return { from: from < to ? from : to, to: from < to ? to : from };
}

export async function GET(request: Request) {
  try {
    await currentUser('ADMIN');
    const url = new URL(request.url);
    const type = url.searchParams.get('type') ?? 'orders';
    const [{ now }] = await db.$queryRaw<Array<{ now: Date }>>`SELECT CURRENT_TIMESTAMP AS now`;
    let output: string;
    let filename: string;

    if (type === 'expenses') {
      const range = bounds(url.searchParams, now);
      const expenses = await expensesBetween(range.from, range.to);
      output = csv([
        ['발생일', '비용명', '분류', '유형', '금액', '반복', '메모'],
        ...expenses.map(expense => [expense.occurredAt.toISOString(), expense.name, expenseCategoryLabels[expense.category], expense.kind, expense.amount, expense.recurring ? '반복' : '일회성', expense.memo]),
        ['합계', '', '', '', expenses.reduce((sum, expense) => sum + expense.amount, 0), '', `${expenses.length}건`],
      ]);
      filename = 'accounting-expenses.csv';
    } else if (type === 'settlements') {
      const payments = await db.payment.findMany({ include: { order: { select: { id: true } } }, orderBy: { approvedAt: 'desc' }, take: 10_000 });
      output = csv([
        ['결제일', '주문번호', '결제수단', '결제금액', '예상수수료', '실제수수료', '예상정산액', '실제정산액', '정산일', '정산상태', '차액'],
        ...payments.map(payment => [payment.approvedAt.toISOString(), payment.order.id, payment.method, payment.amount, payment.estimatedFee, payment.actualFee, payment.estimatedSettlementAmount, payment.actualSettlementAmount, payment.settledAt?.toISOString() ?? '', payment.settlementStatus, payment.actualSettlementAmount === null ? null : payment.actualSettlementAmount - (payment.amount - (payment.actualFee ?? 0))]),
        ['합계', '', '', payments.reduce((sum, payment) => sum + payment.amount, 0), payments.reduce((sum, payment) => sum + (payment.estimatedFee ?? 0), 0), payments.reduce((sum, payment) => sum + (payment.actualFee ?? 0), 0), payments.reduce((sum, payment) => sum + (payment.estimatedSettlementAmount ?? 0), 0), payments.reduce((sum, payment) => sum + (payment.actualSettlementAmount ?? 0), 0), '', '', ''],
      ]);
      filename = 'accounting-settlements.csv';
    } else {
      const range = bounds(url.searchParams, now);
      const orders = (await ordersBetween(range.from, range.to)).map(orderProfitability);
      if (type === 'products') {
        const products = new Map<string, { name: string; category: string; quantity: number; gross: number; net: number; cost: number | null; margin: number | null; refunded: number }>();
        for (const row of orders) for (const item of row.order.items) {
          const existing = products.get(item.name) ?? { name: item.name, category: item.categoryNameSnapshot ?? item.variant.product.category.name, quantity: 0, gross: 0, net: 0, cost: 0, margin: 0, refunded: 0 };
          const gross = item.price * item.quantity;
          const share = gross / Math.max(1, row.grossSales);
          existing.quantity += item.quantity;
          existing.gross += gross;
          existing.net += gross - row.discount * share - row.refunded * share;
          existing.refunded += row.refunded * share;
          if (!row.costsComplete) { existing.cost = null; existing.margin = null; }
          else if (existing.cost !== null && existing.margin !== null) {
            existing.cost += (row.totalCost ?? 0) * share;
            existing.margin += (row.margin ?? 0) * share;
          }
          products.set(item.name, existing);
        }
        const search = url.searchParams.get('q')?.toLocaleLowerCase() ?? '';
        const category = url.searchParams.get('category');
        const selected = [...products.values()].filter(item => (!search || `${item.name} ${item.category}`.toLocaleLowerCase().includes(search)) && (!category || item.category === category));
        output = csv([
          ['상품명', '카테고리', '판매수량', '총매출', '순매출', '원가·비용', '마진', '마진율', '환불액'],
          ...selected.map(item => [item.name, item.category, item.quantity, item.gross, item.net, item.cost, item.margin, item.net && item.margin !== null ? `${(item.margin / item.net * 100).toFixed(2)}%` : null, item.refunded]),
          ['합계', '', selected.reduce((sum, item) => sum + item.quantity, 0), selected.reduce((sum, item) => sum + item.gross, 0), selected.reduce((sum, item) => sum + item.net, 0), selected.reduce((sum, item) => sum + (item.cost ?? 0), 0), selected.reduce((sum, item) => sum + (item.margin ?? 0), 0), '', selected.reduce((sum, item) => sum + item.refunded, 0)],
        ]);
        filename = 'accounting-products.csv';
      } else if (type === 'ledger') {
        const range = bounds(url.searchParams, now);
        const month = url.searchParams.get('month') ?? '';
        const filter = url.searchParams.get('detail');
        const expenses = await expensesBetween(range.from, range.to);
        const ledger: unknown[][] = [['날짜', '구분', '적요', '매출', '비용', '수익', '주문번호', '비고']];
        let revenueTotal = 0;
        let costTotal = 0;
        for (const row of orders) {
          const add = (typeName: string, memo: string, revenue: number, cost: number, detail: string, note = '') => {
            if (filter && filter !== detail && !(filter === 'expense' && detail === 'expense')) return;
            revenueTotal += revenue;
            costTotal += cost;
            ledger.push([row.order.createdAt.toISOString(), typeName, memo, revenue, cost, revenue - cost, row.order.id, note]);
          };
          add('상품매출', row.order.items.map(item => item.name).join(', '), row.grossSales, 0, 'sales');
          if (row.shippingIncome) add('고객 배송비 수입', '주문 배송비', row.shippingIncome, 0, 'sales');
          if (row.discount) add('할인', '할인·쿠폰·포인트', -row.discount, 0, 'discount');
          if (row.refunded) add('환불', '기록된 환불액', -row.refunded, 0, 'refund');
          if (row.costsComplete) {
            add('상품 원가', '상품·포장 원가', 0, (row.productCost ?? 0) + (row.packagingCost ?? 0), 'cost');
            add('실제 배송비', row.order.shipment?.carrier ?? '택배사 미등록', 0, (row.actualShippingCost ?? 0) +
              (row.order.accounting?.jejuShippingCost ?? 0) + (row.order.accounting?.remoteShippingCost ?? 0) +
              (row.order.accounting?.returnShippingCost ?? 0) + (row.order.accounting?.exchangeShippingCost ?? 0), 'shipping',
            row.actualShippingCost === null ? '실제 배송비 미입력' : '');
            add('PG 수수료', row.order.payment?.method ?? '결제수단 미등록', 0, row.paymentFee ?? 0, 'pg',
              row.order.payment?.actualFee === null ? '예상 수수료' : '');
            add('판매·기타비용', '주문 변동비', 0, row.platformFee + row.otherVariableCost, 'cost');
          }
        }
        for (const expense of expenses) {
          const detail = expense.category === 'ADVERTISING' ? 'advertising' : 'expense';
          if (filter && filter !== detail) continue;
          revenueTotal -= 0;
          costTotal += expense.amount;
          ledger.push([expense.occurredAt.toISOString(), expenseCategoryLabels[expense.category], expense.name, 0, expense.amount, -expense.amount, '', expense.memo]);
        }
        ledger.push(['합계', '합계', `${month} 회계장부`, revenueTotal, costTotal, revenueTotal - costTotal, '', `수익률 ${revenueTotal ? ((revenueTotal - costTotal) / revenueTotal * 100).toFixed(2) : '0.00'}%`]);
        output = csv(ledger);
        filename = 'accounting-ledger.csv';
      } else if (type === 'daily' || type === 'monthly' || type === 'annual' || type === 'quarterly') {
        const expenses = await expensesBetween(range.from, range.to);
        const bucket = new Map<string, { gross: number; discount: number; refund: number; net: number; cost: number; knownMargin: number; orderCount: number; incomplete: number; expenses: number }>();
        const keyOf = (date: Date) => type !== 'daily' ? date.toISOString().slice(0, 7) : date.toISOString().slice(0, 10);
        for (const row of orders) {
          const key = keyOf(row.order.createdAt);
          const value = bucket.get(key) ?? { gross: 0, discount: 0, refund: 0, net: 0, cost: 0, knownMargin: 0, orderCount: 0, incomplete: 0, expenses: 0 };
          value.gross += row.grossSales + row.shippingIncome;
          value.discount += row.discount;
          value.refund += row.refunded;
          value.net += row.netSales;
          value.cost += row.totalCost ?? 0;
          value.orderCount += 1;
          if (row.margin === null) value.incomplete += 1; else value.knownMargin += row.margin;
          bucket.set(key, value);
        }
        for (const expense of expenses) {
          const key = keyOf(expense.occurredAt);
          const value = bucket.get(key) ?? { gross: 0, discount: 0, refund: 0, net: 0, cost: 0, knownMargin: 0, orderCount: 0, incomplete: 0, expenses: 0 };
          value.expenses += expense.amount;
          bucket.set(key, value);
        }
        const totals = [...bucket.values()].reduce((sum, value) => ({
          gross: sum.gross + value.gross, discount: sum.discount + value.discount, refund: sum.refund + value.refund,
          net: sum.net + value.net, cost: sum.cost + value.cost, expenses: sum.expenses + value.expenses,
          profit: sum.profit + value.knownMargin - value.expenses, orderCount: sum.orderCount + value.orderCount,
          incomplete: sum.incomplete + value.incomplete,
        }), { gross: 0, discount: 0, refund: 0, net: 0, cost: 0, expenses: 0, profit: 0, orderCount: 0, incomplete: 0 });
        output = csv([
          ['기간', '총매출', '할인', '환불', '순매출', '주문변동비', '등록비용', '추정이익(원가완비 주문)', '주문건수', '원가미완비', '마진율'],
          ...[...bucket.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([key, value]) => [key, value.gross, value.discount, value.refund, value.net, value.cost, value.expenses, value.knownMargin - value.expenses, value.orderCount, value.incomplete, value.net ? `${((value.knownMargin - value.expenses) / value.net * 100).toFixed(2)}%` : null]),
          ['합계', totals.gross, totals.discount, totals.refund, totals.net, totals.cost, totals.expenses, totals.profit, totals.orderCount, totals.incomplete, totals.net ? `${(totals.profit / totals.net * 100).toFixed(2)}%` : null],
        ]);
        filename = type === 'quarterly' ? 'accounting-quarterly.csv' : type === 'annual' ? 'accounting-annual.csv' : type === 'monthly' ? 'accounting-monthly.csv' : 'accounting-daily.csv';
      } else if (type === 'orders') {
        const search = url.searchParams.get('q')?.trim().toLocaleLowerCase() ?? '';
        const lossOnly = url.searchParams.get('loss') === '1';
        const selected = orders.filter(row =>
          (!search || row.order.id.toLocaleLowerCase().includes(search) || row.order.user.name.toLocaleLowerCase().includes(search) || row.order.items.some(item => item.name.toLocaleLowerCase().includes(search))) &&
          (!lossOnly || (row.margin !== null && row.margin < 0)));
        output = csv([
          ['주문일', '주문번호', '고객명', '상품', '옵션', '수량', '상품매출', '할인', '환불', '순매출', '상품원가', '포장원가', '배송원가', 'PG수수료', '기타비용', '총비용', '마진', '마진율', '주문상태', '원가완비'],
          ...selected.flatMap(row => row.order.items.map(item => [
            row.order.createdAt.toISOString(), row.order.id, row.order.user.name, item.name, item.label, item.quantity, item.price * item.quantity,
            row.discount * item.price * item.quantity / Math.max(1, row.grossSales), row.refunded * item.price * item.quantity / Math.max(1, row.grossSales),
            row.netSales * item.price * item.quantity / Math.max(1, row.grossSales), row.productCost, row.packagingCost, row.actualShippingCost,
            row.paymentFee, row.platformFee + row.otherVariableCost, row.totalCost, row.margin,
            row.marginRate === null ? null : `${row.marginRate.toFixed(2)}%`, row.order.status, row.costsComplete ? 'Y' : 'N',
          ])),
          ['합계', '', '', '', '', selected.reduce((sum, row) => sum + row.quantity, 0),
            selected.reduce((sum, row) => sum + row.grossSales, 0), selected.reduce((sum, row) => sum + row.discount, 0),
            selected.reduce((sum, row) => sum + row.refunded, 0), selected.reduce((sum, row) => sum + row.netSales, 0),
            selected.reduce((sum, row) => sum + (row.productCost ?? 0), 0), selected.reduce((sum, row) => sum + (row.packagingCost ?? 0), 0),
            selected.reduce((sum, row) => sum + (row.actualShippingCost ?? 0), 0), selected.reduce((sum, row) => sum + (row.paymentFee ?? 0), 0),
            selected.reduce((sum, row) => sum + row.platformFee + row.otherVariableCost, 0),
            selected.reduce((sum, row) => sum + (row.totalCost ?? 0), 0),
            selected.reduce((sum, row) => sum + (row.margin ?? 0), 0), '', '', ''],
        ]);
        filename = 'accounting-orders.csv';
      } else {
        return NextResponse.json({ error: '지원하지 않는 내보내기 유형입니다.' }, { status: 400 });
      }
    }

    return new NextResponse(output, {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="${filename}"`,
        'Cache-Control': 'no-store',
      },
    });
  } catch (error) {
    const message = error instanceof Error && error.message === '로그인이 필요합니다.' ? error.message
      : error instanceof Error && error.message === '접근 권한이 없습니다.' ? error.message
        : '회계 데이터를 내보내지 못했습니다.';
    const status = message === '로그인이 필요합니다.' ? 401 : message === '접근 권한이 없습니다.' ? 403 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
