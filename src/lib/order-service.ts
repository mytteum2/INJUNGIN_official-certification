import 'server-only';
import { serial, shippingFee } from './commerce';
export type OrderInput = {
    recipient: string;
    phone: string;
    postalCode: string;
    address: string;
    deliveryRequest?: string;
    requestKey: string;
};
export async function createOrder(userId: string, data: OrderInput) {
    return serial(async (tx) => {
        const existing = await tx.order.findUnique({ where: { requestKey: data.requestKey } });
        if (existing) {
            if (existing.userId !== userId)
                throw new Error('잘못된 주문입니다.');
            return existing;
        }
        const cart = await tx.cartItem.findMany({ where: { userId: userId }, include: { variant: { include: { product: { include: { category: true } } } } } });
        if (!cart.length)
            throw new Error('장바구니가 비어 있습니다.');
        let subtotal = 0;
        for (const item of cart) {
            const v = item.variant;
            if (!v.active || !v.product.active)
                throw new Error('판매 종료 상품이 있습니다.');
            const result = await tx.inventory.updateMany({ where: { variantId: v.id, stock: { gte: item.quantity } }, data: { stock: { decrement: item.quantity } } });
            if (result.count !== 1)
                throw new Error('재고가 부족합니다.');
            subtotal += v.price * item.quantity;
        }
        const shippingPolicy = await tx.accountingShippingPolicy.findUniqueOrThrow({ where: { id: 'default' } });
        const fee = shippingFee(subtotal, shippingPolicy);
        const items = cart.map(i => {
            const variant = i.variant;
            const product = variant.product;
            const costs = {
                purchaseCostSnapshot: variant.purchaseCost ?? product.purchaseCost ?? null,
                manufacturingCostSnapshot: variant.manufacturingCost ?? product.manufacturingCost ?? null,
                packagingCostSnapshot: variant.packagingCost ?? product.packagingCost ?? null,
                additionalCostSnapshot: variant.additionalCost ?? product.additionalCost ?? null,
            };
            return {
                variantId: i.variantId,
                name: product.name,
                sku: variant.sku,
                label: variant.label,
                price: variant.price,
                quantity: i.quantity,
                ...costs,
                costEffectiveAtSnapshot: variant.costEffectiveAt ?? product.costEffectiveAt ?? null,
                categoryNameSnapshot: product.category?.name ?? null,
            };
        });
        const costSnapshotComplete = items.every(item => [
            item.purchaseCostSnapshot,
            item.manufacturingCostSnapshot,
            item.packagingCostSnapshot,
            item.additionalCostSnapshot,
        ].every(value => value !== null));
        // Prisma Int/PostgreSQL INTEGER의 저장 범위를 주문 생성 전에 확인한다.
        if (!Number.isSafeInteger(subtotal + fee) || subtotal + fee > 2147483647)
            throw new Error('주문 가능 금액을 초과했습니다. 상품을 나누어 주문하거나 대량구매 문의를 이용해 주세요.');
        const order = await tx.order.create({ data: { userId: userId, requestKey: data.requestKey, recipient: data.recipient, phone: data.phone, postalCode: data.postalCode, address: data.address, deliveryRequest: data.deliveryRequest ?? '', amount: subtotal + fee, shippingFee: fee, freeShippingThresholdSnapshot: shippingPolicy.freeThreshold, costSnapshotComplete, expiresAt: new Date(Date.now() + 30 * 60 * 1000), items: { create: items }, accounting: { create: {} } } });
        await tx.cartItem.deleteMany({ where: { userId: userId } });
        return order;
    });
}
