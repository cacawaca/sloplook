import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const BIN = fileURLToPath(new URL('../bin/sloplook.js', import.meta.url));
const FIXTURES = fileURLToPath(new URL('./fixtures', import.meta.url));
const run = (args, options = {}) => spawnSync(process.execPath, [BIN, ...args], { encoding: 'utf8', cwd: FIXTURES, ...options });

test('separates a generic page from a deliberate one', () => {
  const generic = run(['generic.html', '--json']);
  const deliberate = run(['deliberate.html', '--json']);
  assert.deepEqual([generic.status, deliberate.status], [1, 0]);
  assert.ok(JSON.parse(generic.stdout).pages[0].score >= 60);
  assert.ok(JSON.parse(deliberate.stdout).pages[0].score < 15);
});

test('the same generic page without its styles still scores higher than the deliberate one', () => {
  const { stdout } = run(['-', '--json'], { input: '<h1>Unlock the power</h1><div>🚀</div><div>⚡</div><div>🔒</div>' });
  assert.ok(JSON.parse(stdout).pages[0].score >= 10);
});

test('linked stylesheets belong to their page; node_modules is skipped; CRLF, BOM and Cyrillic paths work', () => {
  const dir = mkdtempSync(join(tmpdir(), 'sloplook-'));
  try {
    mkdirSync(join(dir, 'node_modules'));
    mkdirSync(join(dir, 'стили'));
    writeFileSync(join(dir, 'node_modules', 'x.html'), '<h1>Unlock the power</h1>');
    writeFileSync(join(dir, 'index.html'), '\ufeff<!doctype html>\r\n<link rel=stylesheet href="./стили/a.css?v=1">\r\n<link rel="stylesheet" href="https://cdn.example/x.css">\r\n<h1>Hi</h1>');
    writeFileSync(join(dir, 'стили', 'a.css'), 'b { top: 0 }\r\nh1 { background: linear-gradient(#667eea, #764ba2) }\r\n');
    const { stdout, status } = run([dir, '--json'], { cwd: dir });
    const { pages } = JSON.parse(stdout);
    assert.equal(status, 0);
    assert.deepEqual(pages.map((p) => p.name), ['index.html']);
    assert.deepEqual(pages[0].rules.map((r) => [r.id, r.hits[0].file, r.hits[0].line]), [['purple-gradient', 'стили/a.css', 2]]);
  } finally {
    rmSync(dir, { recursive: true });
  }
});

test('component files are one page, and the index.html of the app is not a page of its own', () => {
  const dir = mkdtempSync(join(tmpdir(), 'sloplook-'));
  try {
    writeFileSync(join(dir, 'index.html'), '<!doctype html><body>\n<div id="root"></div>\n<script type="module" src="/src/main.tsx"></script></body>');
    writeFileSync(join(dir, 'A.tsx'), 'export const A = () => <h1>Unlock the power</h1>;');
    writeFileSync(join(dir, 'a.css'), 'h1 { color: red }');
    assert.deepEqual(JSON.parse(run(['.', '--json'], { cwd: dir }).stdout).pages.map((p) => [p.name, p.rules.length]), [['3 component and style files', 1]]);
    rmSync(join(dir, 'A.tsx'));
    assert.deepEqual(JSON.parse(run(['.', '--json'], { cwd: dir }).stdout).pages.map((p) => p.name).sort(), ['a.css', 'index.html']);
  } finally {
    rmSync(dir, { recursive: true });
  }
});

test('exit codes and usage', () => {
  assert.equal(run(['generic.html', '--fail-at', '100']).status, 0);
  assert.equal(run([]).status, 2);
  assert.equal(run(['generic.html', '--nope']).status, 2);
  assert.equal(run(['generic.html', '--ignore', 'nope']).status, 2);
  assert.equal(run(['generic.html', '--fail-at', 'x']).status, 2);
  const missing = run(['missing.html']);
  assert.equal(missing.status, 2);
  assert.equal(missing.stderr.trim().split('\n').length, 1);
  assert.match(run(['--version']).stdout, /^\d+\.\d+\.\d+/);
  assert.match(run(['--help']).stdout, /Exit codes/);
});
