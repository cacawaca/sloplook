import { findFiller, findStockPeople, findTrustClaims, isEmoji, isStat, leadingEmoji } from './copy.js';
import { isPurpleBlueGradient } from './color.js';
import { classesOf, px } from './style.js';

// ---------- helpers

export const kids = (node) => node.children.filter((n) => n.type === 'element');
export const textOf = (node) => (node.type === 'text' ? node.text : (node.children ?? []).map(textOf).join(''));
const clean = (text) => text.replace(/\s+/g, ' ').trim();
const short = (text, max = 48) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);
const isHeading = (el) => /^h[1-6]$/.test(el.name);
const inside = (el, test) => { for (let up = el; up?.type === 'element'; up = up.parent) if (test(up)) return true; return false; };
const descendants = (el) => kids(el).flatMap((k) => [k, ...descendants(k)]);

/** How often an element is rendered: loops count as the length of their list, or 3 when it is not known. */
const times = (el) => { let n = 1; for (let up = el; up?.type === 'element'; up = up.parent) if (up.loop) n *= up.loop.count ?? 3; return n; };
const total = (hits) => hits.reduce((sum, h) => sum + (h.count ?? 1), 0);
const at = (el, text, count) => ({ file: el.file, line: el.line, text: text ?? short(`<${el.name}> ${clean(textOf(el))}`), count: count ?? times(el) });
/** step(4, [[2, .5], [4, 1]]) -> 1: the highest reached step. */
const step = (n, steps) => steps.reduce((value, [from, strength]) => (n >= from ? strength : value), 0);

/**
 * Finds a style wherever it is written: in a CSS rule (reported once, counted per element that uses it),
 * in Tailwind classes, or in a style attribute. `test` gets the resolved declarations and may see the element.
 */
function styled(page, state, test, skip = () => false) {
  const hits = [];
  for (const rule of page.css) {
    if (rule.hover !== (state === 'hover')) continue;
    const decls = Object.fromEntries(rule.decls.map((d) => [d.prop, page.styles.resolve(d.value)]));
    if (!test(decls)) continue;
    const users = [...new Set(rule.elements)];
    const kept = users.filter((el) => !skip(el));
    if (users.length && !kept.length) continue;
    if (!users.length && skip({ name: '', attrs: new Map(), style: { base: decls, hover: {} }, classes: rule.selectors.join(' ').split(/[^\w-]+/) })) continue;
    const decl = rule.decls.find((d) => test.about.test(d.prop)) ?? rule.decls[0];
    hits.push({ file: rule.file, line: decl.line, text: short(rule.selectors.join(', ')), count: kept.reduce((n, el) => n + times(el), 0) || 1, users: kept });
  }
  for (const el of page.elements) {
    if ((test(el.tailwind[state]) || (state === 'base' && test(el.inline))) && !skip(el)) hits.push({ ...at(el), users: [el] });
  }
  return hits;
}
const about = (regex, test) => Object.assign(test, { about: regex });

const backgrounds = (d) => [d.background, d['background-image'], d['border-image']].filter(Boolean).join(' ');
const clipsText = (d) => /\btext\b/.test(`${d['background-clip'] ?? ''} ${d['-webkit-background-clip'] ?? ''}`) && !/url\(/.test(backgrounds(d));
const blurRadius = (value) => px(/blur\(\s*([^)]+)\)/.exec(value ?? '')?.[1]);

const NOT_CARD = new Set('button input select textarea img code pre nav header footer dialog label table svg body main span'.split(' '));
const padding = (s) => Math.max(...[s.padding, s['padding-top'], s['padding-block']].map((v) => px(v) || 0));

/** null, or a signature such as "16px|0 4px 6px ..." shared by cards that look the same. */
export function cardLook(el) {
  if (/^(?:\w*Card)$/.test(el.name)) return `component ${el.name}`;
  if (NOT_CARD.has(el.name) || !kids(el).length) return null;
  const s = el.style.base;
  const shadow = s['box-shadow'] && s['box-shadow'] !== 'none' ? s['box-shadow'] : '';
  const border = s.border && !/^(?:0|none)/.test(s.border) ? 'border' : '';
  const radius = px(s['border-radius']);
  if (!(radius >= 8 && radius <= 48) || !(shadow || border) || padding(s) < 12) return null; // larger radii are pills
  return `${radius}px|${shadow || border}`;
}

const isIcon = (el) => /^(?:svg|i|img)$/.test(el.name) || /icon/i.test([el.name, ...classesOf(el)].join(' ')) || isEmoji(textOf(el))
  || (kids(el).length === 1 && !clean(textOf(el)) && isIcon(kids(el)[0]))
  || (/^[A-Z]/.test(el.name) && !el.children.length && el.attrs.has('className'));

/** "icon+h3+p" for a feature card, null for anything with a different or richer content. */
function featureShape(el) {
  const parts = [];
  const visit = (node) => {
    for (const child of kids(node)) {
      if (isHeading(child)) parts.push('heading');
      else if (child.name === 'p') parts.push('p');
      else if (isIcon(child)) parts.push('icon');
      else if (child.name === 'a') parts.push('link');
      else if (/^(?:div|span|header|section)$/.test(child.name) && kids(child).length) visit(child);
      else parts.push('other');
    }
  };
  visit(el);
  const shape = parts.join('+');
  return /^(?:icon\+)?heading\+p(?:\+link)?$/.test(shape) ? shape : null;
}

const isFeatureComponent = (el) => (/(?:Feature|Benefit|Service|Card)/.test(el.name) && /^[A-Z]/.test(el.name)
  && ((el.attrs.has('title') && ['description', 'text', 'desc', 'body', 'content'].some((k) => el.attrs.has(k)))
    || (el.loop && !el.children.length)));

function featureRows(page) {
  const hits = [];
  for (const parent of page.elements) {
    const children = kids(parent);
    const looped = children.length === 1 && children[0].loop;
    const count = looped ? looped.count ?? Number(/^repeat\(\s*3\b/.test(parent.style.base['grid-template-columns'] ?? '') && 3) : children.length;
    if (count !== 3 && count !== 6) continue;
    const first = children[0];
    if (isFeatureComponent(first) && children.every((c) => c.name === first.name)) {
      hits.push({ ...at(first, `${count} × <${first.name}>`, count), full: true });
      continue;
    }
    const shape = featureShape(first);
    if (!shape || !children.every((c) => featureShape(c) === shape)) continue;
    const icon = shape.startsWith('icon');
    const card = children.every((c) => cardLook(c));
    if (icon || card) hits.push({ ...at(first, `${count} × [${shape}]`, count), full: icon && card });
  }
  return hits;
}

function eyebrow(heading) {
  const row = kids(heading.parent);
  const before = row[row.indexOf(heading) - 1];
  if (!before || !/^(?:p|span|div|small|strong)$/.test(before.name)) return null;
  const text = clean(textOf(before));
  if (text.length < 3 || text.length > 40) return null;
  const inner = [before, ...descendants(before)];
  const upper = inner.some((el) => el.style.base['text-transform'] === 'uppercase') || (/\p{Lu}{4}/u.test(text) && text === text.toUpperCase());
  const small = inner.some((el) => px(el.style.base['letter-spacing']) > 0 || px(el.style.base['font-size']) <= 14 || classesOf(el).some((c) => /eyebrow|kicker|overline/i.test(c)));
  return upper && small ? before : null;
}

const linksToSource = (el) => [el, ...descendants(el)].some((n) => n.name === 'cite' || (n.name === 'a' && /^https?:/.test(n.attrs.get('href') ?? '')));

function statRows(page) {
  const hits = [];
  for (const parent of page.elements) {
    const children = kids(parent);
    if (children.length < 3) continue;
    // One number with a short label. Longer cells are stories or benchmark rows, which usually explain themselves.
    const words = (cell) => clean(kids(cell).map(textOf).join(' '));
    const isStatCell = (cell) => words(cell).length <= 60 && /\p{L}{3}/u.test(words(cell))
      && descendants(cell).filter((n) => !kids(n).length && isStat(textOf(n))).length === 1;
    const cells = children.filter(isStatCell);
    if (cells.length >= 3 && cells.length >= children.length - 1 && !linksToSource(parent)) hits.push(at(cells[0], short(clean(cells.map(words).join(' / ')), 64), 1));
  }
  // The same row, kept as data in a component: { value: "10K+", label: "Users" }
  const byFile = groupBy(page.strings);
  for (const strings of byFile.values()) {
    const stats = strings.filter((s) => /^\d[\d.,]*\s?(?:[KMB]\+?|\+)$|^99\.\d+%$|^24\/7$/.test(s.text));
    if (stats.length >= 3) hits.push({ file: stats[0].file, line: stats[0].line, text: stats.map((s) => s.text).join(' / '), count: 1 });
  }
  return hits;
}
function groupBy(items) {
  const map = new Map();
  for (const item of items) map.set(item.file, [...(map.get(item.file) ?? []), item]);
  return map;
}

// ---------- rules. `find` returns { hits, strength 0..1 }. Points = weight * strength. Weights add up to 100.

export const RULES = [
  {
    id: 'purple-gradient', weight: 12, title: 'Purple-to-blue gradient',
    why: 'Violet-to-blue is the default gradient of AI builders and of the demos they learned from, so it says nothing about this product.',
    instead: 'Use one flat colour with a reason behind it (from the product, its material or its place), for example hi-vis #FFD400 on #16181A for a tool used on building sites, and spend it on one element.',
    find(page) {
      const hits = styled(page, 'base', about(/background|border-image/, (d) => isPurpleBlueGradient(backgrounds(d))));
      return { hits, strength: step(total(hits), [[1, 0.5], [2, 0.75], [3, 1]]) };
    },
  },
  {
    id: 'gradient-text', weight: 10, title: 'Gradient text',
    why: 'Gradient-filled words in a headline are a stock effect; they also lower contrast and look the same on every landing page.',
    instead: 'Emphasise with type: a real italic, one much larger word, or a heavier weight in a single solid colour.',
    find(page) {
      const hits = styled(page, 'base', about(/background-clip/, clipsText));
      return { hits, strength: step(total(hits), [[1, 0.6], [2, 1]]) };
    },
  },
  {
    id: 'emoji-icon', weight: 10, title: 'Emoji as icons',
    why: 'Emoji used as feature icons look different on every system and signal that nobody drew or chose an icon.',
    instead: 'Drop the icon if the heading already says it, use a number or a small real screenshot, or take one drawn set (Phosphor, Tabler) in one weight.',
    find(page) {
      const hits = page.elements
        .filter((el) => !kids(el).length && el.children.length && !inside(el, (up) => up.name === 'button' && isEmoji(textOf(up))))
        .filter((el) => isEmoji(textOf(el)) || (/^(?:h[1-6]|li)$/.test(el.name) && leadingEmoji(textOf(el))))
        .map((el) => at(el));
      hits.push(...page.strings.filter((s) => isEmoji(s.text)).map((s) => ({ file: s.file, line: s.line, text: s.text })));
      for (const rule of page.css) for (const d of rule.decls) if (d.prop === 'content' && isEmoji(d.value.replace(/["']/g, ''))) hits.push({ file: rule.file, line: d.line, text: d.value, count: rule.elements.length || 1 });
      return { hits, strength: step(total(hits), [[2, 0.4], [3, 0.8], [5, 1]]) };
    },
  },
  {
    id: 'same-card', weight: 8, title: 'Every block is the same card',
    why: 'When features, prices, quotes and forms all sit in one identical rounded box, nothing on the page is more important than anything else.',
    instead: 'Keep the box for things people act on. Separate the rest with space, a 1px rule or a change of column width.',
    find(page) {
      const cards = page.elements.map((el) => ({ el, look: cardLook(el) })).filter((c) => c.look);
      const looks = new Map();
      for (const card of cards) looks.set(card.look, [...(looks.get(card.look) ?? []), card.el]);
      const count = (list) => list.reduce((n, el) => n + times(el), 0);
      const [look, same] = [...looks].sort((a, b) => count(b[1]) - count(a[1]))[0] ?? [];
      const n = same ? count(same) : 0;
      if (n < 5 || new Set(same.map((el) => el.parent)).size < 2 || n < 0.8 * count(cards.map((c) => c.el))) return { hits: [], strength: 0 };
      return { hits: [{ ...at(same[0], `${n} blocks look like this: ${short(look)}`), count: n }], strength: step(n, [[5, 0.6], [8, 1]]) };
    },
  },
  {
    id: 'three-cards', weight: 12, title: 'Row of identical feature cards',
    why: 'Three equal "icon, title, one sentence" cards are the most copied section on the web, and equal cards mean nobody ranked the features.',
    instead: 'Rank them. Give the main feature a wide block with a real screenshot or real data, and turn the others into a short plain list beside it.',
    find(page) {
      const hits = featureRows(page);
      return { hits, strength: hits.length > 1 || hits[0]?.full ? 1 : hits.length * 0.7 };
    },
  },
  {
    id: 'eyebrow', weight: 8, title: 'Uppercase label over every heading',
    why: 'A small spaced uppercase label above each heading repeats what the heading says and gives every section the same rhythm.',
    instead: 'Delete the labels and make the headings specific ("Refunds in two days" instead of FEATURES + "Everything you need").',
    find(page) {
      const headings = page.elements.filter((el) => /^h[12]$/.test(el.name));
      const labels = headings.map(eyebrow).filter(Boolean);
      const hits = labels.map((el) => at(el));
      const all = headings.reduce((n, el) => n + times(el), 0);
      if (total(hits) < 3 || total(hits) < 0.5 * all) return { hits: [], strength: 0 };
      return { hits, strength: step(total(hits), [[3, 0.75], [4, 1]]) };
    },
  },
  {
    id: 'glass', weight: 7, title: 'Glass blur on content blocks',
    why: 'Frosted panels make sense over moving content (a sticky header, a dialog). On ordinary cards there is nothing behind to blur.',
    instead: 'Give the panels a solid background one step lighter or darker than the page, and keep the blur for the sticky header.',
    find(page) {
      const overlay = (el) => inside(el, (up) => /^(?:header|nav|dialog)$/.test(up.name) || up.attrs.get('role') === 'dialog'
        || /^(?:fixed|sticky)$/.test(up.style?.base.position ?? '') || (up.classes ?? []).some((c) => /header|nav|modal|dialog|overlay|drawer/i.test(c)))
        || (el.classes ?? []).some((c) => /header|nav|modal|dialog|overlay|drawer/i.test(c)) || /^(?:fixed|sticky)$/.test(el.style.base.position ?? '');
      const hits = styled(page, 'base', about(/backdrop-filter/, (d) => blurRadius(d['backdrop-filter'] ?? d['-webkit-backdrop-filter']) > 0), overlay);
      return total(hits) < 3 ? { hits: [], strength: 0 } : { hits, strength: step(total(hits), [[3, 0.6], [5, 1]]) };
    },
  },
  {
    id: 'hover-lift', weight: 7, title: 'Everything lifts on hover',
    why: 'Lifting every card on hover promises a click that most of them do not have, and it is the first effect every generator adds.',
    instead: 'Only react on things that can be clicked, and change one property: underline the link or darken the border.',
    find(page) {
      const lifts = (d) => /translateY\(\s*-|translate3d\([^,]+,\s*-|scale\(\s*1\.\d/.test(d.transform ?? '') || /^\s*1\.\d/.test(d.scale ?? '') || /^\S+\s+-/.test(d.translate ?? '');
      const hits = styled(page, 'hover', about(/transform|scale|translate/, lifts));
      return total(hits) < 3 ? { hits: [], strength: 0 } : { hits, strength: step(total(hits), [[3, 0.6], [6, 1]]) };
    },
  },
  {
    id: 'filler-copy', weight: 12, title: 'Copy that fits any product',
    why: 'These phrases could be pasted onto any other site without changing a word, so a visitor learns nothing.',
    instead: 'Say what it does, for whom, with one checkable detail: "Turns a bank CSV into a tax report in about a minute".',
    find(page) {
      const hits = findFiller(page.copy);
      return { hits, strength: step(new Set(hits.map((h) => h.text.toLowerCase())).size, [[1, 0.2], [2, 0.45], [3, 0.7], [4, 1]]) };
    },
  },
  {
    id: 'invented-proof', weight: 9, title: 'Proof without a source',
    why: 'Round numbers, "trusted by thousands" and stock names are what generators fill in when they have no facts. This tool cannot know whether they are true; a visitor cannot either.',
    instead: 'Delete it, or replace it with one fact you can link: a public repo, a named customer with their page, a dated measurement.',
    find(page) {
      const groups = [statRows(page), findTrustClaims(page.copy), findStockPeople(page.copy)];
      return { hits: groups.flat(), strength: Math.min(1, groups.filter((g) => g.length).length * 0.4) };
    },
  },
  {
    id: 'glow-blob', weight: 5, title: 'Blurred colour blobs in the background',
    why: 'Large blurred circles behind the hero are decoration with no subject; most generated dark pages have two of them.',
    instead: 'Leave the background plain, or show the subject itself: the product, a map, a texture from the real thing.',
    find(page) {
      const hits = styled(page, 'base', about(/^filter/, (d) => blurRadius(d.filter) >= 40 && /absolute|fixed/.test(d.position ?? '')));
      return { hits, strength: step(total(hits), [[1, 0.5], [2, 1]]) };
    },
  },
];
