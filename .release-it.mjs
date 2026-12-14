import { archivePath, releaseNotes } from './scripts/release-notes.mjs'

export default {
  git: {
    requireBranch: 'main',
    requireCommits: true,
    commitMessage: 'chore(version): Released version ${version}.',
    tagName: 'v${version}',
  },
  hooks: {
    'before:bump': 'pnpm test',
    'after:bump': 'pnpm run bundle',
  },
  npm: { publish: false },
  github: {
    release: true,
    releaseName: 'v${version}',
    assets: [archivePath, 'setup.mjs'],
    releaseNotes,
  },
  plugins: {
    '@release-it/conventional-changelog': {
      preset: { name: 'conventionalcommits' },
      infile: 'CHANGELOG.md',
    },
  },
}
