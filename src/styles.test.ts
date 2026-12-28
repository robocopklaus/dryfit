/**
 * Keeps each colour of `docs/identity.md` and the token of `src/styles.css` that holds it the same, as both name it, the
 * drawings of the Identity in its colours, and each text and focus ring readable on its ground.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { sourcesIn } from '../scripts/source-files.ts'

const guide = readFileSync(join(import.meta.dirname, '../docs/identity.md'), 'utf8')
const stylesheet = readFileSync(join(import.meta.dirname, 'styles.css'), 'utf8')

type Theme = 'light' | 'dark'

/** A theme, or what the mat of a Plan makes of it. */
type Ground = Theme | `${Theme}, on the mat`

const tokensIn = (css: string): Map<string, string> =>
  new Map([...css.matchAll(/--([\w-]+):\s*([^;]+);/g)].map(([, token = '', value = '']) => [token, value]))

const [lightCss = '', darkCss = '', matCss = ''] = stylesheet.split(/@variant dark|@utility on-mat/)
const lightTokens = tokensIn(lightCss)
// A token without a dark value keeps its light one, and one the mat does not set anew that of its theme.
const darkTokens = new Map([...lightTokens, ...tokensIn(darkCss)])
const matTokens = tokensIn(matCss)
const tokens: Record<Ground, Map<string, string>> = {
  light: lightTokens,
  dark: darkTokens,
  'light, on the mat': new Map([...lightTokens, ...matTokens]),
  'dark, on the mat': new Map([...darkTokens, ...matTokens])
}

/** The token's colour on the ground, that of another token where its value names one. */
const colourOf = (ground: Ground, token: string): string | undefined => {
  const value = tokens[ground].get(token)
  const [, named] = /^var\(--([\w-]+)\)$/.exec(value ?? '') ?? []
  return named === undefined ? value : colourOf(ground, named)
}

/** The token that holds each colour of the guide's table. */
const tokenOf: Record<string, string> = {
  Mat: 'mat',
  'Mat, inside': 'mat-inside',
  'Mat, lines': 'mat-lines',
  'Mat, shaded': 'sidebar',
  Page: 'background',
  Print: 'foreground',
  'Print, quiet': 'muted-foreground',
  'Page, lines': 'border',
  Ruler: 'ruler',
  'Ruler yellow': 'ruler-yellow',
  Barrier: 'destructive'
}

test('each colour in the table of the Identity is its token in the stylesheet, light and dark', () => {
  const rows = [...guide.matchAll(/^\| ([^|]+?) +\| `(#[\da-f]{6})` +\| `(#[\da-f]{6})` +\|/gm)]
  assert.deepEqual(
    Object.keys(tokenOf).map(name => ({
      name,
      light: colourOf('light', tokenOf[name] ?? ''),
      dark: colourOf('dark', tokenOf[name] ?? '')
    })),
    rows.map(([, name, light, dark]) => ({ name, light, dark }))
  )
})

/** The colour the sentence of the guide names. */
const colourIn = (sentence: RegExp): string | undefined => sentence.exec(guide)?.[1]

test('each colour the text of the Identity names is its token in the stylesheet', () => {
  assert.equal(colourOf('light', 'ruler-print'), colourIn(/with `(#[\da-f]{6})` for what is printed on it/))
  assert.equal(colourOf('light', 'ruler-print'), colourIn(/with `(#[\da-f]{6})` on it/))
  assert.equal(colourOf('light', 'ruler-hinge'), colourIn(/and `(#[\da-f]{6})` for its hinges/))
  assert.equal(colourOf('light', 'sidebar-foreground'), colourIn(/`(#[\da-f]{6})` in the left sidebar/))
  assert.equal(colourOf('dark', 'backdrop'), colourIn(/white or `(#[\da-f]{6})` in the dark theme/))
})

test('the ground around a Home is the mat in its light colours, in both themes', () => {
  for (const theme of ['light', 'dark'] as const) {
    assert.equal(colourOf(theme, 'ground-level'), colourOf('light', 'mat'))
    assert.equal(colourOf(theme, 'ground-level-lines'), colourOf('light', 'mat-lines'))
  }
})

test('each hex colour of the logos, the mark and the film is one of the Identity', () => {
  const drawings = ['docs/identity/logo.svg', 'docs/identity/logo-on-mat.svg', 'docs/identity/film.svg', 'src/mark.svg']
  assert.deepEqual(
    drawings.flatMap(file =>
      [...readFileSync(join(import.meta.dirname, '..', file), 'utf8').matchAll(/#[\da-f]{3,8}\b/gi)]
        .map(([colour]) => colour.toLowerCase())
        // The guide writes `#fff` as `#ffffff`.
        .filter(
          colour => !guide.includes(`\`${colour.length === 4 ? colour.replaceAll(/[\da-f]/g, '$&$&') : colour}\``)
        )
        .map(colour => `${file}: ${colour}`)
    ),
    []
  )
})

/** A token drawn on another one, or on one that lies over another in part, such as `foreground/10 over mat-inside`. */
type Pair = [drawn: string, ground: string]

/** Each text on each ground a page puts it on, but for a Plan's. */
const texts: Pair[] = [
  ['foreground', 'background'],
  ['foreground', 'muted'],
  ['foreground', 'backdrop'],
  ['muted-foreground', 'background'],
  // A switch's links on its track.
  ['muted-foreground', 'muted'],
  // A row of the Products the pointer lies on, and in the dark theme the line below a phone's view.
  ['foreground', 'muted/50 over background'],
  ['muted-foreground', 'muted/50 over background'],
  ['popover-foreground', 'popover'],
  ['muted-foreground', 'popover'],
  ['accent-foreground', 'accent'],
  ['primary-foreground', 'primary'],
  ['destructive-foreground', 'destructive'],
  ['ruler-print', 'ruler-yellow'],
  ['sidebar-foreground', 'sidebar'],
  ['sidebar-accent-foreground', 'sidebar-accent'],
  ['sidebar-primary-foreground', 'sidebar-primary']
]

/** Each text on each ground a Plan puts it on. */
const textsOnMat: Pair[] = [
  ['foreground', 'mat'],
  ['foreground', 'mat-inside'],
  ['muted-foreground', 'mat'],
  ['muted-foreground', 'mat-inside'],
  ['ruler-print', 'ruler'],
  ['ruler-print', 'ruler-yellow']
]

/** Each focus ring on each ground it shows on, but for a Plan's. */
const focusRings: Pair[] = [
  ['ring', 'background'],
  ['ring', 'muted'],
  ['ring', 'muted/50 over background'],
  ['ring', 'backdrop'],
  ['sidebar-ring', 'sidebar']
]

/** Each focus ring on each ground of a Plan it shows on. */
const focusRingsOnMat: Pair[] = [
  ['ring', 'mat'],
  ['ring', 'mat-inside'],
  // A Piece the pointer lies on.
  ['ring', 'foreground/10 over mat-inside']
]

test('each translucent fill of a colour of the stylesheet is a ground whose text or focus ring has its contrast checked', () => {
  const grounds = [texts, textsOnMat, focusRings, focusRingsOnMat].flat().map(([, ground]) => ground)
  const fills = sourcesIn(import.meta.dirname).flatMap(file =>
    [...readFileSync(file, 'utf8').matchAll(/\b(?:bg|fill)-([a-z-]+)\/\d+/g)]
      .filter(([, token = '']) => lightTokens.has(token))
      .map(([fill]) => fill.replace(/^(?:bg|fill)-/, ''))
  )
  assert.deepEqual(
    [...new Set(fills)].filter(fill => !grounds.some(ground => ground.startsWith(`${fill} over `))),
    []
  )
})

/** The red, green and blue, from 0 to 1, of what a pair names. */
const channelsOf = (ground: Ground, name: string): number[] => {
  const [, veil, percent, under] = /^([\w-]+)\/(\d+) over ([\w-]+)$/.exec(name) ?? []
  if (veil !== undefined && under !== undefined) {
    const veiled = channelsOf(ground, under)
    const share = Number(percent) / 100
    return channelsOf(ground, veil).map((channel, i) => channel * share + (veiled[i] ?? 0) * (1 - share))
  }
  const colour = colourOf(ground, name) ?? ''
  assert.match(colour, /^#[\da-f]{6}$/, name)
  return [1, 3, 5].map(start => Number.parseInt(colour.slice(start, start + 2), 16) / 255)
}

/** WCAG 2.2's relative luminance. */
const luminanceOf = (channels: number[]): number => {
  const [red = 0, green = 0, blue = 0] = channels.map(channel =>
    channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
  )
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue
}

/** The contrast of each pair on the ground that has less than the least one, such as `ring on muted: 2.91`. */
const tooWeak = (ground: Ground, pairs: Pair[], least: number): string[] =>
  pairs.flatMap(pair => {
    const [darker = 0, lighter = 0] = pair.map(name => luminanceOf(channelsOf(ground, name))).toSorted((a, b) => a - b)
    const contrast = (lighter + 0.05) / (darker + 0.05)
    return contrast < least ? [`${pair.join(' on ')}: ${contrast.toFixed(2)}`] : []
  })

for (const theme of ['light', 'dark'] as const)
  test(`text has a contrast of 4.5:1 to its ground and a focus ring one of 3:1, ${theme}`, () => {
    assert.deepEqual(tooWeak(theme, texts, 4.5), [])
    assert.deepEqual(tooWeak(theme, focusRings, 3), [])
    assert.deepEqual(tooWeak(`${theme}, on the mat`, textsOnMat, 4.5), [])
    assert.deepEqual(tooWeak(`${theme}, on the mat`, focusRingsOnMat, 3), [])
  })
