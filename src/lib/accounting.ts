import 'server-only';
import { db } from './db';

export const accountingStatuses = ['PAID', 'SHIPPING', 'DELIVERED', 'REFUNDED'] as const;

export function parseDate(value: string | undefined, fallback: Date) {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return fallback;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isNaN(date.getTime()) ? fallback : date;
}

export function dateString(date: Date) {
  return date.toISOString().slice(0, 10);
}

export function daysBefore(date: Date, days: number) {
  const result = new Date(date);
  result.setUTCDate(result.getUTCDate() - days);
  return result;
}

export function dailyPeriod(date: Date) {
  return { from: new Date(`${dateString(date)}T00:00:00.000Z`), to: new Date(`${dateString(date)}T23:59:59.999Z`) };
}

export const periodPresets = ['today', 'yesterday', '7d', '30d', 'this-week', 'last-week', 'this-month', 'last-month', 'year', 'custom'] as const;

export function resolveAccountingPeriod(preset: string | undefined, fromValue: string | undefined, toValue: string | undefined, now: Date) {
  const today = dailyPeriod(now);
  let from = today.from;
  let to = today.to;
  if (preset === 'yesterday') {
    from = daysBefore(today.from, 1);
    to = new Date(today.from.getTime() - 1);
  } else if (preset === '7d' || preset === '30d') {
    from = daysBefore(today.from, preset === '7d' ? 6 : 29);
    to = today.to;
  } else if (preset === 'this-week' || preset === 'last-week') {
    const weekday = today.from.getUTCDay() || 7;
    const monday = daysBefore(today.from, weekday - 1);
    from = preset === 'this-week' ? monday : daysBefore(monday, 7);
    to = preset === 'this-week' ? today.to : new Date(monday.getTime() - 1);
  } else if (preset === 'this-month' || preset === 'last-month') {
    const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
    from = preset === 'this-month' ? monthStart : new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1));
    to = preset === 'this-month' ? today.to : new Date(monthStart.getTime() - 1);
  } else if (preset === 'year') {
    from = new Date(Date.UTC(now.getUTCFullYear(), 0, 1));
    to = today.to;
  } else if (preset === 'custom') {
    from = parseDate(fromValue, today.from);
    to = parseDate(toValue, today.to);
  }
  if (to < from) [from, to] = [to, from];
  const maxStart = daysBefore(today.from, 364);
  if (from < maxStart) from = maxStart;
  if (to > today.to) to = today.to;
  const duration = Math.max(1, Math.ceil((to.getTime() - from.getTime() + 1) / 86_400_000));
  const previousTo = new Date(from.getTime() - 1);
  const previousFrom = new Date(previousTo.getTime() - duration * 86_400_000 + 1);
  return { from, to, previousFrom, previousTo, preset: periodPresets.includes(preset as typeof periodPresets[number]) ? preset! : '30d' };
}

export async function ordersBetween(from: Date, to: Date) {
  return db.order.findMany({
    where: { createdAt: { gte: from, lte: to }, status: { in: [...accountingStatuses] } },
    include: {
      user: { select: { name: true } },
      items: {
        include: {
          variant: {
            select: {
              product: { select: { category: { select: { name: true } } } },
            },
          },
        },
      },
      payment: true,
      accounting: true,
      shipment: { select: { trackingStatus: true, carrier: true, trackingNumber: true } },
    },
    orderBy: { createdAt: 'desc' },
    take: 10_000,
  });
}

export function orderProfitability(order: Awaited<ReturnType<typeof ordersBetween>>[number]) {
  const grossSales = order.items.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const productCostKnown = order.costSnapshotComplete && order.items.every(item =>
    item.purchaseCostSnapshot != null &&
    item.manufacturingCostSnapshot != null &&
    item.packagingCostSnapshot != null &&
    item.additionalCostSnapshot != null);
  const purchaseCost = productCostKnown
    ? order.items.reduce((sum, item) => sum + (item.purchaseCostSnapshot ?? 0) * item.quantity, 0)
    : null;
  const manufacturingCost = productCostKnown
    ? order.items.reduce((sum, item) => sum + (item.manufacturingCostSnapshot ?? 0) * item.quantity, 0)
    : null;
  const packagingCost = productCostKnown
    ? order.items.reduce((sum, item) => sum + (item.packagingCostSnapshot ?? 0) * item.quantity, 0)
    : null;
  const additionalCost = productCostKnown
    ? order.items.reduce((sum, item) => sum + (item.additionalCostSnapshot ?? 0) * item.quantity, 0)
    : null;
  const productCost = purchaseCost === null ? null : purchaseCost + manufacturingCost! + additionalCost!;
  const discount = order.discountAmount + order.couponAmount + order.pointUsed;
  const refunded = order.accounting?.refundedAmount ?? 0;
  const netSales = grossSales + order.shippingFee - discount - refunded;
  const actualShippingCost = order.accounting?.actualShippingCost;
  const jejuShippingCost = order.accounting?.jejuShippingCost ?? 0;
  const remoteShippingCost = order.accounting?.remoteShippingCost ?? 0;
  const returnShippingCost = order.accounting?.returnShippingCost ?? 0;
  const exchangeShippingCost = order.accounting?.exchangeShippingCost ?? 0;
  const paymentFee = order.payment?.actualFee ?? order.payment?.estimatedFee ?? null;
  const platformFee = order.accounting?.platformFee ?? 0;
  const otherVariableCost = order.accounting?.otherVariableCost ?? 0;
  const refundCostReturned = order.accounting?.refundCostReturned ?? 0;
  const costsComplete = productCost !== null && actualShippingCost != null && paymentFee != null;
  const totalCost = costsComplete
    ? productCost! + packagingCost! + actualShippingCost! + jejuShippingCost + remoteShippingCost +
      returnShippingCost + exchangeShippingCost + paymentFee! + platformFee + otherVariableCost - refundCostReturned
    : null;
  const margin = totalCost === null ? null : netSales - totalCost;
  return {
    order,
    grossSales,
    discount,
    refunded,
    netSales,
    purchaseCost,
    manufacturingCost,
    packagingCost,
    additionalCost,
    productCost,
    actualShippingCost: actualShippingCost ?? null,
    shippingIncome: order.shippingFee,
    paymentFee,
    platformFee,
    otherVariableCost,
    totalCost,
    margin,
    marginRate: margin === null || netSales === 0 ? null : margin / netSales * 100,
    quantity: order.items.reduce((sum, item) => sum + item.quantity, 0),
    costsComplete,
  };
}

export async function expensesBetween(from: Date, to: Date) {
  return db.accountingExpense.findMany({
    where: { occurredAt: { gte: from, lte: to } },
    orderBy: { occurredAt: 'desc' },
    take: 10_000,
  });
}

export const expenseCategoryLabels = {
  ADVERTISING: '광고비',
  LABOR: '인건비',
  RENT: '임대료',
  SERVER: '서버비',
  SOFTWARE: '솔루션 사용료',
  PACKAGING: '포장재',
  LOGISTICS: '물류비',
  PHOTOGRAPHY: '촬영비',
  DESIGN: '디자인비',
  OUTSOURCING: '외주비',
  OTHER: '기타',
} as const;

export const expenseKindLabels = { FIXED: '고정비', VARIABLE: '변동비' } as const;
