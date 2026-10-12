import { pageUser } from '@/lib/page-user';
import { db } from '@/lib/db';
import { won } from '@/lib/catalog';

export const dynamic = 'force-dynamic';

export default async function AccountingAuditPage() {
  await pageUser('ADMIN');
  const logs = await db.accountingAuditLog.findMany({
    include: { actor: { select: { name: true, accountId: true } } },
    orderBy: { createdAt: 'desc' },
    take: 500,
  });
  const entities: Record<string, string> = { PRODUCT: '상품', VARIANT: '옵션', ORDER: '주문', ORDER_ITEM: '주문 상품', PAYMENT: '결제', EXPENSE: '비용', FEE_RULE: '수수료 규칙', SHIPPING_POLICY: '배송 정책', PERIOD: '회계 기간' };
  const fields: Record<string, string> = {
    purchaseCost: '매입원가', manufacturingCost: '제조원가', packagingCost: '포장원가', additionalCost: '추가 원가',
    actualShippingCost: '실제 택배비', jejuShippingCost: '제주 추가비', remoteShippingCost: '도서산간 추가비',
    returnShippingCost: '반품 택배비', exchangeShippingCost: '교환 택배비', platformFee: '채널 수수료',
    otherVariableCost: '기타 변동비', refundedAmount: '환불액', refundCostReturned: '회수 원가',
    actualFee: '실제 PG 수수료', actualSettlementAmount: '실제 정산액', amount: '금액',
    rateBasisPoints: '수수료율(1/100%)', fixedFee: '건당 수수료',
    purchaseCostSnapshot: '주문 당시 매입원가', manufacturingCostSnapshot: '주문 당시 제조원가',
    packagingCostSnapshot: '주문 당시 포장원가', additionalCostSnapshot: '주문 당시 추가원가',
    costEffectiveAt: '원가 적용일', costEffectiveAtSnapshot: '주문 원가 적용일', settledAt: '정산일',
    price: '판매가격', baseFee: '기본 배송비', freeThreshold: '무료배송 기준',
    jejuSurcharge: '제주 추가비', remoteSurcharge: '도서산간 추가비', returnFee: '반품 배송비',
    exchangeFee: '교환 배송비', status: '회계 마감 상태',
  };
  return <>
    <div className="admin-heading"><div><p className="eyebrow">ACCOUNTING AUDIT</p><h1>회계 변경 이력</h1><p className="muted">원가·배송원가·수수료·환불·비용 보정 변경 이력입니다.</p></div></div>
    <p className="muted">최근 500건 표시</p>
    {logs.length ? <div className="table-wrap"><table><thead><tr><th>변경일</th><th>수정자</th><th>대상</th><th>항목</th><th>변경 전</th><th>변경 후</th><th>사유</th></tr></thead><tbody>
      {logs.map(log => <tr key={log.id}><td>{log.createdAt.toLocaleString('ko-KR', { timeZone: 'Asia/Seoul' })}</td><td>{log.actor.name}<small className="admin-date">{log.actor.accountId ?? ''}</small></td><td>{entities[log.entityType] ?? log.entityType}<small className="admin-date">{log.entityId}</small></td><td>{fields[log.field] ?? log.field}</td><td>{log.oldText ?? (log.oldValue === null ? '미등록' : won(log.oldValue))}</td><td>{log.newText ?? (log.newValue === null ? '미등록' : won(log.newValue))}</td><td>{log.reason}</td></tr>)}
    </tbody></table></div> : <p className="admin-empty">회계 보정 이력이 없습니다.</p>}
  </>;
}
