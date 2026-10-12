import { NextResponse } from 'next/server';
import { z } from 'zod';
import { db } from '@/lib/db';
import { currentUser } from '@/lib/security';
import { createOrder } from '@/lib/order-service';
import { rateLimit } from '@/lib/rate-limit';
import { cancelOrder, serial } from '@/lib/commerce';
import { setWishlistItem } from '@/lib/wishlist-service';
const addressSchema = z.object({ recipient: z.string().trim().min(1).max(60), phone: z.string().regex(/^0[0-9-]{8,14}$/), postalCode: z.string().regex(/^[0-9]{5}$/), address: z.string().trim().min(5).max(300) });
const savedAddressSchema = addressSchema.extend({
    deliveryRequest: z.string().trim().max(200).default(''),
    isDefault: z.boolean().default(false),
});
export async function POST(request: Request, { params }: {
    params: Promise<{
        action: string;
    }>;
}) {
    try {
        const origin = request.headers.get('origin');
        if (!origin || origin !== new URL(request.url).origin)
            return NextResponse.json({ error: '허용되지 않은 요청입니다.' }, { status: 403 });
        const { action } = await params;
        const raw = await request.json();
        if (action === 'signup')
            return NextResponse.json({ error: '연락처 인증이 필요한 회원가입 API를 이용해 주세요.' }, { status: 410 });
        const user = await currentUser();
        await rateLimit(action, user.id, 60, 60 * 1000);
        if (action === 'profile') {
            const { name } = z.object({ name: z.string().trim().min(1).max(60) }).parse(raw);
            await db.user.update({ where: { id: user.id }, data: { name } });
            return NextResponse.json({ ok: true, message: '이름을 수정했습니다.' });
        }
        if (action === 'cart') {
            const data = z.object({ variantId: z.string().min(1), quantity: z.number().int().min(0).max(99) }).parse(raw);
            await serial(async (tx) => {
                const variant = await tx.variant.findUniqueOrThrow({ where: { id: data.variantId }, include: { product: true, inventory: true } });
                if (data.quantity === 0) {
                    await tx.cartItem.deleteMany({ where: { userId: user.id, variantId: variant.id } });
                    return;
                }
                if (!variant.active || !variant.product.active || data.quantity > (variant.inventory?.stock ?? 0))
                    throw new Error('판매 상태 또는 재고를 확인해 주세요.');
                await tx.cartItem.upsert({ where: { userId_variantId: { userId: user.id, variantId: variant.id } }, create: { userId: user.id, variantId: variant.id, quantity: data.quantity }, update: { quantity: data.quantity } });
            });
            return NextResponse.json({ ok: true });
        }
        if (action === 'wishlist') {
            const data = z.object({
                productId: z.string().min(1).max(100),
                saved: z.boolean(),
            }).parse(raw);
            return NextResponse.json(await setWishlistItem(user.id, data.productId, data.saved));
        }
        if (action === 'address') {
            const data = savedAddressSchema.parse(raw);
            const address = await db.$transaction(async tx => {
                const existingCount = await tx.address.count({ where: { userId: user.id } });
                const makeDefault = data.isDefault || existingCount === 0;
                if (makeDefault) {
                    await tx.address.updateMany({ where: { userId: user.id, isDefault: true }, data: { isDefault: false } });
                }
                return tx.address.create({ data: { ...data, isDefault: makeDefault, userId: user.id } });
            });
            return NextResponse.json({ ok: true, addressId: address.id });
        }
        if (action === 'address-default') {
            const { id } = z.object({ id: z.string().min(1) }).parse(raw);
            await db.$transaction(async tx => {
                const address = await tx.address.findFirst({ where: { id, userId: user.id }, select: { id: true } });
                if (!address) throw new Error('배송지를 찾을 수 없습니다.');
                await tx.address.updateMany({ where: { userId: user.id, isDefault: true }, data: { isDefault: false } });
                await tx.address.updateMany({ where: { id: address.id, userId: user.id }, data: { isDefault: true } });
            });
            return NextResponse.json({ ok: true });
        }
        if (action === 'address-delete') {
            const { id } = z.object({ id: z.string() }).parse(raw);
            await db.$transaction(async tx => {
                const address = await tx.address.findFirst({ where: { id, userId: user.id }, select: { id: true, isDefault: true } });
                if (!address) return;
                await tx.address.deleteMany({ where: { id: address.id, userId: user.id } });
                if (address.isDefault) {
                    const nextAddress = await tx.address.findFirst({ where: { userId: user.id }, orderBy: { createdAt: 'desc' }, select: { id: true } });
                    if (nextAddress) {
                        await tx.address.updateMany({ where: { id: nextAddress.id, userId: user.id }, data: { isDefault: true } });
                    }
                }
            });
            return NextResponse.json({ ok: true });
        }
        if (action === 'order') {
            const data = addressSchema.extend({ requestKey: z.string().uuid(), deliveryRequest: z.string().trim().max(200).default('') }).parse(raw);
            const order = await createOrder(user.id, data);
            return NextResponse.json({ orderId: order.id, amount: order.amount });
        }
        if (action === 'cancel') {
            const { id } = z.object({ id: z.string() }).parse(raw);
            await cancelOrder(id, user.id);
            return NextResponse.json({ ok: true });
        }
        if (action === 'review') {
            const data = z.object({ productId: z.string(), rating: z.number().int().min(1).max(5), content: z.string().trim().min(5).max(2000) }).parse(raw);
            const purchased = await db.orderItem.findFirst({ where: { variant: { productId: data.productId }, order: { userId: user.id, status: { in: ['PAID', 'SHIPPING', 'DELIVERED'] } } } });
            if (!purchased)
                throw new Error('구매한 상품만 리뷰를 작성할 수 있습니다.');
            await db.review.create({ data: { ...data, userId: user.id } });
            return NextResponse.json({ ok: true });
        }
        if (action === 'question') {
            const data = z.object({ productId: z.string(), content: z.string().trim().min(5).max(2000) }).parse(raw);
            await db.question.create({ data: { ...data, userId: user.id } });
            return NextResponse.json({ ok: true });
        }
        if (action === 'inquiry') {
            const data = z.object({ title: z.string().trim().min(2).max(100), content: z.string().trim().min(5).max(3000) }).parse(raw);
            await db.inquiry.create({ data: { ...data, userId: user.id } });
            return NextResponse.json({ ok: true });
        }
        return NextResponse.json({ error: '지원하지 않는 요청입니다.' }, { status: 404 });
    }
    catch (e) {
        if (e && typeof e === 'object' && 'code' in e && e.code === 'P2002' && 'meta' in e && e.meta && typeof e.meta === 'object' && 'target' in e.meta && Array.isArray(e.meta.target) && e.meta.target.includes('email'))
            return NextResponse.json({ error: '이미 가입된 이메일입니다. 로그인해 주세요.' }, { status: 409 });
        const message = e instanceof z.ZodError
            ? '입력 내용을 확인해 주세요.'
            : e && typeof e === 'object' && 'message' in e && typeof e.message === 'string' && !('code' in e)
                ? e.message
                : '요청을 처리하지 못했습니다. 중복 정보 또는 연결 상태를 확인해 주세요.';
        return NextResponse.json({ error: message }, { status: message === '로그인이 필요합니다.' ? 401 : 400 });
    }
}
