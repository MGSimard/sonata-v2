import { defineConfig } from "cf/config";

// Static files only: there is no Worker script.
export default defineConfig({
  worker: {
    name: "sonata",
    compatibilityDate: "2026-12-10",
    observability: {
      enabled: true,
      logs: { enabled: true },
    },
    domains: ["sonata.mgsimard.dev"],
    workersDev: false,
    previewUrls: false,
  },
});
