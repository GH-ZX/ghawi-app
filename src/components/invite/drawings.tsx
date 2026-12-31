import type { ReactNode } from "react";
import type { Divider, Emblem } from "@/lib/invite-style";

/*
 * The invitation's line drawings, in one colour: `currentColor`, over the
 * paper given as --drawn-on. The editor's buttons show the same ones.
 */

const n = (value: number) => value.toFixed(1);
/** Degrees clockwise from three o'clock, as SVG draws them. */
const point = (cx: number, cy: number, r: number, deg: number) => [cx + r * Math.cos((deg * Math.PI) / 180), cy + r * Math.sin((deg * Math.PI) / 180)] as const;
const arc = (cx: number, cy: number, r: number, from: number, to: number) => {
  const [x1, y1] = point(cx, cy, r, from);
  const [x2, y2] = point(cx, cy, r, to);
  return `M${n(x1)} ${n(y1)}A${r} ${r} 0 ${Math.abs(to - from) > 180 ? 1 : 0} ${to > from ? 1 : 0} ${n(x2)} ${n(y2)}`;
};

/** One leaf, lying along x from its stalk. */
const LEAF = "M0 0C4-5.4 12-6.6 19 0 12 4.6 4 4 0 0z";

type LeafAt = { x: number; y: number; turn: number; size: number; soft: boolean };

/** Leaves in pairs along an arc, growing the way it runs and smaller towards its tip. */
function leaves(cx: number, cy: number, r: number, from: number, to: number, pairs: number, size = 1): LeafAt[] {
  const way = to > from ? 90 : -90;
  return Array.from({ length: pairs }, (_, i) => {
    const deg = from + ((to - from) * (i + 0.4)) / pairs;
    const [x, y] = point(cx, cy, r, deg);
    const s = size * (1 - (0.38 * i) / pairs);
    return [
      { x, y, turn: deg + way - 38, size: s, soft: way > 0 },
      { x, y, turn: deg + way + 38, size: s, soft: way < 0 },
    ];
  }).flat();
}

function Branch({ cx, cy, r, from, to, pairs, size = 1 }: { cx: number; cy: number; r: number; from: number; to: number; pairs: number; size?: number }) {
  const [x, y] = point(cx, cy, r, to);
  return (
    <>
      <path d={arc(cx, cy, r, from, to)} fill="none" stroke="currentColor" strokeWidth="1.1" />
      {leaves(cx, cy, r, from, to, pairs, size).map((leaf, i) => (
        <path key={i} d={LEAF} transform={`translate(${n(leaf.x)} ${n(leaf.y)}) rotate(${n(leaf.turn)}) scale(${leaf.size.toFixed(2)})`} fill="currentColor" opacity={leaf.soft ? 0.5 : 0.92} />
      ))}
      <path d={LEAF} transform={`translate(${n(x)} ${n(y)}) rotate(${n(to + (to > from ? 90 : -90))}) scale(${(size * 0.62).toFixed(2)})`} fill="currentColor" />
    </>
  );
}

/** Two on either side of an upright line, meeting at the bottom. */
const Branches = ({ cx = 100, cy, r, open, start = 7, pairs, size }: { cx?: number; cy: number; r: number; open: number; start?: number; pairs: number; size?: number }) => (
  <>
    <Branch cx={cx} cy={cy} r={r} from={90 + start} to={open} pairs={pairs} size={size} />
    <Branch cx={cx} cy={cy} r={r} from={90 - start} to={180 - open} pairs={pairs} size={size} />
  </>
);

/** A rose seen from above, drawn in line over the paper. */
function Flower({ x, y, r }: { x: number; y: number; r: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${(r / 10).toFixed(2)})`} fill="var(--drawn-on)" stroke="currentColor" strokeWidth="1" strokeLinejoin="round">
      {[0, 72, 144, 216, 288].map((turn) => (
        <path key={turn} d="M0 0C-7-3-7.5-10.5 0-11.5 7.5-10.5 7-3 0 0z" transform={`rotate(${turn})`} />
      ))}
      <circle r="3.6" />
      <path d="M-1.8.4A1.9 1.9 0 1 1 .6 1.7" fill="none" strokeWidth=".8" />
    </g>
  );
}

/**
 * Two rings, interlocked: each is cut where the other passes over it, so they
 * lie on anything without a patch of paper behind them.
 */
export function Rings({ x, y, size = 1, gem = true }: { x: number; y: number; size?: number; gem?: boolean }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${size})`} fill="none" stroke="currentColor">
      <path d={arc(-11, 0, 17, 59, 401)} strokeWidth="3.2" />
      <path d={arc(11, 0, 17, 239, 581)} strokeWidth="3.2" />
      {gem ? <path d="M-11-25l5.2 5.4-5.2 5.4-5.2-5.4z" fill="var(--drawn-on)" strokeWidth="1.1" /> : null}
    </g>
  );
}

const Spark = ({ x, y, r }: { x: number; y: number; r: number }) => (
  <path d="M0-10C.9-2.2 2.2-.9 10 0 2.2.9.9 2.2 0 10-.9 2.2-2.2.9-10 0-2.2-.9-.9-2.2 0-10z" transform={`translate(${x} ${y}) scale(${r / 10})`} fill="currentColor" />
);

/** 16 vertices of an eight-pointed star of two squares, outer radius r. */
const star = (r: number) =>
  Array.from({ length: 16 }, (_, i) => {
    const [x, y] = point(100, 100, i % 2 ? r * (Math.SQRT1_2 / Math.cos(Math.PI / 8)) : r, -90 + i * 22.5);
    return `${n(x)},${n(y)}`;
  }).join(" ");

const HEART = "M100 178C58 148 18 118 18 74A43 43 0 0 1 100 54 43 43 0 0 1 182 74C182 118 142 148 100 178z";
const ARCH = "M38 186V96C38 56 78 46 100 16 122 46 162 56 162 96V186z";

const DRAWN: Record<Exclude<Emblem, "none">, ReactNode> = {
  wreath: (
    <>
      <Branches cy={98} r={76} open={248} pairs={10} />
      <Flower x={78} y={170} r={9} />
      <Flower x={122} y={170} r={9} />
      <Flower x={100} y={174} r={14} />
      <Rings x={100} y={102} size={1.35} />
    </>
  ),
  branch: (
    <>
      <Branches cy={86} r={82} open={176} pairs={7} size={1.1} />
      <Flower x={100} y={168} r={11} />
      <Rings x={100} y={92} size={1.6} />
      <Spark x={100} y={36} r={7} />
      <Spark x={74} y={46} r={4} />
      <Spark x={126} y={46} r={4} />
    </>
  ),
  heart: (
    <>
      <path d={HEART} fill="currentColor" fillOpacity=".07" stroke="currentColor" strokeWidth="1.5" />
      <path d={HEART} transform="translate(100 104) scale(.91) translate(-100 -104)" fill="none" stroke="currentColor" strokeWidth=".7" />
      <Rings x={100} y={104} size={1.35} />
      <Branches cy={96} r={84} open={146} start={9} pairs={4} size={0.8} />
      <Flower x={100} y={179} r={9} />
    </>
  ),
  moon: (
    <>
      <path d="M108.3 23.2A84 84 0 1 0 175.9 124.6 66 66 0 1 1 108.3 23.2z" fill="currentColor" fillOpacity=".1" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
      <Rings x={122} y={92} size={1.15} />
      <Spark x={160} y={40} r={9} />
      <Spark x={182} y={66} r={5} />
      <Spark x={148} y={20} r={4} />
      <Branch cx={101} cy={102} r={75} from={74} to={182} pairs={6} size={0.72} />
    </>
  ),
  arch: (
    <>
      <path d={ARCH} fill="currentColor" fillOpacity=".07" stroke="currentColor" strokeWidth="1.5" />
      <path d={ARCH} transform="translate(100 108) scale(.89 .91) translate(-100 -108)" fill="none" stroke="currentColor" strokeWidth=".7" />
      <Spark x={100} y={64} r={8} />
      <Rings x={100} y={112} size={1.3} />
      <Branches cy={106} r={52} open={150} start={10} pairs={4} size={0.72} />
      <Flower x={100} y={159} r={8} />
    </>
  ),
  star: (
    <>
      <polygon points={star(92)} fill="currentColor" fillOpacity=".07" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" />
      <polygon points={star(82)} fill="none" stroke="currentColor" strokeWidth=".7" strokeLinejoin="round" />
      <circle cx="100" cy="100" r="55" fill="none" stroke="currentColor" strokeWidth="1.6" strokeDasharray=".1 5" strokeLinecap="round" />
      <Rings x={100} y={104} size={1.05} />
    </>
  ),
  rings: (
    <>
      <Rings x={100} y={114} size={2.5} gem={false} />
      <path d="M100 58S80 45.5 80 33A11 11 0 0 1 100 26.5 11 11 0 0 1 120 33C120 45.5 100 58 100 58z" fill="currentColor" />
    </>
  ),
};

/** The drawing over the blessing. */
export function EmblemDrawing({ kind, className }: { kind: Emblem; className?: string }) {
  if (kind === "none") return null;
  return (
    <svg className={className} viewBox={kind === "rings" ? "20 10 160 160" : "0 0 200 200"} aria-hidden="true">
      {DRAWN[kind]}
    </svg>
  );
}

/** A spray for the corner of the first card; the opposite corner turns it round. */
export function Spray({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 120 120" aria-hidden="true">
      <Branch cx={118} cy={104} r={96} from={205} to={258} pairs={6} size={0.95} />
      <Branch cx={104} cy={118} r={96} from={245} to={192} pairs={6} size={0.95} />
      <Flower x={42} y={20} r={9} />
      <Flower x={20} y={42} r={9} />
      <Flower x={28} y={28} r={14} />
    </svg>
  );
}

/** What stands in the middle of the rule between two lines; the heart is Heart's. */
export function DividerMark({ kind }: { kind: Exclude<Divider, "heart" | "line"> }) {
  return (
    <svg className="mark" viewBox="0 0 48 20" width="48" height="20" aria-hidden="true">
      {kind === "leaf" ? (
        <>
          <path d={LEAF} transform="translate(27 10)" fill="currentColor" />
          <path d={LEAF} transform="translate(21 10) scale(-1 1)" fill="currentColor" />
          <circle cx="24" cy="10" r="2.1" fill="currentColor" />
        </>
      ) : kind === "gem" ? (
        <>
          <path d="M24 2.5l7.5 7.5-7.5 7.5-7.5-7.5z" fill="none" stroke="currentColor" strokeWidth="1.2" />
          <path d="M24 7l3 3-3 3-3-3z" fill="currentColor" />
        </>
      ) : (
        [12, 24, 36].map((x) => <circle key={x} cx={x} cy="10" r={x === 24 ? 3 : 1.9} fill="currentColor" />)
      )}
    </svg>
  );
}
