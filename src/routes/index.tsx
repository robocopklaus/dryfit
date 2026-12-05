import { createFileRoute } from '@tanstack/react-router'
import { m } from '@/paraglide/messages.js'

export const Route = createFileRoute('/')({
  component: Home
})

function Home() {
  return (
    <main className="grid min-h-svh place-items-center">
      <h1 className="font-heading text-4xl font-semibold tracking-tight">{m.homeTitle()}</h1>
    </main>
  )
}
