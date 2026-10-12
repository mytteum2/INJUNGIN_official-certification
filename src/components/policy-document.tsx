export function PolicyDocument({
  content,
  notice,
}: {
  content: string;
  notice?: string;
}) {
  return (
    <section className="panel policy-page">
      {notice ? <p className="policy-notice" role="note">{notice}</p> : null}
      <div className="policy-document-content">{content}</div>
    </section>
  );
}
