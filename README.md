<div align="center">
  <a href="https://openauthenticator.app">
    <img src="https://openauthenticator.app/images/logo.svg" alt="Logo" width="120" height="120">
  </a>

  <h3>Open Authenticator Backend</h3>

  <p>
    The backend of Open Authenticator.
    <br />
    <a href="#installation"><strong>Installation »</strong></a>
    <br />
    <br />
    <a href="https://openauthenticator.app">Website</a>
    ·
    <a href="https://github.com/openauthenticator-app/openauthenticator">App</a>
    ·
    <a href="https://github.com/openauthenticator-app/backend">Backend</a>
    ·
    <a href="https://openauthenticator.app/#contribute">Contribute</a>
  </p>

  <p>
    <img src="https://img.shields.io/github/license/openauthenticator-app/backend" alt="License">
    <img src="https://img.shields.io/github/languages/top/openauthenticator-app/backend" alt="Top language">
    <img src="https://img.shields.io/github/stars/openauthenticator-app/backend" alt="GitHub stars">
  </p>
</div>

## About the app and this repository

[Open Authenticator](https://github.com/openauthenticator-app/openauthenticator) is a free, open-source and cross-platform TOTP manager. This repository contains the source code of its backend, allowing you to have access to your TOTPs on all your devices.

> [!TIP]
> If you like this project, consider starring it on GitHub !

## Self-hosting instructions

### Installation

For a single Node.js server, the **[latest stable release](https://github.com/openauthenticator-app/backend/releases/latest)**
uses SQLite for accounts and sessions, local files for encrypted TOTPs and memory for rate limiting.

Use Node.js 22.22.2 or later on the 22.x line, or Node.js 24.15+ on the 24.x line, with `curl` and `tar`.
As the account that will run the backend, replace `https://auth.example.com` with your public HTTPS
origin, without a path, and run this command.

```sh
curl -fsSL https://github.com/openauthenticator-app/backend/releases/latest/download/setup.mjs | node --input-type=module - https://auth.example.com
```

The [setup script](https://github.com/openauthenticator-app/backend/releases/latest/download/setup.mjs)
downloads the Node.js archive, checks its SHA-256 against GitHub's release metadata and installs it
in a new `open-authenticator-backend` directory. Append a directory path after the URL to choose
a different location. Setup refuses to overwrite an existing directory.

To install a specific version manually, download `open-authenticator-backend.tar.gz` from its
[release page](https://github.com/openauthenticator-app/backend/releases), verify the published
SHA-256, extract it into an empty directory and run `node install.mjs https://auth.example.com` there.

Both methods create a private `.env` file with a random admin token and independent JWT secrets,
and initialize the database at `.data/db.sqlite`.

#### Configure sign-in

Open the installation directory (`cd open-authenticator-backend` by default).
Edit `.env` and uncomment the variables for at least one sign-in method.

- **Email** uses `EMAIL_HOST`, `EMAIL_USERNAME` and `EMAIL_PASSWORD` for SMTP over TLS on port 465.
- **OAuth** supports GitHub, Google, Microsoft and Apple. Register your application with the providers
  you want to use. For each one, set the callback to `https://auth.example.com/auth/provider/<provider>/callback`,
  replacing `<provider>` with `github`, `google`, `microsoft` or `apple`. Fill in the corresponding variables in `.env`.

#### Start and verify the server

Start the backend from the installation directory.

```sh
node --env-file=.env server/index.mjs
```

The installer configures the server to listen on `127.0.0.1:3000`. In another terminal, check that it responds.

```sh
curl -i -H 'App-Version: 2.0.0' -H 'App-Client-Id: setup' http://127.0.0.1:3000/ping
```

Expect HTTP 200 and a `Backend-Version` header matching the release. Point your HTTPS reverse proxy
at `http://127.0.0.1:3000`, then [set the public URL in the app](#using-it-in-the-app).

### Upgrading

Read the [release notes](https://github.com/openauthenticator-app/backend/releases) for migration steps.
**Stop the server** so that no data changes during the copy. From the parent of the installation
directory, run the following command to upgrade a Node.js archive installation to the latest stable version.

```sh
curl -fsSL https://github.com/openauthenticator-app/backend/releases/latest/download/setup.mjs | node --input-type=module - --upgrade
```

For a custom directory, append its path after `--upgrade`. The script recognizes installations
from v1.0.0 onward and skips an already up-to-date installation. It needs space for a second copy
of the installation and requires a local `.env` file and `.data` directory.

Setup copies your configuration and data into a new directory and applies the SQLite schema there.
Once that succeeds, it moves the old installation to a sibling backup directory and puts the new
version in its place. [Restart the server and check `/ping`](#start-and-verify-the-server) before
allowing clients to reconnect. Keep the backup private because it contains your secrets and data.

To roll back before accepting new writes, stop the server, move the new installation aside, rename
the backup to the original directory name and restart. For source builds or external storage,
follow the migration notes for your deployment instead.

### Building from source

For custom storage, a different mail transport or a serverless deployment, download the source archive
from the [release you want to run](https://github.com/openauthenticator-app/backend/releases).
Use [pnpm](https://pnpm.io/) at the version specified in `package.json` and run the following command
from the extracted directory.

```sh
pnpm install --frozen-lockfile
```

For the default Node.js configuration, run `node install.mjs https://auth.example.com` and
[configure sign-in](#configure-sign-in). For a custom deployment, configure your environment and
`backend.config.ts` as described below. The installer targets only the default local SQLite database.

```sh
pnpm build
pnpm start
```

`pnpm start` runs the Node.js build. For serverless platforms, deploy the corresponding
[Nitro](https://nitro.build/) build using your platform's tooling. Initialize an external database
with [the admin endpoint](#populate-reset-and-prune-data) after deployment.

### Configuration

For example, a Cloudflare deployment can use the following `backend.config.ts` file.

```ts
// noinspection ES6PreferShortImport
import { defineBackendConfig } from './utils/config'

export default defineBackendConfig({
  enableRegistrations: false, // You can disable new user registrations if needed.
  totps: {
    storage: {
      driver: 'cloudflare-r2-binding',
      binding: 'BUCKET',
    },
  },
  authentication: {
    database: {
      connector: 'cloudflare-d1',
      options: {
        bindingName: 'DATABASE',
      },
    },
    providers: {
      email: {
        library: 'workermailer',
        host: 'smtp.example.com',
        port: 587,
        username: 'noreply@example.com',
        password: process.env.EMAIL_PASSWORD
      },
    },
  },
  rateLimiter: {
    storage: {
      driver: 'cloudflare-kv-binding',
      binding: 'STORAGE',
    },
  },
})
```

Configure the bindings in [`wrangler.json`](https://developers.cloudflare.com/pages/functions/bindings/) and supply these environment variables through your host. Replace each placeholder with a distinct value.

```env
NODE_ENV='production' # You should be in production.
URL='https://example.com' # Your backend URL.
ADMIN_HEADER='Bearer SECURE_RANDOM_STRING' # Required to access /admin/* routes.
JWT_ACCESS_SECRET='ANOTHER_SECURE_RANDOM_STRING' # Signs access tokens.
JWT_REFRESH_SECRET='ANOTHER_ANOTHER_SECURE_RANDOM_STRING' # Signs refresh tokens.
JWT_REFRESH_PEPPER='ANOTHER_ANOTHER_ANOTHER_SECURE_RANDOM_STRING' # Used when hashing stored refresh tokens.
EMAIL_PASSWORD='YOUR_PASSWORD' # Used in the example above to authenticate your email address.
```

The following table lists all available configuration options, along with their default values.
Use `backend.config.ts` to override them.

| Option                                    | Default                                        | Description                                                                                                                                                                                       |
|-------------------------------------------|------------------------------------------------|---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| `url`                                     | `process.env.URL`                              | Public backend URL, used to build OAuth callbacks and magic links.                                                                                                                                |
| `appVersionRange`                         | `>=2.0.0 <3.0.0`                               | Supported application version range checked against the `App-Version` header.                                                                                                                     |
| `enableRegistrations`                     | `true`                                         | Allows creating new users when a valid login does not match an existing account.                                                                                                                  |
| `adminHeader`                             | `process.env.ADMIN_HEADER`                     | Expected `Authorization` header for `/admin/*` routes.                                                                                                                                            |
| `redirectionPageBuilder`                  | Default HTML redirect page builder             | Builds the HTML page returned during app redirection flows. Receives the target URL and optional locale.                                                                                          |
| `totps.storage`                           | `{ driver: 'fs', base: './.data/totps' }`                         | Unstorage-compatible storage configuration for encrypted TOTP data.                                                                                                                               |
| `totps.limit.default`                     | `6`                                            | Maximum number of TOTPs for regular users.                                                                                                                                                        |
| `totps.limit.contributor`                 | `100`                                          | Maximum number of TOTPs for contributor users.                                                                                                                                                    |
| `authentication.strategy`                 | `hybrid`                                       | Session strategy. `stateless` uses JWTs only, `hybrid` stores refresh sessions but validates access tokens without a DB lookup, and `stateful` checks the session database for access tokens too. |
| `authentication.database`                 | SQLite `db`                                    | DB0-compatible database used for users, stateful/hybrid refresh sessions, and email verification records.                                                                                         |
| `authentication.tokensTtl.access`         | `15m`                                          | Access token lifetime.                                                                                                                                                                            |
| `authentication.tokensTtl.refresh`        | `60d`                                          | Refresh token lifetime.                                                                                                                                                                           |
| `authentication.cookiesOptions`           | `HttpOnly`, `Secure`, `SameSite=Lax`, path `/` | Cookie options used during OAuth redirect flows.                                                                                                                                                  |
| `authentication.jwtSecrets.access`        | `process.env.JWT_ACCESS_SECRET`                | Secret used to sign access tokens.                                                                                                                                                                |
| `authentication.jwtSecrets.refresh`       | `process.env.JWT_REFRESH_SECRET`               | Secret used to sign refresh tokens.                                                                                                                                                               |
| `authentication.jwtSecrets.refreshPepper` | `process.env.JWT_REFRESH_PEPPER`               | Pepper used to hash refresh tokens before storing them when stateful auth is enabled.                                                                                                             |
| `authentication.providers.google`         | Environment variables                          | Google OAuth client configuration.                                                                                                                                                                |
| `authentication.providers.apple`          | Environment variables                          | Apple OAuth client configuration.                                                                                                                                                                 |
| `authentication.providers.github`         | Environment variables                          | GitHub OAuth client configuration.                                                                                                                                                                |
| `authentication.providers.microsoft`      | Environment variables                          | Microsoft OAuth client configuration.                                                                                                                                                             |
| `authentication.providers.email`          | `nodemailer` with environment defaults         | Email provider used for magic-link/code login. Supports the mailer libraries exposed by the backend email module.                                                                                 |
| `sentryDsn`                               | `process.env.SENTRY_DSN`                       | Optional Sentry DSN.                                                                                                                                                                              |
| `revenueCat.contributorPlanEntitlementId` | `contributor_plan`                             | RevenueCat entitlement ID used to identify contributor users.                                                                                                                                     |
| `revenueCat.authorizationHeader`          | `process.env.REVENUECAT_AUTHORIZATION_HEADER`  | Expected `Authorization` header for RevenueCat webhooks.                                                                                                                                          |
| `rateLimiter.enable`                      | `true`                                         | Enables route rate limiting.                                                                                                                                                                      |
| `rateLimiter.storage`                     | `{ driver: 'memory' }`                         | Unstorage-compatible storage configuration for rate-limit counters.                                                                                                                               |
| `rateLimiter.trustedIpHeader`             | `undefined`                                    | Header containing the client IP when the backend is behind a reverse proxy (eg. `X-Forwarded-For`). The last value is used. If not set, the runtime-provided IP is used.                          |

See the [default configuration](https://github.com/openauthenticator-app/backend/blob/main/app/config.ts#L75) for the full list of environment variables. You can use any compatible [DB0 connector](https://db0.unjs.io/connectors) and [unstorage driver](https://unstorage.unjs.io/drivers).

> [!NOTE]
> Rebuild after editing `backend.config.ts`. Restart the Node.js server after changing `.env`.

For Node deployments using the default storage, persist the `.data` directory across restarts. If you run multiple server instances, configure them to share the same SQL database and TOTP storage. Back up both stores together.

### Populate, reset and prune data

To create the missing tables and indexes without touching existing data, send a `POST` request to `/admin/init` with your previously defined `ADMIN_HEADER` set as the `Authorization` header. To drop and recreate all tables, use `/admin/reset` instead. To prune unnecessary data, send a `POST` request to `/admin/prune`. You can also prune only one category with `/admin/prune/accounts`, `/admin/prune/sessions`, `/admin/prune/email-verifications`, `/admin/prune/totps`, or `/admin/prune/revenuecat`.

## Behind the scenes

### Request requirements

Most application routes require two headers :

- `App-Version`, which must satisfy `appVersionRange`.
- `App-Client-Id`, a stable identifier for the current app installation/client.

These headers are required for `/auth/*`, `/totps/*`, `/user/*`, and `/ping`, except OAuth and email callback/redirect endpoints. Admin routes additionally require the configured `adminHeader` as the `Authorization` header.

### Routes

| Route                               | Method   | Purpose                                                                                                                                                                      | Authentication                                                   |
|-------------------------------------|----------|------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|------------------------------------------------------------------|
| `/ping`                             | `GET`    | Health/version-compatible ping endpoint.                                                                                                                                     | App headers                                                      |
| `/auth/provider/:provider/redirect` | `GET`    | Starts an OAuth or email login/link flow. Supported providers are `google`, `apple`, `microsoft`, `github`, and `email` depending on what configured in `backend.config.ts`. | Public, provider-specific                                        |
| `/auth/provider/:provider/callback` | `GET`    | Handles OAuth provider redirects and returns an app deep link.                                                                                                               | Public, protected by OAuth `state`/PKCE cookies where applicable |
| `/auth/provider/:provider/callback` | `POST`   | Handles Apple and email callbacks that post data. Sends a redirection for Apple.                                                                                             | Provider-specific                                                |
| `/auth/provider/:provider/login`    | `POST`   | Exchanges a provider authorization code for backend `accessToken` and `refreshToken`.                                                                                        | App headers                                                      |
| `/auth/provider/:provider/link`     | `POST`   | Links a provider identity to the current user.                                                                                                                               | Bearer access token                                              |
| `/auth/provider/:provider/unlink`   | `POST`   | Unlinks a provider identity from the current user.                                                                                                                           | Bearer access token                                              |
| `/auth/provider/:provider/cancel`   | `POST`   | Cancels a pending email login request.                                                                                                                                       | Email provider only                                              |
| `/auth/refresh`                     | `POST`   | Exchanges a refresh token for a new token pair.                                                                                                                              | Refresh token + app headers                                      |
| `/auth/logout`                      | `POST`   | Revokes the refresh token in stateful mode. In stateless mode, validates the token but cannot revoke it server-side.                                                         | Refresh token + app headers                                      |
| `/user`                             | `GET`    | Returns the current user profile.                                                                                                                                            | Bearer access token                                              |
| `/user`                             | `DELETE` | Deletes the current user, sessions, and TOTP data.                                                                                                                           | Bearer access token                                              |
| `/totps`                            | `GET`    | Returns all encrypted TOTPs for the current user.                                                                                                                            | Bearer access token                                              |
| `/totps`                            | `POST`   | Replaces/sets encrypted TOTPs in bulk.                                                                                                                                       | Bearer access token                                              |
| `/totps`                            | `DELETE` | Clears all encrypted TOTPs for the current user.                                                                                                                             | Bearer access token                                              |
| `/totps/:uuid`                      | `POST`   | Sets one encrypted TOTP.                                                                                                                                                     | Bearer access token                                              |
| `/totps/:uuid`                      | `DELETE` | Deletes one encrypted TOTP and stores a tombstone for sync.                                                                                                                  | Bearer access token                                              |
| `/totps/sync/pull`                  | `POST`   | Returns inserts, updates, and deletes newer than the client-known timestamps.                                                                                                | Bearer access token                                              |
| `/totps/sync/push`                  | `POST`   | Applies compacted client sync operations with timestamp conflict checks.                                                                                                     | Bearer access token                                              |
| `/admin/init`                       | `POST`   | Creates the missing database tables and indexes.                                                                                                                             | `adminHeader`                                                    |
| `/admin/reset`                      | `POST`   | Drops and recreates database tables and indexes.                                                                                                                             | `adminHeader`                                                    |
| `/admin/migrate/vaults`             | `POST`   | Converts the legacy TOTPs storage keys to vault revisions, by batches (`after`, `limit`). Call it again with the returned `next` until it is `null`.                         | `adminHeader`                                                    |
| `/admin/prune`                      | `POST`   | Prunes inactive accounts, expired sessions, expired email verifications, deleted TOTP tombstones, and processed RevenueCat webhook events.                                     | `adminHeader`                                                    |
| `/admin/prune/accounts`             | `POST`   | Prunes inactive non-contributor accounts. Accepts an optional `days` value in the JSON body.                                                                                 | `adminHeader`                                                    |
| `/admin/prune/sessions`             | `POST`   | Prunes expired sessions.                                                                                                                                                     | `adminHeader`                                                    |
| `/admin/prune/email-verifications`  | `POST`   | Prunes expired email verification records.                                                                                                                                   | `adminHeader`                                                    |
| `/admin/prune/totps`                | `POST`   | Prunes deleted TOTP tombstones. Accepts an optional `days` value in the JSON body.                                                                                           | `adminHeader`                                                    |
| `/admin/prune/revenuecat`           | `POST`   | Prunes processed RevenueCat webhook events. Accepts an optional `days` value in the JSON body.                                                                               | `adminHeader`                                                    |
| `/webhooks/revenuecat`              | `POST`   | Handles RevenueCat subscription events.                                                                                                                                      | RevenueCat `Authorization` header                                |

### Authentication flow

Authentication is provider-based. OAuth providers use `state` cookies, and providers that support PKCE store a temporary code verifier cookie during the redirect flow. The provider callback returns an app deep link containing a provider authorization code. The app then calls `/auth/provider/:provider/login`, and the backend validates that authorization code before issuing backend tokens.

The email provider sends a verification code and magic link. A valid email callback creates a short-lived backend authorization code, which is then exchanged through the same `/auth/provider/email/login` endpoint.

Provider linking uses the same provider validation path as login, but requires an existing bearer access token. A user cannot unlink the last remaining provider from their account.

### Sessions and tokens

The backend issues two JWTs :

- An access token, sent as `Authorization: Bearer <token>` for protected routes.
- A refresh token, sent in the JSON body to `/auth/refresh` and `/auth/logout`.

Both tokens include the user id as `sub`, a session id as `sid`, the token kind as `typ`, and the app client id as `aci`. The `typ` claim must match the expected token kind (`access` or `refresh`), and the `aci` claim must match the `App-Client-Id` header.

With `authentication.strategy = 'stateless'`, the backend does not write login or refresh sessions to the `sessions` table. Access and refresh tokens are accepted based on JWT signature, expiration, token kind, and app-client binding. This mode avoids session database I/O, but logout cannot revoke already issued tokens server-side; invalidation relies on token expiration or JWT secret rotation.

With `authentication.strategy = 'hybrid'`, access tokens are validated from the JWT only, while refresh tokens remain backed by the `sessions` table. The backend stores only a peppered hash of the refresh token, together with the user id, app client id, and expiration timestamp. Refreshing deletes the previous session row and creates a new one. Logout deletes the matching session row. Already issued access tokens remain valid until they expire.

With `authentication.strategy = 'stateful'`, refresh tokens use the same stateful storage as `hybrid`, and access tokens are also checked against the `sessions` table on protected requests. Logout and refresh invalidation therefore take effect immediately for access tokens too, at the cost of one database lookup per authenticated request.

### Rate limits

Rate limiting is controlled by `rateLimiter.enable` and uses the configured `rateLimiter.storage` through Unstorage. Keys are scoped by client IP and route path by default. If the backend runs behind a reverse proxy, set `rateLimiter.trustedIpHeader` so that the real client IP is used ; it is never read from client-controlled headers otherwise. Responses include `X-RateLimit-Limit`, `X-RateLimit-Remaining`, and `X-RateLimit-Reset`; limited responses include `Retry-After` and return `429`.

The default middleware uses a sliding-window algorithm. Most route-specific limits use the default one-minute window. Notable custom limits include :

- `/auth/provider/:provider/redirect`: 3 requests per 15 minutes for email, keyed by IP, path, and normalized email; 20 requests per 15 minutes for other providers.
- `/auth/provider/:provider/login`: 3 requests for email, 10 for other providers.
- `/auth/refresh`: 5 requests.
- `/totps` bulk operations: 5 requests.
- `/user` delete: 1 request.

### RevenueCat webhook

`/webhooks/revenuecat` verifies the incoming `Authorization` header against `revenueCat.authorizationHeader` using a timing-safe comparison. If subscriber attributes include a `backend` value, it must match the configured backend hostname.

Handled RevenueCat events update the local `contributorPlan` flag :

- `INITIAL_PURCHASE`, `RENEWAL`, and `TEMPORARY_ENTITLEMENT_GRANT` grant contributor access when the event contains `revenueCat.contributorPlanEntitlementId`.
- `EXPIRATION` removes contributor access for that entitlement.
- `TRANSFER` removes contributor access from every previous RevenueCat user and grants it to every new one when those users exist locally.
- Unknown event types are accepted but only logged.

Processed RevenueCat events are tracked in the `revenueCatWebhookEvents` table, one row per event and per affected user. This makes retries idempotent and prevents an older webhook from overriding a newer subscription state.

### Using it in the app

To use your own backend in the app, you'll have to go to the settings, and then choose _Change backend URL_. Put your own backend URL here, et voilà !

## Contributing

Contributions are more than welcome. For setup details, contribution rules and PR expectations, read the
[guidelines](https://github.com/openauthenticator-app/backend/blob/main/CONTRIBUTING.md).

You can also help by :

- reporting bugs or suggesting features in the
  [issue tracker](https://github.com/openauthenticator-app/backend/issues) ;
- submitting fixes for documentation, UI text or code.

## Support the project

If you want to support Open Authenticator financially, you can use :

- [Ko-fi](https://ko-fi.com/Skyost)
- [PayPal](https://paypal.me/Skyost)
- [GitHub Sponsors](https://github.com/sponsors/Skyost)

## License

Open Authenticator Backend is licensed under the
[GNU General Public License v3.0](https://github.com/openauthenticator-app/backend/blob/main/LICENSE).
