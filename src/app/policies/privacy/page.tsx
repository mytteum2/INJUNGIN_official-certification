import storePages from '@/content/store-pages.json';
import { PolicyDocument } from '@/components/policy-document';

export default function PrivacyPage() {
  return (
    <>
      <h1>개인정보처리방침</h1>
      <PolicyDocument content={storePages.privacy} />
    </>
  );
}
