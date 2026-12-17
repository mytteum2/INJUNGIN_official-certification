import Link from "next/link";
import { all } from "@/lib/db";
import { maskName } from "@/lib/blacklist";
import { REGIONS } from "@/lib/regions";

type Report = { id: number; company: string; representative: string; region: string; category: string; public_summary: string; reviewed_at: string };

export default async function Page({ searchParams }: { searchParams: Promise<{ q?: string; r?: string }> }) {
  const params = await searchParams;
  const q = typeof params.q === "string" ? params.q.trim().slice(0, 100) : "";
  const region = typeof params.r === "string" && Object.hasOwn(REGIONS, params.r) ? params.r : "";
  const reports = all<Report>(
    "SELECT id,company,representative,region,category,public_summary,reviewed_at FROM blacklist_reports WHERE status='approved' ORDER BY reviewed_at DESC,id DESC",
  ).map((r) => ({ ...r, company: maskName(r.company), representative: maskName(r.representative) }))
    .filter((r) => (!region || r.region === region) && (!q || r.company.toLowerCase().includes(q.toLowerCase()) || r.representative.toLowerCase().includes(q.toLowerCase())));
  return (
    <>
      <h1>블랙리스트 업체 조회</h1>
      <p className="note">관리자가 검토한 제보의 공개 요약입니다. 제보 내용은 확정된 사실이나 법적 판단을 뜻하지 않습니다. 업체와 대표자 정보는 일부만 표시합니다.</p>
      <form className="card inline" action="/blacklist">
        <input name="q" defaultValue={q} placeholder="가려진 업체명 또는 대표자명" aria-label="가려진 업체명 또는 대표자명" />
        <select name="r" defaultValue={region} aria-label="지역"><option value="">전체 지역</option>{Object.keys(REGIONS).map((r) => <option key={r}>{r}</option>)}</select>
        <button>조회</button>
      </form>
      <p><Link className="btn" href="/blacklist/report">업체 제보하기</Link></p>
      {reports.length === 0 && <p className="muted">공개된 제보가 없습니다.</p>}
      {reports.map((r) => <article className="card" key={r.id}>
        <strong>{r.company}</strong> · {r.region} 지역 · 대표 {r.representative}
        <p><span className="tag">{r.category}</span> <span className="muted">공개 {r.reviewed_at.slice(0, 10)}</span></p>
        <p style={{ whiteSpace: "pre-wrap" }}>{r.public_summary}</p>
      </article>)}
    </>
  );
}
