import { pageUser } from '@/lib/page-user';
import { db } from '@/lib/db';
import { BulkPriceManager } from './bulk-price-manager';

export const dynamic = 'force-dynamic';

function itemCount(payload: unknown) {
  if (!payload || typeof payload !== 'object' || !('items' in payload) || !Array.isArray(payload.items)) return 0;
  return payload.items.length;
}

export default async function BulkPricePage() {
  await pageUser('ADMIN');
  const [categories, products, changes] = await Promise.all([
    db.category.findMany({ orderBy: { name: 'asc' }, select: { id: true, name: true } }),
    db.product.findMany({
      where: { active: true, variants: { some: { active: true } } },
      include: { category: { select: { id: true, name: true } }, variants: { where: { active: true }, orderBy: { label: 'asc' }, select: { id: true, sku: true, label: true, price: true } } },
      orderBy: { name: 'asc' },
      take: 2500,
    }),
    db.accountingBulkChange.findMany({
      where: { kind: 'PRICE' },
      include: { actor: { select: { name: true, accountId: true } } },
      orderBy: { createdAt: 'desc' },
      take: 100,
    }),
  ]);
  const history = changes.map(change => ({
    id: change.id,
    description: `${change.actor.accountId ?? change.actor.name} · ${change.description}`,
    status: change.status === 'PREVIEW' && change.expiresAt <= new Date() ? 'EXPIRED' : change.status,
    createdAt: change.createdAt.toISOString(),
    count: itemCount(change.payload),
  }));
  return <>
    <div className="admin-heading"><div><p className="eyebrow">BULK PRICE MANAGEMENT</p><h1>가격·마진 일괄관리</h1><p className="muted">조건 설정 → Preview → 재확인 → 적용. 모든 가격 변경 전 상태를 보관하고 복구할 수 있습니다.</p></div></div>
    <p className="notice">마진은 저장된 상품 원가와 판매가격만으로 계산한 상품 기준 추정치입니다. 브랜드·공급사·판매채널 정보는 현재 상품 DB에 없으며, 마진 미등록 옵션은 마진 조건에서 제외됩니다. 일반 배송비는 별도 주문 정책으로 운영되고 상품별 배송비 정책은 아직 연결되지 않았습니다.</p>
    <BulkPriceManager
      categories={categories}
      products={products.map(product => ({ id: product.id, name: product.name, categoryId: product.categoryId, categoryName: product.category.name, variants: product.variants }))}
      history={history}
    />
  </>;
}
