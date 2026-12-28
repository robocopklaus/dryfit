/** The path or URL of each image the Markdown shows, those in code aside. */
export const imagesIn = (markdown: string): string[] =>
  [...markdown.replaceAll(/`[^`\n]*`/g, '').matchAll(/!\[[^\n]*?\]\((?:<([^>\n]+)>|([^)\s]+))/g)].map(
    ([, bracketed, bare]) => bracketed ?? bare ?? ''
  )

/** Those of the images that lie on this machine, each once: gh uploads them only when they are attached. */
export const onThisMachine = (images: string[]): string[] => [
  ...new Set(images.filter(image => !/^https?:/.test(image)))
]
