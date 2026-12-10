# Contributing

Pull requests are welcome. This repository is a read-only mirror of the extension's directory in a private monorepo, so a pull request here is never merged on GitHub:

1. Open a pull request against `main` as usual.
2. Once it's reviewed, the change is copied into the monorepo as one commit, with you as its author.
3. The mirror publishes that commit on `main` here, still with you as its author. Your pull request is then closed with a link to it.

A few things that help:

- Use a [conventional commit](https://www.conventionalcommits.org/) title, such as `fix: keep the ruler under the cursor while scrolling`. `feat` and `fix` changes go out in the next Chrome Web Store release.
- Run `pnpm test`, `pnpm lint` and `pnpm type-check` before you push.
- Keep the pull request to one change. It's squashed into a single commit.
- Don't edit `.github/`. Workflows in this repository only exist on release tags (see "Verifying a release" in the README).

For bugs and ideas, open an issue.
