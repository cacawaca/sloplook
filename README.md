# sloplook

![sloplook: Why your page looks like every other AI page](docs/cover.svg)

**Your new landing page looks like every other page an AI made. sloplook shows which lines cause that and what to do instead.**

[Русская версия](README.ru.md)

```console
$ npx github:cacawaca/sloplook index.html
index.html
  86/100  reads like a generic AI page

  +12 of 12  Row of identical feature cards [three-cards]
      index.html:35  3 × [icon+heading+p]  (x3)
    Why:     Three equal "icon, title, one sentence" cards are the most copied section on the
             web, and equal cards mean nobody ranked the features.
    Instead: Rank them. Give the main feature a wide block with a real screenshot or real data,
             and turn the others into a short plain list beside it.

  +12 of 12  Copy that fits any product [filler-copy]
      index.html:27  Unlock the power
      index.html:28  all-in-one platform
      index.html:28  seamlessly
      and 2 more (--all)
  ...
```

That is [test/fixtures/generic.html](test/fixtures/generic.html). [A page with a deliberate design](test/fixtures/deliberate.html) scores 0, although it also has a gradient, three equal columns, an uppercase label, a rounded box and a blurred sticky header. One pattern is a choice. Eight together are a template.

## Use

```bash
npx github:cacawaca/sloplook index.html      # a page with its local stylesheets
npx github:cacawaca/sloplook src/            # React, Vue, Svelte, Astro components
npx github:cacawaca/sloplook --json src/     # for an agent or a script
```

Reads plain CSS (custom properties, nesting, SCSS syntax) and Tailwind classes. Node.js 20 or newer, no dependencies, no network, no model calls.

A useful loop with an assistant: "run sloplook on this page, pick the two findings that matter most, and redesign those sections".

## What it looks for

| Rule | Points up to | Counts when |
| :- | -: | :- |
| `purple-gradient` | 12 | a gradient runs between violet and blue or pink |
| `three-cards` | 12 | 3 or 6 sibling cards have the same icon, title, text structure |
| `filler-copy` | 12 | "Unlock the power", "seamless", "на новый уровень" and similar (English and Russian) |
| `gradient-text` | 10 | text is filled with a gradient |
| `emoji-icon` | 10 | two or more emoji stand in for icons |
| `invented-proof` | 9 | round stats without a source link, "trusted by 10,000+", stock names such as Sarah Johnson with a job title |
| `same-card` | 8 | at least 5 blocks and 80% of all cards share one radius and shadow |
| `eyebrow` | 8 | a small uppercase label sits above most h1/h2 headings |
| `glass` | 7 | three or more content blocks blur their background (headers and dialogs are fine) |
| `hover-lift` | 7 | three or more elements rise or grow on hover |
| `glow-blob` | 5 | large blurred shapes float in the background |

The score is the sum of these points and nothing else. The weights add up to 100, and any two rules together stay below the default limit of 35.

## Options

| Option | Effect |
| :- | :- |
| `--fail-at <n>` | exit 1 when a score is n or more (default 35) |
| `--ignore <rule>` | switch a rule off, repeatable |
| `--all` | print every place, not only the first 3 |
| `--json`, `--rules` | data output, list of rules |

`<!-- sloplook: ignore -->` or `/* sloplook: ignore glass */` skips that line and the next one, `sloplook: ignore-file` skips the file. Exit codes: 0 below the limit, 1 at or above it, 2 bad usage.

From JavaScript: `import { analyze } from 'sloplook'; analyze([{ path: 'a.html', source }]).score`

## Limits

- It is not an AI detector. People designed these patterns first, and some well-known human-made product sites score 10 to 40. A high score means "looks like many others", not "made by AI".
- A low score does not mean good design. It knows nothing about hierarchy, spacing or readability.
- It reads source, not the rendered page. Styles from a CDN, CSS-in-JS and classes stored in variables are not seen. Selector specificity is ignored.
- All component files you pass are scored as one page, so point it at one site, not at a monorepo.
- In minified HTML every finding is on the same line.
- The rules reflect the habits of 2024 to 2026 and will age.

Related: [impeccable](https://github.com/pbakaus/impeccable) is a much larger design toolkit for coding agents. Its detector has more rules and can scan a rendered page in a browser. Use it if you want a full design workflow; use sloplook if you want one small check with a score you can explain.

<!-- family -->
## More tools

Small, no dependencies, one job each.

| | |
| :- | :- |
| **Saving tokens** | [bigreads](https://github.com/cacawaca/bigreads) · [cachebreak](https://github.com/cacawaca/cachebreak) · [codeskim](https://github.com/cacawaca/codeskim) · [ctxbill](https://github.com/cacawaca/ctxbill) · [jsonslim](https://github.com/cacawaca/jsonslim) · [schemabrief](https://github.com/cacawaca/schemabrief) · [abbench](https://github.com/cacawaca/abbench) |
| **Design** | [a11ypeek](https://github.com/cacawaca/a11ypeek) · [contrastfix](https://github.com/cacawaca/contrastfix) · [darkgap](https://github.com/cacawaca/darkgap) · [design-direction](https://github.com/cacawaca/design-direction) · [huekit](https://github.com/cacawaca/huekit) · [offgrid](https://github.com/cacawaca/offgrid) · [spriteproof](https://github.com/cacawaca/spriteproof) |
| **Safety** | [hiddenink](https://github.com/cacawaca/hiddenink) · [redactpipe](https://github.com/cacawaca/redactpipe) · [skillguard](https://github.com/cacawaca/skillguard) · [staylane](https://github.com/cacawaca/staylane) |
| **Code and agents** | [shiftbook](https://github.com/cacawaca/shiftbook) · [agentsync](https://github.com/cacawaca/agentsync) · [diffdesk](https://github.com/cacawaca/diffdesk) · [envgap](https://github.com/cacawaca/envgap) · [ghostimport](https://github.com/cacawaca/ghostimport) · [handoff](https://github.com/cacawaca/handoff) · [lazyscan](https://github.com/cacawaca/lazyscan) · [realapi](https://github.com/cacawaca/realapi) · [truexit](https://github.com/cacawaca/truexit) · [winwise](https://github.com/cacawaca/winwise) |
| **Building AI apps** | [anytoken](https://github.com/cacawaca/anytoken) · [fakellm](https://github.com/cacawaca/fakellm) · [jsonmend](https://github.com/cacawaca/jsonmend) · [mcpcheck](https://github.com/cacawaca/mcpcheck) · [mdchunk](https://github.com/cacawaca/mdchunk) · [minieval](https://github.com/cacawaca/minieval) · [sturdyfetch](https://github.com/cacawaca/sturdyfetch) |
| **Text and data** | [csvpeek](https://github.com/cacawaca/csvpeek) · [deslop](https://github.com/cacawaca/deslop) · [i18ngap](https://github.com/cacawaca/i18ngap) · [keepaccents](https://github.com/cacawaca/keepaccents) · [readmeproof](https://github.com/cacawaca/readmeproof) · [texttraps](https://github.com/cacawaca/texttraps) · [srtcheck](https://github.com/cacawaca/srtcheck) |
<!-- /family -->

## License

MIT
