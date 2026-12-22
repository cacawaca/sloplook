// Finds JSX inside JS/TS source. Not a JS parser: it only knows strings, templates, comments, regex literals and
// braces, which is enough to tell markup from `a < b` and from string contents.
import { decodeEntities, lineIndex } from './html.js';

const REGEX_BEFORE = /(?:^|[=(,;:!&|?{}[\]+\-*%~^<>]|\b(?:return|typeof|case|in|of|do|else|void|delete|throw|new))\s*$/;
const JSX_BEFORE = /(?:^|[=(,;:!&|?{}[>]|\b(?:return|default|else|case))\s*$/;

/** Returns the index after the string/template that starts at i. */
function skipString(source, i) {
  const quote = source[i];
  for (let p = i + 1; p < source.length; p++) {
    if (source[p] === '\\') p++;
    else if (source[p] === quote) return p + 1;
    else if (quote === '`' && source[p] === '$' && source[p + 1] === '{') p = skipBraces(source, p + 1) - 1;
    else if (quote !== '`' && source[p] === '\n') return p;
  }
  return source.length;
}

function skipComment(source, i) {
  const line = source[i + 1] === '/';
  const end = source.indexOf(line ? '\n' : '*/', i + 2);
  return end === -1 ? source.length : end + (line ? 0 : 2);
}

function skipRegex(source, i) {
  let set = false;
  for (let p = i + 1; p < source.length; p++) {
    const c = source[p];
    if (c === '\\') p++;
    else if (c === '\n') return i + 1;
    else if (c === '[') set = true;
    else if (c === ']') set = false;
    else if (c === '/' && !set) return p + 1;
  }
  return i + 1;
}

/** Index after the `}` that matches the `{` at i. */
export function skipBraces(source, i) {
  let depth = 0;
  for (let p = i; p < source.length;) {
    const c = source[p];
    if (c === '"' || c === "'" || c === '`') { p = skipString(source, p); continue; }
    if (c === '/' && (source[p + 1] === '/' || source[p + 1] === '*')) { p = skipComment(source, p); continue; }
    if (c === '{') depth++;
    if (c === '}' && --depth === 0) return p + 1;
    p++;
  }
  return source.length;
}

/**
 * Returns { root, strings }: the same tree shape as parseHtml, plus every string literal that is not a JSX attribute.
 * An element built inside `.map(` has `loop: { list }`, where list is the name of the mapped variable.
 */
export function parseJsx(source) {
  const at = lineIndex(source);
  const root = { type: 'root', name: '#root', attrs: new Map(), children: [], parent: null };
  const strings = [];
  code(0, root, false);
  return { root, strings };

  /** Scans code until the end, or until the `}` that closes the expression. Returns the index after it. */
  function code(start, parent, nested) {
    let depth = 0;
    for (let p = start; p < source.length;) {
      const c = source[p];
      if (c === '"' || c === "'" || c === '`') {
        const end = skipString(source, p);
        strings.push({ text: source.slice(p + 1, end - 1).replace(/\$\{[^}]*\}/g, ' '), start: p, ...at(p) });
        p = end;
      } else if (c === '/' && (source[p + 1] === '/' || source[p + 1] === '*')) {
        p = skipComment(source, p);
      } else if (c === '/' && REGEX_BEFORE.test(source.slice(Math.max(start, p - 24), p))) {
        p = skipRegex(source, p);
      } else if (c === '<' && /[A-Za-z>]/.test(source[p + 1] ?? '') && JSX_BEFORE.test(source.slice(Math.max(start, p - 24), p))) {
        const kept = strings.length;
        const count = parent.children.length;
        const end = element(p, parent);
        if (end === -1) { strings.length = kept; parent.children.length = count; p++; continue; }
        const list = nested && /([\w$]+)\s*(?:\?\.|\.)\s*map\s*\(/.exec(source.slice(start, p));
        if (list && parent.children[count]) parent.children[count].loop = { list: list[1] };
        p = end;
      } else {
        if (c === '{') depth++;
        if (c === '}' && nested && depth-- === 0) return p + 1;
        p++;
      }
    }
    return source.length;
  }

  /** Parses the element at `<`. Returns the index after it, or -1 when this is not JSX (generics, comparison). */
  function element(start, parent) {
    let p = start + 1;
    const name = /^[\w$.:-]*/.exec(source.slice(p, p + 100))[0];
    p += name.length;
    const el = { type: 'element', name: name.replace(/^motion\./, '') || '#fragment', attrs: new Map(), children: [], parent, start, ...at(start) };
    parent.children.push(el);
    for (;;) {
      while (/\s/.test(source[p] ?? '')) p++;
      const c = source[p];
      if (c === undefined) return -1;
      if (c === '/' && source[p + 1] === '>') return p + 2;
      if (c === '/' && (source[p + 1] === '*' || source[p + 1] === '/')) { p = skipComment(source, p); continue; }
      if (c === '>') { p++; break; }
      if (c === '{') { p = skipBraces(source, p); continue; }
      const key = /^[\w$:-]+/.exec(source.slice(p, p + 100))?.[0];
      if (!key || key === 'extends') return -1;
      p += key.length;
      while (/\s/.test(source[p] ?? '')) p++;
      let value = '';
      if (source[p] === '=') {
        p++;
        while (/\s/.test(source[p] ?? '')) p++;
        const from = p;
        if (source[p] === '{') { p = skipBraces(source, p); value = source.slice(from, p); }
        else if (source[p] === '"' || source[p] === "'") {
          const end = source.indexOf(source[p], p + 1);
          if (end === -1) return -1;
          value = source.slice(p + 1, end);
          p = end + 1;
        } else return -1;
      }
      el.attrs.set(key, value);
    }
    // children
    for (;;) {
      const next = source.slice(p).search(/[<{]/);
      if (next === -1) return -1;
      if (next > 0) {
        const text = source.slice(p, p + next);
        el.children.push({ type: 'text', text: decodeEntities(text), parent: el, start: p, ...at(p) });
      }
      p += next;
      if (source[p] === '{') {
        const before = el.children.length;
        const end = code(p + 1, el, true);
        if (el.children.length === before && !/^\{\s*(?:\/\*[\s\S]*\*\/)?\s*\}$/.test(source.slice(p, end))) {
          const literal = /^\{\s*(["'`])([^"'`$]*)\1\s*\}$/.exec(source.slice(p, end));
          el.children.push({ type: 'text', text: literal ? literal[2] : '', expr: !literal, parent: el, start: p, ...at(p) });
        }
        p = end;
      } else if (source[p + 1] === '/') {
        const end = source.indexOf('>', p);
        return end === -1 ? -1 : end + 1;
      } else {
        const end = element(p, el);
        if (end === -1) return -1;
        p = end;
      }
    }
  }
}
