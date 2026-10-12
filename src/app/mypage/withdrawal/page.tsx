import Link from 'next/link';
import { BackButton } from '@/components/back-button';
import { pageUser } from '@/lib/page-user';

export const dynamic = 'force-dynamic';

export default async function WithdrawalPage() {
  await pageUser();
  return <>
    <BackButton fallbackHref="/mypage" />
    <h1>회원 탈퇴</h1>
    <p className="notice">회원 탈퇴 처리는 주문·결제 이력의 법정 보존 및 정산 내역 확인이 필요합니다. 현재 자동 탈퇴 기능은 제공하지 않습니다.</p>
    <p>탈퇴를 요청하려면 1:1 문의에 “회원 탈퇴 요청”이라고 남겨 주세요. 본인 확인 후 보존 의무가 없는 개인정보의 처리 방법을 안내해 드립니다.</p>
    <Link className="button" href="/mypage/inquiries?mode=contact">회원 탈퇴 문의하기</Link>
  </>;
}
