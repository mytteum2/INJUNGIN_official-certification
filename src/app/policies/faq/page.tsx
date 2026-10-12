import storePages from '@/content/store-pages.json';

export default function FaqPage() {
  return (
    <>
      <h1>자주묻는질문(FAQ)</h1>
      <section className="panel policy-faq-list">
        {storePages.faqs.map((item) => (
          <details className="policy-faq-item" key={item.question}>
            <summary>{item.question}</summary>
            <p>{item.answer}</p>
          </details>
        ))}
      </section>
    </>
  );
}
