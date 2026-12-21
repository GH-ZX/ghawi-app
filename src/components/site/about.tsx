import type { CSSProperties } from "react";
import { DocIcon } from "@/components/icons";
import { cvHref } from "@/lib/content";
import type { PageContext } from "@/lib/site-content";

export function About({ ctx }: { ctx: PageContext }) {
  const { about } = ctx.t;
  return (
    <section id="about" className="section" aria-labelledby="about-title">
      <div className="shell about">
        <div>
          <header className="section__head">
            <h2 id="about-title" className="section__title">
              {about.title}
            </h2>
          </header>
          <div className="about__body">
            {/* The first paragraph here; the CV tells the rest. */}
            <p>{about.body[0]}</p>
            {about.also ? <p className="about__also">{about.also}</p> : null}
          </div>
          {about.cv ? (
            <a className="btn btn--sm btn--soft press about__cv" href={cvHref(ctx.locale)} data-track="about-cv">
              <DocIcon />
              {about.cv}
            </a>
          ) : null}
        </div>

        {/* The stack, drawn as one: each layer sits on a darker one. */}
        <ol className="layers" aria-label={about.layersTitle}>
          {about.layers.map((layer, index) => (
            <li key={layer.name} className="layer" style={{ "--depth": index } as CSSProperties}>
              <strong>{layer.name}</strong>
              <span>{layer.tools}</span>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
