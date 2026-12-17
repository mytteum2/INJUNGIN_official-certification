import Link from "next/link";
import { notFound } from "next/navigation";
import { currentUser, type User } from "@/lib/auth";
import { all, get } from "@/lib/db";
import { richHtml, isEmptyHtml } from "@/lib/html";
import { loadPost } from "@/lib/posts";
import ScheduleCalendar from "@/components/ScheduleCalendar";
import {
  addComment, deleteComment, deletePost, editComment, requestOwnerClaim,
} from "../../actions";

type Comment = {
  id: number; author_id: number; body: string; kind: string; created_at: string; updated_at: string | null;
  real_name: string | null; company: string; role: string;
};

const mask = (n: string | null) => (n ? n[0] + "○".repeat(Math.max(n.length - 1, 1)) : "-");

function Photos({ list }: { list: { id: number; file: string }[] }) {
  if (!list.length) return null;
  return (
    <div className="photos">
      {list.map((p) => (
        <a key={p.id} href={`/uploads/${p.file}`} target="_blank"><img src={`/uploads/${p.file}`} alt="사진" loading="lazy" /></a>
      ))}
    </div>
  );
}

function CommentItem({ c, user, postAuthor }: { c: Comment; user: User | null; postAuthor: number }) {
  const mine = user?.id === c.author_id;
  const name = c.role === "user" ? mask(c.real_name) : `${c.real_name ?? "-"}${c.company ? ` (${c.company})` : ""}`;
  return (
    <div className={`card cmt ${c.kind}`}>
      <div className="muted">
        {c.kind === "owner" && <span className="tag owner">인증된 집주인</span>}
        {c.kind === "general" && c.author_id === postAuthor && <span className="tag">시공업체(작성자)</span>}
        {c.kind === "general" && c.author_id !== postAuthor && c.role === "contractor" && <span className="tag">다른 업체</span>}
        {c.kind === "general" && c.role === "user" && <span className="tag">일반 회원</span>}
        {name} · {c.created_at.slice(0, 16)}{c.updated_at && " (수정됨)"}
      </div>
      {mine && user?.verified_at ? (
        <>
          <form action={editComment} className="inline">
            <input type="hidden" name="id" value={c.id} />
            <input name="body" defaultValue={c.body} maxLength={2000} required />
            <button className="ghost">수정</button>
          </form>
          <form action={deleteComment}><input type="hidden" name="id" value={c.id} /><button className="link">삭제</button></form>
        </>
      ) : (
        <>
          <p style={{ whiteSpace: "pre-wrap", margin: "6px 0 0" }}>{c.body}</p>
          {user?.role === "admin" && (
            <form action={deleteComment}><input type="hidden" name="id" value={c.id} /><button className="link">삭제(관리자)</button></form>
          )}
        </>
      )}
    </div>
  );
}

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ e?: string }> }) {
  const id = Number((await params).id);
  const data = Number.isInteger(id) ? loadPost(id) : null;
  if (!data) notFound();
  const { post, schedule, works, as, portfolio } = data;
  const { e } = await searchParams;
  const user = await currentUser();
  if (post.status !== "approved" && !(user && (user.role === "admin" || user.id === post.author_id))) notFound();
  const periodOf = (name: string, fallback: string | null) => {
    const m = schedule.find((x) => x.name === name && x.start_on);
    return m ? `${m.start_on} ~ ${m.end_on ?? m.start_on}` : fallback;
  };
  const comments = all<Comment>(
    `SELECT c.*, u.real_name, u.company, u.role FROM comments c JOIN users u ON u.id = c.author_id WHERE c.post_id = ? ORDER BY c.id`, id,
  );
  const ownerComments = comments.filter((c) => c.kind === "owner");
  const generalComments = comments.filter((c) => c.kind !== "owner");
  const claim = user
    ? get<{ status: string }>("SELECT status FROM owner_claims WHERE post_id = ? AND user_id = ?", id, user.id)
    : undefined;
  const mine = user?.id === post.author_id;
  const canDelete = mine || user?.role === "admin";
  const verified = !!user?.verified_at;

  return (
    <>
      <h1>{post.title}</h1>
      {e && <div className="err">{e}</div>}
      {post.status === "pending" && <p className="note">관리자 승인 대기 중입니다. 승인 후 일반 사용자에게 공개됩니다. (작성자·관리자에게만 보이는 상태)</p>}
      {post.status === "rejected" && <div className="err">승인이 반려되었습니다.{post.reject_reason && ` 사유: ${post.reject_reason}`} 수정 후 다시 저장하면 재심사됩니다.</div>}
      <div className="card">
        <p><strong>{post.apt_name}</strong> {post.unit_info} · {post.pyeong}평</p>
        <p className="muted">{post.address}</p>
        <p className="muted">
          공사기간: {post.started_on ?? "-"} ~ {post.finished_on ?? "-"} · 시공: {post.company} ({post.real_name ?? "-"}
          {post.trade && `, ${post.trade}`}) · 작성 {post.created_at.slice(0, 10)}
          {post.updated_at !== post.created_at && <> · 수정 {post.updated_at.slice(0, 10)}</>}
        </p>
        {post.status === "approved" && (!user || user.role === "user") && (
          <Link className="btn" href={user ? `/posts/${id}/quote` : "/login"}>이 업체 견적 신청</Link>
        )}
        {canDelete && (
          <div className="inline">
            {mine && <Link className="btn" href={`/posts/${id}/edit`}>수정</Link>}
            <form action={deletePost}>
              <input type="hidden" name="id" value={id} />
              <button className="danger">삭제</button>
            </form>
          </div>
        )}
      </div>

      <h2>공정표</h2>
      {schedule.length === 0 ? <p className="muted">등록된 공정표가 없습니다.</p> : (
        <ScheduleCalendar key={id} rows={schedule.map(({ id, name, start_on, end_on, note }) => ({ id, name, start_on, end_on, note }))} />
      )}

      <h2>시공 항목 및 내용</h2>
      {works.length === 0 && <p className="muted">시공 내용이 없습니다.</p>}
      {works.map((w) => (
        <div className="card" key={w.id}>
          <span className="tag">{w.category}</span><span className="muted">{periodOf(w.category, w.worked_on)}</span>
          <div className="rich" dangerouslySetInnerHTML={{ __html: richHtml(w.content) }} />
          <Photos list={w.photos} />
        </div>
      ))}

      <h2>🏆 최종 공사 포트폴리오</h2>
      {portfolio.length === 0 && isEmptyHtml(post.portfolio_summary) ? (
        <p className="muted">등록된 포트폴리오가 없습니다.</p>
      ) : (
        <div className="card">
          {!isEmptyHtml(post.portfolio_summary) && <div className="rich" dangerouslySetInnerHTML={{ __html: richHtml(post.portfolio_summary) }} />}
          <Photos list={portfolio} />
        </div>
      )}

      <h2>하자보수(A/S) 내역</h2>
      {as.length === 0 && <p className="muted">A/S 내역이 없습니다.</p>}
      {as.map((a) => (
        <div className="card" key={a.id}>
          <span className={`tag s-${a.status}`}>{a.status}</span><strong>{a.issue}</strong>
          <div className="muted">접수 {a.reported_on ?? "-"}{a.resolved_on && ` · 완료 ${a.resolved_on}`}</div>
          {a.action && <div className="rich" dangerouslySetInnerHTML={{ __html: richHtml(a.action) }} />}
          <Photos list={a.photos} />
        </div>
      ))}

      <h2>🏠 집주인(시공 고객) 후기 {ownerComments.length}</h2>
      <p className="muted">관리자가 시공 사실을 확인한 집주인만 이 영역에 작성할 수 있습니다.</p>
      {ownerComments.length === 0 && <p className="muted">아직 집주인 후기가 없습니다.</p>}
      {ownerComments.map((c) => <CommentItem key={c.id} c={c} user={user} postAuthor={post.author_id} />)}
      {claim?.status === "approved" ? (
        <form action={addComment} className="card">
          <input type="hidden" name="post_id" value={id} />
          <input type="hidden" name="kind" value="owner" />
          <textarea name="body" placeholder="집주인 후기를 남겨 주세요" maxLength={2000} required />
          <p><button>집주인 후기 등록</button></p>
        </form>
      ) : user?.role === "user" && verified ? (
        claim?.status === "pending" ? (
          <p className="note">집주인 인증 심사 중입니다. 승인되면 이 영역에 작성할 수 있습니다.</p>
        ) : (
          <form action={requestOwnerClaim} className="card" encType="multipart/form-data">
            {claim?.status === "rejected" && <div className="err">이전 신청이 반려되었습니다. 증빙을 확인 후 다시 신청해 주세요.</div>}
            <strong>이 시공의 집주인이신가요?</strong>
            <input type="hidden" name="post_id" value={id} />
            <label>증빙 이미지 (계약서·견적서·공사 확인서 등, 개인정보는 가려도 됩니다)</label>
            <input name="proof" type="file" accept="image/jpeg,image/png,image/webp" required />
            <label>메모 (동/호수, 공사 시기 등)</label>
            <input name="memo" maxLength={300} />
            <p><button>집주인 인증 신청</button></p>
            <p className="muted">증빙은 관리자만 열람하며 공개되지 않습니다.</p>
          </form>
        )
      ) : null}

      <h2>💬 일반 댓글 {generalComments.length} <span className="muted">(일반 소비자 · 다른 업체)</span></h2>
      {generalComments.map((c) => <CommentItem key={c.id} c={c} user={user} postAuthor={post.author_id} />)}
      {verified ? (
        <form action={addComment} className="card">
          <input type="hidden" name="post_id" value={id} />
          <input type="hidden" name="kind" value="general" />
          <textarea name="body" placeholder="댓글을 입력하세요" maxLength={2000} required />
          <p><button>댓글 등록</button></p>
        </form>
      ) : (
        <p className="muted">댓글은 <Link href={user ? "/verify" : "/login"}>{user ? "실명인증" : "로그인"}</Link> 후 작성할 수 있습니다.</p>
      )}
    </>
  );
}
