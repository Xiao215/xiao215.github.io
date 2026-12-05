// The book's ornate rule across the page, then a numbered diamond heading.
// The rule spans both columns of the section grid; the heading takes the left.
export function SectionHeading({
  n,
  title,
  note,
}: {
  n: string;
  title: string;
  note: string;
}) {
  return (
    <>
      <i className="tp-rule" aria-hidden="true" />
      <div className="tp-head">
        <span className="tp-dia" aria-hidden="true">
          <b>{n}</b>
        </span>
        <h2>{title}</h2>
        <p>{note}</p>
      </div>
    </>
  );
}
