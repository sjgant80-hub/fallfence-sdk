# fallfence-sdk

`@ai-native-solutions/fallfence-sdk` — sovereign debating assistant, extracted from the fallfence single-file source.

Paste an opponent's message. Get an **archetype** read, a **technique** recommendation, and **three response options** (short / medium / yield). Includes a kill-shot detector for when the right move is to walk away.

- 6 archetypes · Intellectual Gatekeeper · Technical Challenger · Authority Quoter · Emotional Provocateur · Genuine Inquirer · Competitive Builder
- 6 techniques · frame refusal · pivot · blade catch · yield · tempo control · teach
- Archetype × technique fit matrix (`prime` / `good` / `meh` / `no`)
- Worked examples with verbatim high-fidelity responses
- Zero deps · pure JS · runs anywhere ES modules do

## Install

```bash
npm install @ai-native-solutions/fallfence-sdk
```

## Use

```js
import { analyze } from '@ai-native-solutions/fallfence-sdk';

const result = analyze("You don't really understand epistemology.", { context: 'thread' });

console.log(result.archetype.label);   // "Intellectual Gatekeeper"
console.log(result.technique.label);   // "Frame Refusal"
console.log(result.options.A.body);    // short reply
console.log(result.options.B.body);    // medium reply
console.log(result.options.C.body);    // alt / yield reply
```

## API

### `analyze(text, opts?)`
Top-level. Returns `{ killShot, archetype, technique, matrix, options }`.

- `opts.context` · `'general' | 'linkedin' | 'thread'`
- `opts.overrideTechnique` · force a specific technique key
- `opts.calibrate` · default `true`; strips combative starters, softens edges

### `detectArchetype(text)` → `{ key, confidence, def, scores }`
Runs cue-regex scoring against the 6 archetypes.

### `killShotCheck(text)` → message or `null`
Detects `whatever`, one-letter `k`, `don't care`, pure `lol`, `blocked` / `goodbye`.
When it fires, do not engage.

### `draftResponses(text, arche, technique, context)` → `{ A, B, C }`
Direct access to the response drafter.

### `calibrateTone(body)` → string
Strips `actually`, `well`, `look`; softens `you're wrong`; drops `obviously`.

### Constants
`ARCHETYPES`, `TECHNIQUES`, `MATRIX`, `WORKED_EXAMPLES`, `KILL_SHOTS`, `VERSION`.

## Playground

Open [`docs/index.html`](docs/index.html) locally or visit the GitHub Pages build.

## License

MIT · AI-Native Solutions
