// Translates the Tailwind utilities that matter here into plain CSS declarations, so that every rule is written once.
import { TAILWIND } from './color.js';

const RADIUS = { none: 0, xs: 2, sm: 4, '': 4, md: 6, lg: 8, xl: 12, '2xl': 16, '3xl': 24, '4xl': 32, full: 9999 };
const BLUR = { xs: 4, sm: 8, '': 8, md: 12, lg: 16, xl: 24, '2xl': 40, '3xl': 64 };
const TEXT = { xs: 12, sm: 14, base: 16, lg: 18, xl: 20 };
const TRACKING = { wide: '0.025em', wider: '0.05em', widest: '0.1em' };

const arbitrary = (text) => /^\[(.+)\]$/.exec(text ?? '')?.[1].replaceAll('_', ' ');
const spacing = (text) => arbitrary(text) ?? (/^[\d.]+$/.test(text) ? `${text * 4}px` : null);
const color = (text) => {
  const [name, opacity] = text.replace(/^\[(.*)\]/, '$1').split('/');
  const base = name.startsWith('#') || name.includes('(') ? name : TAILWIND[name.replace(/-\d+$/, '')];
  return base ? { value: base, alpha: opacity ? parseFloat(opacity.replace(/[[\]]/g, '')) / (opacity.includes('.') ? 1 : 100) : 1 } : null;
};

/** Returns { base: {prop: value}, hover: {prop: value} }. Responsive prefixes are dropped, dark: is ignored. */
export function tailwindStyle(classes) {
  const style = { base: {}, hover: {} };
  const stops = {};
  let direction = false;
  for (const full of classes) {
    const parts = full.split(/:(?![^[]*\])/);
    const name = parts.pop().replace(/^!|!$/g, '');
    if (parts.some((p) => !/^(?:hover|sm|md|lg|xl|2xl|motion-safe|light)$/.test(p))) continue;
    const target = parts.includes('hover') ? style.hover : style.base;
    let m;
    if (/^bg-(?:gradient-to|linear-to|linear|radial|conic)(?:-|$)/.test(name)) direction = true;
    else if ((m = /^(from|via|to)-(.+)$/.exec(name))) { if (target === style.base && !/%$/.test(m[2])) stops[m[1]] ??= color(m[2]); }
    else if (name === 'bg-clip-text') target['background-clip'] = 'text';
    else if (name === 'text-transparent') target.color = 'transparent';
    else if ((m = /^bg-(.+)$/.exec(name))) {
      const image = arbitrary(m[1]);
      const flat = color(m[1]);
      if (image && /gradient\(/.test(image)) target['background-image'] = image;
      else if (flat) target['background-color'] = `${flat.value}; alpha=${flat.alpha}`;
    } else if ((m = /^rounded(?:-(.+))?$/.exec(name))) {
      const px = RADIUS[m[1] ?? ''];
      if (px !== undefined) target['border-radius'] = `${px}px`;
      else if (arbitrary(m[1])) target['border-radius'] = arbitrary(m[1]);
    } else if ((m = /^shadow(?:-(.+))?$/.exec(name))) {
      if (m[1] === 'none') target['box-shadow'] = 'none';
      else if (!m[1] || /^(?:2xs|xs|sm|md|lg|xl|2xl|\[.*)$/.test(m[1])) target['box-shadow'] = `tw-${m[1] ?? 'base'}`;
    } else if (/^(?:border|ring-1)$/.test(name)) target.border = '1px solid';
    else if ((m = /^p[xy]?-(.+)$/.exec(name))) { if (spacing(m[1])) target.padding ??= spacing(m[1]); }
    else if ((m = /^backdrop-blur(?:-(.+))?$/.exec(name))) { if (m[1] !== 'none') target['backdrop-filter'] = `blur(${arbitrary(m[1]) ?? `${BLUR[m[1] ?? ''] ?? 8}px`})`; }
    else if ((m = /^blur(?:-(.+))?$/.exec(name))) { if (m[1] !== 'none') target.filter = `blur(${arbitrary(m[1]) ?? `${BLUR[m[1] ?? ''] ?? 8}px`})`; }
    else if (/^(?:absolute|fixed|sticky)$/.test(name)) target.position = name;
    else if (name === 'uppercase') target['text-transform'] = 'uppercase';
    else if ((m = /^tracking-(.+)$/.exec(name))) target['letter-spacing'] = TRACKING[m[1]] ?? arbitrary(m[1]) ?? '0';
    else if ((m = /^text-(xs|sm|base|lg|xl|\[[\d.]+(?:px|rem)\])$/.exec(name))) target['font-size'] = arbitrary(m[1]) ?? `${TEXT[m[1]]}px`;
    else if ((m = /^-translate-y-(.+)$/.exec(name))) target.transform = `translateY(-${spacing(m[1]) ?? '1px'})`;
    else if ((m = /^translate-y-\[(-.+)\]$/.exec(name))) target.transform = `translateY(${m[1]})`;
    else if ((m = /^scale-(\d+|\[[\d.]+\])$/.exec(name))) target.scale = String(arbitrary(m[1]) ?? m[1] / 100);
    else if ((m = /^grid-cols-(\d+)$/.exec(name))) target['grid-template-columns'] = `repeat(${m[1]}, 1fr)`;
  }
  const colors = ['from', 'via', 'to'].map((k) => stops[k]?.value).filter(Boolean);
  if (direction && colors.length) style.base['background-image'] = `linear-gradient(to right, ${colors.join(', ')})`;
  return style;
}
