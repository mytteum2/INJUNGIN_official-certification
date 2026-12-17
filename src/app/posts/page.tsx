import PostListing from "@/components/PostListing";

export default async function Page({ searchParams }: { searchParams: Promise<{ q?: string; r?: string; page?: string }> }) {
  return <><h1>시공 이력</h1><PostListing search={await searchParams} /></>;
}
