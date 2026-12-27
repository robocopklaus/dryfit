import { slugOf } from '../src/domain/index.ts'
import type { Page } from './home-pages.ts'

export interface ScreenshotPage {
  /** The name of the page's image, before the suffixes of the locale, the colour scheme and the screen. */
  imageName: string
  path: string
  /** The status the server answers the page with. */
  status: number
}

/** The image name a page's path gives. The start page's path, `/`, has no slug, so it keeps the name `homes`. */
export const imageNameOfPath = (path: string): string => slugOf(path) || 'homes'

/**
 * The pages a run takes of a Home whose pages are given, with the start page and the not-found page, or those of them
 * whose image name contains one of the parts. An image is named after its page's name, or after its path where another
 * page has the same name, as a Name is unique only within its Storey or its Home. That goes by every page, before the
 * parts pick any, so an image has the same name whatever they are.
 */
export const pagesToScreenshot = (homePages: Page[], parts?: string[]): ScreenshotPage[] => {
  const pages = [
    { name: 'Homes', path: '/', status: 200 },
    ...homePages.map(page => ({ ...page, status: 200 })),
    { name: 'Page not found', path: '/homes/no-such-home', status: 404 }
  ]
  const nameSlugs = pages.map(({ name }) => slugOf(name))
  return pages
    .map(({ name, path, status }) => {
      const slug = slugOf(name)
      const isShared = nameSlugs.indexOf(slug) !== nameSlugs.lastIndexOf(slug)
      return { imageName: isShared ? imageNameOfPath(path) : slug, path, status }
    })
    .filter(({ imageName }) => parts === undefined || parts.some(part => imageName.includes(part)))
}
