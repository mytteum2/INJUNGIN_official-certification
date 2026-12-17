import Link from "next/link";
import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import PostListing from "@/components/PostListing";

export default async function Home({ searchParams }: { searchParams: Promise<{ q?: string; r?: string }> }) {
  const search = await searchParams;
  if (typeof search.q === "string" || typeof search.r === "string") {
    const p = new URLSearchParams();
    if (search.q) p.set("q", search.q);
    if (search.r) p.set("r", search.r);
    redirect(`/posts${p.size ? `?${p}` : ""}`);
  }
  const user = await currentUser();
  return (
    <>
      <section className="hero">
        <p className="eyebrow">INJEONGIN INTERIOR</p>
        <h1>인테리어의 모든 과정,<br />기록으로 증명합니다.</h1>
        <p>실명 인증된 시공업체가 공정표·시공 사진·하자보수 이력을 남기고, 관리자 승인을 거쳐 공개합니다.</p>
        <div className="cta">
          <Link href={user?.role === "contractor" ? "/posts/new" : "/register?type=contractor"} className="btn">
            {user?.role === "contractor" ? "시공기록 작성" : "업체 입점 신청"}
          </Link>
          <Link href="/posts" className="btn outline">시공 이력 보기</Link>
        </div>
      </section>
      <PostListing search={{}} preview />
    </>
  );
}
