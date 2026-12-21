import type { CSSProperties } from "react";
import { ArrowIcon, ServiceIcon } from "@/components/icons";
import type { PageContext } from "@/lib/site-content";

/** What he can be asked for: a card each, which opens the form with its topic picked. */
export function Services({ ctx }: { ctx: PageContext }) {
  const { services } = ctx.t;
  return (
    <section id="services" className="section" aria-labelledby="services-title">
      <div className="shell">
        <header className="section__head">
          <h2 id="services-title" className="section__title">
            {services.title}
          </h2>
        </header>
        <ul className="services">
          {services.items.map((item, index) => (
            <li key={item.title} data-move="" style={{ "--i": index } as CSSProperties}>
              <a href="#contact" className="service press" data-topic={item.topic} data-track={`service-${item.topic || "contact"}`}>
                <span className="service__icon" aria-hidden="true">
                  <ServiceIcon name={item.icon} size={56} />
                </span>
                <h3>{item.title}</h3>
                <span className="service__go">
                  {services.cta}
                  <span className="service__arrow" aria-hidden="true">
                    <ArrowIcon size={18} />
                  </span>
                </span>
              </a>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
