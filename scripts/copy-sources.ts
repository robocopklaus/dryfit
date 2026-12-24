import { execFileSync } from 'node:child_process'
import { mkdtempSync, symlinkSync } from 'node:fs'
import { join, resolve } from 'node:path'

/** A copy inside the directory of the paths at the git ref, `package.json` with them, which reads the working tree's packages. */
export const copySources = (directory: string, ref: string, ...paths: string[]): string => {
  const copy = mkdtempSync(join(directory, 'ref-'))
  const archive = execFileSync('git', ['archive', ref, 'package.json', ...paths])
  execFileSync('tar', ['-x', '-C', copy], { input: archive })
  symlinkSync(resolve('node_modules'), join(copy, 'node_modules'))
  return copy
}
