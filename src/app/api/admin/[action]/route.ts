import { NextResponse } from 'next/server';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { compare, hash } from 'bcryptjs';
import { db } from '@/lib/db';
import { currentUser } from '@/lib/security';
import { reconcilePayment } from '@/lib/payment-service';
import { cancelOrder, serial } from '@/lib/commerce';
import { requestOrApplyProductChange, reviewProductChange } from '@/lib/admin-product-changes';
import { AdminActivityLogError, recordAdminActivity } from '@/lib/admin-activity';
import { clearCatalogCache } from '@/lib/catalog';
const trackingStatusDescriptions = {
    PREPARING: '관리자가 상품 준비 상태로 수정했습니다.',
    PICKED_UP: '관리자가 택배사 집하 완료로 수정했습니다.',
    LEFT_JEJU: '관리자가 제주 출발 상태로 수정했습니다.',
    IN_TRANSIT_SEA: '관리자가 해상 이동 상태로 수정했습니다.',
    ARRIVED_MAINLAND: '관리자가 육지 도착 상태로 수정했습니다.',
    HUB_PROCESSING: '관리자가 허브·지역 터미널 상태로 수정했습니다.',
    OUT_FOR_DELIVERY: '관리자가 배송 출발 상태로 수정했습니다.',
    DELIVERED: '관리자가 배송 완료로 수정했습니다.',
} as const;

export async function POST(request: Request, { params }: {
    params: Promise<{
        action: string;
    }>;
}) {
    try {
        if (request.headers.get('origin') !== new URL(request.url).origin)
            return NextResponse.json({ error: '허용되지 않은 요청' }, { status: 403 });
        const actor = await currentUser(true);
        if (actor.role === 'CUSTOMER') {
            return NextResponse.json({ error: '관리자 권한이 필요합니다.' }, { status: 403 });
        }
        const { action } = await params;
        const adminOnlyActions = ['reconcile', 'review', 'role', 'product-approve', 'bulk-product-active'];
        if (adminOnlyActions.includes(action) && actor.role !== 'ADMIN') {
            return NextResponse.json({ error: '최고관리자 권한이 필요합니다.' }, { status: 403 });
        }
        const raw = await request.json();
        const recordActivity = async (activity: { action: string; entityType: string; entityId?: string; summary: string }) =>
            recordAdminActivity({ actorId: actor.id, ...activity });
        if (action === 'category') {
            const result = await requestOrApplyProductChange(actor.role, actor.id, 'CATEGORY', raw);
            if (result.approved) clearCatalogCache();
            await recordActivity({ action: result.approved ? '카테고리 추가/수정' : '카테고리 변경 승인 요청', entityType: 'CATEGORY', entityId: typeof raw?.id === 'string' ? raw.id : undefined, summary: result.approved ? '카테고리 정보를 저장했습니다.' : '카테고리 변경 승인 요청을 등록했습니다.' });
            return NextResponse.json({ ok: true, message: result.approved ? '카테고리를 저장했습니다.' : '최고관리자 승인 요청을 등록했습니다.' });
        }
        else if (action === 'product') {
            const result = await requestOrApplyProductChange(actor.role, actor.id, 'PRODUCT', raw);
            if (result.approved) clearCatalogCache();
            const operation = typeof raw?.id === 'string' ? '수정' : '추가';
            await recordActivity({ action: result.approved ? `상품 ${operation}` : '상품 변경 승인 요청', entityType: 'PRODUCT', entityId: typeof raw?.id === 'string' ? raw.id : undefined, summary: result.approved ? `상품 정보를 ${operation}했습니다.` : '상품 변경 승인 요청을 등록했습니다.' });
            return NextResponse.json({ ok: true, message: result.approved ? '상품 정보를 저장했습니다.' : '최고관리자 상품 승인 요청을 등록했습니다.' });
        }
        else if (action === 'variant') {
            const result = await requestOrApplyProductChange(actor.role, actor.id, 'VARIANT', raw);
            if (result.approved) clearCatalogCache();
            const operation = typeof raw?.id === 'string' ? '수정' : '추가';
            await recordActivity({ action: result.approved ? `상품 옵션 ${operation}` : '상품 옵션 변경 승인 요청', entityType: 'VARIANT', entityId: typeof raw?.id === 'string' ? raw.id : undefined, summary: result.approved ? `상품 옵션을 ${operation}했습니다.` : '상품 옵션 변경 승인 요청을 등록했습니다.' });
            return NextResponse.json({ ok: true, message: result.approved ? '상품 옵션을 저장했습니다.' : '최고관리자 옵션 승인 요청을 등록했습니다.' });
        }
        else if (action === 'delete-product') {
            const result = await requestOrApplyProductChange(actor.role, actor.id, 'DELETE_PRODUCT', raw);
            if (result.approved) clearCatalogCache();
            await recordActivity({ action: result.approved ? '상품 삭제' : '상품 삭제 승인 요청', entityType: 'PRODUCT', entityId: typeof raw?.id === 'string' ? raw.id : undefined, summary: result.approved ? '상품을 삭제했습니다.' : '상품 삭제 승인 요청을 등록했습니다.' });
            return NextResponse.json({ ok: true, message: result.approved ? '상품을 삭제했습니다.' : '최고관리자 삭제 승인 요청을 등록했습니다.' });
        }
        else if (action === 'inventory') {
            const data = z.object({ variantId: z.string(), delta: z.number().int().min(-1000000).max(1000000) }).parse(raw);
            const updated = await db.inventory.updateMany({ where: { variantId: data.variantId, stock: { gte: Math.max(0, -data.delta) } }, data: { stock: { increment: data.delta } } });
            if (updated.count !== 1)
                throw new Error('재고가 부족하거나 옵션이 없습니다.');
        }
        else if (action === 'shipment') {
            const data = z.object({
                orderId: z.string(),
                carrier: z.string().trim().min(1).max(50),
                trackingNumber: z.string().regex(/^[a-zA-Z0-9-]{5,40}$/),
                trackingStatus: z.enum(['PREPARING', 'PICKED_UP', 'LEFT_JEJU', 'IN_TRANSIT_SEA', 'ARRIVED_MAINLAND', 'HUB_PROCESSING', 'OUT_FOR_DELIVERY', 'DELIVERED']),
            }).parse(raw);
            await serial(async (tx) => {
                const order = await tx.order.findUniqueOrThrow({ where: { id: data.orderId } });
                if (!['PAID', 'SHIPPING', 'DELIVERED'].includes(order.status))
                    throw new Error('결제 완료된 주문만 배송 처리할 수 있습니다.');
                const previous = await tx.shipment.findUnique({ where: { orderId: order.id } });
                const trackingNumberChanged = Boolean(previous && previous.trackingNumber !== data.trackingNumber);
                if (trackingNumberChanged && previous) {
                    await tx.shipmentTrackingEvent.deleteMany({ where: { shipmentId: previous.id } });
                }
                const now = new Date();
                const shippedAt = data.trackingStatus === 'PREPARING' ? null : previous?.shippedAt ?? now;
                const deliveredAt = data.trackingStatus === 'DELIVERED' ? now : null;
                const shipment = await tx.shipment.upsert({
                    where: { orderId: order.id },
                    create: {
                        orderId: order.id,
                        carrier: data.carrier,
                        trackingNumber: data.trackingNumber,
                        shippedAt,
                        deliveredAt,
                        trackingStatus: data.trackingStatus,
                    },
                    update: {
                        carrier: data.carrier,
                        trackingNumber: data.trackingNumber,
                        trackingStatus: data.trackingStatus,
                        shippedAt,
                        deliveredAt,
                        lastTrackedAt: null,
                        trackingErrorAt: null,
                    },
                });
                await tx.shipmentTrackingEvent.create({
                    data: {
                        shipmentId: shipment.id,
                        eventKey: `admin-${randomUUID()}`,
                        status: data.trackingStatus,
                        location: data.trackingStatus === 'PICKED_UP'
                            ? '제주 물류센터'
                            : data.trackingStatus === 'LEFT_JEJU'
                                ? '제주'
                                : data.trackingStatus === 'ARRIVED_MAINLAND'
                                    ? '육지'
                                    : null,
                        description: trackingStatusDescriptions[data.trackingStatus],
                        occurredAt: now,
                        source: 'ADMIN',
                    },
                });
                await tx.order.update({
                    where: { id: order.id },
                    data: { status: data.trackingStatus === 'DELIVERED' ? 'DELIVERED' : 'SHIPPING' },
                });
            });
        }
        else if (action === 'reconcile') {
            const { id } = z.object({ id: z.string() }).parse(raw);
            await reconcilePayment(id);
        }
        else if (action === 'cancel') {
            const { id } = z.object({ id: z.string() }).parse(raw);
            await cancelOrder(id);
        }
        else if (action === 'answer') {
            const data = z.object({ kind: z.enum(['question', 'inquiry']), id: z.string(), answer: z.string().trim().min(1).max(3000) }).parse(raw);
            if (data.kind === 'question')
                await db.question.update({ where: { id: data.id }, data: { answer: data.answer } });
            else
                await db.inquiry.update({ where: { id: data.id }, data: { answer: data.answer } });
        }
        else if (action === 'role') {
            const data = z.object({ id: z.string().min(1), role: z.enum(['CUSTOMER', 'STAFF', 'ADMIN']) }).parse(raw);
            if (data.id === actor.id && data.role !== 'ADMIN') {
                return NextResponse.json({ error: '현재 로그인한 최고관리자 권한은 이 화면에서 변경할 수 없습니다.' }, { status: 400 });
            }
            await db.$transaction(async tx => {
                const target = await tx.user.findUniqueOrThrow({ where: { id: data.id }, select: { role: true, phoneVerifiedAt: true, adminLoginOtpSkip: true } });
                if (data.role !== 'CUSTOMER' && !target.adminLoginOtpSkip && !target.phoneVerifiedAt) {
                    throw new Error('관리자 및 직원 권한을 부여하려면 먼저 휴대폰 본인인증을 완료해야 합니다.');
                }
                if (target.role === 'ADMIN' && data.role !== 'ADMIN') {
                    const admins = await tx.user.count({ where: { role: 'ADMIN' } });
                    if (admins <= 1) throw new Error('최고관리자 계정은 최소 한 개 이상 유지해야 합니다.');
                }
                await tx.user.update({ where: { id: data.id }, data: { role: data.role } });
            }, { isolationLevel: 'Serializable' });
        }
        else if (action === 'product-approve') {
            const data = z.object({ requestId: z.string().min(1), approved: z.boolean() }).parse(raw);
            await reviewProductChange(data.requestId, data.approved, actor.id);
            if (data.approved) clearCatalogCache();
        }
        else if (action === 'bulk-product-active') {
            const data = z.object({ active: z.boolean(), confirm: z.literal(true) }).parse(raw);
            const result = await db.product.updateMany({ where: { active: !data.active }, data: { active: data.active } });
            clearCatalogCache();
            await recordActivity({
                action: data.active ? '전 상품 판매 활성' : '전 상품 판매 비활성',
                entityType: 'PRODUCT',
                summary: `상품 ${result.count}개를 ${data.active ? '판매 활성' : '판매 비활성'}으로 일괄 변경했습니다.`,
            });
            return NextResponse.json({ ok: true, message: `상품 ${result.count}개를 ${data.active ? '판매 활성' : '판매 비활성'}으로 변경했습니다.` });
        }
        else if (action === 'change-password') {
            const data = z.object({
                currentPassword: z.string().min(1).max(128),
                newPassword: z.string().min(10).max(72).refine(value => Buffer.byteLength(value, 'utf8') <= 72),
                confirmPassword: z.string(),
            }).refine(value => value.newPassword === value.confirmPassword).parse(raw);
            const account = await db.user.findUnique({ where: { id: actor.id }, select: { passwordHash: true } });
            if (!account?.passwordHash || !(await compare(data.currentPassword, account.passwordHash)))
                throw new Error('현재 비밀번호가 올바르지 않습니다.');
            if (await compare(data.newPassword, account.passwordHash))
                throw new Error('현재 비밀번호와 다른 비밀번호를 입력해 주세요.');
            await db.user.update({ where: { id: actor.id }, data: { passwordHash: await hash(data.newPassword, 12) } });
            await recordActivity({ action: '관리자 비밀번호 변경', entityType: 'USER', entityId: actor.id, summary: '본인 계정의 비밀번호를 변경했습니다.' });
            return NextResponse.json({ ok: true, message: '비밀번호를 변경했습니다.' });
        }
        else if (action === 'review') {
            const data = z.object({ id: z.string(), hidden: z.boolean() }).parse(raw);
            await db.review.update({ where: { id: data.id }, data: { hidden: data.hidden } });
        }
        else
            return NextResponse.json({ error: '지원하지 않는 요청' }, { status: 404 });
        const entityId = typeof raw?.orderId === 'string' ? raw.orderId
            : typeof raw?.variantId === 'string' ? raw.variantId
                : typeof raw?.requestId === 'string' ? raw.requestId
                    : typeof raw?.id === 'string' ? raw.id : undefined;
        const activityDetails: Record<string, { action: string; entityType: string; summary: string }> = {
            inventory: { action: '재고 수정', entityType: 'INVENTORY', summary: `재고 수량을 ${Number(raw?.delta) > 0 ? '+' : ''}${String(raw?.delta ?? '')} 조정했습니다.` },
            shipment: { action: '배송 정보 수정', entityType: 'SHIPMENT', summary: `배송 상태를 ${String(raw?.trackingStatus ?? '')}로 변경했습니다.` },
            reconcile: { action: '결제 대사 처리', entityType: 'PAYMENT', summary: '주문 결제 상태를 PG와 대사했습니다.' },
            cancel: { action: '주문 취소', entityType: 'ORDER', summary: '주문을 취소 처리했습니다.' },
            answer: { action: '문의 답변 등록', entityType: 'SUPPORT', summary: '문의 또는 상품 질문에 답변을 등록했습니다.' },
            role: { action: '회원 권한 수정', entityType: 'USER', summary: '회원의 관리자 권한을 변경했습니다.' },
            'product-approve': { action: '상품 변경 승인 검토', entityType: 'PRODUCT_CHANGE', summary: '상품 변경 요청을 승인 또는 반려했습니다.' },
            review: { action: '리뷰 공개 상태 수정', entityType: 'REVIEW', summary: '리뷰의 공개 상태를 변경했습니다.' },
        };
        const activity = activityDetails[action];
        if (activity) await recordActivity({ ...activity, entityId });
        return NextResponse.json({ ok: true });
    }
    catch (e) {
        const message = e instanceof AdminActivityLogError
            ? e.message
            : e instanceof z.ZodError
            ? '입력 내용을 확인해 주세요.'
            : e && typeof e === 'object' && 'message' in e && typeof e.message === 'string' && !('code' in e)
                ? e.message
                : '처리하지 못했습니다. 중복 값 또는 연결 상태를 확인해 주세요.';
        const status = e instanceof AdminActivityLogError
            ? 500
            : e instanceof z.ZodError
            ? 400
            : message === '로그인이 필요합니다.'
                ? 401
                : message.includes('권한이 필요') || message.includes('권한이 없') || message.includes('접속이 허용된 IP')
                    ? 403
                    : message.includes('이미 처리된')
                        ? 409
                        : 400;
        return NextResponse.json({ error: message }, { status });
    }
}
