import { pageUser } from '@/lib/page-user';
import { db } from '@/lib/db';
import { CheckoutForm } from '@/components/payment';
import { won } from '@/lib/catalog';
import { shippingFee } from '@/lib/commerce';
export const dynamic = 'force-dynamic';
export default async function Page() { const user = await pageUser(); const [addresses, items, shippingPolicy] = await Promise.all([db.address.findMany({ where: { userId: user.id }, orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }] }), db.cartItem.findMany({ where: { userId: user.id }, include: { variant: { include: { product: true } } } }), db.accountingShippingPolicy.findUniqueOrThrow({ where: { id: 'default' } })]); const total = items.reduce((s, i) => s + i.quantity * i.variant.price, 0); return <><h1>주문서 작성</h1>{items.map(i => <p key={i.id}>{i.variant.product.name} / {i.variant.label} × {i.quantity} · {won(i.quantity * i.variant.price)}</p>)}{items.length ? <><h2>예상 결제금액 {won(total + shippingFee(total, shippingPolicy))}</h2><p className="muted">최종 금액과 재고는 주문 생성 시 서버에서 다시 확인합니다.</p><CheckoutForm addresses={addresses}/></> : <p>장바구니에 상품을 담아 주세요.</p>}</>; }
