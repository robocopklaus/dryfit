import { useThree } from '@react-three/fiber'
import { createContext, type ReactNode, use, useLayoutEffect, useReducer } from 'react'

/** Adds to how many of the 3D view's files are loading, such as a Piece's model. */
const LoadingContext = createContext<(change: number) => void>(() => undefined)

interface LoadingProps {
  readonly children: ReactNode
}

/**
 * Counts what loads among its children, all a 3D view draws: the view is `aria-busy` until the last of it shows, which
 * `openChrome` in `scripts/chrome.ts` waits for.
 */
export const LoadingCount = ({ children }: LoadingProps) => {
  const canvas = useThree(({ gl }) => gl.domElement)
  const [loadingCount, addLoading] = useReducer((count: number, change: number) => count + change, 0)
  const isLoading = loadingCount > 0
  useLayoutEffect(() => {
    if (isLoading) canvas.setAttribute('aria-busy', 'true')
    return () => canvas.removeAttribute('aria-busy')
  }, [canvas, isLoading])
  return <LoadingContext value={addLoading}>{children}</LoadingContext>
}

/** What shows in place of something that loads, counted while it does. */
export const Loading = ({ children }: LoadingProps) => {
  const addLoading = use(LoadingContext)
  useLayoutEffect(() => {
    addLoading(1)
    return () => addLoading(-1)
  }, [addLoading])
  return children
}
