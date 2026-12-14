import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import test from 'node:test'
import { setup } from '../setup.mjs'
import { releaseNotes } from '../scripts/release-notes.mjs'

const sha256 = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex')

test('setup verifies releases and stages upgrades before replacing an installation', async (t) => {
  const root = mkdtempSync(join(tmpdir(), 'open-authenticator-setup-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const target = join(root, 'backend')
  const bundle = join(root, 'bundle')
  mkdirSync(join(bundle, 'server/_chunks'), { recursive: true })
  mkdirSync(join(bundle, 'app/database'), { recursive: true })
  copyFileSync(new URL('../install.mjs', import.meta.url), join(bundle, 'install.mjs'))
  copyFileSync(new URL('../app/database/schema.ts', import.meta.url), join(bundle, 'app/database/schema.ts'))
  writeFileSync(join(bundle, 'server/index.mjs'), '')
  writeFileSync(join(bundle, 'server/_chunks/package.mjs'), 'var name = "open-authenticator-backend";\nvar version = "1.0.0";')
  const pack = () => execFileSync('tar', ['-czf', '-', '-C', bundle, 'server', 'app', 'install.mjs'])
  let version = '1.0.0'
  let bytes = pack()
  let corrupted = false
  let downloads = 0
  t.mock.method(globalThis, 'fetch', async (url: string) => {
    if (url === 'https://api.github.com/repos/openauthenticator-app/backend/releases/latest') {
      return Response.json({
        tag_name: 'v' + version,
        assets: [{ name: 'open-authenticator-backend.tar.gz', digest: 'sha256:' + sha256(bytes) }],
      })
    }
    assert.equal(url, `https://github.com/openauthenticator-app/backend/releases/download/v${version}/open-authenticator-backend.tar.gz`)
    downloads++
    return new Response(corrupted ? 'damaged' : new Uint8Array(bytes))
  })

  const install = () => setup(['https://auth.example.com', target])
  const upgrade = () => setup(['--upgrade', target])
  await install()
  await assert.rejects(install, /already exists/)
  await upgrade()
  assert.equal(downloads, 1)
  const env = readFileSync(join(target, '.env'))
  const db = new DatabaseSync(join(target, '.data/db.sqlite'))
  db.prepare('INSERT INTO users (id) VALUES (?)').run('preserved')
  db.close()
  mkdirSync(join(target, '.data/totps'))
  writeFileSync(join(target, '.data/totps/item'), 'encrypted')
  writeFileSync(join(target, 'local.txt'), 'custom')

  version = '1.1.0'
  corrupted = true
  await assert.rejects(upgrade, /SHA-256 mismatch/)
  corrupted = false
  await assert.rejects(upgrade, /does not match/)
  writeFileSync(join(bundle, 'server/VERSION'), version)
  const schema = join(bundle, 'app/database/schema.ts')
  writeFileSync(schema, 'export const schema = ["DROP TABLE users", "INVALID SQL"]')
  bytes = pack()
  await assert.rejects(upgrade, /syntax error/)
  assert.deepEqual(readdirSync(root).sort(), ['backend', 'bundle'])

  writeFileSync(schema, 'export const schema = ["CREATE TABLE IF NOT EXISTS upgraded (id TEXT)"]')
  bytes = pack()
  await upgrade()
  const backup = readdirSync(root).find(name => name.startsWith('backend.backup-v1.0.0-'))
  assert.ok(backup)
  for (const dir of [target, join(root, backup)]) {
    assert.deepEqual(readFileSync(join(dir, '.env')), env)
    assert.equal(readFileSync(join(dir, '.data/totps/item'), 'utf8'), 'encrypted')
    assert.equal(readFileSync(join(dir, 'local.txt'), 'utf8'), 'custom')
    if (process.platform !== 'win32') {
      assert.equal(statSync(join(dir, '.env')).mode & 0o777, 0o600)
    }
    const saved = new DatabaseSync(join(dir, '.data/db.sqlite'), { readOnly: true })
    try {
      assert.equal(saved.prepare('SELECT id FROM users').get()?.id, 'preserved')
      assert.equal(!!saved.prepare('SELECT name FROM sqlite_master WHERE name = ?').get('upgraded'), dir === target)
    }
    finally {
      saved.close()
    }
  }
  version = '1.0.9'
  await assert.rejects(upgrade, /downgrade/)
})

test('release notes use the new tag, the changelog and the exact assets being published', () => {
  const context = {
    'version': '1.2.3',
    'changelog': '## [1.2.3](compare) (2026-12-14)\n\n### Bug Fixes\n\n* Fixed a regression.',
    'dry-run': false,
  }
  const notes = releaseNotes(context, 'README.md')
  assert.ok(notes.startsWith('## What\'s new\n\n### Bug Fixes\n\n* Fixed a regression.'))
  assert.ok(notes.includes('/blob/v1.2.3/README.md#building-from-source'))
  assert.ok(notes.includes('/download/v1.2.3/open-authenticator-backend.tar.gz'))
  assert.ok(notes.includes(' --upgrade'))
  assert.ok(notes.includes(sha256(readFileSync('README.md')) + '  open-authenticator-backend.tar.gz'))
  assert.ok(notes.includes(sha256(readFileSync('setup.mjs')) + '  setup.mjs'))
  const preview = releaseNotes({ ...context, 'dry-run': true }, 'missing.tar.gz')
  assert.ok(preview.includes('Checksums will be calculated after the build.'))
})
