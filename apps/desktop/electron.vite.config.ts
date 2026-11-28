import { defineConfig, externalizeDepsPlugin } from "electron-vite";
import react from "@vitejs/plugin-react";
import path from "node:path";

export default defineConfig({
  main: {
    plugins: [
      externalizeDepsPlugin({
        exclude: ["@gwg/core", "fflate", "image-size", "zod"],
      }),
    ],
    build: {
      rollupOptions: {
        input: {
          index: path.resolve(__dirname, "src/main/index.ts"),
          "render-worker": path.resolve(__dirname, "src/main/render-worker.ts"),
        },
      },
    },
  },
  preload: {
    plugins: [externalizeDepsPlugin()],
    build: {
      rollupOptions: {
        input: path.resolve(__dirname, "src/preload/index.ts"),
      },
    },
  },
  renderer: {
    root: path.resolve(__dirname, "src/renderer"),
    resolve: {
      alias: {
        "@renderer": path.resolve(__dirname, "src/renderer/src"),
        "@shared": path.resolve(__dirname, "src/shared"),
      },
    },
    plugins: [react()],
    build: {
      rollupOptions: {
        input: path.resolve(__dirname, "src/renderer/index.html"),
      },
    },
  },
});
