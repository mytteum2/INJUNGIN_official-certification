import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { all } from "@/lib/db";
import { reviewBlacklistReport, reviewOwnerClaim, reviewPost } from "../actions";

type C = { id: number; post_id: number; proof_file: string; memo: string; status: string; created_at: string; title: string; real_name: string | null; email: string };

type U = { id: number; email: string; role: string; real_name: string | null; company: string; verified_at: string | null; created_at: string };
type P = { id: number; title: string; apt_name: string; company: string; created_at: string };
type Report = { id: number; company: string; representative: string; region: string; category: string; detail: string; status: string; public_summary: string; created_at: string; email: string };

export default async function Page({ searchParams }: { searchParams: Promise<{ e?: string }> }) {
  await requireAdmin();
  const { e } = await searchParams;
  const users = all<U>("SELECT id, email, role, real_name, company, verified_at, created_at FROM users ORDER BY id");
  const posts = all<P>("SELECT p.id, p.title, p.apt_name, u.company, p.created_at FROM posts p JOIN users u ON u.id = p.author_id ORDER BY p.id DESC LIMIT 100");
  const claims = all<C>(
    `SELECT oc.id, oc.post_id, oc.proof_file, oc.memo, oc.status, oc.created_at, p.title, u.real_name, u.email
     FROM owner_claims oc JOIN posts p ON p.id = oc.post_id JOIN users u ON u.id = oc.user_id
     ORDER BY (oc.status = 'pending') DESC, oc.id DESC LIMIT 100`,
  );
  const pending = all<P & { status: string }>(
    "SELECT p.id, p.title, p.apt_name, u.company, p.created_at, p.status FROM posts p JOIN users u ON u.id = p.author_id WHERE p.status = 'pending' ORDER BY p.updated_at",
  );
  const reports = all<Report>(
    `SELECT r.*,u.email FROM blacklist_reports r JOIN users u ON u.id=r.reporter_id
     ORDER BY (r.status='pending') DESC,r.id DESC LIMIT 100`,
  );
  return (
    <>
      <h1>관리자</h1>
      {e && <div className="err" role="alert">{e}</div>}
      <h2 id="blacklist-reports">업체 제보 심사</h2>
      <p className="muted">제보 원문은 공개되지 않습니다. 공개 요약의 개인정보, 업체 식별정보와 사실관계를 직접 확인한 후 승인하세요.</p>
      <p><Link href="/blacklist/report">관리자 제보 작성</Link></p>
      {reports.length === 0 && <p className="muted">접수된 제보가 없습니다.</p>}
      {reports.map((r) => (
        <div className="card" key={r.id}>
          <strong>{r.company} / {r.representative}</strong> · {r.region} · {r.category}
          <div className="muted">상태: {r.status} · 제보자: {r.email} · {r.created_at.slice(0, 10)}</div>
          <p style={{ whiteSpace: "pre-wrap" }}>{r.detail}</p>
          <form action={reviewBlacklistReport}>
            <input type="hidden" name="id" value={r.id} />
            <label htmlFor={`summary-${r.id}`}>공개 요약 (실명·연락처·상세 주소 등 삭제)</label>
            <textarea id={`summary-${r.id}`} name="summary" defaultValue={r.public_summary} maxLength={1000} />
            <div className="inline"><button name="decision" value="approve">요약 공개 승인</button><button name="decision" value="reject" className="danger">반려·공개 중지</button></div>
          </form>
        </div>
      ))}
      <h2>게시글 승인 대기 {pending.length}건</h2>
      {pending.length === 0 && <p className="muted">대기 중인 글이 없습니다.</p>}
      {pending.map((p) => (
        <div className="card" key={p.id}>
          <Link href={`/posts/${p.id}`}><strong>{p.title}</strong></Link>{" "}
          <span className="muted">{p.apt_name} · {p.company} · {p.created_at.slice(0, 10)}</span>
          <form action={reviewPost} className="inline">
            <input type="hidden" name="id" value={p.id} />
            <input name="reason" placeholder="반려 사유 (반려 시)" maxLength={300} />
            <button name="decision" value="approve">승인</button>
            <button name="decision" value="reject" className="danger">반려</button>
          </form>
        </div>
      ))}
      <h2>집주인 인증 신청 {claims.filter((c) => c.status === "pending").length}건 대기</h2>
      {claims.length === 0 && <p className="muted">신청 내역이 없습니다.</p>}
      {claims.map((c) => (
        <div className="card" key={c.id}>
          <Link href={`/posts/${c.post_id}`}><strong>{c.title}</strong></Link>{" "}
          <span className={`tag s-${c.status}`}>{c.status}</span>
          <div className="muted">{c.real_name ?? c.email} · {c.created_at.slice(0, 16)} · 메모: {c.memo || "-"}</div>
          <a href={`/proofs/${c.proof_file}`} target="_blank">증빙 보기</a>
          <form action={reviewOwnerClaim} className="inline">
            <input type="hidden" name="id" value={c.id} />
            <button name="decision" value="approve">승인</button>
            <button name="decision" value="reject" className="danger">반려</button>
          </form>
        </div>
      ))}
      <h2>회원 {users.length}명</h2>
      <div className="card" style={{ overflowX: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: ".9rem" }}>
          <thead><tr><th align="left">이메일</th><th align="left">유형</th><th align="left">이름/업체</th><th align="left">실명인증</th><th align="left">가입일</th></tr></thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id}>
                <td>{u.email}</td><td>{u.role}</td><td>{u.real_name ?? "-"}{u.company && ` / ${u.company}`}</td>
                <td>{u.verified_at ? "완료" : "미인증"}</td><td>{u.created_at.slice(0, 10)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <h2>시공 기록 {posts.length}건 (삭제는 상세 페이지에서)</h2>
      {posts.map((p) => (
        <Link key={p.id} href={`/posts/${p.id}`} className="card" style={{ display: "block" }}>
          <strong>{p.title}</strong> <span className="muted">{p.apt_name} · {p.company} · {p.created_at.slice(0, 10)}</span>
        </Link>
      ))}
    </>
  );
}
