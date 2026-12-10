import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// Server-side setting: browser requests always use the same /api origin.
const target = process.env.SMARTRECRUIT_API_URL || "http://127.0.0.1:18080";
const proxy = { "/api": { target, changeOrigin: true } };
export default defineConfig({
  plugins: [react()],
  server: { host: "127.0.0.1", port: 5173, strictPort: true, proxy },
  preview: { host: "127.0.0.1", port: 5173, strictPort: true, proxy },
});
