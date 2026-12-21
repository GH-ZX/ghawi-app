import type { CSSProperties } from "react";
import { ChatIcon, CodeIcon, DocIcon, SendIcon, ShieldIcon } from "@/components/icons";
import type { PageContext } from "@/lib/site-content";

const ICONS = [ChatIcon, DocIcon, CodeIcon, SendIcon, ShieldIcon];

/** What happens after someone writes: the steps on a line that fills as you scroll, each with how long it takes. */
export function Process({ ctx }: { ctx: PageContext }) {
  const { process } = ctx.t;
  if (!process.steps.length) return null;

  return (
    <section id="process" className="section" aria-labelledby="process-title">
      <div className="shell">
        <header className="section__head">
          <h2 id="process-title" className="section__title">
            {process.title}
          </h2>
        </header>
        <ol className="steps" data-scroll="" data-move="" style={{ "--steps": process.steps.length } as CSSProperties}>
          {process.steps.map((step, index) => {
            const Icon = ICONS[index % ICONS.length];
            return (
              <li key={step.title} className="step" style={{ "--i": index } as CSSProperties}>
                <span className="step__index" aria-hidden="true">
                  <Icon size={26} />
                </span>
                <div className="step__text">
                  <h3>{step.title}</h3>
                  {step.time ? <span className="step__time">{step.time}</span> : null}
                  <p>{step.body}</p>
                </div>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}
