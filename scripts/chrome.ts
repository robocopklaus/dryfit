/**
 * Starts headless Chrome on a page of the app: `screenshotPage` once for each image `pnpm screenshot` takes, and
 * `openChrome` to drive the page over the DevTools protocol for a hand check, such as on the pages
 * `pnpm screenshot <dir> --serve` serves:
 *
 *   const browser = await openChrome({ width: 500, height: 844 })
 *   await browser.open(`${url}/homes/sample-home/storeys/attic/rooms/study`)
 *   await browser.evaluate(`document.querySelector('[data-slot=sidebar-trigger]').click()`)
 *   await browser.screenshot('study.png')
 *   await browser.close()
 */
import { spawn, spawnSync } from 'node:child_process'
import { once } from 'node:events'
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { z } from 'zod'
import { baseLocale } from '../src/paraglide/runtime.js'

export const chrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'

export interface PageOptions {
  /** Chrome's profile, which keeps the page's cookies. */
  profile: string
  isDark?: boolean
  /** The language the browser prefers, by default the base locale, whatever language the machine prefers. */
  locale?: string
}

/** Chrome's arguments for a page of the app as `pnpm screenshot` lays it out, in a window of a size given apart. */
const pageArguments = ({ profile, isDark = false, locale = baseLocale }: PageOptions): string[] => [
  '--headless=new',
  `--user-data-dir=${profile}`,
  // Headless Chrome draws WebGL only through SwiftShader.
  '--use-angle=swiftshader',
  '--enable-unsafe-swiftshader',
  '--hide-scrollbars',
  // Chrome follows the machine's colour scheme unless told otherwise: 0 is dark, 1 light.
  `--blink-settings=preferredColorScheme=${isDark ? 0 : 1}`,
  // The app picks the locale the browser prefers, as it sets no cookie of its own.
  `--accept-lang=${locale}`
]

/**
 * Whether the page Chrome dumped holds a 3D view that has not drawn: its canvas has no `width` until the renderer is
 * created, which waits for a frame to report the size the canvas fills. Virtual time runs on without a frame, so a busy
 * machine, such as one running several screenshot runs at once, can spend the whole budget before the first (#225).
 * Every blank 3D view seen so far had no `width`; one that has a `width` but drew nothing would pass.
 */
const hasUndrawnCanvas = (dom: string): boolean => /<canvas(?![^>]*\swidth=)/.test(dom)

/**
 * Screenshots the page at the URL on a screen of the size into the file, a second time if Chrome ends on a signal or the
 * page's 3D view has not drawn, and throws if it still saves no image, with what Chrome wrote to stderr, or one whose 3D
 * view has not drawn. Chrome can abort at launch, before it loads the page, when macOS refuses its own copy of itself
 * (#168).
 */
export const screenshotPage = (url: string, size: string, file: string, options: PageOptions): void => {
  // Chrome can end without an image and without an error, so an image from an earlier run must not stand in for one.
  rmSync(file, { force: true })
  // The virtual time budget lets the scene render first.
  const run = () =>
    spawnSync(
      chrome,
      [
        ...pageArguments(options),
        `--window-size=${size}`,
        '--virtual-time-budget=20000',
        '--dump-dom',
        `--screenshot=${file}`,
        url
      ],
      // The DOM of a large Home's page may outgrow the default buffer of 1 MiB, which would kill Chrome.
      { stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8', maxBuffer: Infinity }
    )
  let result = run()
  if (result.signal !== null) {
    console.warn(`Chrome ended on ${result.signal} on ${url} at ${size}, trying again:\n${result.stderr}`)
    result = run()
  } else if (hasUndrawnCanvas(result.stdout)) {
    console.warn(`The 3D view of ${url} at ${size} had not drawn, trying again.`)
    result = run()
  }
  if (result.error) throw result.error
  if (result.status !== 0 || !existsSync(file))
    throw new Error(
      `Chrome saved no image of ${url} at ${size}, ending on ${result.signal ?? `status ${result.status}`}:\n${result.stderr}`
    )
  if (hasUndrawnCanvas(result.stdout))
    throw new Error(`The 3D view of ${url} at ${size} had not drawn, twice: ${file} shows a blank canvas.`)
}

export interface ChromeOptions extends Omit<PageOptions, 'profile'> {
  width: number
  height: number
}

export type Modifier = 'Alt' | 'Control' | 'Meta' | 'Shift'

export interface Browser {
  /** Opens the URL and waits until the page has hydrated, so it takes input, and its 3D view, if it has one, has drawn. */
  open: (url: string) => Promise<void>
  /** Presses a key by its name in a `KeyboardEvent`, such as `Tab`, `Enter`, `ArrowDown` or `b`, holding the modifiers. */
  press: (key: string, modifiers?: Modifier[]) => Promise<void>
  /** The value of a JavaScript expression in the page, awaited if it is a promise. */
  evaluate: (expression: string) => Promise<unknown>
  /** The page's cookies, each value by its name. */
  cookies: () => Promise<Record<string, string>>
  /** Saves an image of the page's window as a PNG. */
  screenshot: (file: string) => Promise<void>
  close: () => Promise<void>
}

interface NamedKey {
  keyCode: number
  /** The text the key types, if any. */
  text?: string
}

/** The keys whose name is no character they type, by their name. */
const namedKeys: Record<string, NamedKey> = {
  Tab: { keyCode: 9 },
  Enter: { keyCode: 13, text: '\r' },
  Escape: { keyCode: 27 },
  ' ': { keyCode: 32, text: ' ' },
  End: { keyCode: 35 },
  Home: { keyCode: 36 },
  ArrowLeft: { keyCode: 37 },
  ArrowUp: { keyCode: 38 },
  ArrowRight: { keyCode: 39 },
  ArrowDown: { keyCode: 40 }
}
const modifierBits: Record<Modifier, number> = { Alt: 1, Control: 2, Meta: 4, Shift: 8 }

const messageSchema = z.object({
  id: z.int().optional(),
  result: z.unknown(),
  error: z.object({ message: z.string() }).optional()
})
const evaluationSchema = z.object({
  // An expression that evaluates to `undefined` has no value.
  result: z.object({ value: z.unknown().optional() }),
  exceptionDetails: z.object({ text: z.string() }).optional()
})

/** Starts a headless Chrome of its own, showing pages at the size, and opens the DevTools protocol to its page. */
export const openChrome = async ({ width, height, ...options }: ChromeOptions): Promise<Browser> => {
  const profile = mkdtempSync(join(tmpdir(), 'dryfit-chrome-'))
  const chromeProcess = spawn(chrome, [
    ...pageArguments({ profile, ...options }),
    // Port 0 lets Chrome pick a free port, which it writes to stderr.
    '--remote-debugging-port=0',
    'about:blank'
  ])
  let stderr = ''
  chromeProcess.stderr.setEncoding('utf8')
  const [, port] = await new Promise<RegExpExecArray>((resolve, reject) => {
    chromeProcess.stderr.on('data', (chunk: string) => {
      stderr += chunk
      const listening = /DevTools listening on ws:\/\/[^:]+:(\d+)\//.exec(stderr)
      if (listening) resolve(listening)
    })
    chromeProcess.on('exit', () => reject(new Error(`Chrome ended before it listened:\n${stderr}`)))
  })
  const targets = z
    .array(z.object({ type: z.string(), webSocketDebuggerUrl: z.string() }))
    .parse(await (await fetch(`http://127.0.0.1:${port}/json/list`)).json())
  const target = targets.find(({ type }) => type === 'page')
  if (!target) throw new Error('Chrome opened no page.')
  const socket = new WebSocket(target.webSocketDebuggerUrl)
  await once(socket, 'open')
  const pending = new Map<number, (message: z.infer<typeof messageSchema>) => void>()
  socket.addEventListener('message', ({ data }) => {
    const message = messageSchema.parse(JSON.parse(String(data)))
    if (message.id !== undefined) pending.get(message.id)?.(message)
  })
  let lastId = 0
  /** Sends the DevTools protocol's command and resolves to its result. */
  const send = (method: string, params: object = {}): Promise<unknown> =>
    new Promise((resolve, reject) => {
      const id = ++lastId
      pending.set(id, ({ result, error }) => {
        pending.delete(id)
        if (error) reject(new Error(`${method}: ${error.message}`))
        else resolve(result)
      })
      socket.send(JSON.stringify({ id, method, params }))
    })
  const evaluate = async (expression: string): Promise<unknown> => {
    const { result, exceptionDetails } = evaluationSchema.parse(
      await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })
    )
    if (exceptionDetails) throw new Error(`${expression}: ${exceptionDetails.text}`)
    return result.value
  }
  /** Waits until the expression is true in the page, for 30 s at most, and throws the message then. */
  const waitUntil = async (expression: string, message: string): Promise<void> => {
    for (let attempt = 0; attempt < 300; attempt++) {
      // A page still loading may have no context to evaluate in.
      if ((await evaluate(expression).catch(() => false)) === true) return
      await sleep(100)
    }
    throw new Error(`${message} after 30 s.`)
  }
  // Set over the protocol, as a window's size counts a frame headless Chrome draws nothing of: its page would come out
  // shorter.
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false })
  return {
    open: async url => {
      await send('Page.navigate', { url })
      // TanStack Start drops `$_TSR` once the page has hydrated, and only then does it take input. Its 3D view mounts on
      // the next frame, and its canvas has a `width` once the view has drawn.
      await waitUntil(`document.readyState === 'complete' && !('$_TSR' in window)`, `${url} had not hydrated`)
      await evaluate('new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))')
      await waitUntil(
        `[...document.querySelectorAll('canvas')].every(canvas => canvas.hasAttribute('width'))`,
        `The 3D view of ${url} had not drawn`
      )
    },
    press: async (key, modifiers = []) => {
      const named = namedKeys[key]
      const keyCode = named?.keyCode ?? key.toUpperCase().charCodeAt(0)
      const text = named ? named.text : key
      const event = {
        key,
        windowsVirtualKeyCode: keyCode,
        modifiers: modifiers.reduce((bits, modifier) => bits | modifierBits[modifier], 0)
      }
      // A key that types no text, or one held with ⌘ or Control, is a raw key down, as a real key press sends it.
      const isTyping = text !== undefined && !modifiers.includes('Meta') && !modifiers.includes('Control')
      await send('Input.dispatchKeyEvent', {
        type: isTyping ? 'keyDown' : 'rawKeyDown',
        text: isTyping ? text : undefined,
        ...event
      })
      await send('Input.dispatchKeyEvent', { type: 'keyUp', ...event })
    },
    evaluate,
    cookies: async () => {
      const { cookies } = z
        .object({ cookies: z.array(z.object({ name: z.string(), value: z.string() })) })
        .parse(await send('Network.getCookies'))
      return Object.fromEntries(cookies.map(({ name, value }) => [name, value]))
    },
    screenshot: async file => {
      const { data } = z.object({ data: z.base64() }).parse(await send('Page.captureScreenshot', { format: 'png' }))
      writeFileSync(file, Buffer.from(data, 'base64'))
    },
    close: async () => {
      socket.close()
      const exited = once(chromeProcess, 'exit')
      chromeProcess.kill()
      await exited
      rmSync(profile, { recursive: true, force: true })
    }
  }
}
