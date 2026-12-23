# sloplook

![sloplook: почему страница похожа на все страницы от ИИ](docs/cover.svg)

**Новый лендинг похож на все остальные страницы, которые сделал ИИ. sloplook показывает, какие строки в этом виноваты и чем их заменить.**

[English version](README.md)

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
  ...
```

Это [test/fixtures/generic.html](test/fixtures/generic.html). [Страница с продуманным дизайном](test/fixtures/deliberate.html) получает 0, хотя на ней тоже есть градиент, три равные колонки, подпись капсом, скруглённый блок и размытая липкая шапка. Один приём это выбор, восемь сразу это шаблон.

## Как запустить

```bash
npx github:cacawaca/sloplook index.html      # страница вместе с локальными стилями
npx github:cacawaca/sloplook src/            # компоненты React, Vue, Svelte, Astro
npx github:cacawaca/sloplook --json src/     # для агента или скрипта
```

Понимает обычный CSS (переменные, вложенность, синтаксис SCSS) и классы Tailwind. Нужен Node.js 20 или новее. Без зависимостей, без сети, без обращений к модели. Сообщения выводятся на английском.

Удобно работать в паре с ассистентом: «запусти sloplook на этой странице, выбери две самые важные находки и переделай эти блоки».

## Что он ищет

| Правило | Баллов до | Когда срабатывает |
| :- | -: | :- |
| `purple-gradient` | 12 | градиент от фиолетового к синему или розовому |
| `three-cards` | 12 | 3 или 6 соседних карточек «иконка, заголовок, текст» одинаковы по структуре |
| `filler-copy` | 12 | «раскройте потенциал», «на новый уровень», "seamless" и подобное (русский и английский) |
| `gradient-text` | 10 | текст залит градиентом |
| `emoji-icon` | 10 | эмодзи вместо иконок, от двух штук |
| `invented-proof` | 9 | круглые цифры без ссылки на источник, «нам доверяют 10 000+», типовые имена с должностью |
| `same-card` | 8 | от 5 блоков и 80% всех карточек с одинаковым скруглением и тенью |
| `eyebrow` | 8 | мелкая подпись капсом почти над каждым заголовком |
| `glass` | 7 | размытый фон у трёх и более блоков (шапка и диалоги не считаются) |
| `hover-lift` | 7 | три и более элемента подпрыгивают при наведении |
| `glow-blob` | 5 | большие размытые пятна на фоне |

Оценка это просто сумма баллов. В сумме веса дают 100, и любые два правила вместе не дотягивают до порога по умолчанию (35).

## Параметры

| Параметр | Что делает |
| :- | :- |
| `--fail-at <n>` | код 1, если оценка не ниже n (по умолчанию 35) |
| `--ignore <правило>` | отключить правило, можно несколько раз |
| `--all` | показать все места, а не первые три |
| `--json`, `--rules` | вывод данными, список правил |

Комментарий `<!-- sloplook: ignore -->` или `/* sloplook: ignore glass */` пропускает свою строку и следующую, `sloplook: ignore-file` пропускает весь файл. Коды возврата: 0 ниже порога, 1 на пороге или выше, 2 ошибка в параметрах.

## Ограничения

- Это не детектор ИИ. Все эти приёмы придумали люди, и сайты некоторых известных продуктов, сделанные людьми, набирают от 10 до 40. Высокая оценка значит «похоже на многих», а не «сделано ИИ».
- Низкая оценка не значит, что дизайн хороший: иерархию, отступы и читаемость программа не оценивает.
- Читается исходный код, а не готовая страница. Стили с CDN, CSS-in-JS и классы из переменных не видны, специфичность селекторов не учитывается.
- Все переданные компоненты считаются одной страницей, поэтому запускайте на одном сайте, а не на монорепозитории.
- В минифицированном HTML все находки будут на одной строке.
- Правила описывают привычки 2024–2026 годов и со временем устареют.

Похожее: [impeccable](https://github.com/pbakaus/impeccable), большой набор инструментов дизайна для агентов. Правил в его детекторе больше, и он умеет проверять страницу в браузере. Берите его, если нужен весь процесс, а sloplook, если нужна одна маленькая проверка с понятной оценкой.

## Лицензия

<!-- family -->
## Другие инструменты

Маленькие, без зависимостей, каждый делает одно дело.

| | |
| :- | :- |
| **Экономия токенов** | [bigreads](https://github.com/cacawaca/bigreads) · [cachebreak](https://github.com/cacawaca/cachebreak) · [codeskim](https://github.com/cacawaca/codeskim) · [ctxbill](https://github.com/cacawaca/ctxbill) · [jsonslim](https://github.com/cacawaca/jsonslim) · [schemabrief](https://github.com/cacawaca/schemabrief) · [abbench](https://github.com/cacawaca/abbench) |
| **Дизайн** | [a11ypeek](https://github.com/cacawaca/a11ypeek) · [contrastfix](https://github.com/cacawaca/contrastfix) · [darkgap](https://github.com/cacawaca/darkgap) · [design-direction](https://github.com/cacawaca/design-direction) · [huekit](https://github.com/cacawaca/huekit) · [offgrid](https://github.com/cacawaca/offgrid) · [spriteproof](https://github.com/cacawaca/spriteproof) |
| **Безопасность** | [hiddenink](https://github.com/cacawaca/hiddenink) · [redactpipe](https://github.com/cacawaca/redactpipe) · [skillguard](https://github.com/cacawaca/skillguard) · [staylane](https://github.com/cacawaca/staylane) |
| **Код и агенты** | [shiftbook](https://github.com/cacawaca/shiftbook) · [agentsync](https://github.com/cacawaca/agentsync) · [diffdesk](https://github.com/cacawaca/diffdesk) · [envgap](https://github.com/cacawaca/envgap) · [ghostimport](https://github.com/cacawaca/ghostimport) · [handoff](https://github.com/cacawaca/handoff) · [lazyscan](https://github.com/cacawaca/lazyscan) · [realapi](https://github.com/cacawaca/realapi) · [truexit](https://github.com/cacawaca/truexit) · [winwise](https://github.com/cacawaca/winwise) |
| **Разработка ИИ-приложений** | [anytoken](https://github.com/cacawaca/anytoken) · [fakellm](https://github.com/cacawaca/fakellm) · [jsonmend](https://github.com/cacawaca/jsonmend) · [mcpcheck](https://github.com/cacawaca/mcpcheck) · [mdchunk](https://github.com/cacawaca/mdchunk) · [minieval](https://github.com/cacawaca/minieval) · [sturdyfetch](https://github.com/cacawaca/sturdyfetch) |
| **Тексты и данные** | [csvpeek](https://github.com/cacawaca/csvpeek) · [deslop](https://github.com/cacawaca/deslop) · [i18ngap](https://github.com/cacawaca/i18ngap) · [keepaccents](https://github.com/cacawaca/keepaccents) · [readmeproof](https://github.com/cacawaca/readmeproof) · [texttraps](https://github.com/cacawaca/texttraps) · [srtcheck](https://github.com/cacawaca/srtcheck) |
<!-- /family -->

MIT
