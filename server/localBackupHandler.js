import fs from "node:fs/promises";
import path from "node:path";

const sanitizeDate = (s) => (/^\d{4}-\d{2}-\d{2}$/.test(String(s || "")) ? s : "");
const sanitizeMonth = (s) => (/^\d{4}-\d{2}$/.test(String(s || "")) ? s : "");
const sanitizeName = (s) => path.basename(String(s || "")).replace(/[^a-zA-Z0-9._-]/g, "");

export function createLocalBackupHandler(rootDir = process.cwd()) {
  const baseDir = path.join(rootDir, "daily-data");

  const readJsonBody = (req) =>
    new Promise((resolve, reject) => {
      const chunks = [];
      let total = 0;
      req.on("data", (c) => {
        total += c.length;
        if (total > 25 * 1024 * 1024) {
          reject(new Error("Payload too large"));
          req.destroy();
          return;
        }
        chunks.push(c);
      });
      req.on("end", () => {
        try {
          resolve(JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}"));
        } catch (e) {
          reject(e);
        }
      });
      req.on("error", reject);
    });

  const sendJson = (res, status, obj) => {
    res.statusCode = status;
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.end(JSON.stringify(obj));
  };

  const listFilesIn = async (dir) => {
    try {
      const names = await fs.readdir(dir);
      const out = [];
      for (const name of names) {
        const st = await fs.stat(path.join(dir, name));
        if (st.isFile()) {
          out.push({ name, size: st.size, updatedAt: st.mtime.toISOString() });
        }
      }
      return out.sort((a, b) => a.name.localeCompare(b.name));
    } catch {
      return [];
    }
  };

  return async function localBackupMiddleware(req, res, next) {
    const urlStr = req.url || "";
    if (!urlStr.startsWith("/__local-backup")) return next();

    const parsed = new URL(urlStr, "http://localhost");
    const route = parsed.pathname.replace("/__local-backup", "");

    try {
      if (req.method === "GET" && route === "/status") {
        const today =
          sanitizeDate(parsed.searchParams.get("date")) ||
          new Date().toLocaleDateString("en-CA");
        const todayDir = path.join(baseDir, today);
        const files = await listFilesIn(todayDir);
        let folders = [];
        try {
          const ents = await fs.readdir(baseDir, { withFileTypes: true });
          folders = ents
            .filter((e) => e.isDirectory() && /^\d{4}-\d{2}-\d{2}$/.test(e.name))
            .map((e) => e.name)
            .sort()
            .reverse();
        } catch {
          folders = [];
        }
        return sendJson(res, 200, {
          available: true,
          baseDir,
          today,
          todayDir,
          files,
          folders,
        });
      }

      if (req.method === "GET" && route === "/file") {
        const d = sanitizeDate(parsed.searchParams.get("date"));
        const name = sanitizeName(parsed.searchParams.get("name"));
        if (!d || !name) return sendJson(res, 400, { error: "Invalid date or filename" });
        const full = path.join(baseDir, d, name);
        const content = await fs.readFile(full);
        res.statusCode = 200;
        res.setHeader(
          "Content-Type",
          name.endsWith(".csv")
            ? "text/csv; charset=utf-8"
            : "application/json; charset=utf-8",
        );
        res.setHeader("Content-Disposition", `attachment; filename="${name}"`);
        return res.end(content);
      }

      if (req.method === "POST" && route === "/save") {
        const body = await readJsonBody(req);
        const dateKey =
          sanitizeDate(body.dateKey) || new Date().toLocaleDateString("en-CA");
        const mk = sanitizeMonth(body.monthKey) || dateKey.slice(0, 7);
        const dayDir = path.join(baseDir, dateKey);
        await fs.mkdir(dayDir, { recursive: true });

        const written = [];

        if (body.attendanceJson) {
          const fn = `attendance-${dateKey}.json`;
          await fs.writeFile(
            path.join(dayDir, fn),
            JSON.stringify(body.attendanceJson, null, 2),
            "utf8",
          );
          written.push(fn);
        }

        if (typeof body.attendanceCsv === "string") {
          const fn = `attendance-${dateKey}.csv`;
          await fs.writeFile(path.join(dayDir, fn), "\uFEFF" + body.attendanceCsv, "utf8");
          written.push(fn);
        }

        if (body.payslipsJson) {
          const fn = `payslips-${mk}.json`;
          await fs.writeFile(
            path.join(dayDir, fn),
            JSON.stringify(body.payslipsJson, null, 2),
            "utf8",
          );
          written.push(fn);
        }

        if (typeof body.payslipsCsv === "string" && body.payslipsCsv.trim()) {
          const fn = `payslips-${mk}.csv`;
          await fs.writeFile(path.join(dayDir, fn), "\uFEFF" + body.payslipsCsv, "utf8");
          written.push(fn);
        }

        if (body.fullState) {
          const fn = `full-backup-${dateKey}.json`;
          await fs.writeFile(
            path.join(dayDir, fn),
            JSON.stringify(body.fullState, null, 2),
            "utf8",
          );
          written.push(fn);
        }

        if (body.logEntry) {
          const fn = `activity-log-${dateKey}.jsonl`;
          await fs.appendFile(
            path.join(dayDir, fn),
            JSON.stringify({
              at: new Date().toISOString(),
              ...body.logEntry,
            }) + "\n",
            "utf8",
          );
          written.push(fn);
        }

        const files = await listFilesIn(dayDir);
        return sendJson(res, 200, {
          ok: true,
          savedAt: new Date().toISOString(),
          todayDir: dayDir,
          written,
          files,
        });
      }

      return sendJson(res, 404, { error: "Not found" });
    } catch (e) {
      return sendJson(res, 500, { error: e?.message || "Backup write error" });
    }
  };
}
