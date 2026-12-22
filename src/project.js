// Finds files and groups them into pages: an HTML document with its local stylesheets is one page,
// all component and loose CSS files together are another.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';

const TYPES = /\.(?:html?|css|scss|less|pcss|jsx|tsx|vue|svelte|astro)$/i;
const SKIP = new Set(['node_modules', 'dist', 'build', 'coverage', 'vendor', 'out', 'target', '__tests__', '__snapshots__']);
const MAX_BYTES = 2_000_000;

export function listFiles(path) {
  if (!statSync(path).isDirectory()) return [path];
  return readdirSync(path, { withFileTypes: true }).flatMap((entry) => {
    const full = join(path, entry.name);
    if (entry.isDirectory()) return SKIP.has(entry.name) || entry.name.startsWith('.') ? [] : listFiles(full);
    const wanted = entry.isFile() && TYPES.test(entry.name) && !/\.(?:min\.css|test\.[jt]sx|spec\.[jt]sx|stories\.[jt]sx)$/i.test(entry.name);
    return wanted && statSync(full).size <= MAX_BYTES ? [full] : [];
  });
}

const read = (path) => readFileSync(path, 'utf8');
const isDocument = ({ path, source }) => /\.html?$/i.test(path) && /<(?:!doctype|html|body)\b/i.test(source);
const isComponent = ({ path }) => /\.(?:jsx|tsx|vue|svelte|astro)$/i.test(path);
/** The index.html of a Vite-style app: its content is in the components, so it is not a page of its own. */
const isAppShell = ({ source }) => /<script\b[^>]*\bsrc\s*=\s*["'][^"']*\.[jt]sx?["']/i.test(source) && /<body[^>]*>\s*<div\b[^>]*>\s*<\/div>/i.test(source.replace(/<!--[\s\S]*?-->/g, ''));

function linkedStyles(path, source) {
  const html = source.replace(/<!--[\s\S]*?-->/g, '');
  return [...html.matchAll(/<link\b[^>]*>/gi)]
    .filter(([tag]) => /\brel\s*=\s*["']?[^"'>]*stylesheet/i.test(tag))
    .map(([tag]) => /\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(tag)?.slice(1).find(Boolean)?.replace(/[?#].*/, ''))
    .filter((href) => href && !/^(?:[a-z]+:|\/\/)/i.test(href))
    .map((href) => resolve(dirname(path), href.replace(/^\//, './')))
    .filter((file) => { try { return statSync(file).isFile(); } catch { return false; } });
}

/** Returns [{ name, files: [{ path, source }] }], with paths relative to cwd and forward slashes. */
export function loadPages(paths, cwd = process.cwd()) {
  const show = (path) => (relative(cwd, path) || path).replaceAll('\\', '/');
  const files = [...new Set(paths.flatMap((p) => listFiles(resolve(cwd, p))))].map((path) => ({ path, source: read(path) }));
  const linked = new Set();
  const hasComponents = files.some(isComponent);
  const isPage = (f) => isDocument(f) && !(hasComponents && isAppShell(f));
  const pages = files.filter(isPage).map((doc) => {
    const styles = linkedStyles(doc.path, doc.source);
    styles.forEach((s) => linked.add(s));
    return { name: show(doc.path), files: [doc, ...styles.map((path) => ({ path, source: read(path) }))] };
  });
  const loose = files.filter((f) => !isPage(f) && !linked.has(f.path));
  if (loose.length) pages.push({ name: loose.length === 1 ? show(loose[0].path) : `${loose.length} component and style files`, files: loose });
  return pages.map((p) => ({ name: p.name, files: p.files.map((f) => ({ path: show(f.path), source: f.source })) }));
}
