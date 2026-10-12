import { pageUser } from '@/lib/page-user';
import { db } from '@/lib/db';
import { ShippingManager } from '../shipping-manager';

export const dynamic = 'force-dynamic';

type PolicyValues = { baseFee: number; freeThreshold: number; jejuSurcharge: number; remoteSurcharge: number; returnFee: number; exchangeFee: number };

function readPolicy(payload: unknown): PolicyValues {
  if (!payload || typeof payload !== 'object' || !('after' in payload)) {
    return { baseFee: 0, freeThreshold: 0, jejuSurcharge: 0, remoteSurcharge: 0, returnFee: 0, exchangeFee: 0 };
  }
  return payload.after as PolicyValues;
}

export default async function BulkShippingPage() {
  await pageUser('ADMIN');
  const [policy, changes] = await Promise.all([
    db.accountingShippingPolicy.findUniqueOrThrow({ where: { id: 'default' } }),
    db.accountingBulkChange.findMany({
      where: { kind: 'SHIPPING' },
      include: { actor: { select: { name: true, accountId: true } } },
      orderBy: { createdAt: 'desc' },
      take: 100,
    }),
  ]);
  return <>
    <div className="admin-heading"><div><p className="eyebrow">BULK SHIPPING MANAGEMENT</p><h1>배송비 일괄관리</h1><p className="muted">기본 배송비와 무료배송 기준은 신규 주문에 반영되며, 기존 주문의 주문 당시 배송료는 변경하지 않습니다.</p></div></div>
    <p className="notice">현재 주문서에는 지역별 제주/도서산간 판별, 상품별 배송 정책, 배송비 분리 계산, 반품/교환 workflow가 연결되어 있지 않습니다. 해당 surcharge 값은 회계 설정값으로 저장될 뿐 신규 청구 배송료에는 아직 합산되지 않습니다.</p>
    <ShippingManager
      policy={{ baseFee: policy.baseFee, freeThreshold: policy.freeThreshold, jejuSurcharge: policy.jejuSurcharge, remoteSurcharge: policy.remoteSurcharge, returnFee: policy.returnFee, exchangeFee: policy.exchangeFee }}
      history={changes.map(change => ({
        id: change.id,
        description: change.description,
        status: change.status,
        createdAt: change.createdAt.toISOString(),
        actor: change.actor.accountId ?? change.actor.name,
        values: readPolicy(change.payload),
      }))}
    />
  </>;
}
