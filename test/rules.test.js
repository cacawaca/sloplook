import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_LIMIT, RULES, analyze } from '../src/index.js';

const html = (body, css = '') => analyze([{ path: 'a.html', source: `<style>${css}</style>${body}` }]);
const ids = (result) => result.rules.map((r) => r.id);
const rule = (result, id) => result.rules.find((r) => r.id === id);
const repeat = (n, s) => Array.from({ length: n }, (_, i) => s.replaceAll('#', i)).join('');
const flags = (id, result) => assert.ok(rule(result, id), `expected ${id}, got ${ids(result)}`);
const quiet = (id, result) => assert.ok(!rule(result, id), `did not expect ${id}: ${JSON.stringify(rule(result, id)?.hits)}`);

test('weights add up to 100 and no two rules can reach the default limit', () => {
  const weights = RULES.map((r) => r.weight).sort((a, b) => b - a);
  assert.equal(weights.reduce((a, b) => a + b), 100);
  assert.ok(weights[0] + weights[1] < DEFAULT_LIMIT);
});

test('purple-gradient: CSS, variables, Tailwind, JSX style; one of them stays far below the limit', () => {
  const css = html('<div class="h">x</div>', ':root{--a:#667eea;--b:#764ba2}.h{background:linear-gradient(90deg,var(--a),var(--b))}');
  assert.deepEqual(ids(css), ['purple-gradient']);
  assert.ok(css.score <= 6);
  flags('purple-gradient', html('<div class="bg-gradient-to-r from-blue-500 to-purple-600">x</div>'));
  flags('purple-gradient', analyze([{ path: 'a.jsx', source: "x = <div style={{ background: 'linear-gradient(90deg, #667eea, #764ba2)' }}/>" }]));
  quiet('purple-gradient', html('<div class="bg-gradient-to-r from-amber-500 to-orange-600">x</div>', '.x{background:linear-gradient(#0a0,#050)}'));
});

test('gradient-text', () => {
  flags('gradient-text', html('<h1 class="bg-clip-text text-transparent bg-gradient-to-r from-red-500 to-pink-500">x</h1>'));
  flags('gradient-text', html('<h1>x</h1>', 'h1{-webkit-background-clip:text;background-image:linear-gradient(red,blue)}'));
  quiet('gradient-text', html('<h1>x</h1>', 'h1{background:url(paper.jpg);background-clip:text}.a{background-clip:padding-box}'));
});

test('emoji-icon: icons and headings, not emoji in a sentence, flags or text symbols', () => {
  flags('emoji-icon', html('<div>🚀</div><h3>⚡ Fast</h3><span>&#128274;</span>'));
  flags('emoji-icon', analyze([{ path: 'a.tsx', source: "const f = [{ icon: '🚀' }, { icon: '⚡' }, { icon: '🔒' }];" }]));
  quiet('emoji-icon', html('<p>Thanks 🎉 to all</p><p>We 🎉</p><span>🇩🇪</span><span>🇫🇷</span><span>→</span><span>✓</span><span>©</span><span>1</span><span>2</span>'));
});

test('three-cards: identical icon/title/text trios, not different or plain columns', () => {
  const card = '<div class="card"><svg></svg><h3>T#</h3><p>Some text here.</p></div>';
  const css = '.card{border-radius:12px;border:1px solid #ccc;padding:24px}';
  assert.equal(rule(html(`<div>${repeat(3, card)}</div>`, css), 'three-cards').points, 12);
  flags('three-cards', html(`<div>${repeat(6, card)}</div>`, css));
  quiet('three-cards', html(`<div>${repeat(3, '<div><h3>T#</h3><p>Plain column.</p></div>')}</div>`));
  quiet('three-cards', html(`<div>${repeat(4, card)}</div>`, css));
  quiet('three-cards', html(`<div>${repeat(2, card)}<div class="card"><h3>Plan</h3><ul><li>a</ul></div></div>`, css));
});

test('three-cards: .map() over a list of known length, and card components', () => {
  const page = (n) => analyze([{ path: 'a.tsx', source: `const features = [${repeat(n, "{ t: 'a}#', d: 'b' },")}];
    export default () => <div className="grid grid-cols-4">{features.map((f) => (<div className={cn("rounded-xl border p-6", x && "y")}><Icon className="w-6"/><h3>{f.t}</h3><p>{f.d}</p></div>))}</div>` }]);
  flags('three-cards', page(3));
  quiet('three-cards', page(4));
  flags('three-cards', analyze([{ path: 'a.jsx', source: `x = <div>${repeat(3, '<FeatureCard title="T#" description="d" />')}</div>` }]));
  flags('three-cards', analyze([{ path: 'a.vue', source: '<script setup>\nconst items = [{a:1},{a:2},{a:3}]\n</script><template><div><div v-for="i in items" class="rounded-lg shadow p-4"><h3>{{ i.a }}</h3><p>text</p></div></div></template>' }]));
  flags('three-cards', analyze([{ path: 'a.svelte', source: '<script>\nconst items = [{a:1},{a:2},{a:3}]\n</script><div>{#each items as i}<div class="rounded-lg shadow p-4"><h3>{i.a}</h3><p>text</p></div>{/each}</div>' }]));
});

test('same-card: one look everywhere, not a single list and not pills', () => {
  const css = '.c{border-radius:16px;box-shadow:0 1px 2px #000;padding:20px}.pill{border-radius:999px;border:1px solid;padding:12px}';
  const card = '<div class="c"><b>x</b></div>';
  flags('same-card', html(`<section>${repeat(3, card)}</section><section>${repeat(3, card)}</section>`, css));
  quiet('same-card', html(`<section>${repeat(9, card)}</section>`, css));
  quiet('same-card', html(`<p>${repeat(4, '<a class="pill"><i></i></a>')}</p><p>${repeat(4, '<a class="pill"><i></i></a>')}</p>`, css));
});

test('eyebrow: on most headings, not one or two', () => {
  const section = '<section><p class="uppercase tracking-wide text-sm">Label #</p><h2>H</h2></section>';
  flags('eyebrow', html(repeat(3, section)));
  quiet('eyebrow', html(repeat(2, section)));
  quiet('eyebrow', html(repeat(3, section) + repeat(5, '<h2>Plain</h2>')));
  quiet('eyebrow', html(repeat(4, '<section><p>Normal sentence before.</p><h2>H</h2></section>')));
});

test('glass: content blocks, not headers and dialogs', () => {
  flags('glass', html(repeat(3, '<div class="g">x</div>'), '.g{backdrop-filter:blur(10px)}'));
  quiet('glass', html(`<header class="g"></header><div class="g fixed"></div>${repeat(3, '<div role="dialog" class="g"></div>')}`, '.g{backdrop-filter:blur(10px)}'));
  quiet('glass', html(repeat(5, '<div class="g">x</div>'), '.g{backdrop-filter:saturate(1.2)}'));
});

test('hover-lift: many elements, not one button or another hover effect', () => {
  flags('hover-lift', html(repeat(3, '<div class="c">x</div>'), '.c:hover{transform:translateY(-4px)}'));
  flags('hover-lift', html(repeat(3, '<div class="hover:scale-105">x</div>')));
  quiet('hover-lift', html('<a class="c">x</a>', '.c:hover{transform:translateY(-4px)}'));
  quiet('hover-lift', html(repeat(9, '<div class="c">x</div>'), '.c:hover{transform:translateX(4px);color:red}.c{transform:translateY(-4px)}'));
});

test('filler-copy: English and Russian, across inline tags; not in code or quotes', () => {
  const en = html('<h1>Unlock the\n <em>full potential</em> of data</h1><p>Seamless and effortless.</p>');
  assert.deepEqual(rule(en, 'filler-copy').hits.map((h) => h.text), ['Unlock the full potential', 'Seamless', 'effortless']);
  flags('filler-copy', html('<p>Инновационные решения и бесшовная интеграция</p>'));
  quiet('filler-copy', html('<pre>seamless()</pre><blockquote>They said it was seamless</blockquote><p>The seams are taped. Unlock the door.</p><p>небесшовный</p>'));
});

test('invented-proof: stat rows, trust claims, stock names; not sourced numbers or prices', () => {
  const stats = '<div><div><b>10K+</b><i>Users</i></div><div><b>99.9%</b><i>Uptime</i></div><div><b>24/7</b><i>Support</i></div></div>';
  flags('invented-proof', html(stats));
  flags('invented-proof', html('<h2>Trusted by 5,000+ companies</h2>'));
  flags('invented-proof', html('<p>Sarah Chen</p><p>CTO, Acme</p>'));
  quiet('invented-proof', html(stats.replace('Users', 'Users, <a href="https://x.org/report">2024 report</a>')));
  quiet('invented-proof', html('<div><div><b>$9</b><i>Basic</i></div><div><b>$29</b><i>Team</i></div><div><b>$99</b><i>Firm</i></div></div><p>Sarah Chen wrote this post.</p>'));
});

test('glow-blob: blurred absolute shapes only', () => {
  flags('glow-blob', html('<div class="absolute blur-3xl"></div>'));
  quiet('glow-blob', html('<div class="absolute blur-sm"></div><img class="blur-3xl">'));
});

test('CSS in one file and markup in another are joined; CSS alone works too', () => {
  const css = { path: 'a.css', source: '.c:hover { transform: scale(1.05) }' };
  const joined = analyze([css, { path: 'A.jsx', source: `x = <p>${repeat(3, '<div className={styles.c}/>')}</p>` }]);
  assert.deepEqual(rule(joined, 'hover-lift').hits, [{ file: 'a.css', line: 1, text: '.c:hover', count: 3 }]);
  quiet('hover-lift', analyze([css]));
});

test('ignore: comments and option', () => {
  const g = '.h{background:linear-gradient(#667eea,#764ba2)}';
  quiet('purple-gradient', html('<i class="h"></i>', `/* sloplook: ignore purple-gradient */\n${g}`));
  flags('purple-gradient', html('<i class="h"></i>', `/* sloplook: ignore glass */\n${g}`));
  assert.equal(html('<!-- sloplook: ignore-file --><h1>Unlock the power</h1>').score, 0);
  assert.equal(analyze([{ path: 'a.html', source: '<h1>Unlock the power</h1>' }], { ignore: ['filler-copy'] }).score, 0);
});
