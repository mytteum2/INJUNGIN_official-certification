// 서버 운영 스케줄러에서 매분 실행. CONFIRMING은 PG 대조 없이 취소하지 않는다.
import { PrismaClient, Prisma } from '@prisma/client';
const db = new PrismaClient();
async function main() { const expired = await db.order.findMany({ where: { status: 'PENDING', expiresAt: { lt: new Date() } }, select: { id: true }, take: 100 }); for (const order of expired) {
    await db.$transaction(async (tx) => { const changed = await tx.order.updateMany({ where: { id: order.id, status: 'PENDING', expiresAt: { lt: new Date() } }, data: { status: 'CANCELLED' } }); if (!changed.count)
        return; const items = await tx.orderItem.findMany({ where: { orderId: order.id } }); for (const item of items)
        await tx.inventory.update({ where: { variantId: item.variantId }, data: { stock: { increment: item.quantity } } }); }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
} await db.requestLimit.deleteMany({ where: { expiresAt: { lt: new Date() } } }); }
main().catch(e => { console.error(e); process.exitCode = 1; }).finally(() => db.$disconnect());
