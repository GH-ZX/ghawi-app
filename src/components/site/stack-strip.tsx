/** The tools in daily use, on one quiet line under the hero. Decorative: the same names appear in About's stack. */
export function StackStrip({ items }: { items: string[] }) {
  if (!items.length) return null;
  return (
    <div className="shell" aria-hidden="true">
      <p className="stack-line" dir="ltr">
        {items.map((item) => (
          <span key={item}>{item}</span>
        ))}
      </p>
    </div>
  );
}
