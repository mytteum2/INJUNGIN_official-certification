import { PeriodReport } from '../period-report';

export const dynamic = 'force-dynamic';

export default function AnnualAccountingPage({ searchParams }: { searchParams: Promise<{ year?: string }> }) {
  return <PeriodReport kind="annual" searchParams={searchParams} />;
}
