import { PrismaClient } from '@prisma/client';
import { hash } from 'bcryptjs';
const db = new PrismaClient();
async function main() {
    await db.product.updateMany({ where: { slug: { in: ['hallabong', 'cheonhyehyang', 'hallabong-juice', 'apple-butter', 'mandarin'] } }, data: { active: false } });
    const categories = [['spread', '잼 · 스프레드'], ['juice', '음료'], ['fresh', '신선 원물'], ['gift', '선물세트']];
    for (const [slug, name] of categories)
        await db.category.upsert({ where: { slug }, create: { slug, name }, update: { name } });
    const products = [['mandarin-jam', '제주 귤잼', 'spread', '🍊', 12000, '200g'], ['carrot-jam', '제주 당근잼', 'spread', '🥕', 12000, '200g'], ['strawberry-jam', '제주 딸기잼', 'spread', '🍓', 13500, '200g'], ['pumpkin-jam', '제주 단호박잼', 'spread', '🎃', 12500, '200g'], ['carrot-juice', '제주 당근주스', 'juice', '🥕', 24000, '200ml × 6병'], ['peanut-butter', '제주산 땅콩버터', 'spread', '🥜', 16000, '200g'], ['fresh-box', '청정 제주 신선 원물', 'fresh', '🥬', 27900, '제철 구성 2kg'], ['seasonal-produce', '제주 계절 농산물', 'fresh', '🌿', 22000, '계절 구성 2kg'], ['jeju-gift', '제주 선물세트', 'gift', '🎁', 42000, '잼 3종 세트']] as const;
    for (const [slug, name, categorySlug, , price, label] of products) {
        const category = await db.category.findUniqueOrThrow({ where: { slug: categorySlug } });
        const product = await db.product.upsert({ where: { slug }, create: { slug, name, categoryId: category.id, image: `/images/${slug}.svg`, description: '판매 준비 중인 상품입니다. 정식 판매 전 실제 생산자, 원산지, 원재료, 알레르기, 중량, 소비기한, 보관 방법과 식품 표시사항을 등록해 주세요.', active: false }, update: {} });
        await db.variant.upsert({ where: { sku: 'JEJU-' + slug.toUpperCase() }, create: { productId: product.id, sku: 'JEJU-' + slug.toUpperCase(), label, price, inventory: { create: { stock: 0 } } }, update: {} });
    }
    if (process.env.SEED_ADMIN_EMAIL && process.env.SEED_ADMIN_PASSWORD) {
        const password = process.env.SEED_ADMIN_PASSWORD;
        if (password.length < 12 || Buffer.byteLength(password) > 72)
            throw new Error('관리자 비밀번호는 12자 이상, UTF-8 72바이트 이내여야 합니다.');
        const email = process.env.SEED_ADMIN_EMAIL.toLowerCase();
        const existing = await db.user.findUnique({ where: { email } });
        if (existing)
            throw new Error('기존 계정은 seed로 관리자 승격하지 않습니다. DB에서 권한을 검토해 주세요.');
        await db.user.create({ data: { email, name: process.env.SEED_ADMIN_NAME?.trim() || '운영 관리자', role: 'ADMIN', passwordHash: await hash(password, 12) } });
    }
}
main().catch(e => { console.error(e); process.exitCode = 1; }).finally(() => db.$disconnect());
