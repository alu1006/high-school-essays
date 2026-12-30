import { bindings, defineConfig } from "cf/config";

export default defineConfig({
  worker: {
    name: "codinglu-essay-coach",
    compatibilityDate: "2026-10-01",
    entrypoint: "./worker.mjs",
    workersDev: true,
    env: {
      AI: bindings.ai({ dev: { remote: true } }),
      LIMIT: bindings.rateLimit({ namespace: "3218704", simple: { limit: 60, period: 60 } }),
      DB: bindings.d1({ id: "3b18c07f-d4b8-4422-93d9-31830bdb20ba", name: "codinglu-essay-coach" })
    }
  }
});
