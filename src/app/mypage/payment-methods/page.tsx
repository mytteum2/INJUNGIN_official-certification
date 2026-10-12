import { BackButton } from '@/components/back-button';
import { pageUser } from '@/lib/page-user';

export const dynamic = 'force-dynamic';

export default async function PaymentMethodsPage() {
  await pageUser();
  return <>
    <BackButton fallbackHref="/mypage" />
    <h1>결제수단 관리</h1>
    <p className="panel">저장된 결제수단이 없습니다.</p>
    <p className="muted">현재 결제는 주문 시 토스페이먼츠 결제창에서 진행하며, 카드 저장·삭제는 아직 지원하지 않습니다. 보안을 위해 카드번호는 이 사이트에 저장하지 않습니다.</p>
  </>;
}
