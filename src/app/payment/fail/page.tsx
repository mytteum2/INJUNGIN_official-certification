import Link from 'next/link';
export default function Page() { return <><h1>결제를 완료하지 못했습니다</h1><p>미결제 주문은 주문내역에서 다시 결제하거나 취소할 수 있습니다.</p><Link className="button" href="/mypage/orders">주문내역 확인</Link></>; }
