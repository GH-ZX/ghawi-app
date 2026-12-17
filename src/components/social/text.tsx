/** Both languages of one string; the page shows the one on <html data-lang>. */
export type Pair = { ar: string; en: string };

/** Both languages in the markup; CSS shows one (social.css, `[data-l]`). */
export function T({ t }: { t: Pair }) {
  if (t.ar === t.en) return <>{t.ar}</>;
  return (
    <>
      <span data-l="ar" lang="ar">
        {t.ar}
      </span>
      <span data-l="en" lang="en">
        {t.en}
      </span>
    </>
  );
}
