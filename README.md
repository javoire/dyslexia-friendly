# DyslexiaFriendly

> This repository is a read-only mirror. Development happens in a private monorepo, and every change made there is synced here. Issues and pull requests are welcome; see [CONTRIBUTING.md](CONTRIBUTING.md) for how a pull request lands.

#### [Install from Chrome Web Store](https://chrome.google.com/webstore/detail/dyslexia-friendly/miepjgfkkommhllbbjaedffcpkncboeo)

## Description

DyslexiaFriendly is a Google Chrome extension that increases readabilty of web pages by allowing you to switch to a dyslexia friendlier font and providing some extra tools to facilitate the reading.

## Features

Choose a reading font, including Open Dyslexic, Open Dyslexic Alt-A with a rounded lowercase a, and Comic Sans. The popup lets you turn alternating paragraph shading and the reading ruler on or off independently. Hovering over a paragraph still highlights it when alternating shading is off.

To focus on one word at a time, turn on **Highlight the word under the cursor** in the popup. The option is off by default and leaves the page text unchanged.

The features listed here are also implemented: http://antijingoist.github.io/web-accessibility/

## Support

Dyslexia Friendly is free, with no ads and no tracking. If it helps you, you can [leave a tip on Ko-fi](https://ko-fi.com/dyslexiafriendly).

## Verifying a release

Every Chrome Web Store release since 2.10.0 has a `v<version>` tag here and a [GitHub release](https://github.com/javoire/dyslexia-friendly/releases) with the exact package uploaded to the store and its SHA-256. The tag holds everything needed to rebuild that package byte for byte: the source, a lockfile, and the Node and pnpm versions. The build is not minified, so you can also just read it.

When a tag is pushed, this repository's own workflow (`.github/workflows/release.yml` in the tag) rebuilds the package. It compares the result with the checksum of the store upload, written in the tag message, and only publishes the GitHub release if they match. That run's log is public under [Actions](https://github.com/javoire/dyslexia-friendly/actions).

To check it yourself:

```shell
$ git clone https://github.com/javoire/dyslexia-friendly && cd dyslexia-friendly
$ git checkout v2.10.0                       # the version you have installed
$ fnm use "$(cat .node-version)"             # or nvm, or any way to get that Node
$ corepack enable                            # pnpm at the version in package.json
$ unset LOG_LEVEL NODE_ENV                   # both change the build
$ pnpm install --frozen-lockfile && pnpm build && pnpm package
$ shasum -a 256 build/dyslexia-friendly.zip  # compare with the release's SHA256SUMS
```

To compare with what Chrome actually installed, unzip the package and diff it against the extension folder in your Chrome profile (`chrome://version` shows the profile path; the extension lives in `Extensions/miepjgfkkommhllbbjaedffcpkncboeo/<version>`). Expect only the store's own additions: a `_metadata` folder with its signature and an `update_url` entry in `manifest.json`.

## Develop

### Website

```shell
$ pnpm website
```

### Extension Popup

Run the popup of the extension only. However, any messages to background or content scripts will not be sent (as those scripts don't exist in this mode). This devserver is useful for quicker tweaking and styling the popup.

```
$ pnpm extension
```

### Full extension

Do once:

1. Run `pnpm build`
1. Navigate to `chrome://extensions` in Chrome
1. Enable "Developer mode",
1. Click "Load unpacked extension" and select the `build/` folder

Do on changes to source files:

1. Run `pnpm build`
1. Navigate to `chrome://extensions` in Chrome
1. Click the reload button on the extension card (circular arrow icon)

### Testing

```bash
pnpm test # runs all tests
pnpm test:integration # runs integration tests
pnpm test:unit # runs unit tests
pnpm verify # verify all
```

### Publish and deploy

See "Bazel and CI" in [AGENTS.md](AGENTS.md): the website deploys on every `main` push that changes it, and the extension is released to the Chrome Web Store weekly by semantic-release. Each release is tagged here; see "Verifying a release".

### Design

CSS and UI elements are from https://tailwind-elements.com/

### Tips

To inspect the local storage object, go to `chrome://extensions` and click on the "background page" link for this extension and paste this in the console:

```ts
chrome.storage.sync.get(console.log);
```

## Roadmap

Further customization of fonts and colors

## Attributions

This extension is based on resources and ideas from:

- http://antijingoist.github.io/web-accessibility/
- http://opendyslexic.org/
