import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { get } from "@/lib/db";
import { requestQuote } from "@/app/actions";

export default async function Page({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ e?: string; ok?: string }>;
}) {
  const user = await requireUser();
  if (user.role !== "user") redirect("/");
  const id = Number((await params).id);
  const post = Number.isSafeInteger(id) && id > 0
    ? get<{ title: string; company: string }>(
      "SELECT p.title, u.company FROM posts p JOIN users u ON u.id=p.author_id WHERE p.id=? AND p.status='approved'", id,
    ) : undefined;
  if (!post) notFound();
  const { e, ok } = await searchParams;
  return (
    <div className="card" style={{ maxWidth: 520, margin: "0 auto" }}>
      <h1>견적 신청</h1>
      <p>{post.company} 업체에 상담을 신청합니다.</p>
      {ok === "1" ? (
        <><p className="note">견적 신청이 접수되었습니다. 업체에서 신청 내용을 확인할 수 있습니다.</p><Link href={`/posts/${id}`}>시공 이력으로 돌아가기</Link></>
      ) : (
        <form action={requestQuote}>
          {e && <div className="err" role="alert">{e}</div>}
          <input type="hidden" name="post_id" value={id} />
          <label htmlFor="quote-name">이름</label><input id="quote-name" name="name" maxLength={50} required autoComplete="name" />
          <label htmlFor="quote-phone">휴대폰 번호</label><input id="quote-phone" name="phone" type="tel" maxLength={20} required autoComplete="tel" />
          <label htmlFor="quote-address">공사할 곳 주소</label><input id="quote-address" name="address" maxLength={300} required autoComplete="street-address" />
          <label className="quote-consent"><input name="consent" type="checkbox" value="yes" required /> 개인정보 수집·이용 및 업체 제공에 동의합니다. (필수)</label>
          <p className="muted">수집 항목: 이름, 휴대폰 번호, 공사 주소 · 목적: 견적 상담 · 제공받는 자: {post.company} · 보관 기간: 신청일로부터 6개월</p>
          <p><button>견적 신청하기</button></p>
        </form>
      )}
    </div>
  );
}
