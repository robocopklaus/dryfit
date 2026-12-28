import { execFileSync } from 'node:child_process'
import { mkdtempSync, symlinkSync } from 'node:fs'
import { join, resolve } from 'node:path'

/**
 * Copies the paths and `package.json` as they are at the git ref into a new directory inside the given one, linked to the
 * working tree's packages, and returns its path.
 */
export const copySources = (directory: string, ref: string, ...paths: string[]): string => {
  const copy = mkdtempSync(join(directory, 'ref-'))
  // Through a file, as tar may stop reading a pipe at the archive's end, before git's padding, which fails with EPIPE.
  const archive = `${copy}.tar`
  execFileSync('git', ['archive', '-o', archive, ref, 'package.json', ...paths])
  execFileSync('tar', ['-xf', archive, '-C', copy])
  symlinkSync(resolve('node_modules'), join(copy, 'node_modules'))
  return copy
}
