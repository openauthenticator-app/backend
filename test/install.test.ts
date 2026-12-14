import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { copyFile, mkdir, mkdtemp, readFile, rm, stat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import test from 'node:test'
import { parseEnv } from 'node:util'
import { tables } from '../app/database/schema.ts'

test('the Node installer initializes a fresh backend without overwriting existing secrets or data', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'open-authenticator-install-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  await mkdir(join(dir, 'app/database'), { recursive: true })
  for (const file of ['install.mjs', 'app/database/schema.ts']) {
    await copyFile(new URL('../' + file, import.meta.url), join(dir, file))
  }
  const install = (url: string) => spawnSync(process.execPath, ['install.mjs', url], { cwd: dir, encoding: 'utf8' })
  assert.equal(install('https://auth.example.com/path').status, 1)
  const result = install('https://auth.example.com/')
  assert.equal(result.status, 0, result.stderr)
  const envFile = join(dir, '.env')
  const contents = await readFile(envFile, 'utf8')
  const env = parseEnv(contents)
  assert.equal(env.URL, 'https://auth.example.com')
  assert.equal(env.NITRO_HOST, '127.0.0.1')
  if (process.platform !== 'win32') {
    assert.equal((await stat(envFile)).mode & 0o777, 0o600)
    assert.equal((await stat(join(dir, '.data'))).mode & 0o777, 0o700)
  }
  assert.match(env.ADMIN_HEADER!, /^Bearer [a-f0-9]{64}$/)
  const secrets = [env.ADMIN_HEADER!.slice(7), env.JWT_ACCESS_SECRET!, env.JWT_REFRESH_SECRET!, env.JWT_REFRESH_PEPPER!]
  assert.equal(new Set(secrets).size, secrets.length)
  for (const secret of secrets) {
    assert.match(secret, /^[a-f0-9]{64}$/)
    assert.equal((result.stdout + result.stderr).includes(secret), false)
  }
  const database = join(dir, '.data/db.sqlite')
  const db = new DatabaseSync(database)
  try {
    for (const table of tables) {
      assert.ok(db.prepare('SELECT name FROM sqlite_master WHERE type = ? AND name = ?').get('table', table))
    }
    db.prepare('INSERT INTO users (id) VALUES (?)').run('keep')
  }
  finally {
    db.close()
  }
  assert.equal(install('https://other.example.com').status, 1)
  assert.equal(await readFile(envFile, 'utf8'), contents)
  const existing = new DatabaseSync(database, { readOnly: true })
  try {
    assert.ok(existing.prepare('SELECT id FROM users WHERE id = ?').get('keep'))
  }
  finally {
    existing.close()
  }
})
