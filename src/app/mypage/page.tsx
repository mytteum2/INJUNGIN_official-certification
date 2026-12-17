import Link from "next/link";
import { all } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { changePassword, updateProfile, withdrawAccount } from "@/app/actions";

type Post = { id: number; title: string; status: string; updated_at: string };
type Comment = { id: number; post_id: number; body: string; created_at: string; title: string | null };
type Quote = { id: number; company: string; title: string | null; post_id: number; created_at: string };
type Claim = { id: number; title: string | null; post_id: number; status: string; created_at: string };
const status: Record<string, string> = { approved: "승인", pending: "대기", rejected: "반려" };

export default async function Page({ searchParams }: { searchParams: Promise<{ e?: string; updated?: string }> }) {
  const user = await requireUser();
  const { e, updated } = await searchParams;
  const posts = all<Post>("SELECT id,title,status,updated_at FROM posts WHERE author_id=? ORDER BY updated_at DESC,id DESC", user.id);
  const comments = all<Comment>(
    `SELECT c.id,c.post_id,c.body,c.created_at,CASE WHEN p.status='approved' OR p.author_id=? THEN p.title END AS title
     FROM comments c JOIN posts p ON p.id=c.post_id WHERE c.author_id=? ORDER BY c.id DESC`, user.id, user.id,
  );
  const quotes = user.role === "user" ? all<Quote>(
    `SELECT q.id,q.post_id,q.created_at,u.company,CASE WHEN p.status='approved' THEN p.title END AS title
     FROM quote_requests q JOIN posts p ON p.id=q.post_id JOIN users u ON u.id=q.contractor_id
     WHERE q.user_id=? AND q.created_at > datetime('now','-6 months') ORDER BY q.id DESC`, user.id,
  ) : [];
  const claims = user.role === "user" ? all<Claim>(
    `SELECT c.id,c.post_id,c.status,c.created_at,CASE WHEN p.status='approved' THEN p.title END AS title
     FROM owner_claims c JOIN posts p ON p.id=c.post_id WHERE c.user_id=? ORDER BY c.id DESC`, user.id,
  ) : [];
  return (
    <>
      <h1>마이페이지</h1>
      {e && <div className="err" role="alert">{e}</div>}
      {updated === "1" && <div className="note">정보를 변경했습니다.</div>}
      <h2>개인정보</h2>
      <div className="card">
        <p>이메일: {user.email}<br />이름: {user.real_name ?? "인증 전"}</p>
        <p className="muted">이메일과 실명 변경은 본인 확인 서비스 연동 후 제공됩니다.</p>
        {user.role === "contractor" && (
          <form action={updateProfile}>
            <label htmlFor="company">업체명</label><input id="company" name="company" defaultValue={user.company} maxLength={100} required />
            <label htmlFor="trade">전문 분야</label><input id="trade" name="trade" defaultValue={user.trade} maxLength={100} />
            <p><button>업체 정보 변경</button></p>
          </form>
        )}
      </div>
      <h2>비밀번호 변경</h2>
      <form className="card" action={changePassword}>
        <label htmlFor="current-password">현재 비밀번호</label><input id="current-password" name="current_password" type="password" autoComplete="current-password" required />
        <label htmlFor="new-password">새 비밀번호 (8자 이상)</label><input id="new-password" name="new_password" type="password" autoComplete="new-password" minLength={8} maxLength={200} required />
        <label htmlFor="confirm-password">새 비밀번호 확인</label><input id="confirm-password" name="confirm_password" type="password" autoComplete="new-password" minLength={8} maxLength={200} required />
        <p><button>비밀번호 변경</button></p>
      </form>
      <h2>작성한 시공 이력</h2>
      {posts.length ? posts.map((p) => <p className="card" key={p.id}><Link href={`/posts/${p.id}`}>{p.title}</Link> · {status[p.status] ?? p.status} · {p.updated_at.slice(0, 10)}</p>) : <p className="muted">작성한 시공 이력이 없습니다.</p>}
      <h2>작성한 댓글</h2>
      {comments.length ? comments.map((c) => <div className="card" key={c.id}><strong>{c.title ? <Link href={`/posts/${c.post_id}`}>{c.title}</Link> : "비공개 게시글"}</strong><p style={{ whiteSpace: "pre-wrap" }}>{c.body}</p><span className="muted">{c.created_at.slice(0, 10)}</span></div>) : <p className="muted">작성한 댓글이 없습니다.</p>}
      {user.role === "user" && <>
        <h2>견적 신청한 업체</h2>
        {quotes.length ? quotes.map((q) => <p className="card" key={q.id}>{q.company} · {q.title ? <Link href={`/posts/${q.post_id}`}>{q.title}</Link> : "비공개 게시글"} · {q.created_at.slice(0, 10)}</p>) : <p className="muted">견적 신청 내역이 없습니다.</p>}
        <h2>집주인 인증 신청 내역</h2>
        {claims.length ? claims.map((c) => <p className="card" key={c.id}>{c.title ? <Link href={`/posts/${c.post_id}`}>{c.title}</Link> : "비공개 게시글"} · {status[c.status] ?? c.status} · {c.created_at.slice(0, 10)}</p>) : <p className="muted">집주인 인증 신청 내역이 없습니다.</p>}
      </>}
      {user.role === "contractor" && <><h2>견적 신청 접수 현황</h2><p><Link className="btn ghost" href="/quotes">업체 견적 신청 내역 보기</Link></p></>}
      {user.role !== "admin" && <>
        <h2>회원 탈퇴</h2>
        <form className="card" action={withdrawAccount}>
          <p>탈퇴하면 계정은 사용할 수 없으며 작성한 이력과 댓글은 작성자 정보 없이 유지됩니다. 직접 작성한 내용 안의 개인정보는 자동으로 삭제되지 않습니다. 견적 신청 정보는 신청일로부터 6개월간 보관됩니다. 집주인 인증 신청과 증빙은 삭제됩니다.</p>
          <label htmlFor="withdraw-password">현재 비밀번호</label><input id="withdraw-password" name="password" type="password" autoComplete="current-password" required />
          <label className="quote-consent"><input type="checkbox" name="confirm" value="yes" required /> 위 내용을 확인하고 탈퇴합니다.</label>
          <p><button className="danger">회원 탈퇴</button></p>
        </form>
      </>}
    </>
  );
}
