// Just enough colour maths to answer "is this gradient purple-to-blue?".

// Tailwind default palette, 500 shades (approximate hex). Greys have no hue worth looking at.
export const TAILWIND = {
  red: '#ef4444', orange: '#f97316', amber: '#f59e0b', yellow: '#eab308', lime: '#84cc16', green: '#22c55e',
  emerald: '#10b981', teal: '#14b8a6', cyan: '#06b6d4', sky: '#0ea5e9', blue: '#3b82f6', indigo: '#6366f1',
  violet: '#8b5cf6', purple: '#a855f7', fuchsia: '#d946ef', pink: '#ec4899', rose: '#f43f5e',
  slate: '#64748b', gray: '#6b7280', zinc: '#71717a', neutral: '#737373', stone: '#78716c', white: '#ffffff', black: '#000000',
};

const NAMED = {
  white: '#ffffff', black: '#000000', blue: '#0000ff', purple: '#800080', violet: '#ee82ee', indigo: '#4b0082',
  blueviolet: '#8a2be2', mediumpurple: '#9370db', rebeccapurple: '#663399', magenta: '#ff00ff', fuchsia: '#ff00ff',
  pink: '#ffc0cb', hotpink: '#ff69b4', deeppink: '#ff1493', cyan: '#00ffff', aqua: '#00ffff', royalblue: '#4169e1',
  dodgerblue: '#1e90ff', slateblue: '#6a5acd', mediumslateblue: '#7b68ee', darkviolet: '#9400d3', cornflowerblue: '#6495ed',
  skyblue: '#87ceeb', deepskyblue: '#00bfff', red: '#ff0000', orange: '#ffa500', yellow: '#ffff00', green: '#008000',
};

const COLOR = /#[\da-f]{3,8}\b|(?:rgb|hsl)a?\([^)]*\)|oklch\([^)]*\)|\b[a-z]{3,20}\b/gi;

/** All colours written in a CSS value, as { hue, chroma, alpha } in OKLCH. */
export function colorsIn(value) {
  return [...value.matchAll(COLOR)].map((m) => toLch(m[0])).filter(Boolean);
}

export function toLch(text) {
  const s = text.toLowerCase();
  const hex = NAMED[s] ?? (/^#(?:[\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})$/.test(s) ? s : null);
  if (hex) {
    const digits = hex.length < 6 ? [...hex.slice(1)].map((c) => c + c).join('') : hex.slice(1);
    const [r, g, b, a = 255] = digits.match(/../g).map((h) => parseInt(h, 16));
    return fromRgb(r, g, b, a / 255);
  }
  const fn = /^(rgb|hsl|oklch)a?\((.*)\)$/.exec(s);
  if (!fn) return null;
  const parts = fn[2].split(/[\s,/]+/).filter(Boolean);
  const [x, y, z] = parts.map(parseFloat);
  if (![x, y, z].every(Number.isFinite)) return null;
  const alpha = parts[3] === undefined ? 1 : parseFloat(parts[3]) / (parts[3].endsWith('%') ? 100 : 1);
  if (fn[1] === 'oklch') return { chroma: parts[1].endsWith('%') ? (y / 100) * 0.4 : y, hue: z, alpha };
  if (fn[1] === 'rgb') return fromRgb(x, y, z, alpha);
  const a = (y / 100) * Math.min(z / 100, 1 - z / 100);
  const channel = (n) => {
    const k = (n + x / 30) % 12;
    return 255 * (z / 100 - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)));
  };
  return fromRgb(channel(0), channel(8), channel(4), alpha);
}

function fromRgb(r, g, b, alpha) {
  const [lr, lg, lb] = [r, g, b].map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
  const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459 * lb);
  const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
  const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return { chroma: Math.hypot(A, B), hue: ((Math.atan2(B, A) * 180) / Math.PI + 360) % 360, alpha };
}

/** Every coloured stop is blue..pink, at least one is violet, and the stops differ. */
export function isPurpleBlueGradient(value) {
  if (!/gradient\(/i.test(value)) return false;
  const hues = colorsIn(value).filter((c) => c.chroma > 0.045).map((c) => c.hue);
  if (hues.length < 2 || hues.some((h) => h < 210)) return false;
  return hues.some((h) => h >= 272 && h <= 330) && Math.max(...hues) - Math.min(...hues) >= 10;
}
