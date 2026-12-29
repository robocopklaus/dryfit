/**
 * Starts headless Chrome on the pages of the app and drives them over the DevTools protocol, in real time: for each image
 * `pnpm screenshot` takes, and for a hand check, such as on the pages `pnpm screenshot <dir> --serve` serves:
 *
 *   const browser = await openChrome({ width: 390, height: 844 })
 *   await browser.open(`${url}/homes/sample-home/storeys/attic/rooms/study`)
 *   await browser.click('Toggle details')
 *   await browser.screenshot('study.png')
 *   await browser.close()
 */
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { z } from 'zod'
import { baseLocale } from '../src/paraglide/runtime.js'
import { hasControl, pointOfControl } from './chrome-controls.ts'
import { catchingFirstError, firstErrorExpression } from './chrome-errors.ts'
import { dragMouse, moveMouse, pressKey, type Send, tapFinger, type WindowPoint } from './chrome-input.ts'
import type { Clip } from './clip.ts'

/** Google Chrome's executable: its app on macOS, otherwise `google-chrome` on the PATH, as GitHub's Ubuntu runner has it. */
const chromePath =
  process.platform === 'darwin' ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' : 'google-chrome'

export interface ChromeOptions {
  width: number
  height: number
  isDark?: boolean
  /** Whether the person asks for reduced motion. */
  isReducedMotion?: boolean
  /**
   * Whether the pages' scripts run, by default true. Without them a page stays as the server renders it, `open` waits
   * only until it has loaded, and whatever waits for a frame, such as `click` or `settle`, does not work. Chrome's own
   * error page, such as for a 405 without a body, stays blank.
   */
  hasScripts?: boolean
  /** The language the browser prefers, by default the base locale, whatever language the machine prefers. */
  locale?: string
}

export interface Browser {
  /**
   * Opens the URL and waits until the page has hydrated, so it takes input, and its 3D view, if it has one, has drawn,
   * each Piece whose Product has a model as that model and each board with its grain. Throws when either
   * takes more than 30 s, or on an error in the page until then, uncaught, such as when its hydration failed, or logged,
   * such as React's warnings.
   */
  open: (url: string) => Promise<void>
  /** Whether a link, button or menu item of that name shows, named as for `click`. */
  hasControl: (name: string) => Promise<boolean>
  /**
   * Clicks the link, button or menu item of that name, its `aria-label` or else its text, with the mouse, and waits until
   * the page it leads to has drawn, as `open` does, and has settled. Of several links
   * to one address it clicks the first that nothing covers. Throws unless exactly one shows, such links counting as one,
   * where something covers it, or on an error in the page, as `open` does.
   */
  click: (name: string) => Promise<void>
  /**
   * Drags with the mouse from one point of the window to another, in pixels, such as to orbit a 3D view, and on to any
   * further ones, such as back. From a point to itself it is a click there, such as on a 3D view's canvas, where `click`
   * finds nothing by name. Waits as `click` does, but not for a 3D view to stop gliding after a drag: its image stood
   * still only 15 s later.
   */
  drag: (from: WindowPoint, ...others: [WindowPoint, ...WindowPoint[]]) => Promise<void>
  /** Points the mouse there, such as to read the `cursor` over a Piece, and waits as `settle` does. */
  hover: (point: WindowPoint) => Promise<void>
  /** Taps the point with a finger, and waits as `click` does. */
  tap: (point: WindowPoint) => Promise<void>
  /**
   * Presses a key by its name in a `KeyboardEvent`: a character, such as `b`, or one of `namedKeys`, such as `Tab`, with
   * ⌘ held if asked. Throws on another named key, which would type its name as text.
   */
  press: (key: string, modifier?: 'Meta') => Promise<void>
  /** Waits until no animation or transition runs in the page, such as a menu's after the key that closes it. */
  settle: () => Promise<void>
  /** The value of a JavaScript expression in the page, awaited if it is a promise. */
  evaluate: (expression: string) => Promise<unknown>
  /**
   * Sends a command of the DevTools protocol, for what no other function here does, such as `CSS.getPlatformFontsForNode`
   * for the fonts a text is drawn in, and resolves to its result. Throws on an error, or without a result after 30 s;
   * the events a command turns on go unread.
   */
  send: Send
  /** Saves an image of the page's window, or of a clip of it, as a PNG. Chrome refuses a clip without its `scale`. */
  screenshot: (file: string, clip?: Clip) => Promise<void>
  close: () => Promise<void>
}

const messageSchema = z.object({
  id: z.int().optional(),
  // An error comes without one.
  result: z.unknown().optional(),
  error: z.object({ message: z.string() }).optional()
})
const evaluationSchema = z.object({
  // An expression that evaluates to `undefined` has no value.
  result: z.object({ value: z.unknown().optional() }),
  // An error's description is its message and stack; a thrown string has none.
  exceptionDetails: z
    .object({ text: z.string(), exception: z.object({ description: z.string().optional() }).optional() })
    .optional()
})

/** Starts a headless Chrome of its own, showing pages at the size, and opens the DevTools protocol to its page. */
export const openChrome = async ({
  width,
  height,
  isDark = false,
  isReducedMotion = false,
  hasScripts = true,
  locale = baseLocale
}: ChromeOptions): Promise<Browser> => {
  const profile = mkdtempSync(join(tmpdir(), 'dryfit-chrome-'))
  const chromeProcess = spawn(
    chromePath,
    [
      '--headless=new',
      `--user-data-dir=${profile}`,
      // Headless Chrome draws WebGL only through SwiftShader.
      '--use-angle=swiftshader',
      '--enable-unsafe-swiftshader',
      '--hide-scrollbars',
      // At launch on macOS, Chrome copies its app, about 740 files and directories, beside the temp directory. Ended by a
      // signal, as in `close`, it leaves the copy behind. macOS deletes the copies at the next boot, which takes minutes
      // longer once there are thousands.
      '--disable-features=MacAppCodeSignClone',
      // Chrome follows the machine's colour scheme unless told otherwise: 0 is dark, 1 light.
      `--blink-settings=preferredColorScheme=${isDark ? 0 : 1},scriptEnabled=${hasScripts}`,
      ...(isReducedMotion ? ['--force-prefers-reduced-motion'] : []),
      // The app shows the locale the browser prefers, as a new profile holds no locale cookie yet.
      `--accept-lang=${locale}`,
      // Port 0 lets Chrome pick a free port, which it writes to stderr.
      '--remote-debugging-port=0',
      'about:blank'
    ],
    { stdio: ['ignore', 'ignore', 'pipe'] }
  )
  let stderr = ''
  chromeProcess.stderr.setEncoding('utf8')
  // Rejects once Chrome ends, as when it crashes at launch: what waits for its answer would wait for good.
  const ended = new Promise<never>((_resolve, reject) => {
    chromeProcess.on('exit', () => reject(new Error(`Chrome ended:\n${stderr}`)))
    // Without Chrome installed it never starts, so it never exits either.
    chromeProcess.on('error', reject)
  })
  // `close` ends Chrome while nothing waits for it.
  ended.catch(() => undefined)
  const listening = new Promise<RegExpExecArray>(resolve => {
    chromeProcess.stderr.on('data', (chunk: string) => {
      stderr += chunk
      const match = /DevTools listening on ws:\/\/[^:]+:(\d+)\//.exec(stderr)
      if (match) resolve(match)
    })
  })
  const [, port] = await Promise.race([ended, listening])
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
  const send = (method: string, params: object = {}): Promise<unknown> => {
    const answered = new Promise((resolve, reject) => {
      const id = ++lastId
      pending.set(id, ({ result, error }) => {
        pending.delete(id)
        if (error) reject(new Error(`${method}: ${error.message}`))
        else resolve(result)
      })
      socket.send(JSON.stringify({ id, method, params }))
    })
    const timedOut = sleep(30_000, undefined, { ref: false }).then(() => {
      throw new Error(`${method} got no answer after 30 s.`)
    })
    return Promise.race([ended, answered, timedOut])
  }
  const evaluate = async (expression: string): Promise<unknown> => {
    const { result, exceptionDetails } = evaluationSchema.parse(
      await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })
    )
    if (exceptionDetails)
      throw new Error(`${expression}: ${exceptionDetails.exception?.description ?? exceptionDetails.text}`)
    return result.value
  }
  /** Waits until the expression is true in the page, for 30 s at most, and throws the message then. */
  const waitUntil = async (expression: string, message: string): Promise<void> => {
    const deadline = Date.now() + 30_000
    while (Date.now() < deadline) {
      // A page still loading may have no context to evaluate in.
      if ((await Promise.race([ended, evaluate(expression).catch(() => false)])) === true) return
      await sleep(100)
    }
    throw new Error(`${message} after 30 s.`)
  }
  /** Waits until the page has drawn a frame begun after the call, or is gone, as when a click reloads it. */
  const nextFrame = () =>
    evaluate('new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))').catch(
      () => undefined
    )
  /** Waits until the page has hydrated and its router is idle, and its 3D view, if it has one, has drawn. */
  const waitUntilDrawn = async (page: string): Promise<void> => {
    // TanStack Start drops `$_TSR` once the page has hydrated, and only then does it take input. Its 3D view may mount
    // several frames later, and is `aria-busy` as the server renders it until it does.
    await waitUntil(
      `document.readyState === 'complete' && !('$_TSR' in window) && window.__TSR_ROUTER__?.state.status !== 'pending'`,
      `${page} had not hydrated or loaded`
    )
    // Without scripts no frame can be waited for, and a 3D view stays busy.
    if (!hasScripts) return
    await nextFrame()
    // The canvas gets its `width` in the same task as `aria-busy`, if a Piece's model or the boards' grain is still loading.
    await waitUntil(
      `[...document.querySelectorAll('canvas')].every(canvas => canvas.hasAttribute('width')) &&
        document.querySelector('[aria-busy=true]') === null`,
      `The 3D view of ${page} had not drawn or was still loading a model or the boards' grain`
    )
    await nextFrame()
  }
  const settle = async (): Promise<void> => {
    // An animation a click starts begins on the next frame.
    await nextFrame()
    await waitUntil(
      `document.getAnimations().every(animation => animation.playState !== 'running')`,
      'The page had not settled'
    )
  }
  /** Throws the first error of the page, uncaught or logged, if it has one. */
  const throwFirstError = async (page: string): Promise<void> => {
    const error = await evaluate(firstErrorExpression)
    if (typeof error === 'string') throw new Error(`${page} ${error}`)
  }
  const settleAfter = async (action: string): Promise<void> => {
    await nextFrame()
    const page = `The page after the ${action}`
    await waitUntilDrawn(page)
      .then(settle)
      .finally(() => throwFirstError(page))
  }
  // Set over the protocol, as a window's size counts a frame headless Chrome draws nothing of: its page would come out
  // shorter.
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false })
  await send('Page.enable')
  // In place before the page's own scripts run.
  await send('Page.addScriptToEvaluateOnNewDocument', { source: catchingFirstError })
  return {
    open: async url => {
      await send('Page.navigate', { url })
      // Also when the wait fails, as the error may be what keeps the page from hydrating.
      await waitUntilDrawn(url).finally(() => throwFirstError(url))
    },
    hasControl: name => hasControl(evaluate, name),
    click: async name => {
      const point = await pointOfControl(evaluate, name)
      await dragMouse(send, point, [point])
      await settleAfter(`click on ${name}`)
    },
    drag: async (from, ...others) => {
      await dragMouse(send, from, others)
      await settleAfter('drag')
    },
    hover: async point => {
      await moveMouse(send, point)
      await settle()
    },
    tap: async point => {
      await tapFinger(send, point)
      await settleAfter('tap')
    },
    press: (key, modifier) => pressKey(send, key, modifier),
    settle,
    evaluate,
    send,
    screenshot: async (file, clip) => {
      const image = await send('Page.captureScreenshot', { format: 'png', clip })
      const { data } = z.object({ data: z.base64() }).parse(image)
      writeFileSync(file, Buffer.from(data, 'base64'))
    },
    close: async () => {
      socket.close()
      chromeProcess.kill()
      await ended.catch(() => undefined)
      // Google's updater, which Chrome starts after a few seconds, outlives it and holds its stderr open, which would keep
      // this process from ending.
      chromeProcess.stderr.destroy()
      // Chrome's helper processes may still write to the profile for a moment.
      rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 })
    }
  }
}
