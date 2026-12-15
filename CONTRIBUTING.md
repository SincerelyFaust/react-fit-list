# Contributing to react-fit-list

react-fit-list is a focused, headless React utility for responsive single-row lists. Bug fixes, accessibility improvements and focused feature contributions are welcome.

## Before contributing

- Search existing issues before opening a new one.
- Discuss larger features, dependencies or architectural changes in an issue before implementing them.
- Keep pull requests focused and explain the reason for the change.

## Development

Use the Node.js version in `.nvmrc` and the pnpm version in `package.json`.

```bash
nvm use
pnpm install --frozen-lockfile
pnpm dev:site
```

Before submitting changes, run:

```bash
pnpm run format
pnpm run check:build
```

See the [development guide](https://sincerelyfaust.github.io/react-fit-list/docs/#development) for more commands.

## Code conventions

- Preserve the small public API, single-row layout and zero runtime dependencies.
- Preserve public types, defaults, controlled and uncontrolled behavior, and disclosure customization unless an intentional breaking change has been agreed.
- Follow existing TypeScript conventions and prefer explicit types over type assertions.
- Include a minimal reproduction and a regression test for bug fixes.
- Explain observable behavior changes and provide representative before/after measurements for performance-sensitive changes.
- Keep documentation and examples consistent with library behavior.

## Pull requests

Include a short summary, verification performed, and screenshots or a runnable example for visible changes when useful. Clearly identify checks you could not run. Do not include secrets, private data or unrelated changes.

Contributions are submitted under the repository's [MIT License](LICENSE).
