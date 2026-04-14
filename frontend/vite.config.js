import { defineConfig } from "vite";
import { fileURLToPath } from "url";
import { resolve, dirname } from "path";

const __dirname = dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  server: {
    port: 3000,
    open: true,
  },
  plugins: [
    {
      // Strip .html from URLs in dev server (mirrors Vercel cleanUrls)
      name: "clean-urls",
      configureServer(server) {
        server.middlewares.use((req, _res, next) => {
          if (req.url === "/classroom") req.url = "/classroom.html";
          next();
        });
      },
    },
  ],
  build: {
    outDir: "dist",
    rollupOptions: {
      input: {
        main:      resolve(__dirname, "index.html"),
        classroom: resolve(__dirname, "classroom.html"),
      },
    },
  },
});
