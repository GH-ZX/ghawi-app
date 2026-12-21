import type { PageContext } from "@/lib/site-content";

/** Each service leads somewhere: to the form with its topic picked, and to the work that proves it. */
export function Services({ ctx }: { ctx: PageContext }) {
  const { services } = ctx.t;
  return (
    <section id="services" className="section" aria-labelledby="services-title">
      <div className="shell">
        <header className="section__head">
          <p className="section__label">{services.label}</p>
          <h2 id="services-title" className="section__title">
            {services.title}
          </h2>
          {services.lead ? <p className="section__lead">{services.lead}</p> : null}
        </header>
        <ul className="services">
          {services.items.map((item) => (
            <li key={item.title} className="service">
              {/* The title leads to the work that proves it; no extra "see an example" line. */}
              <h3>{item.proof ? <a href={item.proof} className="service__proof">{item.title}</a> : item.title}</h3>
              <p>{item.body}</p>
              <a href="#contact" className="service__cta" data-topic={item.topic} data-track={`service-${item.topic || "contact"}`}>
                {services.cta}
                <span className="sr-only">: {item.title}</span>
              </a>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
