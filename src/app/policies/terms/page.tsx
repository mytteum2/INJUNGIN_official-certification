import storePages from '@/content/store-pages.json';
import { PolicyDocument } from '@/components/policy-document';

export default function TermsPage() {
  return (
    <>
      <h1>이용약관</h1>
      <PolicyDocument content={storePages.terms} />
    </>
  );
}
