// All decisions use reduced fractions. Floating-point conversion is for SVG pixels only.
export class InputError extends Error {}
type Q = { n: bigint; d: bigint };
function abs(a: bigint) {
  return a < 0n ? -a : a;
}
function normalized(n: bigint, d: bigint): Q {
  if (!d) throw new InputError("A denominator cannot be zero.");
  if (d < 0n) {
    n = -n;
    d = -d;
  }
  let a = abs(n),
    b = d;
  while (b) {
    const rest = a % b;
    a = b;
    b = rest;
  }
  return { n: n / a, d: d / a };
}
export function parse(value: unknown, where: string): Q {
  const s = typeof value === "string" ? value.trim().replaceAll("−", "-") : "";
  const error = () =>
    new InputError(
      where + " needs an integer, decimal or fraction, with up to six digits in each part.",
    );
  if (!s || s.length > 24) throw error();
  const fraction = /^([+-]?\d{1,6})\s*\/\s*([+-]?\d{1,6})$/.exec(s);
  if (fraction) {
    if (BigInt(fraction[2]) === 0n) throw new InputError(where + " has a zero denominator.");
    return normalized(BigInt(fraction[1]), BigInt(fraction[2]));
  }
  if (!/^[+-]?(?:\d{1,6}(?:\.\d{1,6})?|\.\d{1,6})$/.test(s)) throw error();
  const den = 10n ** BigInt(s.split(".")[1]?.length ?? 0);
  return normalized(BigInt(s.replace(".", "")), den);
}
// Internal strings here come only from serialize(). They may exceed the input precision.
export function exact(s: string): Q {
  const [n, d = "1"] = s.split("/");
  return normalized(BigInt(n), BigInt(d));
}
export const serialize = (q: Q) => String(q.n) + (q.d === 1n ? "" : "/" + q.d);
export const add = (a: Q, b: Q) => normalized(a.n * b.d + b.n * a.d, a.d * b.d);
export const sub = (a: Q, b: Q) => normalized(a.n * b.d - b.n * a.d, a.d * b.d);
export const mul = (a: Q, b: Q) => normalized(a.n * b.n, a.d * b.d);
export const div = (a: Q, b: Q) => normalized(a.n * b.d, a.d * b.n);
export const same = (a: Q, b: Q) => a.n === b.n && a.d === b.d;
export const sign = (q: Q) => (q.n < 0n ? -1 : q.n > 0n ? 1 : 0);
export const num = (s: string) => {
  const q = exact(s);
  return Number(q.n) / Number(q.d);
};
export type Rational = Q;
