# react-fit-list

<a href="https://www.npmjs.com/package/react-fit-list"><img align="absmiddle" src="https://img.shields.io/npm/v/react-fit-list.svg" alt="npm version" /></a>
·
<a href="https://sincerelyfaust.github.io/react-fit-list/">Live demo</a>
·
<a href="https://sincerelyfaust.github.io/react-fit-list/docs/">Documentation</a>

![Demo](https://raw.githubusercontent.com/SincerelyFaust/react-fit-list/main/.github/images/demo.gif)

A headless React utility for responsive single-row lists that collapse overflowing items into a customizable disclosure.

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
pnpm dev:example
```

Run `pnpm check:build` to validate and build the library and example site.

See the [development guide](https://sincerelyfaust.github.io/react-fit-list/docs/#development) for more commands.

## License

MIT
