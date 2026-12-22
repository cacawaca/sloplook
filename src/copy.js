// Phrases that fit any product. Each entry is a case-insensitive pattern; spaces match any whitespace.
const FILLER = [
  'unlock (?:the |your )?(?:full |true )?(?:power|potential)', 'unleash (?:the|your)', 'harness the power',
  'supercharge (?:your|the)', 'seamless(?:ly)?', 'effortless(?:ly)?', 'elevate your', 'revolutioni[sz](?:e|es|ing)',
  '(?:take|taking) .{3,40} to the next level', 'transform (?:the way|how) you', 'cutting[- ]edge', 'state[- ]of[- ]the[- ]art',
  'game[- ]chang(?:er|ing)', '(?:in )?today[\'’]s fast[- ]paced', 'all[- ]in[- ]one (?:platform|solution|workspace)',
  'the future of [\\w ]{2,30} is here', 'everything you need to', 'streamline your', 'blazing(?:ly)?[- ]fast',
  'empower(?:s|ing)? (?:your|teams|businesses|you)', 'say goodbye to', 'next[- ]gen(?:eration)?', 'one[- ]stop (?:shop|solution)',
  'ready to (?:get started|transform|elevate|take your)', 'innovative solutions', 'where [\\w ]{3,25} meets [\\w ]{3,25}',
  'раскро(?:йте|ем) (?:весь )?(?:свой |ваш )?потенциал', 'на новый уровень', 'инновационн(?:ые|ое|ых) решени(?:я|е|й)',
  'бесшовн(?:ая|ой|ую|ое|ый|о)', 'революционн(?:ый|ая|ое|ые)', 'индивидуальный подход', 'команда профессионалов',
  'в современном мире', 'будущее уже (?:здесь|сегодня)', 'без лишних усилий', 'откройте для себя мир', 'вс[её],? что нужно для',
];
// \b does not work next to Cyrillic, so word edges are spelled out.
const filler = new RegExp(`(?<![\\p{L}\\p{N}])(?:${FILLER.join('|').replaceAll(' ', '\\s+')})(?![\\p{L}\\p{N}])`, 'giu');

const TRUST = /(?<!\p{L})(?:(?:trusted|loved|used)\s+by\s+(?:over\s+|more\s+than\s+)?(?:\d[\d,.\s]*[km]?\+?|thousands|millions|(?:leading|top|innovative|the\s+world['’]s)\s+\p{L}+)|join\s+(?:over\s+)?(?:\d[\d,.]*[km]?\+|thousands|millions)|нам\s+доверяют\s+(?:более\s+)?\d+|более\s+\d[\d\s]*\+?\s+довольных)/giu;

const PEOPLE = /(?<!\p{L})(?:Sarah (?:Johnson|Chen|Mitchell|Williams|Miller)|Michael (?:Chen|Rodriguez|Johnson)|Emily (?:Rodriguez|Chen|Watson|Johnson)|(?:John|Jane) (?:Doe|Smith)|Marcus (?:Johnson|Rodriguez|Chen)|David (?:Kim|Chen)|Alex (?:Johnson|Chen|Rivera)|Jessica (?:Chen|Williams)|Lisa (?:Wang|Park|Thompson)|Иван Иванов|Анна Петрова|Алексей Смирнов|Мария Иванова)(?!\p{L})/gu;
const ROLE = /(?<!\p{L})(?:CEO|CTO|COO|CMO|founder|director|manager|head of|VP|engineer|designer|директор|основатель|руководитель|менеджер)(?!\p{L})/iu;

function find(regex, copy) {
  const hits = [];
  for (const segment of copy) {
    for (const m of segment.text.matchAll(regex)) {
      const line = segment.line + (segment.text.slice(0, m.index).match(/\n/g)?.length ?? 0);
      hits.push({ file: segment.file, line, text: m[0].replace(/\s+/g, ' ') });
    }
  }
  return hits;
}

export const findFiller = (copy) => find(filler, copy);
export const findTrustClaims = (copy) => find(TRUST, copy);

/** Stock names, only in files that also contain a job title: a testimonial, not a random mention. */
export function findStockPeople(copy) {
  const withRole = new Set(copy.filter((s) => ROLE.test(s.text)).map((s) => s.file));
  return find(PEOPLE, copy).filter((h) => withRole.has(h.file));
}

export const isStat = (text) => /^[~<>≈]?\s*[$€£₽]?\s*\d[\d\s.,]*\s*(?:(?:k|m|b|тыс\.?|млн\.?|млрд\.?)\s*\+?|\+|%|x|×|\/\s?(?:5|7|24|365))\s*★?$/iu.test(text.trim());

const EMOJI = String.raw`(?:\p{Emoji_Presentation}|\p{Extended_Pictographic}\ufe0f)(?:\p{Emoji_Modifier}|\ufe0f|\u200d\p{Extended_Pictographic})*`;
const ONLY = new RegExp(`^${EMOJI}$`, 'u');
const LEADING = new RegExp(`^(${EMOJI})\\s*\\p{L}`, 'u');
const FLAG = /^[\u{1f1e6}-\u{1f1ff}]/u;

export const isEmoji = (text) => ONLY.test(text.trim()) && !FLAG.test(text.trim());
export const leadingEmoji = (text) => (FLAG.test(text.trim()) ? null : LEADING.exec(text.trim())?.[1] ?? null);
