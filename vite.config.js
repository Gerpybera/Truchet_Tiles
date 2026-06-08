import { defineConfig } from "vite";

export default defineConfig({
  server: {
    // Listen on all network interfaces
    host: "0.0.0.0",
    port: 5173,
    // Enable HMR (Hot Module Replacement) for network access
    hmr: {
      host: "0.0.0.0",
      port: 5173,
    },
    // Disable CORS restrictions for testing
    cors: true,
  },
  build: {
    outDir: "dist",
    sourcemap: false,
  },
});
