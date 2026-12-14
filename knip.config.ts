import type { KnipConfig } from "knip";

const config: KnipConfig = {
  workspaces: {
    ".": {
      entry: ["src/__tests__/**/*.{ts,tsx}"],
      project: ["src/**/*.{ts,tsx}", "*.{ts,mjs}"],
      includeEntryExports: false,
    },
    site: {
      entry: ["src/main.tsx", "src/docs.tsx"],
      project: ["src/**/*.{ts,tsx}", "*.ts"],
    },
  },
};

export default config;
