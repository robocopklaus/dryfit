import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { copySources } from './copy-sources.ts'
import { newDirectory } from './new-directory.ts'

test('the sources at a ref are copied though their archive outgrows the 1 MiB Node buffers by default', () => {
  const copy = copySources(newDirectory(), 'HEAD', 'src', 'scripts')

  for (const path of ['package.json', 'src/domain/index.ts', 'scripts/copy-sources.ts', 'node_modules'])
    assert.ok(existsSync(join(copy, path)), path)
})
