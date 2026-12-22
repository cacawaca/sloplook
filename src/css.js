// A small CSS reader: flat list of rules with line numbers. Understands nesting and SCSS-style `&`.
import { lineIndex } from './html.js';

/** Replaces comments with spaces so that offsets stay the same. */
export const blankComments = (css) => css.replace(/\/\*[\s\S]*?(?:\*\/|$)/g, (c) => c.replace(/[^\n]/g, ' '));

/** Returns [{ selectors: string[], decls: [{ prop, value, line }], line, at: string[] }]. */
export function parseCss(source, firstLine = 1) {
  const css = blankComments(source);
  const at = lineIndex(css);
  const line = (offset) => at(offset).line + firstLine - 1;
  const rules = [];
  block(0, [], []);
  return rules;

  function block(start, parents, atRules) {
    let from = start;
    let current = null;
    const declare = (end) => {
      const text = css.slice(from, end);
      const match = /^\s*(--[\w-]+|-?[a-z][\w-]*)\s*:\s*([\s\S]+)$/i.exec(text);
      if (!match || !parents.length) return;
      if (!current) rules.push(current = { selectors: parents, decls: [], line: line(from + text.search(/\S/)), at: atRules });
      current.decls.push({ prop: match[1].toLowerCase(), value: match[2].trim(), line: line(from + text.search(/\S/)) });
    };
    for (let p = start; p < css.length; p++) {
      const c = css[p];
      if (c === '"' || c === "'") {
        const end = css.indexOf(c, p + 1);
        p = end === -1 ? css.length : end;
      } else if (c === '(') {
        // url(data:...;base64) and friends contain ; and {
        let depth = 1;
        while (depth && ++p < css.length) depth += css[p] === '(' ? 1 : css[p] === ')' ? -1 : 0;
      } else if (c === ';') {
        declare(p);
        from = p + 1;
      } else if (c === '}') {
        declare(p);
        return p;
      } else if (c === '{') {
        const head = css.slice(from, p).trim();
        const conditional = /^@(?:media|supports|layer|container|scope|include|starting-style)\b/i.test(head);
        if (head.startsWith('@') && !conditional) p = block(p + 1, /^@theme\b/.test(head) ? [':root'] : [], [...atRules, head]);
        else if (conditional) p = block(p + 1, parents, [...atRules, head]);
        else p = block(p + 1, nest(parents, splitTop(head)), atRules);
        current = null;
        from = p + 1;
      }
    }
    return css.length;
  }
}

function nest(parents, selectors) {
  if (!parents.length) return selectors;
  return parents.flatMap((parent) => selectors.map((s) => (s.includes('&') ? s.replaceAll('&', parent) : `${parent} ${s}`)));
}

/** Splits on commas that are not inside parentheses or brackets. */
export function splitTop(text, separator = ',') {
  const parts = [];
  let depth = 0;
  let from = 0;
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '(' || text[i] === '[') depth++;
    else if (text[i] === ')' || text[i] === ']') depth--;
    else if (text[i] === separator && depth === 0) { parts.push(text.slice(from, i)); from = i + 1; }
  }
  parts.push(text.slice(from));
  return parts.map((s) => s.trim()).filter(Boolean);
}

/** "a:hover > .b" -> { compounds: [{ tag, classes, id, comb }], hover, pseudo } or null when not supported. */
export function parseSelector(selector) {
  const hover = /(?<!\\):hover\b/.test(selector);
  const pseudo = /(?<!\\)::?(?:before|after|placeholder|marker|selection|backdrop|first-letter|first-line)\b/.test(selector);
  const plain = selector
    .replace(/(?<!\\):(?:not|is|where|has|nth-[\w-]+|global|deep|host|host-context)\([^)]*\)/g, '')
    .replace(/(?<!\\)::?[\w-]+(?:\([^)]*\))?/g, '')
    .replace(/\[[^\]]*\]/g, '')
    .replace(/\s*([>+~])\s*/g, ' $1 ')
    .trim();
  if (!plain) return null;
  const compounds = [];
  let comb = ' ';
  for (const part of plain.split(/\s+/)) {
    if (/^[>+~]$/.test(part)) { comb = part; continue; }
    const match = /^(\*|[a-z][\w-]*)?((?:[.#](?:\\.|[\w-]|[^\x00-\x7f])+)*)$/i.exec(part);
    if (!match) return null;
    const names = match[2].match(/[.#](?:\\.|[\w-]|[^\x00-\x7f])+/g) ?? [];
    compounds.push({
      tag: match[1] && match[1] !== '*' ? match[1].toLowerCase() : null,
      classes: names.filter((n) => n[0] === '.').map((n) => n.slice(1).replace(/\\(.)/g, '$1')),
      id: names.find((n) => n[0] === '#')?.slice(1) ?? null,
      comb,
    });
    comb = ' ';
  }
  return compounds.length ? { compounds, hover, pseudo } : null;
}
