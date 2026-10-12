import 'server-only';
import { z } from 'zod';
import { db } from './db';
import { serial } from './commerce';
export const paymentInput = z.object({ orderId: z.string().min(1), paymentKey: z.string().min(1).max(200), amount: z.number().int().positive() });
const resultSchema = z.object({ paymentKey: z.string(), orderId: z.string(), totalAmount: z.number().int(), status: z.string(), method: z.string().nullable(), approvedAt: z.string().datetime({ offset: true }).nullable() });
type GatewayResult = z.infer<typeof resultSchema>;
// 다른 PG는 이 인터페이스를 구현하고 서버에서 선택한다.
export interface PaymentGateway {
    confirm(data: z.infer<typeof paymentInput>): Promise<GatewayResult>;
    lookup(orderId: string): Promise<GatewayResult>;
}
async function tossRequest(path: string, init: RequestInit = {}) {
    if (!process.env.TOSS_SECRET_KEY)
        throw new Error('결제 서비스 설정이 필요합니다.');
    const response = await fetch('https://api.tosspayments.com/v1/payments/' + path, { ...init, headers: { Authorization: 'Basic ' + Buffer.from(process.env.TOSS_SECRET_KEY + ':').toString('base64'), 'Content-Type': 'application/json', ...init.headers }, signal: AbortSignal.timeout(15000), cache: 'no-store' });
    if (!response.ok)
        throw new Error('PG 결제 상태를 확인하지 못했습니다.');
    return resultSchema.parse(await response.json());
}
const tossGateway: PaymentGateway = { confirm: data => tossRequest('confirm', { method: 'POST', headers: { 'Idempotency-Key': data.orderId }, body: JSON.stringify(data) }), lookup: orderId => tossRequest('orders/' + encodeURIComponent(orderId)) };
const gateway: PaymentGateway = tossGateway;
async function saveApproved(orderId: string, result: GatewayResult) {
    if (result.status !== 'DONE' || !result.method || !result.approvedAt)
        throw new Error('결제 완료 결과가 아닙니다.');
    const approvedAt = result.approvedAt;
    const method = result.method;
    return serial(async (tx) => {
        const order = await tx.order.findUniqueOrThrow({ where: { id: orderId }, include: { payment: true } });
        if (result.orderId !== order.id || result.totalAmount !== order.amount || result.paymentKey !== order.confirmationKey)
            throw new Error('결제 승인 정보 불일치');
        if (order.payment) {
            if (order.payment.paymentKey !== result.paymentKey)
                throw new Error('결제 충돌');
            return;
        }
        if (order.status !== 'CONFIRMING')
            throw new Error('주문 상태 충돌');
        const feeRule = await tx.paymentFeeRule.findUnique({ where: { method } })
            ?? await tx.paymentFeeRule.findUnique({ where: { method: 'DEFAULT' } });
        const estimatedFee = feeRule
            ? Math.round(result.totalAmount * feeRule.rateBasisPoints / 10_000) + feeRule.fixedFee
            : null;
        await tx.payment.create({ data: {
            orderId: order.id,
            paymentKey: result.paymentKey,
            amount: result.totalAmount,
            method,
            approvedAt: new Date(approvedAt),
            estimatedFee,
            estimatedSettlementAmount: estimatedFee === null ? null : result.totalAmount - estimatedFee,
        } });
        await tx.order.update({ where: { id: order.id }, data: { status: 'PAID' } });
    });
}
export async function confirmPayment(userId: string, data: z.infer<typeof paymentInput>) {
    const order = await db.order.findUniqueOrThrow({ where: { id: data.orderId }, include: { payment: true } });
    if (order.userId !== userId || order.amount !== data.amount)
        throw new Error('주문 정보 불일치');
    if (order.payment) {
        if (order.payment.paymentKey !== data.paymentKey)
            throw new Error('이미 결제된 주문');
        return;
    }
    if (!process.env.TOSS_SECRET_KEY)
        throw new Error('결제 서비스 설정 필요');
    if (order.status === 'PENDING') {
        // 실제 PG 인증이 없는 임의 paymentKey로 예약 재고가 무기한 잠기는 것을 방지한다.
        const authenticated = await gateway.lookup(order.id);
        if (authenticated.orderId !== order.id || authenticated.paymentKey !== data.paymentKey || authenticated.totalAmount !== order.amount || !['IN_PROGRESS', 'DONE'].includes(authenticated.status))
            throw new Error('인증된 결제 정보가 일치하지 않습니다.');
        const changed = await db.order.updateMany({ where: { id: order.id, status: 'PENDING', expiresAt: { gt: new Date() } }, data: { status: 'CONFIRMING', confirmationKey: data.paymentKey, confirmationStartedAt: new Date() } });
        if (changed.count !== 1)
            throw new Error('주문 상태 변경 또는 만료');
        if (authenticated.status === 'DONE') { await saveApproved(order.id, authenticated); return; }
    }
    else if (order.status !== 'CONFIRMING' || order.confirmationKey !== data.paymentKey)
        throw new Error('승인할 수 없는 주문');
    // 동일 paymentKey와 고정 멱등키로 재시도. 네트워크 오류 시 CONFIRMING 유지.
    const result = await gateway.confirm(data);
    await saveApproved(order.id, result);
}
export async function reconcilePayment(orderId: string) {
    const order = await db.order.findUniqueOrThrow({ where: { id: orderId } });
    if (order.status !== 'CONFIRMING')
        throw new Error('승인 중인 주문만 조회할 수 있습니다.');
    const result = await gateway.lookup(order.id);
    if (result.status === 'DONE') {
        await saveApproved(order.id, result);
        return;
    }
    if (!['ABORTED', 'EXPIRED', 'CANCELED'].includes(result.status))
        throw new Error('결제 상태가 확정되지 않았습니다. 잠시 후 조회해 주세요.');
    if (result.orderId !== order.id || result.paymentKey !== order.confirmationKey || result.totalAmount !== order.amount)
        throw new Error('PG 주문 정보 불일치');
    await serial(async (tx) => { const changed = await tx.order.updateMany({ where: { id: order.id, status: 'CONFIRMING' }, data: { status: 'CANCELLED' } }); if (changed.count !== 1)
        throw new Error('주문 상태 변경'); const items = await tx.orderItem.findMany({ where: { orderId: order.id } }); for (const item of items)
        await tx.inventory.update({ where: { variantId: item.variantId }, data: { stock: { increment: item.quantity } } }); });
}
