import Link from "next/link";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { all } from "@/lib/db";

type Quote = { id: number; post_id: number; title: string; name: string; phone: string; address: string; created_at: string };

export default async function Page() {
  const user = await requireUser();
  if (user.role !== "contractor") redirect("/");
  const quotes = all<Quote>(
    `SELECT q.id, q.post_id, p.title, q.name, q.phone, q.address, q.created_at
     FROM quote_requests q JOIN posts p ON p.id=q.post_id
     WHERE q.contractor_id=? AND q.created_at > datetime('now','-6 months')
     ORDER BY q.created_at DESC, q.id DESC`, user.id,
  );
  return (
    <>
      <h1>견적 신청 내역</h1>
      {quotes.length === 0 && <p className="muted">접수된 견적 신청이 없습니다.</p>}
      {quotes.map((q) => (
        <article className="card" key={q.id}>
          <strong><Link href={`/posts/${q.post_id}`}>{q.title}</Link></strong>
          <p>신청자: {q.name}<br />휴대폰: {q.phone}<br />공사 주소: {q.address}</p>
          <p className="muted">신청일: {q.created_at} (UTC)</p>
        </article>
      ))}
    </>
  );
}
