import { parseCss } from './css.js';
import { elements, parseHtml, walk } from './html.js';
import { parseJsx } from './jsx.js';
import { RULES, kids, textOf } from './rules.js';
import { Styles } from './style.js';

export { RULES };
export const DEFAULT_LIMIT = 35;

export const VERDICTS = [
  [60, 'reads like a generic AI page'],
  [35, 'several stock patterns together: reads like a template'],
  [15, 'a few stock patterns'],
  [1, 'little that looks generic'],
  [0, 'no stock patterns found'],
];

const extension = (path) => /\.([a-z]+)$/i.exec(path)?.[1].toLowerCase() ?? 'html';
const SKIP_COPY = new Set(['script', 'style', 'code', 'pre', 'kbd', 'samp', 'svg', 'textarea', 'blockquote']);
const COPY_ATTR = /^(?:title|subtitle|description|desc|text|heading|headline|label|tagline|body|content)$/i;

/** Reads one file into { elements, css, strings, copy, ignored }. */
export function readSource(path, source) {
  const text = source.replace(/^\ufeff/, '');
  const type = extension(path);
  const out = { path, elements: [], css: [], strings: [], copy: [], lists: new Map() };
  if (/^(?:css|scss|less|pcss)$/.test(type)) out.css = parseCss(text);
  else if (/^(?:jsx|tsx|js|ts|mjs)$/.test(type)) readJsx(out, text);
  else readMarkup(out, text, /^(?:vue|svelte|astro)$/.test(type));
  for (const list of [out.elements, out.css, out.strings, out.copy]) for (const item of list) item.file = path;
  out.ignored = ignoredLines(text);
  return out;
}

function readJsx(out, text) {
  const { root, strings } = parseJsx(text);
  out.elements = elements(root);
  out.strings = strings;
  out.lists = listSizes(text);
  for (const el of out.elements) if (el.loop) el.loop.count = out.lists.get(el.loop.list);
  collectCopy(root, out.copy);
  out.copy.push(...strings.filter((s) => /\p{L}\s+\p{L}/u.test(s.text)).map(({ text: t, line }) => ({ text: t, line })));
  collectAttributes(out);
}

function readMarkup(out, text, component) {
  const root = parseHtml(text, { component });
  out.elements = elements(root);
  for (const el of out.elements) {
    if (el.name === 'style' && el.children[0]) out.css.push(...parseCss(el.children[0].text, el.children[0].line));
    if (component && el.name === 'script' && el.children[0]) {
      const offset = el.children[0].line - 1;
      const { strings } = parseJsx(el.children[0].text);
      const shifted = strings.map((s) => ({ ...s, line: s.line + offset }));
      out.strings.push(...shifted);
      out.copy.push(...shifted.filter((s) => /\p{L}\s+\p{L}/u.test(s.text)));
      for (const [name, size] of listSizes(el.children[0].text)) out.lists.set(name, size);
    }
  }
  if (component) for (const el of out.elements) markLoop(el, out.lists);
  collectCopy(root, out.copy);
  if (component) collectAttributes(out);
}

function markLoop(el, lists) {
  const vue = /\bin\s+([\w$.]+)\s*$/.exec(el.attrs.get('v-for') ?? '')?.[1];
  const row = el.parent.children;
  const before = row.slice(0, row.indexOf(el)).filter((n) => n.type === 'text' && n.text.trim()).at(-1);
  const svelte = before && /\{#each\s+([\w$.]+)[^}]*\}\s*$/.exec(before.text)?.[1];
  const name = (vue ?? svelte)?.split('.').at(-1);
  if (name) el.loop = { list: name, count: lists.get(name) };
}

/** const features = [{…}, {…}, {…}]  ->  features: 3 */
function listSizes(code) {
  const sizes = new Map();
  for (const m of code.matchAll(/([\w$]+)\s*(?::[^=;\n]{1,80})?[=:]\s*(?:ref\(|reactive\(|\$state\()?\[\s*\{/g)) {
    let depth = 0;
    let count = 0;
    for (let i = m.index + m[0].lastIndexOf('['); i < code.length; i++) {
      const c = code[i];
      if (c === '"' || c === "'" || c === '`') { const end = code.indexOf(c, i + 1); if (end === -1) break; i = end; continue; }
      if (c === '{' && depth === 1) count++;
      if (/[[{(]/.test(c)) depth++;
      if (/[\]})]/.test(c) && --depth === 0) break;
    }
    if (!sizes.has(m[1])) sizes.set(m[1], count);
  }
  return sizes;
}

/** Text of whole blocks ("Unlock the <em>power</em>" is one phrase), without code samples and quotations. */
function collectCopy(node, copy) {
  if (SKIP_COPY.has(node.name)) return;
  const own = node.children.find((c) => c.type === 'text' && /\p{L}/u.test(c.text));
  if (own && node.type === 'element') { copy.push({ text: textOf(node).trimStart(), line: firstTextLine(node) }); return; }
  for (const child of kids(node)) collectCopy(child, copy);
}
function firstTextLine(node) {
  for (const n of walk(node)) if (n.type === 'text' && n.text.trim()) return n.line + (/^\s*/.exec(n.text)[0].match(/\n/g)?.length ?? 0);
  return node.line;
}
function collectAttributes(out) {
  for (const el of out.elements) for (const [key, value] of el.attrs) if (COPY_ATTR.test(key) && /\s/.test(value)) out.copy.push({ text: value, line: el.line });
}

/** `sloplook: ignore [rule]` in any comment covers its own line and the next one; `ignore-file` covers the file. */
function ignoredLines(text) {
  const ignored = [];
  text.split('\n').forEach((line, i) => {
    const m = /sloplook:\s*(ignore-file|ignore)\b[ \t]*([a-z][a-z-]*[a-z])?/.exec(line);
    if (m) ignored.push({ from: m[1] === 'ignore' ? i + 1 : 0, to: m[1] === 'ignore' ? i + 2 : Infinity, rule: m[2] ?? null });
  });
  return ignored;
}

/**
 * Scores a set of files that together make one page (markup plus its styles).
 * files: [{ path, source }]. Returns { score, verdict, rules: [{ id, points, weight, hits, … }] }.
 */
export function analyze(files, { ignore = [] } = {}) {
  const sources = files.map((f) => readSource(f.path, f.source));
  const page = Object.fromEntries(['elements', 'css', 'strings', 'copy'].map((k) => [k, sources.flatMap((s) => s[k])]));
  page.styles = new Styles(page.css, page.elements);
  const ignored = new Map(sources.map((s) => [s.path, s.ignored]));
  const isIgnored = (rule, file, line) => ignored.get(file)?.some((i) => line >= i.from && line <= i.to && (!i.rule || i.rule === rule));

  const rules = [];
  for (const rule of RULES) {
    if (ignore.includes(rule.id)) continue;
    // Ignored places are taken out before counting, so that they do not add to the score either.
    const visible = {
      styles: page.styles,
      elements: page.elements.filter((x) => !isIgnored(rule.id, x.file, x.line)),
      css: page.css.filter((x) => !x.decls.some((d) => isIgnored(rule.id, x.file, d.line)) && !isIgnored(rule.id, x.file, x.line)),
      strings: page.strings.filter((x) => !isIgnored(rule.id, x.file, x.line)),
      copy: page.copy.filter((x) => !isIgnored(rule.id, x.file, x.line)),
    };
    const { hits, strength } = rule.find(visible);
    const points = Math.round(rule.weight * strength);
    if (!points) continue;
    rules.push({
      id: rule.id, title: rule.title, points, weight: rule.weight, why: rule.why, instead: rule.instead,
      hits: hits.map(({ file, line, text, count = 1 }) => ({ file, line, text, count })),
    });
  }
  rules.sort((a, b) => b.points - a.points);
  const score = rules.reduce((sum, r) => sum + r.points, 0);
  return { score, verdict: VERDICTS.find(([from]) => score >= from)[1], rules };
}
