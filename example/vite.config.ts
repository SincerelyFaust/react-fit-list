import react from "@vitejs/plugin-react";
import { URL, fileURLToPath } from "node:url";
import { defineConfig } from "vite";

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  base: "/react-fit-list/",
  resolve: {
    alias: {
      "react-fit-list": fileURLToPath(new URL("../src/index.ts", import.meta.url)),
    },
    dedupe: ["react", "react-dom"],
  },
});
