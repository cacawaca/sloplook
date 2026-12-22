#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { relative } from 'node:path';
import { parseArgs } from 'node:util';
import { DEFAULT_LIMIT, RULES, analyze } from '../src/index.js';
import { loadPages } from '../src/project.js';

const USAGE = `sloplook - find the patterns that make a page look like generic AI output

Usage:
  sloplook <file or folder>...    HTML, CSS, SCSS, JSX, TSX, Vue, Svelte, Astro
  sloplook -                      read HTML from stdin
  sloplook --rules                list the rules and their weights

An HTML page is scored together with its local stylesheets.
Component files are scored together, as one page.

Options:
  --fail-at <n>      exit 1 when a score is n or more (default ${DEFAULT_LIMIT})
  --ignore <rule>    switch a rule off (repeatable)
  --all              print every place, not only the first 3 per rule
  --json             machine-readable output
  --version, --help

In a file: <!-- sloplook: ignore --> or /* sloplook: ignore glass */ skips that
line and the next one; "sloplook: ignore-file" skips the whole file.

Exit codes: 0 all scores below the limit, 1 at or above it, 2 bad usage.
`;

const wrap = (text, indent, width = 96) => {
  const lines = [''];
  for (const word of text.split(' ')) {
    if (lines.at(-1).length + word.length + 1 > width - indent.length) lines.push('');
    lines[lines.length - 1] += `${lines.at(-1) ? ' ' : ''}${word}`;
  }
  return lines.join(`\n${indent}`);
};

function print({ name, score, verdict, rules }, all) {
  console.log(`${name}\n  ${score}/100  ${verdict}`);
  for (const rule of rules) {
    console.log(`\n  +${rule.points} of ${rule.weight}  ${rule.title} [${rule.id}]`);
    const shown = all ? rule.hits : rule.hits.slice(0, 3);
    for (const h of shown) console.log(`      ${h.file}:${h.line}  ${h.text}${h.count > 1 ? `  (x${h.count})` : ''}`);
    if (rule.hits.length > shown.length) console.log(`      and ${rule.hits.length - shown.length} more (--all)`);
    console.log(`    Why:     ${wrap(rule.why, '             ')}`);
    console.log(`    Instead: ${wrap(rule.instead, '             ')}`);
  }
  console.log('');
}

function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      'fail-at': { type: 'string', default: String(DEFAULT_LIMIT) }, ignore: { type: 'string', multiple: true, default: [] },
      all: { type: 'boolean' }, json: { type: 'boolean' }, rules: { type: 'boolean' },
      help: { type: 'boolean', short: 'h' }, version: { type: 'boolean', short: 'v' },
    },
  });
  if (values.version) { console.log(JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version); return 0; }
  if (values.help) { process.stdout.write(USAGE); return 0; }
  if (values.rules) {
    if (values.json) console.log(JSON.stringify(RULES.map(({ id, weight, title, why, instead }) => ({ id, weight, title, why, instead })), null, 2));
    else for (const r of RULES) console.log(`${String(r.weight).padStart(3)}  ${r.id.padEnd(16)} ${r.title}`);
    return 0;
  }
  const limit = Number(values['fail-at']);
  const unknown = values.ignore.filter((id) => !RULES.some((r) => r.id === id));
  if (!positionals.length) { process.stderr.write(USAGE); return 2; }
  if (!(limit > 0)) { console.error('--fail-at must be a number above 0.'); return 2; }
  if (unknown.length) { console.error(`Unknown rule: ${unknown.join(', ')}. See sloplook --rules.`); return 2; }

  const fromStdin = positionals.length === 1 && positionals[0] === '-';
  const pages = fromStdin ? [{ name: 'stdin', files: [{ path: 'stdin.html', source: readFileSync(0, 'utf8') }] }] : loadPages(positionals);
  if (!pages.length) { console.error('No HTML, CSS or component files found.'); return 2; }
  const results = pages.map((p) => ({ name: p.name, ...analyze(p.files, { ignore: values.ignore }) })).sort((a, b) => b.score - a.score);
  if (values.json) console.log(JSON.stringify({ failAt: limit, pages: results }, null, 2));
  else for (const result of results) print(result, values.all);
  return results.some((r) => r.score >= limit) ? 1 : 0;
}

try {
  process.exitCode = main();
} catch (error) {
  if (error.code?.startsWith('ERR_PARSE_ARGS')) console.error(`${error.message}\n\n${USAGE}`);
  else if (error.path && error.code) console.error(`Cannot read ${relative(process.cwd(), error.path) || error.path}: ${error.code === 'ENOENT' ? 'no such file or folder' : error.code}`);
  else console.error(error);
  process.exitCode = 2;
}
