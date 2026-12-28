/** What the hook on a pull request's images and `pnpm gh-pr` read from its text. */
import { normalize } from 'node:path'

/** The path or URL of each image the Markdown shows, those in inline code or between fences aside. */
export const imagesIn = (markdown: string): string[] =>
  [
    ...markdown
      .replaceAll(/^ *(`{3,}|~{3,}).*\n[^]*?^ *\1/gm, '')
      .replaceAll(/`[^`\n]*`/g, '')
      .matchAll(/!\[[^\n]*?\]\((?:<([^>\n]+)>|([^)\s]+))/g)
  ].map(([, bracketed, bare]) => bracketed ?? bare ?? '')

/** Those of the images that lie on this machine and that none of the values of `--attach` names, each once. */
export const imagesToAttach = (images: string[], attachments: string[]): string[] => {
  // An image's alt text may follow its path.
  const attached = new Set(attachments.map(value => normalize(value.replace(/#.*/, ''))))
  const local = images.filter(image => !/^https?:/.test(image)).map(image => normalize(image))
  return [...new Set(local)].filter(image => !attached.has(image))
}
