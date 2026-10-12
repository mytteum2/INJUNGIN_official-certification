import 'server-only';
import { Prisma } from '@prisma/client';
import { db } from './db';
export type ShippingPolicy = {
    baseFee: number;
    freeThreshold: number;
    jejuSurcharge: number;
    remoteSurcharge: number;
    returnFee: number;
    exchangeFee: number;
};
export const defaultShippingPolicy: ShippingPolicy = {
    baseFee: 3500,
    freeThreshold: 50000,
    jejuSurcharge: 0,
    remoteSurcharge: 0,
    returnFee: 0,
    exchangeFee: 0,
};
export const shippingFee = (subtotal: number, policy: Pick<ShippingPolicy, 'baseFee' | 'freeThreshold'> = defaultShippingPolicy) =>
    subtotal >= policy.freeThreshold ? 0 : policy.baseFee;
export async function serial<T>(work: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
    for (let attempt = 0; attempt < 3; attempt++) {
        try {
            return await db.$transaction(work, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
        }
        catch (e) {
            if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2034' && attempt < 2)
                continue;
            throw e;
        }
    }
    throw new Error('다시 시도해 주세요.');
}
export async function cancelOrder(id: string, userId?: string) {
    return serial(async (tx) => {
        const order = await tx.order.findUniqueOrThrow({ where: { id }, include: { items: true } });
        if (userId && order.userId !== userId)
            throw new Error('접근 권한이 없습니다.');
        if (order.status === 'CANCELLED')
            return;
        if (order.status !== 'PENDING')
            throw new Error('승인 중이거나 결제된 주문은 취소할 수 없습니다.');
        const changed = await tx.order.updateMany({ where: { id, status: 'PENDING' }, data: { status: 'CANCELLED' } });
        if (changed.count !== 1)
            throw new Error('주문 상태가 변경되었습니다.');
        for (const item of order.items)
            await tx.inventory.update({ where: { variantId: item.variantId }, data: { stock: { increment: item.quantity } } });
    });
}
