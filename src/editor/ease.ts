// powers are written as products so Lua gives the same bits, only cos, sin and 2^x may differ
const outBounce = (t: number) => {
  if (t < 1 / 2.75) return 7.5625 * t * t;
  if (t < 2 / 2.75) return 7.5625 * (t - 1.5 / 2.75) * (t - 1.5 / 2.75) + 0.75;
  if (t < 2.5 / 2.75) return 7.5625 * (t - 2.25 / 2.75) * (t - 2.25 / 2.75) + 0.9375;
  return 7.5625 * (t - 2.625 / 2.75) * (t - 2.625 / 2.75) + 0.984375;
};

const IN: Record<string, (t: number) => number> = {
  sine: (t) => 1 - Math.cos((t * Math.PI) / 2),
  quad: (t) => t * t,
  cubic: (t) => t * t * t,
  quart: (t) => t * t * t * t,
  quint: (t) => t * t * t * t * t,
  expo: (t) => (t === 0 ? 0 : 2 ** (10 * t - 10)),
  circ: (t) => 1 - Math.sqrt(Math.max(0, 1 - t * t)),
  back: (t) => 2.70158 * t * t * t - 1.70158 * t * t,
  elastic: (t) =>
    t === 0 || t === 1 ? t : -(2 ** (10 * t - 10)) * Math.sin(((10 * t - 10.75) * 2 * Math.PI) / 3),
  bounce: (t) => 1 - outBounce(1 - t),
};

/** the easings by RPE number: EASES[n - 1] */
export const EASES =
  "linear out-sine in-sine out-quad in-quad io-sine io-quad out-cubic in-cubic out-quart in-quart io-cubic io-quart out-quint in-quint out-expo in-expo out-circ in-circ out-back in-back io-circ io-back out-elastic in-elastic out-bounce in-bounce io-bounce io-elastic".split(
    " ",
  );

const CURVES = EASES.map((name) => {
  const [kind, curve] = name.split("-") as [string, string];
  const f = IN[curve];
  if (!f) return (t: number) => t;
  if (kind === "in") return f;
  if (kind === "out") return (t: number) => 1 - f(1 - t);
  return (t: number) => (t < 0.5 ? f(2 * t) / 2 : 1 - f(2 - 2 * t) / 2);
});

/** easing n (RPE number) at progress t, 0 to 1 */
export const ease = (n: number, t: number) => CURVES[n - 1]!(t);
