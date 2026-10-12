import { NextResponse } from 'next/server';
import { currentUser } from '@/lib/security';
import { confirmPayment, paymentInput } from '@/lib/payment-service';
import { rateLimit } from '@/lib/rate-limit';
export async function POST(request: Request) {
    try {
        if (request.headers.get('origin') !== new URL(request.url).origin)
            return NextResponse.json({ error: '허용되지 않은 요청' }, { status: 403 });
        const user = await currentUser();
        await rateLimit('payment', user.id, 20, 60000);
        await confirmPayment(user.id, paymentInput.parse(await request.json()));
        return NextResponse.json({ ok: true });
    }
    catch {
        return NextResponse.json({ error: '승인을 완료하지 못했습니다. 주문내역에서 확인하고, 승인 중 상태는 고객센터에 문의해 주세요.' }, { status: 400 });
    }
}
