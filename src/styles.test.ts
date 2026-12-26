/**
 * Keeps each colour of `docs/identity.md` and the token of `src/styles.css` that holds it the same, as both name it, and each
 * text and focus ring readable on its ground.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'

const guide = readFileSync(join(import.meta.dirname, '../docs/identity.md'), 'utf8')
const stylesheet = readFileSync(join(import.meta.dirname, 'styles.css'), 'utf8')

type Theme = 'light' | 'dark'

const tokensIn = (css: string): Map<string, string> =>
  new Map([...css.matchAll(/--([\w-]+):\s*([^;]+);/g)].map(([, token = '', value = '']) => [token, value]))

const [lightCss = '', darkCss = ''] = stylesheet.split('@variant dark')
const lightTokens = tokensIn(lightCss)
const tokens: Record<Theme, Map<string, string>> = {
  light: lightTokens,
  // A token without a dark value keeps its light one.
  dark: new Map([...lightTokens, ...tokensIn(darkCss)])
}

/** The token's colour in the theme, that of another token where its value names one. */
const colourOf = (theme: Theme, token: string): string | undefined => {
  const value = tokens[theme].get(token)
  const [, named] = /^var\(--([\w-]+)\)$/.exec(value ?? '') ?? []
  return named === undefined ? value : colourOf(theme, named)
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
  assert.equal(colourOf('light', 'sidebar-foreground'), colourIn(/`(#[\da-f]{6})` in the left sidebar/))
  assert.equal(colourOf('dark', 'backdrop'), colourIn(/white or `(#[\da-f]{6})` in the dark theme/))
})

/** A token drawn on another one, or on one that lies over another in part, such as `foreground/15 over muted`. */
type Pair = [drawn: string, ground: string]

/** Each text on each ground a page puts it on. */
const texts: Pair[] = [
  ['foreground', 'background'],
  ['foreground', 'muted'],
  ['foreground', 'backdrop'],
  ['muted-foreground', 'background'],
  // On a Storey's Plan the lengths lie in the Footprints, and a switch's links on its track.
  ['muted-foreground', 'muted'],
  // A Piece picked on a Plan, which a Fixture's length may lie on.
  ['foreground', 'foreground/15 over muted'],
  ['muted-foreground', 'foreground/15 over muted'],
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

/** Each focus ring on each ground it shows on. */
const focusRings: Pair[] = [
  ['ring', 'background'],
  ['ring', 'muted'],
  ['ring', 'backdrop'],
  ['sidebar-ring', 'sidebar']
]

/** The red, green and blue, from 0 to 1, of what a pair names. */
const channelsOf = (theme: Theme, name: string): number[] => {
  const [, veil, percent, under] = /^([\w-]+)\/(\d+) over ([\w-]+)$/.exec(name) ?? []
  if (veil !== undefined && under !== undefined) {
    const veiled = channelsOf(theme, under)
    const share = Number(percent) / 100
    return channelsOf(theme, veil).map((channel, i) => channel * share + (veiled[i] ?? 0) * (1 - share))
  }
  const colour = colourOf(theme, name) ?? ''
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

/** The contrast of each pair in the theme that has less than the least one, such as `ring on muted: 2.91`. */
const tooWeak = (theme: Theme, pairs: Pair[], least: number): string[] =>
  pairs.flatMap(pair => {
    const [darker = 0, lighter = 0] = pair.map(name => luminanceOf(channelsOf(theme, name))).toSorted((a, b) => a - b)
    const contrast = (lighter + 0.05) / (darker + 0.05)
    return contrast < least ? [`${pair.join(' on ')}: ${contrast.toFixed(2)}`] : []
  })

for (const theme of ['light', 'dark'] as const)
  test(`text has a contrast of 4.5:1 to its ground and a focus ring one of 3:1, ${theme}`, () => {
    assert.deepEqual(tooWeak(theme, texts, 4.5), [])
    assert.deepEqual(tooWeak(theme, focusRings, 3), [])
  })
