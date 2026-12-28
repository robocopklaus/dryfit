/** What `openChrome` sends Chrome over the DevTools protocol as a person's mouse, finger and keys. */
import type { Evaluate } from './chrome-controls.ts'
import { namedKeys } from './named-keys.ts'

/** Sends a command of the DevTools protocol, and resolves to its result. */
export type Send = (method: string, params?: object) => Promise<unknown>

/** A point in the page's window, in pixels from its left and top edge. */
export type WindowPoint = readonly [x: number, y: number]

/** ⌘'s bit in the DevTools protocol's modifiers. */
const metaBit = 4

const sendMouse = (send: Send, type: string, [x, y]: WindowPoint, held: object = {}): Promise<unknown> =>
  send('Input.dispatchMouseEvent', { type, x, y, ...held })

/** Moves the mouse to a point, no button held. */
export const moveMouse = (send: Send, point: WindowPoint): Promise<unknown> => sendMouse(send, 'mouseMoved', point)

/** Presses the mouse at a point and lets it go at the last of the others, moving it to each in steps unless it is there. */
export const dragMouse = async (send: Send, from: WindowPoint, others: WindowPoint[]): Promise<void> => {
  await moveMouse(send, from)
  await sendMouse(send, 'mousePressed', from, { button: 'left', clickCount: 1 })
  let [x, y] = from
  for (const [nextX, nextY] of others) {
    if (x !== nextX || y !== nextY)
      for (let step = 1; step <= 10; step++) {
        const point = [x + ((nextX - x) * step) / 10, y + ((nextY - y) * step) / 10] as const
        await sendMouse(send, 'mouseMoved', point, { button: 'left', buttons: 1 })
      }
    ;[x, y] = [nextX, nextY]
  }
  await sendMouse(send, 'mouseReleased', [x, y], { button: 'left', clickCount: 1 })
}

/**
 * Taps a point with a finger and waits for the click, which Chrome may hold back after the finger lifts in case a second
 * tap follows, or 1 s at most, as a page may keep a tap from becoming one.
 */
export const tapFinger = async (send: Send, evaluate: Evaluate, [x, y]: WindowPoint): Promise<void> => {
  await evaluate(`void (window.tapped = new Promise(resolve => {
    addEventListener('click', () => resolve(), { capture: true, once: true })
    setTimeout(resolve, 1000)
  }))`)
  await send('Input.synthesizeTapGesture', { x, y, gestureSourceType: 'touch' })
  // Gone with the page where the click has led to another one.
  await evaluate('window.tapped').catch(() => undefined)
}

/** Presses a key and lets it go, as `Browser.press` says. */
export const pressKey = async (send: Send, key: string, modifier?: 'Meta'): Promise<void> => {
  const named = namedKeys[key]
  if (!named && key.length !== 1) throw new Error(`press knows no key named ${key}.`)
  const keyCode = named?.keyCode ?? key.toUpperCase().charCodeAt(0)
  const text = named ? named.text : key
  const event = { key, windowsVirtualKeyCode: keyCode, modifiers: modifier === 'Meta' ? metaBit : 0 }
  // A key that types no text, or one held with ⌘, is a raw key down, as a real key press sends it.
  const isTyping = text !== undefined && modifier === undefined
  await send('Input.dispatchKeyEvent', {
    type: isTyping ? 'keyDown' : 'rawKeyDown',
    text: isTyping ? text : undefined,
    ...event
  })
  await send('Input.dispatchKeyEvent', { type: 'keyUp', ...event })
}
