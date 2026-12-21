import type { PageContext } from "@/lib/site-content";
import { TopicLink } from "./work";

/** A price list: one ruled row per package, "quote within 24 h" once where the admin left prices empty. */
export function Pricing({ ctx }: { ctx: PageContext }) {
  const { pricing } = ctx.t;
  if (!pricing.items.length) return null;
  const unpriced = pricing.items.some((plan) => !plan.price);

  return (
    <section id="pricing" className="section" aria-labelledby="pricing-title">
      <div className="shell">
        <header className="section__head">
          <p className="section__label">{pricing.label}</p>
          <h2 id="pricing-title" className="section__title">
            {pricing.title}
          </h2>
          {pricing.lead ? <p className="section__lead">{pricing.lead}</p> : null}
          {unpriced && pricing.quote ? (
            <p className="section__note">{pricing.quote}</p>
          ) : null}
        </header>
        <ul className="plans">
          {pricing.items.map((plan) => (
            <li key={plan.name} className={plan.featured ? "plan plan--featured" : "plan"}>
              <div className="plan__top">
                <h3>{plan.name}</h3>
              {/* No price: the section says "quote within 24 h" once, not on every card. */}
              {plan.price ? (
                <p className="plan__price">
                  <span className="plan__from">{pricing.from}</span>
                  <strong className="num">{plan.price}</strong>
                </p>
              ) : null}
              {plan.timeline ? (
                <p className="plan__time">{plan.timeline}</p>
              ) : null}
              {plan.featured && pricing.featured ? <p className="plan__flag">{pricing.featured}</p> : null}
              </div>
              <div className="plan__what">
                {plan.body ? <p className="plan__body">{plan.body}</p> : null}
                <ul className="plan__list">
                  {plan.includes.map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
              </div>
              <TopicLink topic={plan.topic} className={plan.featured ? "btn btn--sm press" : "btn btn--sm btn--ghost press"}>
                {pricing.cta}
              </TopicLink>
            </li>
          ))}
        </ul>
        {pricing.note ? (
          <p className="plans__note">
            {pricing.note}
          </p>
        ) : null}
      </div>
    </section>
  );
}
