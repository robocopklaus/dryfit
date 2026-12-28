/** How `openChrome` finds a page's links, buttons and menu items by name. */
import { z } from 'zod'
import type { WindowPoint } from './chrome-input.ts'

/** Resolves to the value of a JavaScript expression in the page. */
type Evaluate = (expression: string) => Promise<unknown>

/** How many elements show under a name, the point to click and whether a click there hits one. */
const targetSchema = z.object({ count: z.int(), x: z.number(), y: z.number(), isHit: z.boolean() })

/** An expression for the links, buttons and menu items of the name that show in the page. */
const controlsNamed = (name: string): string =>
  `[...document.querySelectorAll('a, button, [role^=menuitem]')].filter(
    element => (element.ariaLabel ?? element.textContent.trim()) === ${JSON.stringify(name)} && element.checkVisibility({ visibilityProperty: true })
  )`

/** What `Browser.hasControl` resolves to. */
export const hasControl = async (evaluate: Evaluate, name: string): Promise<boolean> =>
  (await evaluate(`${controlsNamed(name)}.length > 0`)) === true

/** The point `Browser.click` clicks, scrolled into the window. Throws where `click` does. */
export const pointOfControl = async (evaluate: Evaluate, name: string): Promise<WindowPoint> => {
  const { count, x, y, isHit } = targetSchema.parse(
    await evaluate(`(() => {
      const named = ${controlsNamed(name)}
      // A link in the sidebar and one on the page may lead to the same page. A link's href in an SVG is an object.
      const count = new Set(named.map(element => element.getAttribute('href') ?? element)).size
      let target = { x: 0, y: 0, isHit: false }
      for (const element of named) {
        element.scrollIntoView({ block: 'nearest' })
        // Its first line alone: the centre of a box around several may lie on none.
        const { x, y, width, height } = element.getClientRects()[0] ?? new DOMRect()
        const centre = { x: x + width / 2, y: y + height / 2 }
        target = { ...centre, isHit: element.contains(document.elementFromPoint(centre.x, centre.y)) }
        if (target.isHit) break
      }
      return { count, ...target }
    })()`)
  )
  if (count !== 1) throw new Error(`click found ${count} elements named ${name}.`)
  if (!isHit) throw new Error(`${name} is covered or off the screen.`)
  return [x, y]
}
