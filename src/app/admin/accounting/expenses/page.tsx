import Link from 'next/link';
import { pageUser } from '@/lib/page-user';
import { db } from '@/lib/db';
import { ActionForm } from '@/components/action-form';
import { won } from '@/lib/catalog';
import { dateString, daysBefore, expenseCategoryLabels, expenseKindLabels, expensesBetween } from '@/lib/accounting';

export const dynamic = 'force-dynamic';

export default async function AccountingExpensesPage({ searchParams }: { searchParams: Promise<{ from?: string; to?: string }> }) {
  await pageUser('ADMIN');
  const query = await searchParams;
  const [{ now }] = await db.$queryRaw<Array<{ now: Date }>>`SELECT CURRENT_TIMESTAMP AS now`;
  const to = query.to && /^\d{4}-\d{2}-\d{2}$/.test(query.to) ? new Date(`${query.to}T23:59:59.999Z`) : now;
  const from = query.from && /^\d{4}-\d{2}-\d{2}$/.test(query.from) ? new Date(`${query.from}T00:00:00.000Z`) : daysBefore(to, 29);
  const expenses = await expensesBetween(from, to);
  return <>
    <div className="admin-heading"><div><p className="eyebrow">OPERATING EXPENSES</p><h1>비용 관리</h1><p className="muted">고정비·변동비를 발생일 기준으로 기록합니다. 반복 표시는 자동 결제가 아니라 참고 정보입니다.</p></div><Link className="button" href={`/api/admin/accounting/export?type=expenses&from=${dateString(from)}&to=${dateString(to)}`}>CSV 다운로드</Link></div>
    <form className="admin-history-filter" method="get"><label>시작일<input name="from" type="date" defaultValue={dateString(from)} /></label><label>종료일<input name="to" type="date" defaultValue={dateString(to)} /></label><button>기간 조회</button></form>
    <section className="admin-card"><h2>비용 등록</h2><ActionForm endpoint="/api/admin/accounting/expense" fields={[
      { name: 'name', label: '비용명', maxLength: 120 },
      { name: 'category', label: '비용 분류', options: Object.entries(expenseCategoryLabels).map(([value, label]) => ({ value, label })) },
      { name: 'kind', label: '비용 성격', options: Object.entries(expenseKindLabels).map(([value, label]) => ({ value, label })) },
      { name: 'amount', label: '금액(원)', type: 'number' },
      { name: 'occurredAt', label: '발생일', type: 'date', value: dateString(now) },
      { name: 'recurring', label: '반복 비용으로 표시', type: 'checkbox' },
      { name: 'memo', label: '메모', type: 'textarea', required: false, maxLength: 1000 },
    ]} label="비용 등록" /></section>
    <p className="muted">기간 비용 합계 {won(expenses.reduce((sum, expense) => sum + expense.amount, 0))} · {expenses.length}건{expenses.length === 10_000 ? ' · 조회 한도 10,000건에 도달했을 수 있습니다.' : ''}</p>
    <div className="table-wrap"><table><thead><tr><th>발생일</th><th>비용명</th><th>분류</th><th>구분</th><th>금액</th><th>반복</th><th>메모</th><th>보정</th></tr></thead><tbody>
      {expenses.map(expense => <tr key={expense.id}><td>{expense.occurredAt.toLocaleDateString('ko-KR')}</td><td>{expense.name}</td><td>{expenseCategoryLabels[expense.category]}</td><td>{expenseKindLabels[expense.kind]}</td><td>{won(expense.amount)}</td><td>{expense.recurring ? '반복(참고)' : '일회성'}</td><td>{expense.memo || '—'}</td><td><details className="accounting-edit"><summary>금액 수정</summary><ActionForm endpoint="/api/admin/accounting/expense-amount" hidden={{ id: expense.id }} fields={[
        { name: 'amount', label: '수정 금액(원)', type: 'number', value: expense.amount },
        { name: 'reason', label: '수정 사유', maxLength: 500 },
      ]} label="수정 저장" /></details></td></tr>)}
    </tbody></table></div>
    {!expenses.length && <p className="admin-empty">선택한 기간에 등록된 비용이 없습니다.</p>}
  </>;
}
