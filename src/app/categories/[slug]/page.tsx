import { notFound } from 'next/navigation';
import { Catalog } from '@/components/catalog-view';
import { categories } from '@/lib/catalog';
import { db } from '@/lib/db';
export const dynamic = 'force-dynamic';
export default async function Page({ params, searchParams }: {
    params: Promise<{
        slug: string;
    }>;
    searchParams: Promise<{
        q?: string;
        sort?: string;
    }>;
}) { const { slug } = await params; const category = process.env.DATABASE_URL
  ? ((await db.category.findUnique({ where: { slug } }).catch(() => null)) ??
    categories.find((c) => c.slug === slug))
  : categories.find((c) => c.slug === slug); if (!category)
    notFound(); const p = await searchParams; return <Catalog title={category.name} category={slug} q={p.q?.slice(0, 100)} sort={p.sort}/>; }
