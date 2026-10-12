import { PeriodReport } from '../period-report';

export const dynamic = 'force-dynamic';

export default function QuarterlyAccountingPage({ searchParams }: { searchParams: Promise<{ year?: string; quarter?: string }> }) {
  return <PeriodReport kind="quarter" searchParams={searchParams} />;
}
