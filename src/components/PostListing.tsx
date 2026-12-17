import Link from "next/link";
import { all } from "@/lib/db";
import { currentUser } from "@/lib/auth";
import { extractFiles } from "@/lib/html";
import { REGIONS } from "@/lib/regions";

type Row = {
  id: number; title: string; apt_name: string; address: string; pyeong: number; status: string;
  updated_at: string; company: string; real_name: string | null; as_count: number; comment_count: number; photo: string | null; pf: string;
};

const LABEL: Record<string, string> = { pending: "승인 대기", rejected: "반려" };

export default async function PostListing({ search, preview = false }: {
  search: { q?: string; r?: string; page?: string }; preview?: boolean;
}) {
  const q = typeof search.q === "string" ? search.q.trim().slice(0, 100) : "";
  const region = typeof search.r === "string" && Object.hasOwn(REGIONS, search.r) ? search.r : "";
  const n = typeof search.page === "string" ? Number(search.page) : 1;
  const page = !preview && Number.isSafeInteger(n) && n > 0 && n <= 1_000_000 ? n : 1;
  const limit = preview ? 5 : 20;
  const like = `%${q.replace(/[%_\\]/g, "\\$&")}%`;
  const user = await currentUser();
  const vis = user?.role === "admin" ? "1=1" : "(p.status = 'approved' OR p.author_id = ?)";
  const regionSql = region ? ` AND (${REGIONS[region].map(() => "p.address LIKE ?").join(" OR ")})` : "";
  const rows = all<Row>(
    `SELECT p.id, p.title, p.apt_name, p.address, p.pyeong, p.status, p.updated_at, u.company, u.real_name, p.portfolio_summary AS pf,
       (SELECT COUNT(*) FROM as_records a WHERE a.post_id = p.id) AS as_count,
       (SELECT COUNT(*) FROM comments c WHERE c.post_id = p.id) AS comment_count,
       (SELECT file FROM portfolio_photos pf WHERE pf.post_id = p.id ORDER BY pf.sort, pf.id LIMIT 1) AS photo
     FROM posts p JOIN users u ON u.id = p.author_id
     WHERE ${vis} AND (? = '' OR p.apt_name LIKE ? ESCAPE '\\' OR p.address LIKE ? ESCAPE '\\' OR p.title LIKE ? ESCAPE '\\')${regionSql}
     ORDER BY ${preview ? "p.created_at" : "p.updated_at"} DESC, p.id DESC LIMIT ? OFFSET ?`,
    ...(user?.role === "admin" ? [] : [user?.id ?? 0]), q, like, like, like,
    ...(region ? REGIONS[region].map((k) => `${k}%`) : []),
    limit + 1, (page - 1) * limit,
  );
  const href = (r: string, pageNumber = 1) => {
    const p = new URLSearchParams();
    if (q) p.set("q", q);
    if (r) p.set("r", r);
    if (pageNumber > 1) p.set("page", String(pageNumber));
    const s = p.toString();
    return s ? `/posts?${s}#list` : "/posts#list";
  };
  const posts = rows.slice(0, limit).map((r) => ({ ...r, photo: extractFiles(r.pf)[0] ?? r.photo }));
  return (
    <>
      <h2 id="list">{preview ? "최신 시공 이력" : "시공 이력 검색"}</h2>
      <form action="/posts" className="inline card">
        <input name="q" defaultValue={q} placeholder="아파트명 · 주소 · 제목으로 검색" />
        {region && <input type="hidden" name="r" value={region} />}
        <button>검색</button>
      </form>
      <div className="regions">
        <Link href={href("")} className={`chip${region ? "" : " on"}`}>전체</Link>
        {Object.keys(REGIONS).map((r) => (
          <Link key={r} href={href(r)} className={`chip${region === r ? " on" : ""}`}>{r}</Link>
        ))}
      </div>
      {posts.length === 0 && <p className="muted">{region ? `${region} 지역에 등록된 시공 기록이 없습니다.` : "등록된 시공 기록이 없습니다."}</p>}
      {posts.map((p) => (
        <Link key={p.id} href={`/posts/${p.id}`} className="card" style={{ display: "flex", gap: 14, color: "inherit" }}>
          {p.photo && <img src={`/uploads/${p.photo}`} alt="" width={110} height={84} style={{ objectFit: "cover", borderRadius: 8 }} />}
          <div>
            <strong>{p.title}</strong>{p.status !== "approved" && <span className="tag s-접수">{LABEL[p.status]}</span>}
            <div className="muted">{p.apt_name} · {p.pyeong}평 · {p.address}</div>
            <div className="muted">
              시공: {p.company} ({p.real_name ?? "-"}) · 수정 {p.updated_at.slice(0, 10)}
              {p.as_count > 0 && <> · <span className="tag">A/S {p.as_count}건</span></>}
              {" · "}<span className="tag">댓글 {p.comment_count}개</span>
            </div>
          </div>
        </Link>
      ))}
      {preview ? <p><Link className="btn ghost" href="/posts">시공 이력 전체 보기</Link></p> : (
        <nav className="inline" aria-label="시공 이력 페이지">
          {page > 1 && <Link className="btn ghost" href={href(region, page - 1)}>이전</Link>}
          <span>{page}페이지</span>
          {rows.length > limit && <Link className="btn ghost" href={href(region, page + 1)}>다음</Link>}
        </nav>
      )}
    </>
  );
}
