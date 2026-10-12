import Link from 'next/link';
import Image from 'next/image';
import { getProducts, won, getCategories, popularProducts } from '@/lib/catalog';
export type CatalogProduct = Awaited<ReturnType<typeof getProducts>>[number];
export function ProductArt({ image, name, detail = false }: {
    image: string;
    name: string;
    detail?: boolean;
}) { return <div className={'card-art' + (detail ? ' detail-art' : '')}>{(image.startsWith('https://') || image.startsWith('/images/')) ? <Image src={image} alt={name} width={700} height={700} unoptimized/> : <span aria-label={name}>{image}</span>}</div>; }
export function ProductGrid({ products }: {
    products: CatalogProduct[];
}) { return <div className="grid">{products.map(p => <Link key={p.id} href={'/products/' + p.slug} className="product-card"><ProductArt image={p.image} name={p.name}/><h3>{p.name}</h3><p>{p.variants[0]?.label ?? '옵션 준비 중'}</p><div className="price">{p.variants.length ? won(p.variants[0].price) : '판매 준비 중'}</div>{p.variants.every(v => (v.inventory?.stock ?? 0) === 0) && <span className="badge">{process.env.DATABASE_URL ? '품절' : '판매 준비 중'}</span>}</Link>)}</div>; }
export async function Catalog({ title, category, q = '', sort = 'newest' }: {
    title: string;
    category?: string;
    q?: string;
    sort?: string;
}) { const categories = await getCategories(); let products = await getProducts(); if (sort === 'popular')
    products = await popularProducts(products); if (category)
    products = products.filter(p => p.category.slug === category); if (q)
    products = products.filter(p => (p.name + ' ' + p.description).toLowerCase().includes(q.toLowerCase())); if (sort === 'price-asc' || sort === 'price-desc')
    products.sort((a, b) => ((a.variants[0]?.price ?? 0) - (b.variants[0]?.price ?? 0)) * (sort === 'price-asc' ? 1 : -1)); return <><h1>{title}</h1><form className="filter"><input name="q" defaultValue={q} placeholder="상품명 검색" aria-label="검색어" maxLength={100}/><select name="sort" defaultValue={sort} aria-label="정렬"><option value="newest">최신순</option><option value="popular">인기순</option><option value="price-asc">낮은 가격순</option><option value="price-desc">높은 가격순</option></select><button>조회</button></form><p className="muted">총 {products.length}개 상품</p><div className="admin-nav">{categories.map(c => <Link key={c.slug} href={'/categories/' + c.slug}>{c.name}</Link>)}</div><section className="section"><ProductGrid products={products}/>{!products.length && <p>검색된 상품이 없습니다.</p>}</section></>; }
