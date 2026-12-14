# react-fit-list

<a href="https://www.npmjs.com/package/react-fit-list"><img align="absmiddle" src="https://img.shields.io/npm/v/react-fit-list.svg" alt="npm version" /></a>
·
<a href="https://sincerelyfaust.github.io/react-fit-list/">Live demo</a>
·
<a href="https://sincerelyfaust.github.io/react-fit-list/docs/">Documentation</a>
·
<a href="https://github.com/SincerelyFaust/react-fit-list/releases">Changelog</a>

![Demo](https://raw.githubusercontent.com/SincerelyFaust/react-fit-list/main/.github/images/demo.gif)

A headless React utility for responsive lists with customizable overflow behavior.

It ships with:

- a ready-to-use `<FitList />` component
- a headless `useFitList()` hook for custom renderers
- TypeScript types for component and hook APIs

## Installation

```bash
npm install react-fit-list
```

## Quick start

```tsx
import { FitList } from "react-fit-list";

const items = [
  { id: 1, label: "Security" },
  { id: 2, label: "Startups" },
  { id: 3, label: "Fintech" },
  { id: 4, label: "B2B SaaS" },
];

export function Example() {
  return (
    <div style={{ width: 240 }}>
      <FitList
        items={items}
        getItemKey={(item) => item.id}
        renderItem={(item) => (
          <span style={{ padding: "4px 10px", whiteSpace: "nowrap" }}>{item.label}</span>
        )}
      />
    </div>
  );
}
```

## Documentation

Visit the [documentation](https://sincerelyfaust.github.io/react-fit-list/docs/) for the full component and hook API reference, measurement modes, custom disclosures, and accessibility.

## Development

Use the Node.js version in `.nvmrc` and the pnpm version in `package.json`.

```bash
nvm use
pnpm install
pnpm dev:site
```

Run `pnpm check:build` to validate and build the library and site.

See the [development guide](https://sincerelyfaust.github.io/react-fit-list/docs/#development) for more commands.

## Releases

Release notes are available on [GitHub Releases](https://github.com/SincerelyFaust/react-fit-list/releases).

To publish a new stable version, bump the root `package.json` version, commit and push to `main`, then run the **Publish release** workflow from GitHub Actions or the GitHub CLI:

```bash
gh workflow run release.yml --ref main -f version=X.Y.Z
```

The workflow requires npm Trusted Publishing, runs `pnpm check:build`, publishes to npm, and creates the GitHub tag and release. Ordinary pushes to `main` only deploy the site.

## License

MIT
