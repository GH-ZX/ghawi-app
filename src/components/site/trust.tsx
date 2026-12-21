import type { CSSProperties, ReactNode } from "react";
import { withProducts, type PageContext } from "@/lib/site-content";

/** What a figure looks like when you count it out: one dot per thing. */
function Dots({ count }: { count: number }) {
  const many = count > 60;
  const cols = many ? 23 : count;
  const size = many ? 10 : 40;
  return (
    <svg className={many ? "dots" : "dots dots--few"} viewBox={`0 0 ${cols * size} ${Math.ceil(count / cols) * size}`} aria-hidden="true">
      {Array.from({ length: count }, (_, i) => (
        <circle
          key={i}
          cx={(i % cols) * size + size / 2}
          cy={Math.floor(i / cols) * size + size / 2}
          r={size * 0.36}
          style={{ "--d": many ? (i % cols) + Math.floor(i / cols) : i * 5 } as CSSProperties}
        />
      ))}
    </svg>
  );
}

/*
 * One small scene per promise, in the order they are written in the admin:
 * a column that adds up, a fake turned away at the gate, two taps and one
 * receipt, a price that jumps and is paused. Drawn on a 200×120 stage.
 */
const SCENES: ReactNode[] = [
  (
    <>
      <path className="s-bar" d="M40 28h70M40 48h90M40 68h54" />
      <path className="s-bar s-bar--end" d="M160 28h-22M160 48h-14M160 68h-30" />
      <path className="s-total" d="M126 88h34" />
      <path className="s-total s-total--2" d="M126 96h34" />
    </>
  ),
  (
    <>
      <path className="s-gate" d="M112 14v92" />
      <g className="s-real">
        <circle cx="40" cy="36" r="15" />
        <path d="M33 36l5 5 9-10" />
      </g>
      <g className="s-fake">
        <circle cx="40" cy="84" r="15" />
        <path d="M34 78l12 12M46 78L34 90" />
      </g>
    </>
  ),
  (
    <>
      <circle className="s-tap" cx="58" cy="60" r="16" />
      <circle className="s-tap s-tap--2" cx="58" cy="60" r="16" />
      <circle className="s-finger" cx="58" cy="60" r="10" />
      <g className="s-slip">
        <path d="M118 26h44v66l-7-6-8 6-7-6-8 6-7-6-7 6z" />
        <path className="s-slip__lines" d="M128 42h24M128 54h24M128 66h14" />
      </g>
    </>
  ),
  (
    <>
      <path className="s-chart" pathLength={1} d="M20 88h30l14-6 16 4 14-3 20-58" />
      <g className="s-pause">
        <circle cx="152" cy="62" r="24" />
        <path d="M145 52v20M159 52v20" />
      </g>
    </>
  ),
];

/** GH Store's numbers and promises, acted out instead of explained. */
export function Trust({ ctx }: { ctx: PageContext }) {
  const { store } = ctx.t;
  const shown = ctx.products >= 10 ? Math.floor(ctx.products / 10) * 10 : 0;
  const figures = store.figures
    .map((figure) => ({ ...figure, value: withProducts(figure.value, shown) }))
    .filter((figure): figure is { value: string; label: string } => figure.value !== null);
  if (!figures.length && !store.principles.length) return null;

  return (
    <div className="shell trust">
      <h3 className="section__title trust__title" data-move="">
        <span>{store.name}</span> {store.principlesTitle}
      </h3>
      {figures.length ? (
        <ul className="figures">
          {figures.map((figure) => {
            const count = Number(figure.value.match(/\d+/)?.[0] ?? 0);
            return (
              <li key={figure.label} className="figure" data-move="">
                <strong>
                  <bdi dir="ltr" data-count="">
                    {figure.value}
                  </bdi>
                </strong>
                <p>{figure.label}</p>
                {count > 0 && count <= 400 ? <Dots count={count} /> : null}
              </li>
            );
          })}
        </ul>
      ) : null}
      <ul className="promises">
        {store.principles.map((principle, index) => (
          <li key={principle.title} className="promise" data-move="" style={{ "--i": index } as CSSProperties}>
            <svg className="scene" viewBox="0 0 200 120" aria-hidden="true">
              {SCENES[index % SCENES.length]}
            </svg>
            <h4>{principle.title}</h4>
          </li>
        ))}
      </ul>
    </div>
  );
}
