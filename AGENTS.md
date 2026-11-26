# OpenCLI Glass Composer — Codex handoff

## What this project is
A standalone static browser app for assembling 28 normalized OpenCLI demo capabilities into tiny fused widgets. No framework, package dependencies, database, server execution adapter, or real model inference is required by the current app. The local Node server is for development; Nginx serves the same dist directory in the provided cloud configuration.

## Start here
Read README.md, docs/atomic-v5-layout.md and docs/atomic-v5-protocol.md before changing the relevant subsystem.

- npm run dev — localhost:8080 by default; HOST and PORT may override.
- npm test — current V5 layout/protocol tests and preview-server boundary checks.
- npm run build:standalone — rebuild the optional single-file HTML.
- docker compose up -d — serve dist with the provided Nginx container.
- docker compose ps — check deployment state.

No npm install is needed unless you intentionally add a dependency. Preserve the buildless implementation unless the requested task needs a change.

## Edit the split source
- dist/index.html: workbench structure.
- dist/atomic-base.css: atomic content dimensions.
- dist/atomic-material.css: light/dark material and responsive workbench chrome.
- dist/atomic-app.js: catalog, fixtures, typed bindings, tile renderers and editor interactions.
- dist/atomic-host.js: theme, geometry cache, compact-plan display and replay UI.
- dist/atomic-layout.js: pure geometry/packing API.
- dist/atomic-protocol.js: fixed manifest and short-plan codec.
- dist/OpenCLI-Atomic-Composer.html is generated. Edit the modules, then regenerate it.

## Constraints to preserve
- One cell is 50×50 px. A card is at most 300×200 px (6×4 cells).
- Size names are rows×columns: 1x2 is 100px wide and 50px high; 2x1 is vertical.
- No overlap, silent component loss, automatic rotation, or automatic shrinking of tile geometry.
- Shrink the card envelope in whole cells; paginate overflow.
- Geometry caches must not freeze selected records, arguments or runtime states. Merge current data by id when rendering.
- The compact model plan has no pixel coordinates, UI code, theme or response data.
- Protocol v:1 is tied to manifest atomic28-1. Alias, argument/default, type or default-size changes require a versioned contract change and corresponding tests/docs.
- Invalid compact plans must fail before replacing the existing composition.
- Current data is simulated; keep that boundary accurate in UI and docs.
- Exported full plans and compact model declarations have different purposes. Preserve both.

## Validation
For layout/protocol changes, run npm test. For visual changes, inspect affected component sizes and both themes; do not claim browser QA without performing it. Rebuild standalone HTML when delivering updated source. Keep changes scoped and preserve unrelated user edits.

## Deployment
The root is the editable project; only dist is served to visitors. Docker mounts dist read-only, so module edits are visible after refreshing the browser; no image rebuild is required. Configure the actual domain, HTTPS and port for the user's target environment when those details are provided. Do not assume an unrelated host or reuse a different project's repository.

