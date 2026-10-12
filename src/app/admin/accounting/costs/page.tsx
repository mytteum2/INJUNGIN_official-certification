import Link from 'next/link';
import { pageUser } from '@/lib/page-user';
import { db } from '@/lib/db';
import { ActionForm } from '@/components/action-form';

export const dynamic = 'force-dynamic';

const costFields = (values: { purchaseCost: number | null; manufacturingCost: number | null; packagingCost: number | null; additionalCost: number | null }, effectiveAt: Date | null, optional: boolean) => [
  { name: 'purchaseCost', label: '매입원가/옵션별(원)', type: 'number', value: values.purchaseCost ?? undefined, required: !optional },
  { name: 'manufacturingCost', label: '제조원가(원)', type: 'number', value: values.manufacturingCost ?? undefined, required: !optional },
  { name: 'packagingCost', label: '포장원가(원)', type: 'number', value: values.packagingCost ?? undefined, required: !optional },
  { name: 'additionalCost', label: '추가 원가(원)', type: 'number', value: values.additionalCost ?? undefined, required: !optional },
  { name: 'costEffectiveAt', label: '원가 적용 시작일', type: 'date', value: effectiveAt?.toISOString().slice(0, 10) ?? new Date(0).toISOString().slice(0, 10) },
  { name: 'reason', label: '변경 사유', maxLength: 500 },
];

export default async function AccountingCostsPage() {
  await pageUser('ADMIN');
  const products = await db.product.findMany({
    include: { category: true, variants: { orderBy: { label: 'asc' } } },
    orderBy: [{ category: { name: 'asc' } }, { name: 'asc' }],
    take: 500,
  });
  return <>
    <div className="admin-heading"><div><p className="eyebrow">PRODUCT COST BASIS</p><h1>상품 원가 설정</h1><p className="muted">상품 기본 원가와 옵션별 덮어쓰기 원가를 설정합니다. 신규 주문만 이 값을 snapshot 합니다.</p></div><Link className="button" href="/admin/accounting/orders">주문 손익 →</Link></div>
    <p className="notice">과거 주문의 원가는 자동 변경되지 않습니다. 옵션별 입력값을 비우면 상품 기본 원가를 상속합니다. 기존 주문의 미등록 원가는 주문별 손익 화면에서 사유를 남겨 보정할 수 있습니다.</p>
    {products.map(product => <section className="admin-card" key={product.id}>
      <div className="section-heading"><div><h2>{product.name}</h2><p className="muted">{product.category.name} · 기본 원가</p></div></div>
      <ActionForm endpoint="/api/admin/accounting/product-cost" hidden={{ id: product.id }}
        fields={costFields(product, product.costEffectiveAt, false)} label="상품 기본 원가 저장" />
      {product.variants.map(variant => <details className="accounting-variant-cost" key={variant.id}>
        <summary>{variant.label} · {variant.sku} · 옵션 원가 {variant.costEffectiveAt ? '설정됨' : '상품 기본값 상속'}</summary>
        <ActionForm endpoint="/api/admin/accounting/variant-cost" hidden={{ id: variant.id }}
          fields={costFields(variant, variant.costEffectiveAt ?? product.costEffectiveAt, true)} label="옵션 원가 저장" />
        <p className="muted">옵션별로 설정하지 않을 원가 항목은 비워 두어 상품 기본 원가를 상속하세요. 변경은 이후 주문에만 반영됩니다.</p>
      </details>)}
    </section>)}
    {!products.length && <p className="admin-empty">등록된 상품이 없습니다.</p>}
  </>;
}
