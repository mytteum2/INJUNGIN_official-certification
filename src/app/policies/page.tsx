import storePages from '@/content/store-pages.json';
import { PolicyDocument } from '@/components/policy-document';

export default function GuidePage() {
  return (
    <>
      <h1>이용안내</h1>
      <PolicyDocument
        content={storePages.guide}
        notice="교환·반품 주소 등 원문에서 비어 있는 항목은 실제 운영 정보를 확인한 뒤 별도로 안내해 주세요."
      />
    </>
  );
}
