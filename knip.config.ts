import type { KnipConfig } from "knip";

const config: KnipConfig = {
  workspaces: {
    ".": {
      entry: ["src/index.ts", "src/__tests__/**/*.{ts,tsx}"],
      project: ["src/**/*.{ts,tsx}", "*.{ts,mjs}"],
      includeEntryExports: false,
    },
    example: {
      entry: ["src/main.tsx"],
      project: ["src/**/*.{ts,tsx}", "*.ts"],
    },
  },
};

export default config;
