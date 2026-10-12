import { NextResponse } from 'next/server';
import { z } from 'zod';
import { currentUser } from '@/lib/security';
import { db } from '@/lib/db';
import { costMargin, nextBulkPrice, roundPriceUp, type PriceRounding } from '@/lib/bulk-pricing';
import { Prisma } from '@prisma/client';
import { AdminActivityLogError, recordAdminActivity } from '@/lib/admin-activity';

class AccountingConflict extends Error {}

const activityDetails: Record<string, { label: string; entityType: string }> = {
  'bulk-price-preview': { label: '가격 일괄 변경 미리보기 생성', entityType: 'PRICE_CHANGE' },
  'bulk-price-apply': { label: '가격 일괄 변경 적용', entityType: 'PRICE_CHANGE' },
  'bulk-price-revert': { label: '가격 일괄 변경 복구', entityType: 'PRICE_CHANGE' },
  'shipping-preview': { label: '배송 정책 변경 미리보기 생성', entityType: 'SHIPPING_POLICY' },
  'shipping-apply': { label: '배송 정책 변경 적용', entityType: 'SHIPPING_POLICY' },
  'shipping-revert': { label: '배송 정책 변경 복구', entityType: 'SHIPPING_POLICY' },
  expense: { label: '비용 추가', entityType: 'EXPENSE' },
  'expense-amount': { label: '비용 수정', entityType: 'EXPENSE' },
  'product-cost': { label: '상품 원가 수정', entityType: 'PRODUCT' },
  'variant-cost': { label: '옵션 원가 수정', entityType: 'VARIANT' },
  'order-cost': { label: '주문 손익 정보 수정', entityType: 'ORDER' },
  'order-item-cost': { label: '주문 상품 원가 수정', entityType: 'ORDER_ITEM' },
  'fee-rule': { label: '결제 수수료 규칙 수정', entityType: 'FEE_RULE' },
  settlement: { label: 'PG 정산 정보 수정', entityType: 'PAYMENT' },
  'month-close': { label: '월 회계 마감', entityType: 'ACCOUNTING_PERIOD' },
  'month-reopen': { label: '월 회계 마감 취소', entityType: 'ACCOUNTING_PERIOD' },
};

async function activityResponse(
  actorId: string,
  action: string,
  raw: unknown,
  body: Record<string, unknown>,
) {
  const details = activityDetails[action];
  if (details) {
    const data = raw && typeof raw === 'object' ? raw as Record<string, unknown> : {};
    const targetId = ['changeId', 'paymentId', 'orderId', 'itemId', 'month', 'id']
      .map(key => data[key])
      .find((value): value is string => typeof value === 'string');
    await recordAdminActivity({
      actorId,
      action: details.label,
      entityType: details.entityType,
      entityId: targetId,
      summary: `${details.label} 작업을 성공적으로 처리했습니다.`,
    });
  }
  return NextResponse.json(body);
}

async function ensureAccountingMonthOpen(tx: Prisma.TransactionClient, date: Date) {
  const month = date.toISOString().slice(0, 7);
  const close = await tx.accountingPeriodClose.findUnique({ where: { month }, select: { status: true } });
  if (close?.status === 'CLOSED') throw new AccountingConflict(`${month} 회계 마감 이후에는 수정할 수 없습니다. 마감 취소 또는 수정 전표 절차가 필요합니다.`);
}

const bulkPriceInputSchema = z.object({
  scope: z.enum(['all', 'category', 'search', 'selected', 'margin-below', 'margin-above', 'loss']),
  categoryId: z.string().optional(),
  query: z.string().trim().max(100).default(''),
  selectedProductIds: z.array(z.string().min(1)).max(5000).default([]),
  operation: z.enum(['percent', 'amount', 'margin', 'margin-increase', 'set']),
  amount: z.number().finite(),
  rounding: z.enum(['none', '10', '100', '500', '1000', 'ending900']),
  marginThreshold: z.number().min(0).max(100).optional(),
  minimumMarginPercent: z.number().min(0).max(99).optional(),
  maximumIncreasePercent: z.number().min(0).max(500).optional(),
});

type BulkPricePayload = {
  items: Array<{
    variantId: string;
    productName: string;
    sku: string;
    oldPrice: number;
    newPrice: number;
    cost: number | null;
    oldMargin: number | null;
    newMargin: number | null;
    soldQuantity30d: number;
  }>;
  skipped: number;
  description: string;
  monthlyRevenueBefore: number;
  monthlyRevenueAfter: number;
  monthlyContributionBefore: number;
  monthlyContributionAfter: number;
  knownCostOptions: number;
};

const bulkPricePayloadSchema = z.object({
  items: z.array(z.object({
    variantId: z.string(),
    productName: z.string(),
    sku: z.string(),
    oldPrice: z.number().int().positive(),
    newPrice: z.number().int().positive(),
    cost: z.number().int().nonnegative().nullable(),
    oldMargin: z.number().nullable(),
    newMargin: z.number().nullable(),
    soldQuantity30d: z.number().int().nonnegative(),
  })),
  skipped: z.number().int().nonnegative(),
  description: z.string(),
  monthlyRevenueBefore: z.number(),
  monthlyRevenueAfter: z.number(),
  monthlyContributionBefore: z.number(),
  monthlyContributionAfter: z.number(),
  knownCostOptions: z.number().int().nonnegative(),
});
const shippingPolicyValuesSchema = z.object({
  baseFee: z.number().int().min(0).max(1_000_000),
  freeThreshold: z.number().int().min(1).max(100_000_000),
  jejuSurcharge: z.number().int().min(0).max(1_000_000),
  remoteSurcharge: z.number().int().min(0).max(1_000_000),
  returnFee: z.number().int().min(0).max(1_000_000),
  exchangeFee: z.number().int().min(0).max(1_000_000),
});
const shippingChangePayloadSchema = z.object({
  before: shippingPolicyValuesSchema,
  after: shippingPolicyValuesSchema,
  last30DayOrders: z.number().int().nonnegative(),
  shippingIncomeBefore: z.number().int(),
  shippingIncomeAfter: z.number().int(),
  description: z.string(),
});

const costSchema = z.object({
  id: z.string().min(1),
  purchaseCost: z.number().int().min(0).max(2_000_000_000),
  manufacturingCost: z.number().int().min(0).max(2_000_000_000),
  packagingCost: z.number().int().min(0).max(2_000_000_000),
  additionalCost: z.number().int().min(0).max(2_000_000_000),
  costEffectiveAt: z.string().date(),
  reason: z.string().trim().min(3).max(500),
});
const variantCostSchema = costSchema.extend({
  purchaseCost: costSchema.shape.purchaseCost.nullable(),
  manufacturingCost: costSchema.shape.manufacturingCost.nullable(),
  packagingCost: costSchema.shape.packagingCost.nullable(),
  additionalCost: costSchema.shape.additionalCost.nullable(),
});

const accountingCosts = z.object({
  orderId: z.string().min(1),
  actualShippingCost: z.number().int().min(0).max(2_000_000_000),
  jejuShippingCost: z.number().int().min(0).max(2_000_000_000),
  remoteShippingCost: z.number().int().min(0).max(2_000_000_000),
  returnShippingCost: z.number().int().min(0).max(2_000_000_000),
  exchangeShippingCost: z.number().int().min(0).max(2_000_000_000),
  platformFee: z.number().int().min(0).max(2_000_000_000),
  otherVariableCost: z.number().int().min(0).max(2_000_000_000),
  refundedAmount: z.number().int().min(0).max(2_000_000_000),
  refundCostReturned: z.number().int().min(0).max(2_000_000_000),
  reason: z.string().trim().min(3).max(500),
});
const orderItemCostSchema = z.object({
  itemId: z.string().min(1),
  purchaseCostSnapshot: costSchema.shape.purchaseCost.nullable(),
  manufacturingCostSnapshot: costSchema.shape.manufacturingCost.nullable(),
  packagingCostSnapshot: costSchema.shape.packagingCost.nullable(),
  additionalCostSnapshot: costSchema.shape.additionalCost.nullable(),
  costEffectiveAtSnapshot: z.string().date(),
  reason: z.string().trim().min(3).max(500),
});

const expenseSchema = z.object({
  name: z.string().trim().min(1).max(120),
  category: z.enum(['ADVERTISING', 'LABOR', 'RENT', 'SERVER', 'SOFTWARE', 'PACKAGING', 'LOGISTICS', 'PHOTOGRAPHY', 'DESIGN', 'OUTSOURCING', 'OTHER']),
  kind: z.enum(['FIXED', 'VARIABLE']),
  amount: z.number().int().positive().max(2_000_000_000),
  occurredAt: z.string().date(),
  recurring: z.boolean(),
  memo: z.string().trim().max(1000),
});

export async function POST(request: Request, { params }: { params: Promise<{ action: string }> }) {
  try {
    if (request.headers.get('origin') !== new URL(request.url).origin) {
      return NextResponse.json({ error: '허용되지 않은 요청입니다.' }, { status: 403 });
    }
    const actor = await currentUser('ADMIN');
    const { action } = await params;
    const raw: unknown = await request.json();

    if (action === 'bulk-price-preview') {
      const data = bulkPriceInputSchema.parse(raw);
      if ((data.scope === 'category' && !data.categoryId) ||
          (data.scope === 'search' && !data.query) ||
          (data.scope === 'selected' && data.selectedProductIds.length === 0) ||
          (['margin-below', 'margin-above', 'loss'].includes(data.scope) && data.marginThreshold === undefined)) {
        return NextResponse.json({ error: '적용 범위에 필요한 검색어, 분류 또는 마진 기준을 입력해 주세요.' }, { status: 400 });
      }
      if (['margin', 'margin-increase'].includes(data.operation) && (data.amount < 0 || data.amount >= 100)) {
        return NextResponse.json({ error: '목표 마진율과 마진율 인상폭은 0% 이상 100% 미만이어야 합니다.' }, { status: 400 });
      }
      if ((data.operation === 'set' && (!Number.isInteger(data.amount) || data.amount < 1 || data.amount > 10_000_000)) ||
          (data.operation === 'percent' && (data.amount < -100 || data.amount > 500)) ||
          (data.operation === 'amount' && (data.amount < -10_000_000 || data.amount > 10_000_000))) {
        return NextResponse.json({ error: '가격 변경 값이 허용 범위를 벗어났습니다.' }, { status: 400 });
      }

      const where: Prisma.VariantWhereInput = {
        active: true,
        product: { active: true },
      };
      if (data.scope === 'category') where.product = { active: true, categoryId: data.categoryId };
      if (data.scope === 'selected') where.productId = { in: data.selectedProductIds };
      if (data.scope === 'search') {
        where.OR = [
          { sku: { contains: data.query, mode: 'insensitive' } },
          { label: { contains: data.query, mode: 'insensitive' } },
          { product: { name: { contains: data.query, mode: 'insensitive' } } },
        ];
      }
      const variants = await db.variant.findMany({
        where,
        include: {
          product: {
            select: {
              name: true, categoryId: true,
              purchaseCost: true, manufacturingCost: true, packagingCost: true, additionalCost: true,
            },
          },
        },
        orderBy: [{ product: { name: 'asc' } }, { label: 'asc' }],
        take: 5001,
      });
      if (variants.length > 5000) return NextResponse.json({ error: '한 번에 미리보기할 수 있는 옵션은 최대 5,000개입니다. 카테고리 또는 검색 조건을 좁혀 주세요.' }, { status: 400 });
      if (!variants.length) return NextResponse.json({ error: '변경 대상 상품이 없습니다.' }, { status: 400 });
      const volumeSince = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
      const recentWhere: Prisma.OrderItemWhereInput = {
        order: { is: { createdAt: { gte: volumeSince }, status: { in: ['PAID', 'SHIPPING', 'DELIVERED', 'REFUNDED'] } } },
        variantId: { in: variants.map(variant => variant.id) },
      };
      const recentCount = await db.orderItem.count({ where: recentWhere });
      if (recentCount > 100_000) return NextResponse.json({ error: '최근 주문 상품 행이 예상치 계산 한도를 초과합니다.' }, { status: 409 });
      const recentItems = await db.orderItem.findMany({ where: recentWhere, select: { variantId: true, quantity: true }, take: 100_001 });
      const volumeByVariant = new Map<string, number>();
      for (const item of recentItems) volumeByVariant.set(item.variantId, (volumeByVariant.get(item.variantId) ?? 0) + item.quantity);

      let skipped = 0;
      let marginProtected = 0;
      const items: BulkPricePayload['items'] = [];
      for (const variant of variants) {
        const costParts = [
          variant.purchaseCost ?? variant.product.purchaseCost,
          variant.manufacturingCost ?? variant.product.manufacturingCost,
          variant.packagingCost ?? variant.product.packagingCost,
          variant.additionalCost ?? variant.product.additionalCost,
        ];
        const cost = costParts.every(value => value !== null) ? costParts.reduce<number>((sum, value) => sum + (value ?? 0), 0) : null;
        const oldMargin = costMargin(variant.price, cost);
        if (data.scope === 'margin-below' && (oldMargin === null || oldMargin >= data.marginThreshold!)) continue;
        if (data.scope === 'margin-above' && (oldMargin === null || oldMargin < data.marginThreshold!)) continue;
        if (data.scope === 'loss' && (oldMargin === null || oldMargin >= 0)) continue;
        const rounding = data.rounding as PriceRounding;
        let newPrice = nextBulkPrice({ price: variant.price, cost, operation: data.operation, amount: data.amount, rounding });
        if (newPrice === null) { skipped++; continue; }
        if (data.minimumMarginPercent !== undefined) {
          if (cost === null) { skipped++; continue; }
          const protectedPrice = roundPriceUp(cost / (1 - data.minimumMarginPercent / 100), rounding);
          if (!Number.isSafeInteger(protectedPrice) || protectedPrice <= 0 || protectedPrice > 10_000_000) { skipped++; continue; }
          if (protectedPrice > newPrice) marginProtected++;
          newPrice = Math.max(newPrice, protectedPrice);
        }
        if (data.maximumIncreasePercent !== undefined && (newPrice - variant.price) / variant.price * 100 > data.maximumIncreasePercent) {
          skipped++;
          continue;
        }
        if (newPrice === variant.price) continue;
        items.push({
          variantId: variant.id,
          productName: variant.product.name,
          sku: variant.sku,
          oldPrice: variant.price,
          newPrice,
          cost,
          oldMargin,
          newMargin: costMargin(newPrice, cost),
          soldQuantity30d: volumeByVariant.get(variant.id) ?? 0,
        });
      }
      if (!items.length) return NextResponse.json({ error: '조건에 맞고 실제 가격이 변경되는 상품이 없습니다.' }, { status: 400 });
      const description = `${data.scope} · ${data.operation} ${data.amount}${['percent', 'margin', 'margin-increase'].includes(data.operation) ? '%' : '원'}${marginProtected ? ` · 최소 마진 보호 ${marginProtected}개` : ''}`;
      const payload: BulkPricePayload = {
        items,
        skipped,
        description,
        monthlyRevenueBefore: items.reduce((sum, item) => sum + item.oldPrice * item.soldQuantity30d, 0),
        monthlyRevenueAfter: items.reduce((sum, item) => sum + item.newPrice * item.soldQuantity30d, 0),
        monthlyContributionBefore: items.reduce((sum, item) => sum + (item.cost === null ? 0 : item.oldPrice - item.cost) * item.soldQuantity30d, 0),
        monthlyContributionAfter: items.reduce((sum, item) => sum + (item.cost === null ? 0 : item.newPrice - item.cost) * item.soldQuantity30d, 0),
        knownCostOptions: items.filter(item => item.cost !== null).length,
      };
      const change = await db.accountingBulkChange.create({
        data: {
          actorId: actor.id,
          kind: 'PRICE',
          scope: data.scope,
          description,
          payload: payload as Prisma.InputJsonValue,
          status: 'PREVIEW',
          expiresAt: new Date(Date.now() + 20 * 60 * 1000),
        },
        select: { id: true, expiresAt: true },
      });
      const productPrices = items.map(item => ({ oldPrice: item.oldPrice, newPrice: item.newPrice }));
      const summary = {
        id: change.id,
        expiresAt: change.expiresAt.toISOString(),
        description,
        count: items.length,
        skipped,
        averagePriceBefore: Math.round(productPrices.reduce((sum, row) => sum + row.oldPrice, 0) / items.length),
        averagePriceAfter: Math.round(productPrices.reduce((sum, row) => sum + row.newPrice, 0) / items.length),
        monthlyRevenueBefore: payload.monthlyRevenueBefore,
        monthlyRevenueAfter: payload.monthlyRevenueAfter,
        monthlyContributionBefore: payload.monthlyContributionBefore,
        monthlyContributionAfter: payload.monthlyContributionAfter,
        averageMarginBefore: items.some(item => item.oldMargin !== null) ? items.reduce((sum, item) => sum + (item.oldMargin ?? 0), 0) / items.filter(item => item.oldMargin !== null).length : null,
        averageMarginAfter: items.some(item => item.newMargin !== null) ? items.reduce((sum, item) => sum + (item.newMargin ?? 0), 0) / items.filter(item => item.newMargin !== null).length : null,
        items: items.slice(0, 300),
      };
      return activityResponse(actor.id, action, raw, { ok: true, summary });
    }

    if (action === 'bulk-price-apply') {
      const data = z.object({ changeId: z.string().min(1), confirmation: z.literal('가격 변경 적용') }).parse(raw);
      const change = await db.accountingBulkChange.findUniqueOrThrow({ where: { id: data.changeId } });
      if (change.actorId !== actor.id) return NextResponse.json({ error: '미리보기를 생성한 관리자만 적용할 수 있습니다.' }, { status: 403 });
      if (change.status !== 'PREVIEW' || change.expiresAt <= new Date()) return NextResponse.json({ error: '미리보기가 만료되었거나 이미 처리되었습니다. 다시 미리보기해 주세요.' }, { status: 409 });
      const payload = bulkPricePayloadSchema.parse(change.payload);
      await db.$transaction(async tx => {
        const changed = await tx.$executeRaw`
          UPDATE "Variant" AS variant
          SET "price" = changes."newPrice"
          FROM jsonb_to_recordset(${JSON.stringify(payload.items)}::jsonb) AS changes("variantId" TEXT, "oldPrice" INTEGER, "newPrice" INTEGER)
          WHERE variant."id" = changes."variantId" AND variant."price" = changes."oldPrice"
        `;
        if (changed !== payload.items.length) throw new AccountingConflict('일부 상품 가격이 Preview 이후 변경되었습니다. 아무 가격도 적용하지 않았습니다. 다시 Preview해 주세요.');
        await tx.accountingAuditLog.createMany({
          data: payload.items.map(item => ({
            actorId: actor.id, entityType: 'VARIANT', entityId: item.variantId, field: 'price',
            oldValue: item.oldPrice, newValue: item.newPrice,
            reason: `일괄 가격 변경 ${change.id}: ${payload.description}`,
          })),
        });
        await tx.accountingBulkChange.update({ where: { id: change.id }, data: { status: 'APPLIED', appliedAt: new Date() } });
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
      return activityResponse(actor.id, action, raw, { ok: true, message: `${payload.items.length}개 옵션의 가격을 변경했습니다. 변경 이력에서 복구할 수 있습니다.` });
    }

    if (action === 'bulk-price-revert') {
      const data = z.object({ changeId: z.string().min(1), confirmation: z.literal('가격 변경 복구') }).parse(raw);
      const change = await db.accountingBulkChange.findUniqueOrThrow({ where: { id: data.changeId } });
      if (change.status !== 'APPLIED') return NextResponse.json({ error: '적용 완료된 변경만 복구할 수 있습니다.' }, { status: 409 });
      const payload = bulkPricePayloadSchema.parse(change.payload);
      await db.$transaction(async tx => {
        const changed = await tx.$executeRaw`
          UPDATE "Variant" AS variant
          SET "price" = changes."oldPrice"
          FROM jsonb_to_recordset(${JSON.stringify(payload.items)}::jsonb) AS changes("variantId" TEXT, "oldPrice" INTEGER, "newPrice" INTEGER)
          WHERE variant."id" = changes."variantId" AND variant."price" = changes."newPrice"
        `;
        if (changed !== payload.items.length) throw new AccountingConflict('일부 상품이 적용 이후 다시 변경되어 복구를 중단했습니다. 개별 가격을 확인해 주세요.');
        await tx.accountingAuditLog.createMany({
          data: payload.items.map(item => ({
            actorId: actor.id, entityType: 'VARIANT', entityId: item.variantId, field: 'price',
            oldValue: item.newPrice, newValue: item.oldPrice,
            reason: `일괄 가격 변경 복구 ${change.id}`,
          })),
        });
        await tx.accountingBulkChange.update({ where: { id: change.id }, data: { status: 'REVERTED', revertedAt: new Date() } });
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
      return activityResponse(actor.id, action, raw, { ok: true, message: `${payload.items.length}개 옵션 가격을 변경 전 상태로 복구했습니다.` });
    }

    if (action === 'shipping-preview') {
      const data = z.object({
        field: z.enum(['baseFee', 'freeThreshold', 'jejuSurcharge', 'remoteSurcharge', 'returnFee', 'exchangeFee']),
        operation: z.enum(['percent', 'amount', 'set']),
        amount: z.number().finite(),
      }).parse(raw);
      const policy = await db.accountingShippingPolicy.findUniqueOrThrow({ where: { id: 'default' } });
      if ((data.operation === 'set' && !Number.isInteger(data.amount)) ||
          (data.operation === 'percent' && (data.amount < -100 || data.amount > 500)) ||
          (data.operation === 'amount' && (data.amount < -1_000_000 || data.amount > 1_000_000))) {
        return NextResponse.json({ error: '변경 값이 허용 범위를 벗어났습니다.' }, { status: 400 });
      }
      const oldValue = policy[data.field];
      const newValue = data.operation === 'set' ? data.amount
        : data.operation === 'percent' ? Math.round(oldValue * (1 + data.amount / 100))
          : oldValue + data.amount;
      if (!Number.isSafeInteger(newValue) || newValue < 0 || newValue > (data.field === 'freeThreshold' ? 100_000_000 : 1_000_000) ||
          (data.field === 'freeThreshold' && newValue < 1)) {
        return NextResponse.json({ error: '계산된 배송 정책 값이 허용 범위를 벗어났습니다.' }, { status: 400 });
      }
      const from = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
      const orders = await db.order.findMany({
        where: { createdAt: { gte: from }, status: { in: ['PAID', 'SHIPPING', 'DELIVERED', 'REFUNDED'] } },
        include: { items: { select: { price: true, quantity: true } } },
        take: 100_001,
      });
      if (orders.length > 100_000) return NextResponse.json({ error: '최근 주문이 미리보기 상한을 초과합니다. 주문 기간을 먼저 집계해야 합니다.' }, { status: 409 });
      const policyAfter = { ...policy, [data.field]: newValue };
      const fee = (subtotal: number, selection: typeof policyAfter) => subtotal >= selection.freeThreshold ? 0 : selection.baseFee;
      const shippingIncomeBefore = orders.reduce((sum, order) => sum + fee(order.items.reduce((subtotal, item) => subtotal + item.price * item.quantity, 0), policy), 0);
      const shippingIncomeAfter = orders.reduce((sum, order) => sum + fee(order.items.reduce((subtotal, item) => subtotal + item.price * item.quantity, 0), policyAfter), 0);
      const payload = shippingChangePayloadSchema.parse({
        before: {
          baseFee: policy.baseFee, freeThreshold: policy.freeThreshold, jejuSurcharge: policy.jejuSurcharge,
          remoteSurcharge: policy.remoteSurcharge, returnFee: policy.returnFee, exchangeFee: policy.exchangeFee,
        },
        after: {
          baseFee: policyAfter.baseFee, freeThreshold: policyAfter.freeThreshold, jejuSurcharge: policyAfter.jejuSurcharge,
          remoteSurcharge: policyAfter.remoteSurcharge, returnFee: policyAfter.returnFee, exchangeFee: policyAfter.exchangeFee,
        },
        last30DayOrders: orders.length,
        shippingIncomeBefore,
        shippingIncomeAfter,
        description: `${data.field} ${oldValue.toLocaleString('ko-KR')} → ${newValue.toLocaleString('ko-KR')}`,
      });
      const change = await db.accountingBulkChange.create({
        data: {
          actorId: actor.id, kind: 'SHIPPING', scope: 'global', description: payload.description,
          payload: payload as Prisma.InputJsonValue, status: 'PREVIEW', expiresAt: new Date(Date.now() + 20 * 60 * 1000),
        },
        select: { id: true, expiresAt: true },
      });
      return activityResponse(actor.id, action, raw, { ok: true, summary: { id: change.id, expiresAt: change.expiresAt, ...payload } });
    }

    if (action === 'shipping-apply' || action === 'shipping-revert') {
      const data = z.object({
        changeId: z.string().min(1),
        confirmation: z.literal(action === 'shipping-apply' ? '배송 정책 적용' : '배송 정책 복구'),
      }).parse(raw);
      const change = await db.accountingBulkChange.findUniqueOrThrow({ where: { id: data.changeId } });
      if (change.kind !== 'SHIPPING') return NextResponse.json({ error: '배송 정책 변경 이력이 아닙니다.' }, { status: 400 });
      const isRevert = action === 'shipping-revert';
      if ((!isRevert && (change.status !== 'PREVIEW' || change.expiresAt <= new Date())) ||
          (isRevert && change.status !== 'APPLIED')) {
        return NextResponse.json({ error: '요청이 이미 처리되었거나 미리보기가 만료되었습니다.' }, { status: 409 });
      }
      if (!isRevert && change.actorId !== actor.id) return NextResponse.json({ error: '미리보기를 생성한 관리자만 적용할 수 있습니다.' }, { status: 403 });
      const payload = shippingChangePayloadSchema.parse(change.payload);
      const source = isRevert ? payload.after : payload.before;
      const target = isRevert ? payload.before : payload.after;
      await db.$transaction(async tx => {
        const result = await tx.accountingShippingPolicy.updateMany({ where: { id: 'default', ...source }, data: target });
        if (result.count !== 1) throw new AccountingConflict('배송 정책이 미리보기 이후 변경되었습니다. 다시 미리보기를 생성해 주세요.');
        for (const field of Object.keys(target) as (keyof typeof target)[]) {
          if (source[field] === target[field]) continue;
          await tx.accountingAuditLog.create({
            data: { actorId: actor.id, entityType: 'SHIPPING_POLICY', entityId: 'default', field, oldValue: source[field], newValue: target[field], reason: `${isRevert ? '배송 정책 복구' : '배송 정책 일괄 변경'} ${change.id}` },
          });
        }
        await tx.accountingBulkChange.update({
          where: { id: change.id },
          data: { status: isRevert ? 'REVERTED' : 'APPLIED', ...(isRevert ? { revertedAt: new Date() } : { appliedAt: new Date() }) },
        });
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
      return activityResponse(actor.id, action, raw, { ok: true, message: isRevert ? '배송 정책을 변경 전 값으로 복구했습니다.' : '배송 정책을 적용했습니다.' });
    }

    if (action === 'expense') {
      const data = expenseSchema.parse(raw);
      await db.$transaction(async tx => {
        const occurredAt = new Date(`${data.occurredAt}T12:00:00.000Z`);
        await ensureAccountingMonthOpen(tx, occurredAt);
        await tx.accountingExpense.create({ data: { ...data, occurredAt, createdById: actor.id } });
      });
      return activityResponse(actor.id, action, raw, { ok: true, message: '비용을 등록했습니다.' });
    }

    if (action === 'expense-amount') {
      const data = z.object({
        id: z.string().min(1),
        amount: z.number().int().positive().max(2_000_000_000),
        reason: z.string().trim().min(3).max(500),
      }).parse(raw);
      const expense = await db.accountingExpense.findUniqueOrThrow({ where: { id: data.id } });
      await db.$transaction(async tx => {
        await ensureAccountingMonthOpen(tx, expense.occurredAt);
        if (expense.amount !== data.amount) {
          await tx.accountingAuditLog.create({
            data: { actorId: actor.id, entityType: 'EXPENSE', entityId: expense.id, field: 'amount', oldValue: expense.amount, newValue: data.amount, reason: data.reason },
          });
        }
        await tx.accountingExpense.update({ where: { id: expense.id }, data: { amount: data.amount } });
      });
      return activityResponse(actor.id, action, raw, { ok: true, message: '비용 금액을 수정하고 변경 이력을 저장했습니다.' });
    }

    if (action === 'product-cost') {
      const data = costSchema.parse(raw);
      const product = await db.product.findUniqueOrThrow({ where: { id: data.id }, select: { purchaseCost: true, manufacturingCost: true, packagingCost: true, additionalCost: true, costEffectiveAt: true } });
      await db.$transaction(async tx => {
        for (const field of ['purchaseCost', 'manufacturingCost', 'packagingCost', 'additionalCost'] as const) {
          const before = product[field];
          const after = data[field];
          if (before === after) continue;
          await tx.accountingAuditLog.create({
            data: { actorId: actor.id, entityType: 'PRODUCT', entityId: data.id, field, oldValue: before, newValue: after, reason: data.reason },
          });
        }
        const oldEffective = product.costEffectiveAt?.toISOString() ?? null;
        const newEffective = new Date(`${data.costEffectiveAt}T00:00:00.000Z`).toISOString();
        if (oldEffective !== newEffective) {
          await tx.accountingAuditLog.create({
            data: { actorId: actor.id, entityType: 'PRODUCT', entityId: data.id, field: 'costEffectiveAt', oldText: oldEffective, newText: newEffective, reason: data.reason },
          });
        }
        await tx.product.update({
          where: { id: data.id },
          data: {
            purchaseCost: data.purchaseCost,
            manufacturingCost: data.manufacturingCost,
            packagingCost: data.packagingCost,
            additionalCost: data.additionalCost,
            costEffectiveAt: new Date(`${data.costEffectiveAt}T00:00:00.000Z`),
          },
        });
      });
      return activityResponse(actor.id, action, raw, { ok: true, message: '상품 기본 원가를 저장했습니다. 기존 주문 원가 snapshot은 변경되지 않습니다.' });
    }

    if (action === 'variant-cost') {
      const data = variantCostSchema.parse(raw);
      const variant = await db.variant.findUniqueOrThrow({ where: { id: data.id }, select: { purchaseCost: true, manufacturingCost: true, packagingCost: true, additionalCost: true, costEffectiveAt: true } });
      await db.$transaction(async tx => {
        for (const field of ['purchaseCost', 'manufacturingCost', 'packagingCost', 'additionalCost'] as const) {
          const before = variant[field];
          const after = data[field];
          if (before === after) continue;
          await tx.accountingAuditLog.create({
            data: { actorId: actor.id, entityType: 'VARIANT', entityId: data.id, field, oldValue: before, newValue: after, reason: data.reason },
          });
        }
        const oldEffective = variant.costEffectiveAt?.toISOString() ?? null;
        const newEffective = new Date(`${data.costEffectiveAt}T00:00:00.000Z`).toISOString();
        if (oldEffective !== newEffective) {
          await tx.accountingAuditLog.create({
            data: { actorId: actor.id, entityType: 'VARIANT', entityId: data.id, field: 'costEffectiveAt', oldText: oldEffective, newText: newEffective, reason: data.reason },
          });
        }
        await tx.variant.update({
          where: { id: data.id },
          data: {
            purchaseCost: data.purchaseCost,
            manufacturingCost: data.manufacturingCost,
            packagingCost: data.packagingCost,
            additionalCost: data.additionalCost,
            costEffectiveAt: new Date(`${data.costEffectiveAt}T00:00:00.000Z`),
          },
        });
      });
      return activityResponse(actor.id, action, raw, { ok: true, message: '옵션 원가를 저장했습니다. 기존 주문 원가 snapshot은 변경되지 않습니다.' });
    }

    if (action === 'order-cost') {
      const data = accountingCosts.parse(raw);
      const { orderId, reason, ...values } = data;
      const order = await db.order.findUniqueOrThrow({ where: { id: orderId }, select: { createdAt: true } });
      const before = await db.orderAccounting.findUnique({ where: { orderId } });
      await db.$transaction(async tx => {
        await ensureAccountingMonthOpen(tx, order.createdAt);
        for (const field of Object.keys(values) as (keyof typeof values)[]) {
          const oldValue = before?.[field] ?? null;
          const newValue = values[field];
          if (oldValue === newValue) continue;
          await tx.accountingAuditLog.create({
            data: { actorId: actor.id, entityType: 'ORDER', entityId: orderId, field, oldValue, newValue, reason },
          });
        }
        await tx.orderAccounting.upsert({ where: { orderId }, create: { orderId, ...values }, update: values });
      });
      return activityResponse(actor.id, action, raw, { ok: true, message: '주문 비용과 환불 정보를 보정하고 변경 이력을 저장했습니다.' });
    }

    if (action === 'order-item-cost') {
      const data = orderItemCostSchema.parse(raw);
      const { itemId, reason, ...values } = data;
      const item = await db.orderItem.findUniqueOrThrow({ where: { id: itemId }, include: { order: { select: { id: true, createdAt: true } } } });
      await db.$transaction(async tx => {
        await ensureAccountingMonthOpen(tx, item.order.createdAt);
        for (const field of ['purchaseCostSnapshot', 'manufacturingCostSnapshot', 'packagingCostSnapshot', 'additionalCostSnapshot'] as const) {
          const oldValue = item[field];
          const newValue = values[field];
          if (oldValue === newValue) continue;
          await tx.accountingAuditLog.create({
            data: { actorId: actor.id, entityType: 'ORDER_ITEM', entityId: itemId, field, oldValue, newValue, reason },
          });
        }
        const oldEffective = item.costEffectiveAtSnapshot?.toISOString() ?? null;
        const newEffective = new Date(`${data.costEffectiveAtSnapshot}T00:00:00.000Z`).toISOString();
        if (oldEffective !== newEffective) {
          await tx.accountingAuditLog.create({
            data: { actorId: actor.id, entityType: 'ORDER_ITEM', entityId: itemId, field: 'costEffectiveAtSnapshot', oldText: oldEffective, newText: newEffective, reason },
          });
        }
        await tx.orderItem.update({ where: { id: itemId }, data: values });
        const orderItems = await tx.orderItem.findMany({ where: { orderId: item.orderId } });
        const complete = orderItems.every(orderItem => [
          orderItem.purchaseCostSnapshot,
          orderItem.manufacturingCostSnapshot,
          orderItem.packagingCostSnapshot,
          orderItem.additionalCostSnapshot,
        ].every(value => value !== null));
        await tx.order.update({ where: { id: item.orderId }, data: { costSnapshotComplete: complete } });
      });
      return activityResponse(actor.id, action, raw, { ok: true, message: '주문 상품 원가를 보정하고 변경 이력을 저장했습니다.' });
    }

    if (action === 'fee-rule') {
      const data = z.object({
        method: z.string().trim().min(1).max(80),
        ratePercent: z.number().min(0).max(30),
        fixedFee: z.number().int().min(0).max(1_000_000),
        reason: z.string().trim().min(3).max(500),
      }).parse(raw);
      const rateBasisPoints = Math.round(data.ratePercent * 100);
      await db.$transaction(async tx => {
        const existing = await tx.paymentFeeRule.findUnique({ where: { method: data.method } });
        const rule = await tx.paymentFeeRule.upsert({
          where: { method: data.method },
          create: { method: data.method, rateBasisPoints, fixedFee: data.fixedFee },
          update: { rateBasisPoints, fixedFee: data.fixedFee },
        });
        for (const [field, oldValue, newValue] of [
          ['rateBasisPoints', existing?.rateBasisPoints ?? null, rateBasisPoints],
          ['fixedFee', existing?.fixedFee ?? null, data.fixedFee],
        ] as const) {
          if (oldValue === newValue) continue;
          await tx.accountingAuditLog.create({
            data: { actorId: actor.id, entityType: 'FEE_RULE', entityId: rule.id, field, oldValue, newValue, reason: data.reason },
          });
        }
      });
      return activityResponse(actor.id, action, raw, { ok: true, message: '결제수수료 예상 규칙을 저장했습니다. 기존 결제에는 소급 적용되지 않습니다.' });
    }

    if (action === 'settlement') {
      const data = z.object({
        paymentId: z.string().min(1),
        actualFee: z.number().int().min(0).max(2_000_000_000),
        actualSettlementAmount: z.number().int().min(0).max(2_000_000_000),
        settledAt: z.string().date(),
        reason: z.string().trim().min(3).max(500),
      }).parse(raw);
      const payment = await db.payment.findUniqueOrThrow({ where: { id: data.paymentId } });
      const expected = payment.amount - data.actualFee;
      const status = Math.abs(expected - data.actualSettlementAmount) > 1 ? 'MISMATCH' : 'SETTLED';
      await db.$transaction(async tx => {
        await ensureAccountingMonthOpen(tx, payment.approvedAt);
        for (const [field, previous, next] of [
          ['actualFee', payment.actualFee, data.actualFee],
          ['actualSettlementAmount', payment.actualSettlementAmount, data.actualSettlementAmount],
        ] as const) {
          if (previous === next) continue;
          await tx.accountingAuditLog.create({
            data: { actorId: actor.id, entityType: 'PAYMENT', entityId: payment.id, field, oldValue: previous, newValue: next, reason: data.reason },
          });
        }
        const oldSettledAt = payment.settledAt?.toISOString() ?? null;
        const newSettledAt = new Date(`${data.settledAt}T12:00:00.000Z`).toISOString();
        if (oldSettledAt !== newSettledAt) {
          await tx.accountingAuditLog.create({
            data: { actorId: actor.id, entityType: 'PAYMENT', entityId: payment.id, field: 'settledAt', oldText: oldSettledAt, newText: newSettledAt, reason: data.reason },
          });
        }
        await tx.payment.update({
          where: { id: payment.id },
          data: {
            actualFee: data.actualFee,
            actualSettlementAmount: data.actualSettlementAmount,
            settledAt: new Date(`${data.settledAt}T12:00:00.000Z`),
            settlementStatus: status,
          },
        });
      });
      return activityResponse(actor.id, action, raw, { ok: true, message: status === 'MISMATCH' ? '정산액 차이가 있습니다. 입력값을 확인해 주세요.' : '실제 정산 정보를 저장했습니다.' });
    }

    if (action === 'month-close') {
      const { month } = z.object({ month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/) }).parse(raw);
      const [year, monthNumber] = month.split('-').map(Number);
      const from = new Date(Date.UTC(year, monthNumber - 1, 1));
      const to = new Date(Date.UTC(year, monthNumber, 1));
      if (from > new Date()) return NextResponse.json({ error: '미래 월은 마감할 수 없습니다.' }, { status: 400 });
      const snapshot = await db.$transaction(async tx => {
        const existing = await tx.accountingPeriodClose.findUnique({ where: { month } });
        if (existing?.status === 'CLOSED') throw new AccountingConflict('이미 마감된 월입니다.');
        const orders = await tx.order.findMany({
          where: { createdAt: { gte: from, lt: to }, status: { in: ['PAID', 'SHIPPING', 'DELIVERED', 'REFUNDED'] } },
          include: { items: true, payment: true, accounting: true },
          take: 10_001,
        });
        if (orders.length > 10_000) throw new AccountingConflict('대상 주문이 10,000건을 초과합니다. 분할 마감이 필요합니다.');
        const expenses = await tx.accountingExpense.findMany({ where: { occurredAt: { gte: from, lt: to } }, take: 10_001 });
        if (expenses.length > 10_000) throw new AccountingConflict('대상 비용이 10,000건을 초과합니다. 정산 자료를 확인해 주세요.');
        const incomplete = orders.filter(order =>
          !order.costSnapshotComplete ||
          order.items.some(item => [item.purchaseCostSnapshot, item.manufacturingCostSnapshot, item.packagingCostSnapshot, item.additionalCostSnapshot].some(value => value === null)) ||
          order.accounting?.actualShippingCost === null || order.accounting?.actualShippingCost === undefined ||
          order.payment?.actualFee === null || order.payment?.actualFee === undefined ||
          order.payment?.actualSettlementAmount === null || order.payment?.actualSettlementAmount === undefined ||
          order.payment?.settlementStatus !== 'SETTLED');
        if (incomplete.length) throw new AccountingConflict(`${incomplete.length}건의 원가·실제 배송비·PG 정산 정보가 미확정입니다. 모든 대상 자료를 입력한 후 마감해 주세요.`);
        const totals = orders.reduce((sum, order) => {
          const productCost = order.items.reduce((itemSum, item) => itemSum + (
            (item.purchaseCostSnapshot ?? 0) + (item.manufacturingCostSnapshot ?? 0) +
            (item.packagingCostSnapshot ?? 0) + (item.additionalCostSnapshot ?? 0)
          ) * item.quantity, 0);
          const refund = order.accounting?.refundedAmount ?? 0;
          const discount = order.discountAmount + order.couponAmount + order.pointUsed;
          sum.grossSales += order.items.reduce((itemSum, item) => itemSum + item.price * item.quantity, 0);
          sum.shippingIncome += order.shippingFee;
          sum.discounts += discount;
          sum.refunds += refund;
          sum.netSales += order.items.reduce((itemSum, item) => itemSum + item.price * item.quantity, 0) + order.shippingFee - discount - refund;
          sum.productCost += productCost - (order.accounting?.refundCostReturned ?? 0);
          sum.shippingCost += (order.accounting?.actualShippingCost ?? 0) + (order.accounting?.jejuShippingCost ?? 0) + (order.accounting?.remoteShippingCost ?? 0) + (order.accounting?.returnShippingCost ?? 0) + (order.accounting?.exchangeShippingCost ?? 0);
          sum.pgFee += order.payment?.actualFee ?? 0;
          sum.otherCosts += (order.accounting?.platformFee ?? 0) + (order.accounting?.otherVariableCost ?? 0);
          return sum;
        }, { grossSales: 0, shippingIncome: 0, discounts: 0, refunds: 0, netSales: 0, productCost: 0, shippingCost: 0, pgFee: 0, otherCosts: 0 });
        const expensesTotal = expenses.reduce((sum, expense) => sum + expense.amount, 0);
        const closedSnapshot = { month, orderCount: orders.length, ...totals, expenses: expensesTotal, totalCosts: totals.productCost + totals.shippingCost + totals.pgFee + totals.otherCosts + expensesTotal, profit: totals.netSales - totals.productCost - totals.shippingCost - totals.pgFee - totals.otherCosts - expensesTotal };
        await tx.accountingAuditLog.create({
          data: {
            actorId: actor.id,
            entityType: 'PERIOD',
            entityId: month,
            field: 'status',
            oldText: existing?.status ?? 'EXPECTED',
            newText: 'CLOSED',
            reason: `월 마감 · 주문 ${orders.length}건 · 최종 수익 ${closedSnapshot.profit}원`,
          },
        });
        await tx.accountingPeriodClose.upsert({
          where: { month },
          create: { month, status: 'CLOSED', snapshot: closedSnapshot, closedById: actor.id, closedAt: new Date() },
          update: { status: 'CLOSED', snapshot: closedSnapshot, closedById: actor.id, closedAt: new Date() },
        });
        return closedSnapshot;
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable, timeout: 60_000, maxWait: 10_000 });
      return activityResponse(actor.id, action, raw, { ok: true, message: `${month} 회계를 마감했습니다.`, snapshot });
    }

    if (action === 'month-reopen') {
      const { month, reason } = z.object({
        month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
        confirmation: z.literal('월 마감 취소'),
        reason: z.string().trim().min(3).max(500),
      }).parse(raw);
      await db.$transaction(async tx => {
        const close = await tx.accountingPeriodClose.findUniqueOrThrow({ where: { month } });
        if (close.status !== 'CLOSED') throw new AccountingConflict('마감된 월이 아닙니다.');
        await tx.accountingAuditLog.create({
          data: { actorId: actor.id, entityType: 'PERIOD', entityId: month, field: 'status', oldText: 'CLOSED', newText: 'IN_PROGRESS', reason },
        });
        await tx.accountingPeriodClose.update({
          where: { month },
          data: { status: 'IN_PROGRESS', snapshot: Prisma.JsonNull, closedById: null, closedAt: null },
        });
      });
      return activityResponse(actor.id, action, raw, { ok: true, message: `${month} 마감을 취소했습니다. 변경 사유를 감사 이력에 저장했습니다.` });
    }

    return NextResponse.json({ error: '지원하지 않는 회계 요청입니다.' }, { status: 404 });
  } catch (error) {
    const knownAuthError = error instanceof Error && ['로그인이 필요합니다.', '접근 권한이 없습니다.'].includes(error.message);
    const knownConflict = error instanceof AccountingConflict;
    const message = error instanceof AdminActivityLogError
      ? error.message
      : error instanceof z.ZodError
      ? '입력 내용을 확인해 주세요.'
      : knownAuthError || knownConflict
        ? error.message
        : '회계 정보를 저장하지 못했습니다.';
    const status = error instanceof AdminActivityLogError ? 500 : error instanceof z.ZodError ? 400 : knownConflict ? 409 : error instanceof Error && error.message === '로그인이 필요합니다.' ? 401 : error instanceof Error && error.message === '접근 권한이 없습니다.' ? 403 : 500;
    if (!(error instanceof z.ZodError) && !knownAuthError && !knownConflict) console.error('Accounting mutation failed', error);
    return NextResponse.json({ error: message }, { status });
  }
}
