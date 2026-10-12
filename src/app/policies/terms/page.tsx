import storePages from '@/content/store-pages.json';
import { PolicyDocument } from '@/components/policy-document';

export default function TermsPage() {
  return (
    <>
      <h1>이용약관</h1>
      <PolicyDocument
        content={storePages.terms}
        notice="옮겨온 원문은 표준약관 샘플입니다. 실제 판매·배송·환불 등 운영 조건과 법률 검토를 반영하기 전에는 확정 약관으로 사용하지 마세요."
      />
    </>
  );
}
