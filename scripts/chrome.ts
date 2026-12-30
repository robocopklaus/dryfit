/**
 * Starts headless Chrome on the pages of the app and drives them with Playwright, in real time: for each image
 * `pnpm screenshot` takes, and for a hand check, such as on the pages `pnpm screenshot <dir> --serve` serves:
 *
 *   const browser = await openChrome({ width: 390, height: 844 })
 *   await browser.open(`${url}/homes/sample-home/storeys/attic/rooms/study`)
 *   await browser.click('Toggle details')
 *   await browser.screenshot('study.png')
 *   await browser.close()
 */
import { writeFileSync } from 'node:fs'
import { chromium } from 'playwright-core'
import { baseLocale } from '../src/paraglide/runtime.js'
import type { Clip } from './clip.ts'

/** A point in the page's window, in pixels from its left and top edge. */
export type WindowPoint = readonly [x: number, y: number]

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
  /** Presses a key by its name in a `KeyboardEvent`, such as `b` or `Tab`, or several at once, such as `Meta+b`. */
  press: (key: string) => Promise<void>
  /** Waits until no animation or transition runs in the page, such as a menu's after the key that closes it. */
  settle: () => Promise<void>
  /** The value of a JavaScript expression in the page, awaited if it is a promise. */
  evaluate: (expression: string) => Promise<unknown>
  /** Saves an image of the page's window, or of a clip of it, as a PNG. Chrome refuses a clip without its `scale`. */
  screenshot: (file: string, clip?: Clip) => Promise<void>
  close: () => Promise<void>
}

/**
 * Keeps the page's first error, uncaught or logged. React reports a failed hydration as an uncaught error and draws the
 * page anew, but only logs what may leave a part of the page empty, such as a root unmounted while it renders.
 */
const catchingFirstError = `{
  addEventListener('error', ({ message }) => { window.firstError ??= 'threw: ' + message })
  const { error } = console
  console.error = (...parts) => {
    window.firstError ??= 'logged: ' + parts.map(String).join(' ')
    error(...parts)
  }
}`

/** Starts a headless Chrome of its own, showing pages at the size. */
export const openChrome = async ({
  width,
  height,
  isDark = false,
  isReducedMotion = false,
  hasScripts = true,
  locale = baseLocale
}: ChromeOptions): Promise<Browser> => {
  const chrome = await chromium.launch({
    channel: 'chrome',
    // Headless Chrome draws WebGL only through SwiftShader.
    args: ['--use-angle=swiftshader', '--disable-features=MacAppCodeSignClone']
  })
  const page = await chrome.newPage({
    viewport: { width, height },
    colorScheme: isDark ? 'dark' : 'light',
    reducedMotion: isReducedMotion ? 'reduce' : 'no-preference',
    javaScriptEnabled: hasScripts,
    locale
  })
  const protocol = await page.context().newCDPSession(page)
  // In place before the page's own scripts run.
  await page.addInitScript(catchingFirstError)
  const evaluate = (expression: string): Promise<unknown> => page.evaluate(expression)
  /** Waits until the expression is true in the page, for 30 s at most, and throws the message then. */
  const waitUntil = async (expression: string, message: string): Promise<void> => {
    await page.waitForFunction(expression, undefined, { polling: 100 }).catch((cause: unknown) => {
      throw new Error(`${message} after 30 s.`, { cause })
    })
  }
  /** The links, buttons and menu items of the accessible name that show in the page. */
  const controlsNamed = (name: string) =>
    page
      .getByRole('link', { name, exact: true })
      .or(page.getByRole('button', { name, exact: true }))
      .or(page.getByRole('menuitem', { name, exact: true }))
      .or(page.getByRole('menuitemradio', { name, exact: true }))
  /** Waits until the page has drawn a frame begun after the call, or is gone, as when a click reloads it. */
  const nextFrame = () =>
    evaluate('new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))').catch(
      () => undefined
    )
  /** Waits until the page has hydrated and its router is idle, and its 3D view, if it has one, has drawn. */
  const waitUntilDrawn = async (shown: string): Promise<void> => {
    // TanStack Start drops `$_TSR` once the page has hydrated, and only then does it take input. Its 3D view may mount
    // several frames later, and is `aria-busy` as the server renders it until it does.
    await waitUntil(
      `document.readyState === 'complete' && !('$_TSR' in window) && window.__TSR_ROUTER__?.state.status !== 'pending'`,
      `${shown} had not hydrated or loaded`
    )
    // Without scripts no frame can be waited for, and a 3D view stays busy.
    if (!hasScripts) return
    await nextFrame()
    // The canvas gets its `width` in the same task as `aria-busy`, if a Piece's model or the boards' grain is still loading.
    await waitUntil(
      `[...document.querySelectorAll('canvas')].every(canvas => canvas.hasAttribute('width')) &&
        document.querySelector('[aria-busy=true]') === null`,
      `The 3D view of ${shown} had not drawn or was still loading a model or the boards' grain`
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
  const throwFirstError = async (shown: string): Promise<void> => {
    const error = await evaluate('window.firstError')
    if (typeof error === 'string') throw new Error(`${shown} ${error}`)
  }
  const settleAfter = async (action: string): Promise<void> => {
    await nextFrame()
    const shown = `The page after the ${action}`
    await waitUntilDrawn(shown)
      .then(settle)
      .finally(() => throwFirstError(shown))
  }
  return {
    open: async url => {
      await page.goto(url)
      // Also when the wait fails, as the error may be what keeps the page from hydrating.
      await waitUntilDrawn(url).finally(() => throwFirstError(url))
    },
    hasControl: async name => (await controlsNamed(name).count()) > 0,
    click: async name => {
      await controlsNamed(name).click({ timeout: 5000 })
      await settleAfter(`click on ${name}`)
    },
    drag: async (from, ...others) => {
      await page.mouse.move(...from)
      await page.mouse.down()
      for (const point of others) await page.mouse.move(...point, { steps: 10 })
      await page.mouse.up()
      await settleAfter('drag')
    },
    hover: async point => {
      await page.mouse.move(...point)
      await settle()
    },
    tap: async ([x, y]) => {
      // Playwright's own tap needs a context that has touch throughout.
      await protocol.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] })
      await protocol.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
      await settleAfter('tap')
    },
    press: key => page.keyboard.press(key),
    settle,
    evaluate,
    screenshot: async (file, clip) => {
      // Over the protocol, as Playwright's own screenshot takes no clip's `scale`.
      const { data } = await protocol.send('Page.captureScreenshot', { format: 'png', clip })
      writeFileSync(file, Buffer.from(data, 'base64'))
    },
    close: () => chrome.close()
  }
}
