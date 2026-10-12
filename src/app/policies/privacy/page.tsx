import storePages from '@/content/store-pages.json';
import { PolicyDocument } from '@/components/policy-document';

export default function PrivacyPage() {
  return (
    <>
      <h1>개인정보처리방침</h1>
      <PolicyDocument
        content={storePages.privacy}
        notice="옮겨온 원문은 샘플 서식입니다. 적용 시작일과 실제 개인정보 처리 현황을 확인하고 법률 검토를 반영하기 전에는 확정 방침으로 사용하지 마세요."
      />
    </>
  );
}
