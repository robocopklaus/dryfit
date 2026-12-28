/** What `openChrome` sends Chrome over the DevTools protocol as a person's mouse and keys. */
import { namedKeys } from './named-keys.ts'

/** Sends a command of the DevTools protocol, and resolves to its result. */
export type Send = (method: string, params?: object) => Promise<unknown>

/** A point in the page's window, in pixels from its left and top edge. */
export type WindowPoint = readonly [x: number, y: number]

/** ⌘'s bit in the DevTools protocol's modifiers. */
const metaBit = 4

/** Presses the mouse at a point and lets it go at another, moving it there in steps, or at the same one, a click. */
export const dragMouse = async (send: Send, [x, y]: WindowPoint, [endX, endY]: WindowPoint): Promise<void> => {
  const dispatch = (type: string, share: number, held: object = {}): Promise<unknown> =>
    send('Input.dispatchMouseEvent', { type, x: x + (endX - x) * share, y: y + (endY - y) * share, ...held })
  await dispatch('mouseMoved', 0)
  await dispatch('mousePressed', 0, { button: 'left', clickCount: 1 })
  if (x !== endX || y !== endY)
    for (let step = 1; step <= 10; step++) await dispatch('mouseMoved', step / 10, { button: 'left', buttons: 1 })
  await dispatch('mouseReleased', 1, { button: 'left', clickCount: 1 })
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
