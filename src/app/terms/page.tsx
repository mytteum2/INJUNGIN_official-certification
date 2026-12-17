export const metadata = { title: "이용약관 | 인정인" };

export default function Page() {
  return (
    <>
      <h1>이용약관</h1>
      <div className="card">
        <p>인정인(인테리어정식인증) 서비스 이용약관 초안입니다. 운영 전 법무 검토를 거쳐 실제 약관으로 교체해 주세요.</p>
        <ul>
          <li>회원은 실명인증을 완료해야 시공 이력 글과 댓글을 작성할 수 있습니다.</li>
          <li>시공업체가 작성한 글은 관리자 승인 후 일반 사용자에게 공개됩니다.</li>
          <li>허위 사실, 타인의 권리를 침해하는 내용은 관리자가 삭제할 수 있습니다.</li>
        </ul>
      </div>
    </>
  );
}
