import Link from 'next/link';
import { pageUser } from '@/lib/page-user';
import { db } from '@/lib/db';
import { ActionForm } from '@/components/action-form';
import { won } from '@/lib/catalog';

export const dynamic = 'force-dynamic';

export default async function AccountingSettlementsPage() {
  await pageUser('ADMIN');
  const [payments, rules] = await Promise.all([
    db.payment.findMany({
      include: { order: { select: { id: true, user: { select: { name: true } } } } },
      orderBy: { approvedAt: 'desc' },
      take: 300,
    }),
    db.paymentFeeRule.findMany({ orderBy: { method: 'asc' } }),
  ]);
  return <>
    <div className="admin-heading"><div><p className="eyebrow">PAYMENT SETTLEMENT</p><h1>결제수수료 · PG 정산</h1><p className="muted">예상 수수료와 실제 정산 파일/PG 자료에서 확인한 값은 구분해서 저장합니다.</p></div><Link className="button" href="/api/admin/accounting/export?type=settlements">CSV 다운로드</Link></div>
    <section className="admin-card"><h2>예상 수수료 규칙</h2><p className="muted">저장 이후 결제되는 주문에만 적용됩니다. 실제 수수료율은 계약 조건과 정산 자료로 확인하세요.</p>
      <div className="accounting-fee-rules">{rules.map(rule => <div className="accounting-fee-rule" key={rule.id}><strong>{rule.method === 'DEFAULT' ? '기본 결제수단' : rule.method}</strong><span>{(rule.rateBasisPoints / 100).toFixed(2)}% + {won(rule.fixedFee)}</span></div>)}</div>
      <ActionForm endpoint="/api/admin/accounting/fee-rule" fields={[
        { name: 'method', label: '결제수단 명칭 (기본 규칙은 DEFAULT)', maxLength: 80 },
        { name: 'ratePercent', label: '비율 (%)', type: 'number', step: 0.01 },
        { name: 'fixedFee', label: '건당 고정 수수료 (원)', type: 'number', value: 0 },
        { name: 'reason', label: '변경 사유', maxLength: 500 },
      ]} label="수수료 규칙 저장" />
    </section>
    <p className="muted">결제 {payments.length}건 · 최신 300건 표시</p>
    {payments.length ? <div className="table-wrap"><table><thead><tr><th>결제일 / 주문</th><th>고객</th><th>결제수단</th><th>결제금액</th><th>예상 수수료 / 정산</th><th>실제 수수료 / 정산</th><th>차액 / 상태</th><th>실제 내역 입력</th></tr></thead><tbody>
      {payments.map(payment => {
        const settlementDifference = payment.actualSettlementAmount === null ? null : payment.actualSettlementAmount - (payment.amount - (payment.actualFee ?? payment.estimatedFee ?? 0));
        return <tr key={payment.id}>
          <td>{payment.approvedAt.toLocaleDateString('ko-KR')}<small className="admin-date">{payment.order.id}</small></td>
          <td>{payment.order.user.name}</td><td>{payment.method}</td><td>{won(payment.amount)}</td>
          <td>{payment.estimatedFee === null ? '규칙 없음' : <>{won(payment.estimatedFee)}<small className="admin-date">예상 정산 {payment.estimatedSettlementAmount === null ? '—' : won(payment.estimatedSettlementAmount)}</small></>}</td>
          <td>{payment.actualFee === null ? '미입력' : <>{won(payment.actualFee)}<small className="admin-date">실제 정산 {payment.actualSettlementAmount === null ? '—' : won(payment.actualSettlementAmount)}</small></>}</td>
          <td className={payment.settlementStatus === 'MISMATCH' ? 'accounting-negative' : ''}>{settlementDifference === null ? payment.settlementStatus === 'EXPECTED' ? '정산 예정' : payment.settlementStatus : <>{won(settlementDifference)}<small className="admin-date">{payment.settlementStatus === 'MISMATCH' ? '불일치' : '완료'}</small></>}</td>
          <td><details className="accounting-edit"><summary>정산 입력</summary><ActionForm endpoint="/api/admin/accounting/settlement" hidden={{ paymentId: payment.id }} fields={[
            { name: 'actualFee', label: '실제 수수료(원)', type: 'number' },
            { name: 'actualSettlementAmount', label: '실제 정산액(원)', type: 'number' },
            { name: 'settledAt', label: '정산일', type: 'date', value: payment.settledAt?.toISOString().slice(0, 10) ?? payment.approvedAt.toISOString().slice(0, 10) },
            { name: 'reason', label: '자료/수정 사유', maxLength: 500 },
          ]} label="정산 저장" /></details></td>
        </tr>;
      })}
    </tbody></table></div> : <p className="admin-empty">결제 내역이 없습니다.</p>}
    <p className="muted">실제 정산 입력은 PG 정산 자료와 대조하여 진행하세요. 미정산 차액은 결제 금액 - 실제 수수료와 실제 입금액의 차이입니다. 자동 PG 정산 API 연동은 아직 설정되어 있지 않습니다.</p>
  </>;
}
