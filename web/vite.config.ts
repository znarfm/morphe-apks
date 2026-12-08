import cloudflare from "@cloudflare/oxlint-config/vite-plus";
import fs from "node:fs";
import path from "node:path";
import { defineConfig, lazyPlugins, type Plugin } from "vite-plus";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

function serveRootDataFiles(): Plugin {
  const repoRoot = path.resolve(import.meta.dirname, "..");
  return {
    name: "serve-root-data-files",
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const urlPath = (req.url ?? "").split("?")[0];
        if (
          urlPath === "/catalog.json" ||
          urlPath === "/config.json" ||
          urlPath.startsWith("/options/")
        ) {
          const target = path.resolve(repoRoot, urlPath.slice(1));
          if (
            target.startsWith(repoRoot) &&
            fs.existsSync(target) &&
            fs.statSync(target).isFile()
          ) {
            res.setHeader("Content-Type", "application/json; charset=utf-8");
            fs.createReadStream(target).pipe(res);
            return;
          }
        }
        next();
      });
    },
  };
}

const IGNORE_PATTERNS = [".agents/**", ".claude/**", "skills-lock.json"];

export default defineConfig({
  fmt: {
    ignorePatterns: IGNORE_PATTERNS,
    sortTailwindcss: {
      stylesheet: "./src/index.css",
    },
  },
  lint: {
    extends: [cloudflare],
    env: cloudflare.env,
    ignorePatterns: [...(cloudflare.ignorePatterns ?? []), ...IGNORE_PATTERNS],
    jsPlugins: [
      { name: "vite-plus", specifier: "vite-plus/oxlint-plugin" },
      { name: "better-tailwindcss", specifier: "eslint-plugin-better-tailwindcss" },
    ],
    settings: {
      "better-tailwindcss": {
        entryPoint: "src/index.css",
      },
    },
    rules: {
      "vite-plus/prefer-vite-plus-imports": "error",
      "better-tailwindcss/enforce-canonical-classes": "error",
      "better-tailwindcss/no-duplicate-classes": "error",
      "better-tailwindcss/no-unnecessary-whitespace": "error",
      "better-tailwindcss/no-conflicting-classes": "error",
      "better-tailwindcss/no-deprecated-classes": "warn",
      // Temporarily disabled during @cloudflare/oxlint-config migration
      curly: "off",
      "typescript/array-type": "off",
      "typescript/no-unsafe-type-assertion": "off",
      "quality/no-unsafe-dictionary-type": "off",
      "quality/no-conditional-empty-object-spread": "off",
      "quality/no-known-value-widening": "off",
      "unicorn/catch-error-name": "off",
      "unicorn/consistent-function-scoping": "off",
      "typescript/no-misused-promises": "off",
      "unicorn/prefer-string-replace-all": "off",
      "unicorn/prefer-dom-node-append": "off",
      "typescript/no-unsafe-assignment": "off",
      "quality/no-array-filter-map": "off",
      "@nkzw/no-instanceof": "off",
      "unicorn/prefer-string-raw": "off",
      "unicorn/prefer-at": "off",
      "typescript/no-unnecessary-type-assertion": "off",
      "typescript/no-non-null-assertion": "off",
      "import/consistent-type-specifier-style": "off",
    },
    options: { typeAware: true, typeCheck: true },
  },
  test: {
    // Vitest v4 compatibility: preserve mock call history.
    // Remove after tests no longer rely on calls from setup or earlier tests.
    // https://viteplus.dev/guide/vitest-v5#remove-unneeded-compatibility-settings
    // https://vitest.dev/guide/migration/#clearmocks-is-enabled-by-default
    clearMocks: false,
  },
  base: "./",
  plugins: lazyPlugins(() => [react(), tailwindcss(), serveRootDataFiles()]),
});
