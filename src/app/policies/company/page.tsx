import storePages from '@/content/store-pages.json';
import { PolicyDocument } from '@/components/policy-document';

export default function CompanyPage() {
  return (
    <>
      <h1>회사소개</h1>
      <PolicyDocument content={storePages.company} />
    </>
  );
}
