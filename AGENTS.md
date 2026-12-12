# Dyslexia Friendly in the Randomcreations monorepo

The Chrome extension and the dyslexiafriendly.dev website. Run the commands below from `apps/dyslexia-friendly/`; the root `AGENTS.md` (local merges, merge train, push cadence) applies too. Linear: project `dyslexia-friendly`, team `Randomcreations`.

The public [javoire/dyslexia-friendly](https://github.com/javoire/dyslexia-friendly) repo is a read-only mirror of this directory: `.github/workflows/dyslexia-friendly-mirror.yml` replays every `main` commit that touches it onto that repo's `main`, so anything committed here is published there. Never put secrets, private notes or other apps' details in this directory or in the messages of commits that touch it. Before each push the sync (and a release, before it uploads to the store) runs `.github/scripts/mirror_leak_check.py` over the new commits' authors, messages, paths and added lines, and refuses to publish credentials, service-account addresses, unknown email addresses or mentions of the other apps. A message that names the other apps (common for repo-wide tooling commits that also touch this directory) is published with a neutral message instead, so it doesn't stop the sync. Fix any other hit by landing a commit that removes it, then adding a line `<base>..<fix>` to `.github/dyslexia-friendly-mirror-folds`: `<base>` is the last monorepo commit already on the public `main` and `<fix>` is your fix. The replay squashes the commits after `<base>` up to `<fix>` into one commit, so the leaked lines and messages never go out. Changes land here, never in the mirror; a push to the mirror would block the next sync.

Pull requests on the mirror (see `CONTRIBUTING.md`) are brought in with `tools/dyslexia-friendly-pr.py import <number>`. It applies the pull request to this directory as one commit, authored by the contributor and ending in `Imported from <pull request URL>.`. Land that commit as usual. Once the mirror has published it, run `tools/dyslexia-friendly-pr.py close <number>` to thank the contributor, link the published commit and close the pull request. The subject must be a conventional commit, because it decides the next store release, so pass `--subject` when the title isn't one. Leave out files this directory no longer has (`yarn.lock`) with `--exclude`. It refuses a pull request that touches `.github/`, because that would run as a workflow on the public repo. Review the change before landing it, as you would any outside code.

## Development Commands

### Build and Development

- `pnpm build` - Production build for both extension and website
- `pnpm build-dev` - Development build
- `pnpm website` - Start development server for website (port 3000)
- `pnpm extension` - Start development server for extension popup only (port 3001)

### Testing

- `pnpm test` - Run all tests (unit + integration)
- `pnpm test:unit` - Run unit tests only (Jest with jsdom)
- `pnpm test:integration` - Run integration tests with Puppeteer in headless mode

### Code Quality

- `pnpm lint` - ESLint with TypeScript support
- `pnpm format` - Prettier formatting
- `pnpm type-check` - TypeScript type checking without emitting files

### Extension Development

- `pnpm package` - Create extension ZIP file for Chrome Web Store
- Load unpacked extension: build the extension, then in Chrome go to `chrome://extensions`, enable Developer mode, and load the `build/extension` folder

## Project Architecture

### Dual-Target Webpack Build

This project builds two separate outputs from a shared codebase:

1. **Chrome Extension** (`src/extension/`) - manifest v3 extension with popup, options, content script, and service worker
2. **Marketing Website** (`src/website/`) - static site deployed to Firebase

Both share resources from `src/shared/` including fonts and CSS.

### Extension Architecture

- **popup.ts** - Extension popup UI with live preview using jQuery and Tailwind
- **contentscript.ts** - Injected into web pages, applies font changes and reading ruler
- **serviceWorker.ts** - Background script managing storage sync and tab communication
- **options.ts** - Extension options page
- **store.ts** - Chrome storage sync wrapper with subscriber pattern

### Key Extension Features

- Font replacement (including OpenDyslexic and OpenDyslexic Alt-A) applied via CSS classes
- Optional alternating paragraph shading, with independent hover highlighting
- Reading ruler that follows mouse cursor
- Configuration synced across devices via `chrome.storage.sync`
- Live preview in popup with immediate feedback to active tab

### Communication Flow

1. Popup UI changes → serviceWorker.ts → chrome.storage.sync
2. Each content script reads the current configuration and listens to sync storage changes, including in inactive tabs and Web Panels
3. While dragging popup controls, the popup sends a live preview to the active tab via the service worker

### Technology Stack

- **TypeScript** with strict configuration
- **Webpack 5** with dual config for extension and website
- **Jest** for unit tests, **Puppeteer** for integration testing
- **jQuery** + **Tailwind CSS** for UI
- **ESLint** with TypeScript rules (no-console enforced)
- **Chrome Extension Manifest v3**

### File Structure Patterns

- Extension components in `src/extension/js/`
- Shared utilities in `src/extension/js/lib/`
- Tests colocated in `__tests__/` directories
- Integration tests in `test/integration/`
- CSS organized by component in respective directories

### Storage and Configuration

Configuration stored in `chrome.storage.sync` as single `config` object. Default configuration in `store.ts` includes font choice, ruler settings, and feature toggles. Store implements observer pattern for real-time UI updates.

### Testing Strategy

- Unit tests mock Chrome APIs and use jsdom environment
- Integration tests use Puppeteer to test actual extension behavior in Chrome
- Tests run in separate Jest projects with different configurations
- Tests have a 30-second timeout (set globally in `jest.config.js`; Jest ignores it per project)

### Visual Verification

**End-to-end proof (use this first):** `pnpm proof` builds and packs the release zip (the Chrome Web Store upload), unzips it, and loads it into a fresh Chrome profile the same way as "Load unpacked". It checks that Chrome lists the extension as installed and enabled (with a `chrome://extensions` screenshot), then opens a sample article and the extension's real toolbar popup (`page.triggerExtensionAction`). It changes every setting by clicking the popup's own controls: Open Dyslexic Alt-A, Comic Sans, font size, cream background, font color, alternating paragraph shading, the reading ruler following the mouse and turning off, and the Enabled switch off and on. Each change is checked on the rendered article. Finally it relaunches Chrome on the same profile and checks that the saved settings are applied again. It exits non-zero on any failed check or page error, and writes one PNG per step, `proof.mp4` (H.264, plays inline in chat and on GitHub) and `report.json` to `.claude/screenshots/e2e-proof-<timestamp>/`. Run `node test/e2e/proof.js` to reuse an existing `build/dyslexia-friendly.zip`, `PROOF_OUT=<dir>` to change the output folder, and `HEADLESS=false` to watch. Video encoding uses the `ffmpeg-static` binary, so no system ffmpeg is needed. Add a step in `test/e2e/proof.js` when you add a feature.

The one thing it cannot cover is installing the store-signed `.crx`, because Chrome only accepts those from the Web Store itself.

For one-off checks, features can be visually verified by loading the built extension into real headless Chrome with Puppeteer and screenshotting the result (not just asserting in jsdom). Reuse the launch pattern in `test/integration/extension-loader.ts` (loads `build/extension`, fixed extension ID `miepjgfkkommhllbbjaedffcpkncboeo`). Workflow per feature: `pnpm build` → launch Chrome with the extension → set config in `chrome.storage.sync` → open a page → screenshot.

Non-obvious gotchas when driving the extension this way:

- The content script only matches `http(s)://*` (per `manifest.json`), **not** `data:` URLs. Serve test pages from a local `http.createServer` on `127.0.0.1`, otherwise the content script never injects.
- Save test settings via `chrome.storage.sync` from an extension page (popup/options), then wait for the expected rendered state. The live preview message still targets the active tab.
- Reading computed style immediately after applying config is racy. To verify pure-CSS behaviour (e.g. font-size scaling), isolate the CSS rule on a plain page rather than fighting delivery timing.

### Build Process

Webpack handles TypeScript compilation, CSS processing with PostCSS/Tailwind, font copying, and HTML generation. Extension fonts are rewritten for chrome-extension:// protocol in content scripts.

### Bazel and CI

- `bazel test //apps/dyslexia-friendly/...` runs `lint_test`, `type_check_test` and `unit_test`; `bazel build //apps/dyslexia-friendly:extension :website` runs the two webpack configs. CI runs these on every push that touches the app.
- `//apps/dyslexia-friendly:chrome_test` (manual, local) runs the Puppeteer integration tests and then `pnpm proof` from the source tree. The merge train runs it through `tools/verify-main.py`; run it yourself with `bazel test` before landing a change to the extension.
- pnpm skips dependency install scripts, so Puppeteer's Chrome and the `ffmpeg-static` binary are fetched by `local_test.sh` (and `pnpm proof:setup`), not by `pnpm install`. Run `pnpm exec puppeteer browsers install chrome` once before running integration tests by hand.
- **Website:** `//apps/dyslexia-friendly:firebase_deploy` (tag `firebase-deploy`) ships `build/website` to the `dyslexia-friendly-da1a1` site in the Firebase project of the same name when the `deploy` workflow runs after a `main` push. The monorepo's CI deploy service account needs Firebase Hosting Admin on that project.
- **Store release:** `.github/workflows/dyslexia-friendly-release.yml` runs semantic-release every Monday (and on demand). It looks only at commits under this directory: a `feat`/`fix` since the last `dyslexia-friendly/v*` tag cuts a release. The package is built from a standalone release commit (`.github/scripts/dyslexia_friendly_release.py`: the mirrored tree plus the version in `manifest.json`, the root lockfile cut down to this app, and the exact Node and pnpm versions), uploaded to the Chrome Web Store, and that commit is tagged `v<version>` in the public repo with the package's SHA-256 in the tag message. The tag's own workflow (`.github/dyslexia-friendly-public/release.yml`) rebuilds the package there and publishes it as a GitHub release only if it matches, so anyone can check the store build against the source. Keep that working: `utils/package.js` writes a reproducible zip, and the extension build stays unminified. Commit with `chore`, `build`, `test`, `docs` or `ci` when a change must not trigger a store release. `utils/publish.sh` uses the Chrome Web Store API v2 (v1 ended on 15 October 2026). CI signs in as the `dyslexia-friendly-publisher` service account through the monorepo's workload identity pool, and that account is the publisher's service account in the Developer Dashboard (Account), so there is no store secret. The workflow skips itself until its `PUBLISHER_ID` is set and the `DYSLEXIA_FRIENDLY_MIRROR_DEPLOY_KEY` secret exists. While its `HOLD` is `"true"` a run publishes nothing: it only checks that CI can read the store listing and logs what it would release. Set it to `"false"` only when the owner says a release can go out.
