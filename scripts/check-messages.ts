import { readFileSync } from 'node:fs'

const readJson = (path: string) => JSON.parse(readFileSync(path, 'utf8'))
const keysOf = (locale: string) => Object.keys(readJson(`messages/${locale}.json`)).filter(key => key !== '$schema')

interface InlangSettings {
  baseLocale: string
  locales: string[]
}

const { baseLocale, locales }: InlangSettings = readJson('project.inlang/settings.json')
const baseKeys = keysOf(baseLocale)

const errors = baseKeys
  .filter(key => !/^[a-z][a-zA-Z0-9]*$/.test(key))
  .map(key => `${baseLocale}: "${key}" is not camelCase`)
for (const locale of locales.filter(other => other !== baseLocale)) {
  const keys = keysOf(locale)
  errors.push(...baseKeys.filter(key => !keys.includes(key)).map(key => `${locale}: missing "${key}"`))
  errors.push(...keys.filter(key => !baseKeys.includes(key)).map(key => `${locale}: unknown "${key}"`))
}

if (errors.length > 0) {
  console.error(errors.join('\n'))
  process.exit(1)
}
