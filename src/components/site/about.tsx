import type { CSSProperties } from "react";
import { ChipIcon, CloudIcon, CodeIcon, DocIcon, LedgerIcon, PersonIcon, WindowIcon } from "@/components/icons";
import { cvHref } from "@/lib/content";
import type { PageContext } from "@/lib/site-content";

const ICONS = [PersonIcon, WindowIcon, CodeIcon, LedgerIcon, CloudIcon, ChipIcon];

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

        {/* The stack as a solid: slabs that drop into place as it scrolls into view. */}
        <ol className="layers" aria-label={about.layersTitle} data-move="">
          {about.layers.map((layer, index) => {
            const Icon = ICONS[index % ICONS.length];
            return (
              <li
                key={layer.name}
                className="layer"
                style={{ "--i": index, zIndex: about.layers.length - index } as CSSProperties}
              >
                <svg className="layer__slab" viewBox="0 0 240 152" aria-hidden="true">
                  <path className="layer__side" d="M0 68v16l120 66 120-66V68l-120 66z" />
                  <path d="M120 2l120 66-120 66L0 68z" />
                </svg>
                <span className="layer__icon" aria-hidden="true">
                  <Icon size={20} />
                </span>
                <strong>{layer.name}</strong>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}
