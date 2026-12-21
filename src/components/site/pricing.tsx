import type { PageContext } from "@/lib/site-content";
import { TopicLink } from "./work";

/** A price list: one row per package, opening on what's in it. The most requested one starts open. */
export function Pricing({ ctx }: { ctx: PageContext }) {
  const { pricing } = ctx.t;
  if (!pricing.items.length) return null;
  const unpriced = pricing.items.some((plan) => !plan.price);

  return (
    <section id="pricing" className="section" aria-labelledby="pricing-title">
      <div className="shell">
        <header className="section__head">
          <h2 id="pricing-title" className="section__title">
            {pricing.title}
          </h2>
          {pricing.lead ? <p className="section__lead">{pricing.lead}</p> : null}
        </header>
        <div className="plans">
          {pricing.items.map((plan) => (
            <details key={plan.name} className="plan" name="plans" open={plan.featured}>
              <summary>
                <h3>{plan.name}</h3>
                {plan.featured && pricing.featured ? <span className="plan__flag">{pricing.featured}</span> : null}
                <span className="plan__time">{plan.timeline}</span>
                {plan.price ? (
                  <span className="plan__price">
                    {pricing.from} <strong className="num">{plan.price}</strong>
                  </span>
                ) : null}
                <span className="plan__mark" aria-hidden="true" />
              </summary>
              <div className="plan__what">
                <ul className="plan__list">
                  {plan.includes.map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
                <TopicLink topic={plan.topic}>{pricing.cta}</TopicLink>
              </div>
            </details>
          ))}
        </div>
        {unpriced && pricing.quote ? <p className="plans__note">{pricing.quote}</p> : null}
      </div>
    </section>
  );
}
