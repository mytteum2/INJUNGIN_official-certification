import 'server-only';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { db } from './db';

export const productChangeKindSchema = z.enum(['CATEGORY', 'PRODUCT', 'VARIANT', 'DELETE_PRODUCT']);
export const categoryChangeSchema = z.object({
  slug: z.string().regex(/^[a-z0-9-]+$/).max(80),
  name: z.string().trim().min(1).max(60),
});
export const productChangeSchema = z.object({
  id: z.string().optional(),
  slug: z.string().regex(/^[a-z0-9-]+$/).max(100),
  name: z.string().trim().min(1).max(100),
  description: z.string().min(5).max(20000),
  image: z.string().max(2048).refine(value => /^https:\/\//.test(value) || /^\/images\/[a-z0-9-]+\.svg$/.test(value), 'HTTPS 이미지 주소 또는 로컬 상품 일러스트 경로를 입력해 주세요.'),
  categoryId: z.string().min(1),
  active: z.boolean(),
});
export const variantChangeSchema = z.object({
  id: z.string().optional(),
  productId: z.string(),
  sku: z.string().min(1).max(80),
  label: z.string().min(1).max(100),
  price: z.number().int().min(1).max(10000000),
  stock: z.number().int().min(0).max(1000000).default(0),
  active: z.boolean(),
});
export const deleteProductSchema = z.object({ id: z.string() });

function validatePayload(kind: z.infer<typeof productChangeKindSchema>, payload: unknown) {
  switch (kind) {
    case 'CATEGORY': return categoryChangeSchema.parse(payload);
    case 'PRODUCT': return productChangeSchema.parse(payload);
    case 'VARIANT': return variantChangeSchema.parse(payload);
    case 'DELETE_PRODUCT': return deleteProductSchema.parse(payload);
  }
}

async function applyProductChange(
  tx: Prisma.TransactionClient,
  kind: z.infer<typeof productChangeKindSchema>,
  payload: unknown,
) {
  switch (kind) {
    case 'CATEGORY': {
      const data = categoryChangeSchema.parse(payload);
      await tx.category.upsert({ where: { slug: data.slug }, create: data, update: { name: data.name } });
      return;
    }
    case 'PRODUCT': {
      const data = productChangeSchema.parse(payload);
      const { id, ...values } = data;
      if (id) await tx.product.update({ where: { id }, data: values });
      else await tx.product.create({ data: values });
      return;
    }
    case 'VARIANT': {
      const data = variantChangeSchema.parse(payload);
      const { id, stock, ...values } = data;
      if (id) {
        const existing = await tx.variant.findUniqueOrThrow({ where: { id } });
        if (existing.productId !== values.productId) {
          throw new Error('기존 옵션은 다른 상품으로 이동할 수 없습니다. 새 옵션을 등록해 주세요.');
        }
        const { productId: _productId, ...changes } = values;
        void _productId;
        await tx.variant.update({ where: { id }, data: changes });
      } else {
        const variant = await tx.variant.create({ data: values });
        await tx.inventory.create({ data: { variantId: variant.id, stock } });
      }
      return;
    }
    case 'DELETE_PRODUCT': {
      const { id } = deleteProductSchema.parse(payload);
      const used = await tx.orderItem.count({ where: { variant: { productId: id } } });
      if (used) throw new Error('주문 이력이 있는 상품은 삭제할 수 없습니다. 판매를 비활성화해 주세요.');
      await tx.cartItem.deleteMany({ where: { variant: { productId: id } } });
      await tx.review.deleteMany({ where: { productId: id } });
      await tx.question.deleteMany({ where: { productId: id } });
      await tx.variant.deleteMany({ where: { productId: id } });
      await tx.product.delete({ where: { id } });
      return;
    }
  }
}

export async function requestOrApplyProductChange(
  role: 'STAFF' | 'ADMIN',
  userId: string,
  kind: z.infer<typeof productChangeKindSchema>,
  rawPayload: unknown,
) {
  const payload = validatePayload(kind, rawPayload);
  if (role === 'STAFF') {
    const request = await db.adminProductChange.create({
      data: { kind, payload: payload as Prisma.InputJsonValue, requestedById: userId },
      select: { id: true },
    });
    return { approved: false as const, requestId: request.id };
  }
  await db.$transaction(tx => applyProductChange(tx, kind, payload));
  return { approved: true as const };
}

export async function reviewProductChange(requestId: string, approved: boolean, reviewerId: string) {
  await db.$transaction(async tx => {
    const request = await tx.adminProductChange.findUniqueOrThrow({ where: { id: requestId } });
    if (request.status !== 'PENDING') throw new Error('이미 처리된 상품 변경 요청입니다.');
    if (approved) await applyProductChange(tx, request.kind, request.payload);
    const updated = await tx.adminProductChange.updateMany({
      where: { id: request.id, status: 'PENDING' },
      data: {
        status: approved ? 'APPROVED' : 'REJECTED',
        reviewedById: reviewerId,
        reviewedAt: new Date(),
      },
    });
    if (updated.count !== 1) throw new Error('이미 처리된 상품 변경 요청입니다.');
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
}
