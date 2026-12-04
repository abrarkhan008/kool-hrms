import http from "node:http";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createLocalBackupHandler } from "./localBackupHandler.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const distDir = path.join(rootDir, "dist");
const backupHandler = createLocalBackupHandler(rootDir);

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".json": "application/json; charset=utf-8",
  ".ico": "image/x-icon",
};

const port = Number(process.env.PORT || 4173);

const server = http.createServer(async (req, res) => {
  if ((req.url || "").startsWith("/__local-backup")) {
    return backupHandler(req, res, () => {
      res.statusCode = 404;
      res.end("Not found");
    });
  }

  const reqPath = decodeURIComponent((req.url || "/").split("?")[0]);
  let filePath = path.join(distDir, reqPath === "/" ? "index.html" : reqPath);
  try {
    const st = await fs.stat(filePath);
    if (st.isDirectory()) filePath = path.join(filePath, "index.html");
  } catch {
    filePath = path.join(distDir, "index.html");
  }

  try {
    const data = await fs.readFile(filePath);
    const ext = path.extname(filePath).toLowerCase();
    res.statusCode = 200;
    res.setHeader("Content-Type", MIME[ext] || "application/octet-stream");
    res.end(data);
  } catch {
    res.statusCode = 500;
    res.end("Please run 'npm run build' first.");
  }
});

server.listen(port, "0.0.0.0", () => {
  console.log(`\n================================================`);
  console.log(`  KOOL HRMS Office Server running!`);
  console.log(`  Open in browser: http://localhost:${port}`);
  console.log(`  Auto-saving daily files to: ${path.join(rootDir, "daily-data")}`);
  console.log(`================================================\n`);
});
