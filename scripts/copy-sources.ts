import { execFileSync } from 'node:child_process'
import { mkdtempSync, symlinkSync } from 'node:fs'
import { join, resolve } from 'node:path'

/**
 * Copies the paths and `package.json` as they are at the git ref into a new directory inside the given one, linked to the
 * working tree's packages, and returns its path.
 */
export const copySources = (directory: string, ref: string, ...paths: string[]): string => {
  const copy = mkdtempSync(join(directory, 'ref-'))
  const archive = execFileSync('git', ['archive', ref, 'package.json', ...paths], { maxBuffer: Infinity })
  execFileSync('tar', ['-x', '-C', copy], { input: archive })
  symlinkSync(resolve('node_modules'), join(copy, 'node_modules'))
  return copy
}
