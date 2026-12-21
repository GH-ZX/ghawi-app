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
            <p className="section__label">{about.label}</p>
            <h2 id="about-title" className="section__title">
              {about.title}
            </h2>
          </header>
          <div className="about__body">
            {about.body.map((paragraph) => (
              <p key={paragraph}>{paragraph}</p>
            ))}
            {about.also ? <p className="about__also">{about.also}</p> : null}
          </div>
          {about.cv ? (
            <a className="btn btn--sm btn--soft press about__cv" href={cvHref(ctx.locale)} data-track="about-cv">
              <DocIcon />
              {about.cv}
            </a>
          ) : null}
        </div>

        <div className="layers">
          <div className="layers__head">
            <h3>{about.layersTitle}</h3>
            <span>{about.layersNote}</span>
          </div>
            <ol className="layers__list">
              {about.layers.map((layer) => (
                <li key={layer.name} className="layer">
                  <strong>{layer.name}</strong>
                  <span>{layer.tools}</span>
                </li>
              ))}
            </ol>
        </div>
      </div>
    </section>
  );
}
