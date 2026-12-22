// A small tolerant parser for HTML and for Vue/Svelte/Astro templates. It never throws: broken markup gives a
// best-effort tree, as in a browser.
import { skipBraces } from './jsx.js';

const VOID = new Set('area base br col embed hr img input link meta param source track wbr'.split(' '));
const RAW = new Set(['script', 'style', 'textarea', 'title', 'iframe', 'xmp']);
const CLOSES_P = new Set(('address article aside blockquote details div dl fieldset figcaption figure footer form h1 h2 h3 h4 h5 h6 '
  + 'header hgroup hr main menu nav ol p pre section table ul').split(' '));
// Opening one of these ends an open element from the list, unless a barrier element is in between.
const IMPLIED = {
  li: [['li'], ['ul', 'ol', 'menu']],
  dt: [['dt', 'dd'], ['dl']], dd: [['dt', 'dd'], ['dl']],
  option: [['option'], ['select', 'datalist']], optgroup: [['option', 'optgroup'], ['select']],
  tr: [['tr', 'td', 'th'], ['table', 'thead', 'tbody', 'tfoot']],
  td: [['td', 'th'], ['tr', 'table']], th: [['td', 'th'], ['tr', 'table']],
  tbody: [['tr', 'td', 'th', 'thead', 'tbody', 'tfoot'], ['table']],
  thead: [['tr', 'td', 'th', 'thead', 'tbody', 'tfoot'], ['table']],
  tfoot: [['tr', 'td', 'th', 'thead', 'tbody', 'tfoot'], ['table']],
};
const P_BARRIER = ['table', 'td', 'th', 'button', 'object', 'template', 'svg', 'caption'];

const ENTITIES = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0', copy: '©', reg: '®', trade: '™', hellip: '…',
  mdash: '—', ndash: '–', laquo: '«', raquo: '»', rarr: '→', larr: '←', times: '×', middot: '·', bull: '•',
  lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', shy: '\u00ad', zwnj: '\u200c', zwj: '\u200d',
};

export function decodeEntities(text) {
  return text.replace(/&(?:#x([\da-f]{1,6})|#(\d{1,7})|([a-z]+));?/gi, (all, hex, dec, name) => {
    if (name) return ENTITIES[name] ?? all;
    const code = hex ? parseInt(hex, 16) : Number(dec);
    return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '\ufffd';
  });
}

export function lineIndex(source) {
  const starts = [0];
  for (let i = source.indexOf('\n'); i !== -1; i = source.indexOf('\n', i + 1)) starts.push(i + 1);
  return (offset) => {
    let lo = 0;
    let hi = starts.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (starts[mid] <= offset) lo = mid; else hi = mid - 1;
    }
    return { line: lo + 1, col: offset - starts[lo] + 1 };
  };
}

/**
 * With `component: true`, names keep their case (<Card>), {…} attribute values may contain spaces and ">",
 * and tags may close themselves.
 * Returns { type: 'root', children }. Nodes:
 *   element { type, name, attrs: Map<lowercase name, string>, children, parent, start, line, col }
 *   text    { type, text, parent, start, line, col }     comment { type, text, ... }
 */
export function parseHtml(source, { component = false } = {}) {
  const at = lineIndex(source);
  const root = { type: 'root', name: '#root', attrs: new Map(), children: [], parent: null };
  let open = root;
  let i = 0;

  const add = (node, start) => {
    Object.assign(node, { parent: open, start, ...at(start) });
    open.children.push(node);
    return node;
  };
  const addText = (start, end, decode = true) => {
    if (end <= start) return;
    const raw = source.slice(start, end);
    add({ type: 'text', text: decode ? decodeEntities(raw) : raw }, start);
  };
  const closeNearest = (names, barriers) => {
    let found = null;
    for (let el = open; el !== root && !barriers.includes(el.name); el = el.parent) if (names.includes(el.name)) found = el;
    if (found) open = found.parent;
  };

  while (i < source.length) {
    const lt = source.indexOf('<', i);
    if (lt === -1) { addText(i, source.length); break; }
    const next = source[lt + 1] ?? '';

    if (source.startsWith('<!--', lt)) {
      addText(i, lt);
      // "<!-->" and "<!--->" are complete comments.
      const short = /^<!--(-?)>/.exec(source.slice(lt, lt + 7));
      const end = short ? lt + short[0].length - 3 : source.indexOf('-->', lt + 4);
      add({ type: 'comment', text: short ? '' : source.slice(lt + 4, end === -1 ? undefined : end) }, lt);
      i = end === -1 ? source.length : end + 3;
    } else if (next === '!' || next === '?') {
      addText(i, lt);
      const cdata = source.startsWith('<![CDATA[', lt);
      const end = source.indexOf(cdata ? ']]>' : '>', lt);
      i = end === -1 ? source.length : end + (cdata ? 3 : 1);
    } else if (next === '/' && /[a-z]/i.test(source[lt + 2] ?? '')) {
      addText(i, lt);
      const name = /^[^\s/>]+/.exec(source.slice(lt + 2, lt + 130))[0];
      for (let el = open; el !== root; el = el.parent) if (el.name.toLowerCase() === name.toLowerCase()) { open = el.parent; break; }
      const end = source.indexOf('>', lt);
      i = end === -1 ? source.length : end + 1;
    } else if (/[a-z]/i.test(next)) {
      addText(i, lt);
      i = openTag(lt);
    } else {
      addText(i, lt + 1); // a lone "<" is text
      i = lt + 1;
    }
  }
  return root;

  function openTag(start) {
    let p = start + 1;
    while (p < source.length && !/[\s/>]/.test(source[p])) p++;
    const written = source.slice(start + 1, p);
    const name = component ? written : written.toLowerCase();
    const attrs = new Map();
    let selfClosing = false;
    for (;;) {
      while (p < source.length && /[\s/]/.test(source[p])) { selfClosing = source[p] === '/'; p++; }
      if (p >= source.length || source[p] === '>') { p++; break; }
      selfClosing = false;
      if (component && source[p] === '{') { p = skipBraces(source, p); continue; } // {...spread}, {shorthand}
      const from = p++;
      while (p < source.length && !/[\s/>=]/.test(source[p])) p++;
      const key = source.slice(from, p).toLowerCase();
      let q = p;
      while (/\s/.test(source[q] ?? '')) q++;
      let value = '';
      if (source[q] === '=') {
        q++;
        while (/\s/.test(source[q] ?? '')) q++;
        const quote = source[q];
        if (quote === '"' || quote === "'") {
          const end = source.indexOf(quote, q + 1);
          value = source.slice(q + 1, end === -1 ? source.length : end);
          p = end === -1 ? source.length : end + 1;
        } else if (component && quote === '{') {
          p = skipBraces(source, q);
          value = source.slice(q, p);
        } else {
          p = q;
          while (p < source.length && !/[\s>]/.test(source[p])) p++;
          value = source.slice(q, p);
        }
      }
      if (!attrs.has(key)) attrs.set(key, decodeEntities(value)); // the first duplicate wins, as in browsers
    }

    if (CLOSES_P.has(name)) closeNearest(['p'], P_BARRIER);
    if (IMPLIED[name]) closeNearest(...IMPLIED[name]);
    const el = add({ type: 'element', name, attrs, children: [] }, start);
    const foreign = hasAncestor(el, 'svg') || hasAncestor(el, 'math');
    if (VOID.has(name) || (selfClosing && (component || foreign || name === 'svg'))) return p;
    open = el;
    if (RAW.has(name) && !foreign) {
      const close = new RegExp(`</${name}(?=[\\s/>])`, 'gi');
      close.lastIndex = p;
      const end = close.exec(source)?.index ?? source.length;
      addText(p, end, name === 'textarea' || name === 'title');
      open = el.parent;
      const gt = source.indexOf('>', end);
      return gt === -1 ? source.length : gt + 1;
    }
    return p;
  }
}

function hasAncestor(node, name) {
  for (let el = node.parent; el; el = el.parent) if (el.name === name) return true;
  return false;
}

export function* walk(node) {
  for (const child of node.children ?? []) {
    yield child;
    if (child.type === 'element') yield* walk(child);
  }
}

export const elements = (node) => [...walk(node)].filter((n) => n.type === 'element');
