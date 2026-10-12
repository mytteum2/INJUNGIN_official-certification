import Link from 'next/link';
import { pageUser } from '@/lib/page-user';
import { db } from '@/lib/db';
import { won } from '@/lib/catalog';
import { ProductArt } from '@/components/catalog-view';
import { ActionForm } from '@/components/action-form';
import { WishlistButton } from '@/components/wishlist-button';
import { BackButton } from '@/components/back-button';

export const dynamic = 'force-dynamic';

export default async function WishlistPage() {
  const user = await pageUser();
  const items = await db.wishlistItem.findMany({
    where: { userId: user.id },
    include: { product: { include: { variants: { include: { inventory: true } } } } },
    orderBy: { createdAt: 'desc' },
  });

  return <>
    <BackButton fallbackHref="/mypage" />
    <h1>관심상품</h1>
    {!items.length && <p>아직 저장한 관심상품이 없습니다.</p>}
    <section className="wishlist-grid">
      {items.map(({ product }) => {
        const availableOptions = product.active
          ? product.variants.filter(variant => variant.active && (variant.inventory?.stock ?? 0) > 0)
          : [];
        const lowestPrice = product.variants.length
          ? Math.min(...product.variants.map(variant => variant.price))
          : null;
        return <article className="panel wishlist-card" key={product.id}>
          <Link href={`/products/${product.slug}`} className="wishlist-product-link">
            <ProductArt image={product.image} name={product.name} />
            <h2>{product.name}</h2>
          </Link>
          {lowestPrice === null
            ? <p>판매 준비 중</p>
            : <p className="price">{won(lowestPrice)}</p>}
          {!product.active
            ? <p className="badge">판매 종료</p>
            : availableOptions.length
              ? <ActionForm endpoint="/api/shop/cart" fields={[
                {
                  name: 'variantId',
                  label: '상품 옵션',
                  options: availableOptions.map(variant => ({
                    value: variant.id,
                    label: `${variant.label} · ${won(variant.price)}`,
                  })),
                },
                { name: 'quantity', label: '수량', type: 'number', value: 1 },
              ]} label="장바구니에 담기" redirect="/cart" />
              : <p className="notice">현재 품절입니다.</p>}
          <WishlistButton productId={product.id} initialSaved />
        </article>;
      })}
    </section>
  </>;
}
