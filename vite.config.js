import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { createLocalBackupHandler } from "./server/localBackupHandler.js";

const localBackupPlugin = () => {
  const handler = createLocalBackupHandler(process.cwd());
  return {
    name: "kool-local-daily-backup",
    configureServer(server) {
      server.middlewares.use(handler);
    },
    configurePreviewServer(server) {
      server.middlewares.use(handler);
    },
  };
};

export default defineConfig({
  plugins: [react(), localBackupPlugin()],
});
