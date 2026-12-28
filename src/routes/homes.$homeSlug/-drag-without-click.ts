import { type DOMAttributes, useRef } from 'react'

/**
 * How far the pointer may move on screen between press and release, in pixels, for a click: a finger never holds still.
 * Beside the surfaces R3F takes 2 at most.
 */
const clickReach = 5

/**
 * Keeps the click the browser sends after a drag from what the 3D view draws, also where the drag ends at its start:
 * handlers for the element around the view.
 */
export const useDragWithoutClick = (): Pick<
  DOMAttributes<HTMLElement>,
  'onPointerDownCapture' | 'onPointerMoveCapture' | 'onClickCapture'
> => {
  const press = useRef({ x: 0, y: 0, isDrag: false })
  return {
    onPointerDownCapture: ({ clientX, clientY }) => {
      press.current = { x: clientX, y: clientY, isDrag: false }
    },
    onPointerMoveCapture: ({ clientX, clientY }) => {
      const { x, y } = press.current
      if (Math.hypot(clientX - x, clientY - y) > clickReach) press.current.isDrag = true
    },
    onClickCapture: event => {
      if (press.current.isDrag) event.stopPropagation()
    }
  }
}
