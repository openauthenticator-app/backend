import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'

const repository = 'https://github.com/openauthenticator-app/backend'
const archive = 'open-authenticator-backend.tar.gz'
export const archivePath = `.output/${archive}`

export function releaseNotes({ version, changelog, 'dry-run': dryRun }, bundle = archivePath) {
  const guide = `${repository}/blob/v${version}/README.md`
  const setup = `curl -fsSL ${repository}/releases/latest/download/setup.mjs | node --input-type=module -`
  // The release title already includes the version shown in the changelog heading.
  const changes = changelog.replace(/^#{1,2} .*?(?:\r?\n|$)/, '').trim()
  const sha256 = path => createHash('sha256').update(readFileSync(path)).digest('hex')
  const hashes = dryRun
    ? 'Checksums will be calculated after the build.'
    : `\`\`\`text
${sha256(bundle)}  ${archive}
${sha256('setup.mjs')}  setup.mjs
\`\`\``

  return `## What's new

${changes || 'Maintenance release.'}

## Install on Node.js

Use Node.js 22.22.2+ or 24.15+ with \`curl\` and \`tar\`. To install the latest stable release, replace the example URL with your public HTTPS origin.

\`\`\`sh
${setup} https://auth.example.com
\`\`\`

Configure a [sign-in method](${guide}#configure-sign-in) in \`open-authenticator-backend/.env\`. Then start the server.

\`\`\`sh
cd open-authenticator-backend
node --env-file=.env server/index.mjs
\`\`\`

To install **v${version}** specifically, extract [${archive}](${repository}/releases/download/v${version}/${archive}) into an empty directory and run \`node install.mjs https://auth.example.com\` there.

## Upgrading

Stop the server and run this command from the parent of \`open-authenticator-backend\` to upgrade to the latest stable release.

\`\`\`sh
${setup} --upgrade
\`\`\`

The updater copies \`.env\` and \`.data\` and keeps the previous installation as a backup. Restart the server and check [the health endpoint](${guide}#start-and-verify-the-server).

## Building from source

For Cloudflare or custom storage, follow the [source build instructions for v${version}](${guide}#building-from-source).

## SHA-256

${hashes}`
}
