import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseCss, parseSelector } from '../src/css.js';
import { isPurpleBlueGradient, toLch } from '../src/color.js';
import { elements, parseHtml } from '../src/html.js';
import { parseJsx } from '../src/jsx.js';
import { tailwindStyle } from '../src/tailwind.js';

const names = (root) => elements(root).map((e) => e.name);

test('html: broken markup, unquoted attributes, comments, raw text', () => {
  const root = parseHtml('<ul><li class=a>1<li CLASS="b c">2</ul><!-- <b> --><script>if (a<b) "</div>"</script><p>x<div>y</div><img src=x>');
  assert.deepEqual(names(root), ['ul', 'li', 'li', 'script', 'p', 'div', 'img']);
  assert.equal(elements(root)[2].attrs.get('class'), 'b c');
  assert.equal(elements(root)[5].parent.type, 'root'); // <div> closes <p>
});

test('html: component mode keeps names and reads {…} values', () => {
  const root = parseHtml('<Card on:click={() => { a > b }} class="x"/><p>t</p>', { component: true });
  assert.deepEqual(names(root), ['Card', 'p']);
  assert.equal(elements(root)[0].attrs.get('class'), 'x');
  assert.equal(elements(root)[1].parent.type, 'root');
});

test('jsx: markup is told apart from generics, comparisons, strings and comments', () => {
  const source = `
    const f = <T,>(x: Array<string>) => x.length < y && z > 1;
    function g<T extends object>(a: Map<T, string>) { return a < b ? '<i>' : /<u>/.test(s); }
    // <b>no</b>
    const el = ok && <Card title="Hi there" {...rest} render={() => <s/>}><p>it's {n < 2 ? <em>a</em> : 'b'}</p></Card>;`;
  assert.deepEqual(names(parseJsx(source).root), ['Card', 'p', 'em']);
});

test('jsx: loops, line numbers, string literals', () => {
  const { root, strings } = parseJsx('const items = [{ icon: "🚀" }];\nreturn (\n  <ul>\n    {items.map((i) => (\n      <li key={i}>x</li>))}\n  </ul>);');
  const li = elements(root)[1];
  assert.equal(li.loop.list, 'items');
  assert.equal(li.line, 5);
  assert.deepEqual(strings.map((s) => s.text), ['🚀']);
});

test('jsx: unbalanced source does not hang or throw', () => {
  for (const s of ['<', '<a', '<a b={', '<a>{', 'x = <a><b></a>', '`${', '/* ', '<a>{`${', '<A b="']) assert.ok(parseJsx(s).root);
});

test('css: nesting, media, comments, data urls, line numbers', () => {
  const rules = parseCss('/* a{b:c} */\n.a { color: red;\n  &:hover { top: 1px }\n  .b & { x: y }\n}\n@media (min-width: 1px) { .c, .d { background: url(data:x;y{z}) } }\n@keyframes k { from { top: 0 } }');
  assert.deepEqual(rules.map((r) => r.selectors.join()), ['.a', '.a:hover', '.b .a', '.c,.d', 'from']);
  assert.equal(rules[1].line, 3);
  assert.equal(rules[3].decls[0].value, 'url(data:x;y{z})');
});

test('css: selectors', () => {
  const s = parseSelector('main > .md\\:x.b:hover');
  assert.deepEqual(s.compounds.map((c) => [c.tag, c.classes, c.comb]), [['main', [], ' '], [null, ['md:x', 'b'], '>']]);
  assert.equal(s.hover, true);
});

test('colour: known OKLCH hues and gradient families', () => {
  // Reference values: CSS Color 4, sRGB red and blue in OKLCH.
  assert.ok(Math.abs(toLch('#f00').hue - 29.23) < 0.1 && Math.abs(toLch('#f00').chroma - 0.2577) < 0.001);
  assert.ok(Math.abs(toLch('rgb(0 0 255)').hue - 264.05) < 0.1);
  assert.ok(Math.abs(toLch('hsl(240, 100%, 50%)').hue - 264.05) < 0.1);
  for (const yes of ['linear-gradient(135deg, #667eea 0%, #764ba2 100%)', 'linear-gradient(to right, #3b82f6, #a855f7)', 'radial-gradient(oklch(60% .2 300), oklch(60% .2 250))']) assert.ok(isPurpleBlueGradient(yes), yes);
  for (const no of ['linear-gradient(#7fa8a0, #1d4a44)', 'linear-gradient(#0ea5e9, #3b82f6)', 'linear-gradient(#8b5cf6, #f97316)', '#764ba2', 'linear-gradient(rgba(0,0,0,.5), transparent)', 'linear-gradient(#7c3aed, #7c3aed)']) assert.ok(!isPurpleBlueGradient(no), no);
});

test('tailwind: utilities become declarations', () => {
  const { base, hover } = tailwindStyle('md:p-6 rounded-2xl shadow-lg from-[#667eea] to-purple-600/50 bg-linear-to-r hover:-translate-y-1 dark:rounded-none shadow-blue-500/20'.split(' '));
  assert.deepEqual([base.padding, base['border-radius'], base['box-shadow'], hover.transform], ['24px', '16px', 'tw-lg', 'translateY(-4px)']);
  assert.ok(isPurpleBlueGradient(base['background-image']));
  assert.equal(tailwindStyle(['from-blue-500', 'to-purple-500']).base['background-image'], undefined);
});
