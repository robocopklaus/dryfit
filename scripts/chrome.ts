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
import { setTimeout as sleep } from 'node:timers/promises'
import { chromium, errors, type Locator, type Page } from 'playwright-core'
import { baseLocale } from '../src/paraglide/runtime.js'
import type { Clip } from './clip.ts'

/** A point in the page's window, in pixels from its left and top edge. */
type WindowPoint = readonly [x: number, y: number]

export interface ChromeOptions {
  width: number
  height: number
  isDark?: boolean
  /** Whether the person asks for reduced motion. */
  isReducedMotion?: boolean
  /**
   * Whether the pages' scripts run, by default true. Without them a page stays as the server renders it, `open` waits
   * only until it has loaded, and whatever waits for a frame, such as `click` or `settle`, does not work.
   */
  hasScripts?: boolean
  /** The language the browser prefers, by default the base locale, whatever language the machine prefers. */
  locale?: string
}

export interface Browser {
  /**
   * Playwright's page, for what no function here does, such as to read a value with `evaluate` or press a key with
   * `keyboard.press`.
   */
  page: Page
  /**
   * Opens the URL and waits until the page has hydrated, so it takes input, and its 3D view, if it has one, has drawn,
   * each Piece whose Product has a model as that model and each board with its grain. Throws when either
   * takes more than 30 s, where Chrome shows no page for the answer, such as a 405 without a body, or on an error in the
   * page until then, uncaught, such as when its hydration failed, or logged, such as React's warnings.
   */
  open: (url: string) => Promise<void>
  /**
   * Clicks the link, button or menu item of that accessible name, or what a locator of `page` finds, such as one of two
   * links of a name, with the mouse, and waits until the page it leads to has drawn, as `open` does, and has settled.
   * Throws at once where several show, after 5 s where none does or something covers it, or on an error in the page, as
   * `open` does.
   */
  click: (target: string | Locator) => Promise<void>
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
  /** Waits until no animation or transition runs in the page, such as a menu's after the key that closes it. */
  settle: () => Promise<void>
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
    args: [
      // Headless Chrome draws WebGL only through SwiftShader.
      '--use-angle=swiftshader',
      // At launch on macOS, Chrome copies its app, about 740 files and directories, beside the temp directory. A run ended
      // by SIGKILL would leave the copy behind. macOS deletes the copies at the next boot, which takes minutes longer once
      // there are thousands. The switch replaces Playwright's own list of disabled features.
      '--disable-features=MacAppCodeSignClone'
    ]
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
  /** Waits until the expression is true in the page, for 30 s at most, and throws the message then. */
  const waitUntil = async (expression: string, message: string): Promise<void> => {
    await page.waitForFunction(expression, undefined, { polling: 100 }).catch((error: unknown) => {
      throw error instanceof errors.TimeoutError ? new Error(`${message} after 30 s.`) : error
    })
  }
  /** The value of the expression in the page. Playwright would wait for good on a page stuck in a loop. */
  const evaluate = (expression: string): Promise<unknown> => {
    const timedOut = sleep(30_000, undefined, { ref: false }).then(() => {
      throw new Error(`${expression} got no answer after 30 s.`)
    })
    return Promise.race([page.evaluate<unknown>(expression), timedOut])
  }
  const controlNamed = (name: string): Locator => {
    const [link, button, item, choice] = (['link', 'button', 'menuitem', 'menuitemradio'] as const).map(role =>
      page.getByRole(role, { name, exact: true })
    )
    return link.or(button).or(item).or(choice)
  }
  /** Waits until the page has drawn a frame begun after the call, or is gone, as when a click reloads it. */
  const nextFrame = () =>
    evaluate('new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))').catch(
      () => undefined
    )
  /** Waits until the page has hydrated and its router is idle, and its 3D view, if it has one, has drawn. */
  const waitUntilDrawn = async (subject: string): Promise<void> => {
    // TanStack Start drops `$_TSR` once the page has hydrated, and only then does it take input. Its 3D view may mount
    // several frames later, and is `aria-busy` as the server renders it until it does.
    await waitUntil(
      `document.readyState === 'complete' && !('$_TSR' in window) && window.__TSR_ROUTER__?.state.status !== 'pending'`,
      `${subject} had not hydrated or loaded`
    )
    // Without scripts no frame can be waited for, and a 3D view stays busy.
    if (!hasScripts) return
    await nextFrame()
    // The canvas gets its `width` in the same task as `aria-busy`, if a Piece's model or the boards' grain is still loading.
    await waitUntil(
      `[...document.querySelectorAll('canvas')].every(canvas => canvas.hasAttribute('width')) &&
        document.querySelector('[aria-busy=true]') === null`,
      `The 3D view of ${subject} had not drawn or was still loading a model or the boards' grain`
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
  const throwFirstError = async (subject: string): Promise<void> => {
    const error = await evaluate('window.firstError')
    if (typeof error === 'string') throw new Error(`${subject} ${error}`)
  }
  const settleAfter = async (action: string): Promise<void> => {
    await nextFrame()
    const subject = `The page after the ${action}`
    await waitUntilDrawn(subject)
      .then(settle)
      .finally(() => throwFirstError(subject))
  }
  return {
    page,
    open: async url => {
      await page.goto(url, { waitUntil: 'commit' })
      // Without scripts `waitUntilDrawn` looks only once, so the page has to have loaded by then. The first error also when
      // a wait fails, as it may be what keeps the page from loading or hydrating.
      await page
        .waitForLoadState()
        .then(() => waitUntilDrawn(url))
        .finally(() => throwFirstError(url))
    },
    click: async target => {
      await (typeof target === 'string' ? controlNamed(target) : target).click({ timeout: 5000 })
      await settleAfter(`click on ${String(target)}`)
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
    settle,
    // Without a clip, Chrome takes a page that was never navigated 500 px wide.
    screenshot: async (file, clip = { x: 0, y: 0, width, height, scale: 1 }) => {
      // Over the DevTools protocol, as Playwright's own screenshot takes no `scale` for a clip.
      const { data } = await protocol.send('Page.captureScreenshot', { format: 'png', clip })
      writeFileSync(file, Buffer.from(data, 'base64'))
    },
    close: () => chrome.close()
  }
}
