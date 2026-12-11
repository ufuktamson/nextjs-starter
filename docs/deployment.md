# Deployment

The app is self-hosted on Node.js. No hosted platform or account is required.

## Production server

`npm run build` runs `next build` with `output: 'standalone'` and copies `.next/static` and
`public/` into `.next/standalone`. `npm start` runs `node .next/standalone/server.js`. The
standalone folder is self-contained: copy it to the server and run it with Node.js 26.

| Variable                      | Notes                                                                                                                  |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `PORT`                        | Default `3000`                                                                                                         |
| `HOSTNAME`                    | Interface to listen on. Use `0.0.0.0` (the Docker image does), never a loopback address such as `127.0.0.1`: see below |
| `SITE_URL`                    | Public origin; required unless `site.identity.json` has a real `siteUrl`                                               |
| `LOG_LEVEL`                   | Default `info`                                                                                                         |
| `AUTH_API_URL`                | Required <!-- @module auth -->                                                                                         |
| `SESSION_SECRET`              | Required: 32+ random bytes, canonical unpadded base64url. Changing it signs everyone out <!-- @module auth -->         |
| `OTEL_EXPORTER_OTLP_ENDPOINT` | Optional <!-- @module telemetry -->                                                                                    |

The server validates its configuration when it starts and exits with status 1 and a fatal JSON
log line naming every problem, so a broken deployment never serves requests.

`NEXT_PUBLIC_APP_ENV` is compiled into the bundle by `next build`; set it at build time.

**Loopback `HOSTNAME`:** with `HOSTNAME=127.0.0.1`, the Next.js 16.5.1 standalone server builds
absolute URLs for proxy rewrites from it, and locale rewrites then redirect in a loop (`307`).
Leaving `HOSTNAME` unset or using `0.0.0.0` works. Put a reverse proxy or firewall in front of the
server to restrict access instead ([ADR-0007](adr/0007-standalone-output-and-docker-image.md)).

## Docker

```sh
docker build --tag my-site .
docker run --rm -p 127.0.0.1:3000:3000 --env-file .env.production my-site
# or
docker compose up --build
```

The multi-stage `Dockerfile` installs with `npm ci`, builds, and copies only the standalone output
into a `node:26.15.0-bookworm-slim` image pinned by digest (Renovate updates it). The container
runs as the `node` user, receives no secrets at build time, and has a `HEALTHCHECK` on
`/api/health`. `compose.yaml` runs the web app only, bound to `127.0.0.1`, with a read-only root
filesystem, all capabilities dropped and `no-new-privileges`.

<!-- @module auth:start -->

Run one web process with authentication enabled. Workers and replicas do not share the refresh
coordinator. See the [auth module](modules/auth.md#who-refreshes) for the grace-window limitation.
For Compose, provide auth variables through its `.env` file. `AUTH_API_URL` must be reachable
from inside the web container.
<!-- @module auth:end -->

## Behind a reverse proxy

- Terminate TLS at the proxy; the app sends HSTS, so serve it only over HTTPS in production.
- Set `SITE_URL` to the public HTTPS origin, including any non-default port. State-changing
  Route Handlers compare the full browser Origin to this value.
- Preserve the public host for Next.js Server Actions. When the proxy sets forwarded host or
  protocol headers, replace any values sent by clients.
- Forward `X-Request-Id` if the proxy creates one; the app keeps a well-formed incoming ID.
- `/api/health` is a liveness check that needs no dependency.

<!-- @module auth:start -->

### Forwarding the visitor address to the auth API

`AUTH_FORWARD_CLIENT_ADDRESS` defaults to `false`. Enable it only when the edge is the sole
ingress to Next.js. The edge must overwrite `X-Forwarded-For` with the verified client address
on every request. For example, for an Nginx edge that directly accepts client connections:

```nginx
location / {
    proxy_pass http://127.0.0.1:3000;
    proxy_set_header Host $http_host;
    proxy_set_header X-Forwarded-Host $http_host;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_set_header X-Forwarded-Port $server_port;
    proxy_set_header X-Forwarded-For $remote_addr;
}
```

With a same-host edge, keep the Compose port published only on `127.0.0.1` and restrict access to
the host itself. Expose only the edge's TLS port to clients. With a separate edge, keep the Next.js
port private and allow inbound traffic only from the edge's exact source addresses, using network
policy or a firewall. Close any alternate public path to Next.js.

On NestJS, set `TRUST_PROXY` to the exact source address of the Next.js connection as seen by the
API (for example `172.20.0.4` if that is the verified peer). Obtain it from your deployment's
network configuration, accounting for any address translation. Avoid hop counts and broad subnets
for this setup. If you cannot enforce both trust boundaries, leave forwarding disabled. See the
[Express proxy guide](https://expressjs.com/en/guide/behind-proxies/).

<!-- @module auth:end -->

## Security releases

Next.js security releases are merged by hand after the full validation (`npm run validate`,
`npm run build`, `npm run test:e2e`, the Docker build). Renovate never merges `next` automatically.
