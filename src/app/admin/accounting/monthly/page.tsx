import { PeriodReport } from '../period-report';

export const dynamic = 'force-dynamic';

export default function MonthlyAccountingPage({ searchParams }: { searchParams: Promise<{ year?: string; month?: string; view?: string }> }) {
  return <PeriodReport kind="month" searchParams={searchParams} />;
}
