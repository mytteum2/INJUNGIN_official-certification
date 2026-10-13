import { pageUser } from '@/lib/page-user';
import { db } from '@/lib/db';
import { ActionForm, type Field } from '@/components/action-form';

const changeStatuses: Record<string, string> = {
  PENDING: '승인 대기',
  APPROVED: '승인 완료',
  REJECTED: '반려',
};

export default async function Page() {
  const user = await pageUser(true);
  const [products, categories, changes] = await Promise.all([
    db.product.findMany({
      include: { variants: { include: { inventory: true } }, category: true },
      orderBy: { createdAt: 'desc' },
    }),
    db.category.findMany(),
    db.adminProductChange.findMany({
      where: user.role === 'ADMIN' ? { status: 'PENDING' } : { requestedById: user.id },
      include: { requestedBy: { select: { name: true } } },
      orderBy: { createdAt: 'desc' },
      take: 100,
    }),
  ]);
  const base: Field[] = [
    { name: 'slug', label: 'URL 식별자 (영문·숫자·하이픈)' },
    { name: 'name', label: '상품명' },
    { name: 'description', label: '상세 설명 / 생산자 / 원산지 / 원재료 / 식품 표시사항', type: 'textarea' },
    { name: 'image', label: '상품 이미지 HTTPS URL 또는 /images/상품명.svg' },
    { name: 'categoryId', label: '카테고리', options: categories.map(category => ({ value: category.id, label: category.name })) },
    { name: 'active', label: '판매 활성', type: 'checkbox', value: 1 },
  ];
  const variantFields: Field[] = [
    { name: 'sku', label: 'SKU' },
    { name: 'label', label: '옵션명' },
    { name: 'price', label: '가격 (원)', type: 'number', value: 10000 },
    { name: 'stock', label: '초기 판매 가능 재고', type: 'number', value: 0 },
    { name: 'active', label: '옵션 활성', type: 'checkbox', value: 1 },
  ];
  return <>
    <h1>상품 관리</h1>
    {user.role === 'STAFF' && <p className="notice">상품·카테고리·옵션 변경은 최고관리자 승인 후 적용됩니다. 재고 수량은 재고 관리에서 직접 조정할 수 있습니다.</p>}
    {user.role === 'ADMIN' && <section className="admin-card">
      <h2>전 상품 판매 일괄 변경</h2>
      <p className="muted">전체 상품의 판매 상태를 한 번에 바꿉니다. 현재 판매 중 {products.filter(p => p.active).length}개 · 비활성 {products.filter(p => !p.active).length}개</p>
      <div className="admin-approval-actions">
        <ActionForm endpoint="/api/admin/bulk-product-active" hidden={{ active: true, confirm: true }} fields={[]} label="전 상품 판매 활성" confirmMessage="모든 상품을 판매 활성 상태로 변경할까요?" />
        <ActionForm endpoint="/api/admin/bulk-product-active" hidden={{ active: false, confirm: true }} fields={[]} label="전 상품 판매 비활성" confirmMessage="모든 상품을 판매 비활성 상태로 변경할까요? 고객이 상품을 구매할 수 없게 됩니다." />
      </div>
    </section>}
    <section className="admin-card">
      <h2>{user.role === 'ADMIN' ? '상품 변경 승인 요청' : '내 상품 변경 요청'}</h2>
      {!changes.length && <p className="admin-empty">{user.role === 'ADMIN' ? '승인 대기 요청이 없습니다.' : '등록한 변경 요청이 없습니다.'}</p>}
      {changes.map(change => <article className="panel" key={change.id}>
        <p><strong>{change.kind}</strong> · {changeStatuses[change.status]}</p>
        <p className="muted">요청자 {change.requestedBy.name} · {change.createdAt.toLocaleString('ko-KR')}</p>
        <pre className="admin-change-payload">{JSON.stringify(change.payload, null, 2)}</pre>
        {user.role === 'ADMIN' && <div className="admin-approval-actions">
          <ActionForm endpoint="/api/admin/product-approve" hidden={{ requestId: change.id, approved: true }} fields={[]} label="승인 및 적용" />
          <ActionForm endpoint="/api/admin/product-approve" hidden={{ requestId: change.id, approved: false }} fields={[]} label="반려" />
        </div>}
      </article>)}
    </section>
    <details>
      <summary>카테고리 등록 / 수정</summary>
      <ActionForm endpoint="/api/admin/category" fields={[
        { name: 'slug', label: '카테고리 식별자' },
        { name: 'name', label: '카테고리명' },
      ]} />
    </details>
    <details>
      <summary>새 상품 등록</summary>
      <ActionForm endpoint="/api/admin/product" fields={base} />
    </details>
    {products.map(product => <article className="panel" key={product.id}>
      <h2>{product.name} · {product.active ? '판매 중' : '비활성'}</h2>
      <details>
        <summary>상품 수정</summary>
        <ActionForm endpoint="/api/admin/product" hidden={{ id: product.id }} fields={base.map(field => ({
          ...field,
          value: field.name === 'active'
            ? Number(product.active)
            : product[field.name as 'slug' | 'name' | 'description' | 'image' | 'categoryId'],
        }))} />
        <ActionForm endpoint="/api/admin/delete-product" hidden={{ id: product.id }} fields={[]} label="상품 삭제 (주문 이력 없을 때만)" />
      </details>
      {product.variants.map(variant => <details key={variant.id}>
        <summary>{variant.sku} · {variant.label} · 재고 {variant.inventory?.stock ?? 0}</summary>
        <ActionForm endpoint="/api/admin/variant" hidden={{ id: variant.id, productId: product.id }} fields={variantFields
          .filter(field => field.name !== 'stock')
          .map(field => ({
            ...field,
            value: field.name === 'active'
              ? Number(variant.active)
              : variant[field.name as 'sku' | 'label' | 'price'],
          }))} />
      </details>)}
      <details>
        <summary>옵션 추가</summary>
        <ActionForm endpoint="/api/admin/variant" hidden={{ productId: product.id }} fields={variantFields} />
      </details>
    </article>)}
  </>;
}
