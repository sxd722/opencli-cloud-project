# Self-host handoff checks

- Source: Atomic V5, commit 0d9c3851804241491a56d46893f20d0dab18a86a.
- Runtime files copied without changes from the published version.
- No Sites project identity, repository metadata, credentials or helper scripts included.
- npm test: 19 passed (18 current layout/protocol groups plus the portable HTTP server group).
- npm run build:standalone: passed, 152017 bytes.
- Node runtime used for verification: v24.22.3.
- HTTP check covered entry HTML, JS MIME, HEAD, health check, missing file, path boundary and method restriction.
- Docker/Nginx configuration included; Docker is not available in this preparation environment, so container startup must be verified on the target host.
- No target cloud host has been contacted; SSH destination/access is still required.
