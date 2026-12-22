// Which declarations apply to which element. A rough cascade (source order, no specificity, media queries merged in):
// good enough to know that something is a rounded box with a shadow.
import { parseCss, parseSelector } from './css.js';
import { tailwindStyle } from './tailwind.js';

const stringsIn = (code) => [...code.matchAll(/(["'`])((?:\\.|(?!\1)[^\\])*)\1/g)].map((m) => m[2]);

/** Class names of an element, including those inside className={cn(...)} and CSS modules (styles.card). */
export function classesOf(el) {
  if (el.classes) return el.classes;
  const names = [];
  for (const [key, value] of el.attrs) {
    if (!/^(?:class|className|:class|v-bind:class|class:list)$/.test(key)) continue;
    if (value.startsWith('{') || key.startsWith(':') || key.startsWith('v-')) {
      for (const s of stringsIn(value)) names.push(...s.replace(/\$\{|\}/g, ' ').split(/\s+/));
      for (const m of value.matchAll(/\b(?:styles?|css|classes|s)\.([\w$]+)/g)) names.push(m[1]);
    } else names.push(...value.replace(/\{[^}]*\}/g, (e) => ` ${stringsIn(e).join(' ')} `).split(/\s+/));
  }
  return (el.classes = names.filter(Boolean));
}

const inline = (el) => {
  const style = el.attrs.get('style') ?? '';
  if (!style.startsWith('{')) return parseCss(`x{${style}}`).flatMap((r) => r.decls);
  return [...style.matchAll(/([\w$]+)\s*:\s*(["'`])((?:(?!\2)[\s\S])*)\2/g)]
    .map((m) => ({ prop: m[1].replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`).replace(/^(webkit|moz)-/, '-$1-'), value: m[3] }));
};

const siblings = (el) => el.parent.children.filter((n) => n.type === 'element');

function matchesCompound(el, c) {
  if (el.type !== 'element') return false;
  if (c.tag && c.tag !== el.name.toLowerCase()) return false;
  if (c.id && c.id !== el.attrs.get('id')) return false;
  return c.classes.every((name) => classesOf(el).includes(name));
}

export function matches(el, compounds, i = compounds.length - 1) {
  if (!matchesCompound(el, compounds[i])) return false;
  if (i === 0) return true;
  const { comb } = compounds[i];
  if (comb === '+' || comb === '~') {
    const before = siblings(el).slice(0, siblings(el).indexOf(el));
    return (comb === '+' ? before.slice(-1) : before).some((s) => matches(s, compounds, i - 1));
  }
  for (let up = el.parent; up?.type === 'element'; up = up.parent) {
    if (matches(up, compounds, i - 1)) return true;
    if (comb === '>') return false;
  }
  return false;
}

/** Joins the CSS and the elements of one page. */
export class Styles {
  constructor(rules, elements) {
    this.rules = rules;
    this.vars = new Map();
    for (const rule of rules) for (const d of rule.decls) if (d.prop.startsWith('--') && !this.vars.has(d.prop)) this.vars.set(d.prop, d.value);

    this.byKey = new Map(); // last class, id or tag of the selector -> candidates, so matching stays fast
    for (const rule of rules) {
      rule.elements = [];
      rule.hover = rule.selectors.some((s) => /(?<!\\):hover\b/.test(s));
      for (const selector of rule.selectors) {
        const parsed = parseSelector(selector);
        if (!parsed) continue;
        const last = parsed.compounds.at(-1);
        const key = last.classes.length ? `.${last.classes.at(-1)}` : last.id ? `#${last.id}` : last.tag ?? '*';
        if (!this.byKey.has(key)) this.byKey.set(key, []);
        this.byKey.get(key).push({ ...parsed, rule });
      }
    }
    this.order = new Map(rules.map((r, i) => [r, i]));
    for (const el of elements) this.compute(el);
  }

  resolve(value, depth = 0) {
    if (depth > 8 || !value.includes('var(')) return value;
    return this.resolve(value.replace(/var\(\s*(--[\w-]+)\s*(?:,([^()]*(?:\([^()]*\)[^()]*)*))?\)/g,
      (_, name, fallback) => this.vars.get(name) ?? fallback ?? ''), depth + 1);
  }

  compute(el) {
    const keys = [...classesOf(el).map((c) => `.${c}`), `#${el.attrs.get('id')}`, el.name.toLowerCase(), '*'];
    const hits = new Map();
    for (const key of keys) {
      for (const candidate of this.byKey.get(key) ?? []) {
        if (candidate.pseudo || !matches(el, candidate.compounds)) continue;
        candidate.rule.elements.push(el);
        if (!hits.has(candidate.rule)) hits.set(candidate.rule, candidate.hover);
      }
    }
    const style = { base: {}, hover: {} };
    for (const [rule, hover] of [...hits].sort((a, b) => this.order.get(a[0]) - this.order.get(b[0]))) {
      for (const d of rule.decls) (hover ? style.hover : style.base)[d.prop] = this.resolve(d.value);
    }
    const tw = tailwindStyle(classesOf(el));
    el.tailwind = tw;
    Object.assign(style.base, tw.base);
    Object.assign(style.hover, tw.hover);
    el.inline = Object.fromEntries(inline(el).map((d) => [d.prop, this.resolve(d.value)]));
    Object.assign(style.base, el.inline);
    el.style = style;
  }
}

/** First length of a value in px; clamp()/calc() give NaN. */
export function px(value) {
  const m = /^\s*(-?[\d.]+)(px|rem|em|pt)?(?=\s|$|\/|,)/.exec(value ?? '');
  return m ? Number(m[1]) * ({ rem: 16, em: 16, pt: 1.333 }[m[2]] ?? 1) : NaN;
}
