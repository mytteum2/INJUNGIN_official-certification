import { pageUser } from '@/lib/page-user';
import { db } from '@/lib/db';
import { ActionForm } from '@/components/action-form';
export default async function Page() { await pageUser(true); const variants = await db.variant.findMany({ include: { product: true, inventory: true } }); return <><h1>재고 관리</h1><p>현재 값은 주문에 예약되지 않은 판매 가능 재고입니다. 아래에서 입고 수량 또는 출고 조정량을 입력하세요.</p>{variants.map(v => <article className="panel" key={v.id}><h3>{v.product.name} / {v.label}</h3><p>{v.sku} · 재고 {v.inventory?.stock ?? 0}</p><ActionForm endpoint="/api/admin/inventory" hidden={{ variantId: v.id }} fields={[{ name: 'delta', label: '변경 수량 (+입고 / -출고)', type: 'number', value: 0 }]} label="재고 조정"/></article>)}</>; }
