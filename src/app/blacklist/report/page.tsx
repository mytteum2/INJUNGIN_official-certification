import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { REGIONS } from "@/lib/regions";
import { REPORT_CATEGORIES } from "@/lib/blacklist";
import { submitBlacklistReport } from "@/app/actions";

export default async function Page({ searchParams }: { searchParams: Promise<{ e?: string; submitted?: string }> }) {
  const user = await requireUser();
  const { e, submitted } = await searchParams;
  const allowed = user.role === "admin" || (user.role === "user" && !!user.verified_at);
  return (
    <>
      <h1>업체 제보</h1>
      {e && <p className="err" role="alert">{e}</p>}
      {submitted === "1" && <p className="note">제보가 접수되었습니다. 관리자 검토 후 공개 여부가 결정됩니다.</p>}
      {!allowed ? <p>제보는 실명인증한 일반 회원만 가능합니다. {!user.verified_at && <Link href="/verify">실명인증하기</Link>}</p> : (
        <form action={submitBlacklistReport} className="card">
          <p>제보 원문과 실제 업체 정보는 관리자만 확인합니다. 허위 제보를 삼가고 확인 가능한 사실을 작성해 주세요.</p>
          <label htmlFor="report-company">업체명 (관리자 확인용)</label><input id="report-company" name="company" maxLength={100} required />
          <label htmlFor="report-representative">대표자명 (관리자 확인용)</label><input id="report-representative" name="representative" maxLength={50} required />
          <label htmlFor="report-region">지역</label><select id="report-region" name="region" defaultValue="" required><option value="" disabled>지역 선택</option>{Object.keys(REGIONS).map((region) => <option key={region}>{region}</option>)}</select>
          <label htmlFor="report-category">문제 유형</label><select id="report-category" name="category" defaultValue="" required><option value="" disabled>유형 선택</option>{REPORT_CATEGORIES.map((category) => <option key={category}>{category}</option>)}</select>
          <label htmlFor="report-detail">제보 내용 (관리자 확인용)</label><textarea id="report-detail" name="detail" minLength={10} maxLength={3000} required />
          <p><button>제보 접수</button></p>
        </form>
      )}
      <Link href="/blacklist">업체 조회로 돌아가기</Link>
    </>
  );
}
