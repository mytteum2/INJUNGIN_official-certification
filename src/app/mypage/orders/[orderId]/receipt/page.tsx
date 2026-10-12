import { notFound } from 'next/navigation';
import { pageUser } from '@/lib/page-user';
import { db } from '@/lib/db';
import { won } from '@/lib/catalog';
import { BackButton } from '@/components/back-button';
import { PrintButton } from '@/components/print-button';

export const dynamic = 'force-dynamic';

export default async function ReceiptPage({ params }: { params: Promise<{ orderId: string }> }) {
  const user = await pageUser();
  const { orderId } = await params;
  const order = await db.order.findFirst({
    where: { id: orderId, userId: user.id },
    include: { payment: true, items: true },
  });
  if (!order?.payment) notFound();

  return <>
    <BackButton fallbackHref="/mypage/orders/receipts" />
    <section className="receipt">
      <p className="eyebrow">HEY, PP!</p>
      <h1>결제 영수증</h1>
      <p>주문번호: {order.id}</p>
      <p>결제일시: {order.payment.approvedAt.toLocaleString('ko-KR', { timeZone: 'Asia/Seoul' })}</p>
      <p>결제수단: {order.payment.method}</p>
      <hr />
      {order.items.map(item => <div className="row" key={item.id}><span>{item.name} · {item.label} × {item.quantity}</span><strong>{won(item.price * item.quantity)}</strong></div>)}
      <div className="row"><span>배송비</span><strong>{won(order.shippingFee)}</strong></div>
      <div className="row"><strong>결제 금액</strong><strong>{won(order.payment.amount)}</strong></div>
      <p className="muted">이 문서는 주문 결제 내역 확인용 영수증이며, 세금계산서 또는 현금영수증을 대체하지 않습니다.</p>
      <PrintButton />
    </section>
  </>;
}
