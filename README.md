# DyslexiaFriendly

> This repository is a read-only mirror. Development happens in a private monorepo, and every change made there is synced here. Issues are welcome.

#### [Install from Chrome Web Store](https://chrome.google.com/webstore/detail/dyslexia-friendly/miepjgfkkommhllbbjaedffcpkncboeo)

## Description

DyslexiaFriendly is a Google Chrome extension that increases readabilty of web pages by allowing you to switch to a dyslexia friendlier font and providing some extra tools to facilitate the reading.

## Features

Choose a reading font, including Open Dyslexic, Open Dyslexic Alt-A with a rounded lowercase a, and Comic Sans. The popup lets you turn alternating paragraph shading and the reading ruler on or off independently. Hovering over a paragraph still highlights it when alternating shading is off.

The features listed here are also implemented: http://antijingoist.github.io/web-accessibility/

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

See "Bazel and CI" in [AGENTS.md](AGENTS.md): the website deploys on every `main` push that changes it, and the extension is released to the Chrome Web Store weekly by semantic-release.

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
