import { ConfirmPayment } from '@/components/payment';
import { pageUser } from '@/lib/page-user';
import { db } from '@/lib/db';
import { notFound } from 'next/navigation';
export const dynamic = 'force-dynamic';
export default async function Page({ searchParams }: {
    searchParams: Promise<{
        orderId?: string;
        paymentKey?: string;
        amount?: string;
    }>;
}) { const user = await pageUser(); const p = await searchParams; const order = p.orderId ? await db.order.findFirst({ where: { id: p.orderId, userId: user.id } }) : null; if (!order || !p.paymentKey || order.amount !== Number(p.amount))
    notFound(); return <><h1>결제 승인 확인</h1><ConfirmPayment orderId={order.id} paymentKey={p.paymentKey} amount={order.amount}/></>; }
