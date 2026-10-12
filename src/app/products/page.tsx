import { Catalog } from '@/components/catalog-view';
export const dynamic = 'force-dynamic';
export default async function Page({ searchParams }: {
    searchParams: Promise<{
        q?: string;
        sort?: string;
    }>;
}) { const p = await searchParams; return <Catalog title="제주의 모든 맛" q={p.q?.slice(0, 100)} sort={p.sort}/>; }
