// Standalone installer distributed alongside the prebuilt Node.js archive.
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { cpSync, existsSync, lstatSync, mkdtempSync, readFileSync, renameSync, rmSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const repository = 'openauthenticator-app/backend'
const archive = 'open-authenticator-backend.tar.gz'
const versionPattern = /^\d+\.\d+\.\d+$/

async function download(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(60000) })
  if (!response.ok) throw new Error(`GitHub returned HTTP ${response.status} for ${url}`)
  return response
}

function installedVersion(dir) {
  for (const file of ['server/index.mjs', 'install.mjs', 'app/database/schema.ts']) {
    if (!lstatSync(join(dir, file), { throwIfNoEntry: false })?.isFile()) {
      throw new Error(`Incomplete backend installation. Missing ${file}.`)
    }
  }
  const marker = join(dir, 'server/VERSION')
  if (existsSync(marker)) {
    const version = readFileSync(marker, 'utf8').trim()
    if (versionPattern.test(version)) return version
  }
  // The original v1.0.0 archive predates server/VERSION.
  const legacy = join(dir, 'server/_chunks/package.mjs')
  if (existsSync(legacy) && readFileSync(legacy, 'utf8').includes('var name = "open-authenticator-backend";\nvar version = "1.0.0";')) {
    return '1.0.0'
  }
  throw new Error('Unrecognized backend version. Check the installation directory.')
}

async function prepareUpgrade(target, stage) {
  // Replace packaged files only. Keep local files, including the entire SQLite and TOTP stores.
  const packaged = new Set(['server', 'public', 'app/database/schema.ts', 'install.mjs', 'README.md', 'LICENSE'])
  cpSync(target, stage, {
    recursive: true,
    verbatimSymlinks: true,
    filter: path => !packaged.has(relative(target, path).replaceAll('\\', '/')),
  })

  const { schema } = await import(pathToFileURL(join(stage, 'app/database/schema.ts')).href)
  const { DatabaseSync } = await import('node:sqlite')
  const db = new DatabaseSync(join(stage, '.data/db.sqlite'))
  try {
    db.exec('BEGIN')
    for (const statement of schema) db.exec(statement)
    db.exec('COMMIT')
  }
  finally {
    db.close()
  }
}

export async function setup([action, directory = 'open-authenticator-backend', ...extra]) {
  const upgrade = action === '--upgrade'
  const origin = URL.parse(action)
  if (extra.length || !directory || (!upgrade && (!origin || origin.protocol !== 'https:' || origin.username
    || origin.password || origin.pathname !== '/' || origin.search || origin.hash))) {
    throw new Error('Usage: node setup.mjs <https://auth.example.com | --upgrade> [directory]')
  }
  const target = resolve(directory)
  let current
  if (upgrade) {
    const stat = path => lstatSync(join(target, path), { throwIfNoEntry: false })
    if (!stat('.')?.isDirectory() || !stat('.env')?.isFile()
      || !stat('.data')?.isDirectory() || !stat('.data/db.sqlite')?.isFile()) {
      throw new Error('Expected an existing Node.js installation with a local .env and .data/db.sqlite.')
    }
    current = installedVersion(target)
  }
  else if (existsSync(target)) {
    throw new Error(`${target} already exists. Use --upgrade for an existing installation.`)
  }

  const release = await (await download(`https://api.github.com/repos/${repository}/releases/latest`)).json()
  const tag = release.tag_name
  if (release.draft || release.prerelease || !tag?.startsWith('v') || !versionPattern.test(tag.slice(1))) {
    throw new Error('Expected a stable GitHub release.')
  }
  const version = tag.slice(1)
  if (current === version) {
    console.log(`The latest release (${tag}) is already installed.`)
    return
  }
  if (current && current.localeCompare(version, 'en', { numeric: true }) > 0) {
    throw new Error(`Refusing to downgrade v${current} to ${tag}.`)
  }

  const asset = release.assets.find(item => item.name === archive)
  if (!asset?.digest) throw new Error(`Missing ${archive} or its SHA-256 digest on ${tag}.`)
  console.log(`Downloading Open Authenticator Backend ${tag}...`)
  const url = `https://github.com/${repository}/releases/download/${tag}/${archive}`
  const bytes = Buffer.from(await (await download(url)).arrayBuffer())
  if ('sha256:' + createHash('sha256').update(bytes).digest('hex') !== asset.digest) {
    throw new Error('Archive SHA-256 mismatch.')
  }

  const stage = mkdtempSync(join(dirname(target), '.open-authenticator-'))
  try {
    execFileSync('tar', ['-xzf', '-', '-C', stage], { input: bytes })
    if (installedVersion(stage) !== version) {
      throw new Error('The downloaded server does not match the release.')
    }
    if (upgrade) {
      await prepareUpgrade(target, stage)
      const backup = `${target}.backup-v${current}-${Date.now()}`
      renameSync(target, backup)
      try {
        renameSync(stage, target)
      }
      catch (error) {
        renameSync(backup, target)
        throw error
      }
      console.log(`Previous installation saved in ${backup}`)
    }
    else {
      execFileSync(process.execPath, ['install.mjs', origin.origin], { cwd: stage })
      renameSync(stage, target)
      console.log(`Configure a sign-in method in ${join(target, '.env')}.`)
    }
  }
  finally {
    rmSync(stage, { recursive: true, force: true })
  }
  console.log(`Installed ${tag}. Start the server from ${target} with the following command.`)
  console.log('node --env-file=.env server/index.mjs')
}

if (import.meta.main) {
  try {
    await setup(process.argv.slice(2))
  }
  catch (error) {
    console.error(error.message)
    process.exitCode = 1
  }
}
