import { notFound, redirect } from "next/navigation";
import PostForm from "@/components/PostForm";
import { requireContractor } from "@/lib/auth";
import { loadPost } from "@/lib/posts";
import { richHtml } from "@/lib/html";
import { savePost } from "../../../actions";

export default async function Page({
  params, searchParams,
}: { params: Promise<{ id: string }>; searchParams: Promise<{ e?: string }> }) {
  const user = await requireContractor();
  const id = Number((await params).id);
  const data = Number.isInteger(id) ? loadPost(id) : null;
  if (!data) notFound();
  if (data.post.author_id !== user.id) redirect(`/posts/${id}`);
  const { post, schedule, works, as, portfolio } = data;
  const { e } = await searchParams;
  // 예전 방식(텍스트+별도 사진) 기록은 편집기용 HTML로 변환
  const editWorks = works.map((w) => ({
    category: w.category,
    worked_on: w.worked_on,
    content: richHtml(w.content) + w.photos.map((p) => `<img src="/uploads/${p.file}" alt="">`).join(""),
  }));
  const img = (list: { file: string }[]) => list.map((p) => `<img src="/uploads/${p.file}" alt="">`).join("");
  const editAs = as.map((a) => ({
    reported_on: a.reported_on, issue: a.issue, status: a.status, resolved_on: a.resolved_on,
    action: richHtml(a.action) + img(a.photos),
  }));
  const pfHtml = (post.portfolio_summary ? richHtml(post.portfolio_summary) : "") + img(portfolio);
  return (
    <>
      <h1>시공 기록 수정</h1>
      {post.status === "approved" && <p className="note">수정 후 저장하면 관리자 재승인이 완료될 때까지 일반 사용자에게 보이지 않습니다.</p>}
      {e && <div className="err">{e}</div>}
      <PostForm
        action={savePost}
        init={{
          id: post.id, title: post.title, apt_name: post.apt_name, address: post.address, unit_info: post.unit_info,
          pyeong: post.pyeong, started_on: post.started_on, finished_on: post.finished_on,
          portfolio_summary: pfHtml,
          schedule: schedule.map(({ name, start_on, end_on, note }) => ({ name, start_on, end_on, note })),
          works: editWorks, as: editAs,
        }}
      />
    </>
  );
}
