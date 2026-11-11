import path from "node:path";
import { fileURLToPath } from "node:url";

import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // Fonts and the shared kit are served from the repository root, outside this tool.
  server: { host: "127.0.0.1", port: 5320, strictPort: false, fs: { allow: [repoRoot] } },
});
