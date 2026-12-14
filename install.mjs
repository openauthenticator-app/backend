import { randomBytes } from 'node:crypto'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { schema } from './app/database/schema.ts'

// Keep the database and secrets next to the installation, regardless of the caller's directory.
process.chdir(import.meta.dirname)
const url = URL.parse(process.argv[2])
if (process.argv.length !== 3 || !url || url.protocol !== 'https:' || url.username || url.password
  || url.pathname !== '/' || url.search || url.hash) {
  console.error('Usage: node install.mjs https://auth.example.com')
  process.exit(1)
}
if (existsSync('.env') || existsSync('.data')) {
  console.error('Found an existing .env or .data directory. Follow the upgrade instructions in README.md.')
  process.exit(1)
}

function secret() {
  return randomBytes(32).toString('hex')
}

mkdirSync('.data', { mode: 0o700 })
const db = new DatabaseSync('.data/db.sqlite')
try {
  db.exec('BEGIN')
  for (const statement of schema) {
    db.exec(statement)
  }
  db.exec('COMMIT')
}
finally {
  db.close()
}

writeFileSync('.env', `NODE_ENV=production
NITRO_HOST=127.0.0.1
NITRO_PORT=3000
URL=${url.origin}
ADMIN_HEADER="Bearer ${secret()}"
JWT_ACCESS_SECRET=${secret()}
JWT_REFRESH_SECRET=${secret()}
JWT_REFRESH_PEPPER=${secret()}

# Configure at least one sign-in method. See README.md for OAuth callbacks.
# EMAIL_HOST=
# EMAIL_USERNAME=
# EMAIL_PASSWORD=

# GITHUB_CLIENT_ID=
# GITHUB_CLIENT_SECRET=

# GOOGLE_CLIENT_ID=
# GOOGLE_CLIENT_SECRET=

# MICROSOFT_CLIENT_ID=
# MICROSOFT_CLIENT_SECRET=
# MICROSOFT_TENANT_ID=

# APPLE_CLIENT_ID=
# APPLE_TEAM_ID=
# APPLE_KEY_ID=
# APPLE_PEM_CERTIFICATE=
`, { flag: 'wx', mode: 0o600 })

console.log('Created .env and initialized SQLite in .data. Back up both before upgrading.')
console.log('Configure a sign-in method in .env, then start the server from this directory:')
console.log(existsSync('server/index.mjs') ? 'node --env-file=.env server/index.mjs' : 'pnpm build && pnpm start')
