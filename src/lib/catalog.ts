import 'server-only';
import { db } from './db';
import { productImage } from './product-media';
export const categories = [{ slug: 'spread', name: '잼 · 스프레드' }, { slug: 'juice', name: '음료' }, { slug: 'fresh', name: '신선 원물' }, { slug: 'gift', name: '선물세트' }];
export const samples = [
    { slug: 'mandarin-jam', name: '제주 귤잼', category: 'spread', price: 12000, label: '200g', image: '/images/mandarin-jam.svg' },
    { slug: 'carrot-jam', name: '제주 당근잼', category: 'spread', price: 12000, label: '200g', image: '/images/carrot-jam.svg' },
    { slug: 'strawberry-jam', name: '제주 딸기잼', category: 'spread', price: 13500, label: '200g', image: '/images/strawberry-jam.svg' },
    { slug: 'pumpkin-jam', name: '제주 단호박잼', category: 'spread', price: 12500, label: '200g', image: '/images/pumpkin-jam.svg' },
    { slug: 'carrot-juice', name: '제주 당근주스', category: 'juice', price: 24000, label: '200ml × 6병', image: '/images/carrot-juice.svg' },
    { slug: 'peanut-butter', name: '제주산 땅콩버터', category: 'spread', price: 16000, label: '200g', image: '/images/peanut-butter.svg' },
    { slug: 'fresh-box', name: '청정 제주 신선 원물', category: 'fresh', price: 27900, label: '제철 구성 2kg', image: '/images/fresh-box.svg' },
    { slug: 'seasonal-produce', name: '제주 계절 농산물', category: 'fresh', price: 22000, label: '계절 구성 2kg', image: '/images/seasonal-produce.svg' },
    { slug: 'jeju-gift', name: '제주 선물세트', category: 'gift', price: 42000, label: '잼 3종 세트', image: '/images/jeju-gift.svg' }
];
export type CatalogItem = {
    id: string;
    slug: string;
    name: string;
    description: string;
    image: string;
    category: {
        slug: string;
        name: string;
    };
    createdAt: Date;
    variants: {
        id: string;
        sku: string;
        label: string;
        price: number;
        active: boolean;
        inventory: {
            stock: number;
        } | null;
    }[];
};
let cachedProducts: { data: CatalogItem[]; expiresAt: number } | null = null;
let cachedCategories: { data: { slug: string; name: string }[]; expiresAt: number } | null = null;
let cachedPopularScores: { data: Map<string, number>; expiresAt: number } | null = null;

export function clearCatalogCache() {
    cachedProducts = null;
    cachedCategories = null;
    cachedPopularScores = null;
}

export async function getProducts(): Promise<CatalogItem[]> {
    const fallback = () => samples.map(p => ({ ...p, image: productImage(p.slug, p.image), id: p.slug, description: '제주에서 정성껏 준비한 먹거리입니다. 원재료, 원산지와 식품 표시사항은 판매자가 등록한 상세 정보를 확인해 주세요.', category: categories.find(c => c.slug === p.category)!, createdAt: new Date(0), variants: [{ id: `demo-${p.slug}`, sku: `JEJU-${p.slug.toUpperCase()}`, label: p.label, price: p.price, active: true, inventory: { stock: 0 } }] }));
    if (!process.env.DATABASE_URL)
        return fallback();
    const now = Date.now();
    if (cachedProducts && cachedProducts.expiresAt > now) {
        return cachedProducts.data;
    }
    try {
        const products = await db.product.findMany({ where: { active: true }, include: { category: true, variants: { where: { active: true }, include: { inventory: true }, orderBy: { price: 'asc' } } }, orderBy: { createdAt: 'desc' } });
        if (!products.length) return fallback();
        const mapped = products.map(p => ({ ...p, image: productImage(p.slug, p.image) }));
        cachedProducts = { data: mapped, expiresAt: now + 30_000 };
        return mapped;
    } catch {
        return fallback();
    }
}
export { won } from './format';
export async function getCategories() {
    if (!process.env.DATABASE_URL) return categories;
    const now = Date.now();
    if (cachedCategories && cachedCategories.expiresAt > now) {
        return cachedCategories.data;
    }
    try {
        const list = await db.category.findMany({ orderBy: { name: 'asc' } });
        const res = list.length ? list : categories;
        cachedCategories = { data: res, expiresAt: now + 60_000 };
        return res;
    } catch {
        return categories;
    }
}
export async function popularProducts(products: CatalogItem[]) {
    if (!process.env.DATABASE_URL)
        return products;
    try {
        const now = Date.now();
        let quantities: Map<string, number>;
        if (cachedPopularScores && cachedPopularScores.expiresAt > now) {
            quantities = cachedPopularScores.data;
        } else {
            const sales = await db.orderItem.groupBy({ by: ['variantId'], where: { order: { status: { in: ['PAID', 'SHIPPING', 'DELIVERED'] } } }, _sum: { quantity: true } });
            const variants = await db.variant.findMany({ where: { id: { in: sales.map(s => s.variantId) } }, select: { id: true, productId: true } });
            const productIds = new Map(variants.map(v => [v.id, v.productId]));
            quantities = new Map<string, number>();
            for (const sale of sales) {
                const productId = productIds.get(sale.variantId);
                if (productId)
                    quantities.set(productId, (quantities.get(productId) ?? 0) + (sale._sum.quantity ?? 0));
            }
            cachedPopularScores = { data: quantities, expiresAt: now + 30_000 };
        }
        const score = (p: CatalogItem) => quantities.get(p.id) ?? 0;
        return [...products].sort((a, b) => score(b) - score(a));
    } catch {
        return products;
    }
}
