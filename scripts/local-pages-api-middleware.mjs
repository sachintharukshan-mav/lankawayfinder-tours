/**
 * Local Vite dev & preview middleware that mounts Cloudflare Pages Functions
 * from `functions/api/*.js` at `/api/*` so `npm run dev` and `npm run preview`
 * execute real server proxies (Google Places, Routes, local SQLite D1 & sandbox checkout).
 */
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { pathToFileURL } from "node:url";

const API_SLUG_REGEX = /^\/api\/([a-z0-9-]+)\/?$/;
const LOCAL_DEV_TOKEN_SECRET = "lwf_local_dev_booking_hmac_secret_32_bytes_key";

function normalizeSqlParam(value) {
  if (value === undefined) return null;
  if (typeof value === "boolean") return value ? 1 : 0;
  return value;
}

/**
 * Creates a Cloudflare D1-compatible adapter backed by Node's built-in SQLite
 * (persisted under `.wrangler/state/local-bookings.sqlite`, or `:memory:` on fallback).
 */
function createLocalD1Database(rootDir) {
  let sqliteDb;
  try {
    const stateDir = path.join(rootDir, ".wrangler", "state");
    fs.mkdirSync(stateDir, { recursive: true });
    sqliteDb = new DatabaseSync(path.join(stateDir, "local-bookings.sqlite"));
  } catch (err) {
    console.warn("[local-pages-api] Falling back to in-memory SQLite D1:", err?.message || err);
    sqliteDb = new DatabaseSync(":memory:");
  }

  const schemaPath = path.join(rootDir, "schema.sql");
  if (fs.existsSync(schemaPath)) {
    sqliteDb.exec(fs.readFileSync(schemaPath, "utf8"));
  }

  return {
    prepare(sql) {
      let boundArgs = [];
      const stmtApi = {
        bind(...args) {
          boundArgs = args.map(normalizeSqlParam);
          return stmtApi;
        },
        async first(colName) {
          const stmt = sqliteDb.prepare(sql);
          const row = stmt.get(...boundArgs);
          if (row === undefined) return null;
          if (colName) return row[colName] ?? null;
          return { ...row };
        },
        async all() {
          const stmt = sqliteDb.prepare(sql);
          const results = stmt.all(...boundArgs).map((r) => ({ ...r }));
          return { success: true, results };
        },
        async run() {
          const stmt = sqliteDb.prepare(sql);
          const info = stmt.run(...boundArgs);
          return {
            success: true,
            meta: {
              changes: Number(info.changes || 0),
              last_row_id: Number(info.lastInsertRowid || 0)
            }
          };
        }
      };
      return stmtApi;
    }
  };
}

function parseEnvFile(filePath) {
  const vars = {};
  if (!fs.existsSync(filePath)) return vars;
  const content = fs.readFileSync(filePath, "utf8");
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eqIdx = line.indexOf("=");
    if (eqIdx <= 0) continue;
    const key = line.slice(0, eqIdx).trim();
    let val = line.slice(eqIdx + 1).trim();
    if (
      val.length >= 2 &&
      ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'")))
    ) {
      val = val.slice(1, -1);
    }
    vars[key] = val;
  }
  return vars;
}

function loadLocalEnv(rootDir, localDb) {
  const envFromDotEnv = parseEnvFile(path.join(rootDir, ".env"));
  const envFromDevVars = parseEnvFile(path.join(rootDir, ".dev.vars"));
  const merged = {
    ...envFromDotEnv,
    ...envFromDevVars,
    ...process.env
  };
  const hasGenieKey = Boolean(merged.GENIE_API_KEY && String(merged.GENIE_API_KEY).trim());

  return {
    ...merged,
    DB: localDb,
    GENIE_ENV: merged.GENIE_ENV || (hasGenieKey ? "production" : "sandbox"),
    BOOKING_TOKEN_SECRET: merged.BOOKING_TOKEN_SECRET || LOCAL_DEV_TOKEN_SECRET,
    FORMSUBMIT_ENDPOINT: merged.FORMSUBMIT_ENDPOINT || ""
  };
}

function readNodeRequestBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on("data", (chunk) => chunks.push(chunk));
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

function buildWebHeaders(nodeHeaders) {
  const headers = new Headers();
  for (const [key, value] of Object.entries(nodeHeaders || {})) {
    if (value === undefined) continue;
    if (Array.isArray(value)) {
      for (const item of value) {
        headers.append(key, item);
      }
    } else {
      headers.set(key, String(value));
    }
  }
  return headers;
}

function isPrivateLanHostname(hostname) {
  const h = String(hostname || "").trim().toLowerCase();
  if (/^192\.168\.\d{1,3}\.\d{1,3}$/.test(h)) return true;
  if (/^10\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(h)) return true;
  const m = h.match(/^172\.(\d{1,3})\.\d{1,3}\.\d{1,3}$/);
  return Boolean(m && Number(m[1]) >= 16 && Number(m[1]) <= 31);
}

function buildLanLocalhostRewrite(parsedUrl, rawHeaders) {
  if (!isPrivateLanHostname(parsedUrl.hostname)) return null;
  const lanOrigin = parsedUrl.origin;
  const originHeader = rawHeaders.get("Origin");
  const refererHeader = rawHeaders.get("Referer");

  let matchesSameLanOrigin = false;
  if (originHeader !== null) {
    if (originHeader.trim() !== lanOrigin) return null;
    matchesSameLanOrigin = true;
  }
  if (refererHeader !== null) {
    try {
      if (new URL(refererHeader).origin !== lanOrigin) return null;
      matchesSameLanOrigin = true;
    } catch {
      return null;
    }
  }
  if (!matchesSameLanOrigin) return null;

  const portPart = parsedUrl.port ? `:${parsedUrl.port}` : "";
  const localhostOrigin = `http://localhost${portPart}`;
  return { lanOrigin, localhostOrigin };
}

function prependMiddleware(server, middleware) {
  const stack = server?.middlewares?.stack;
  if (Array.isArray(stack)) {
    const rest = stack.filter((entry) => entry && entry.handle !== middleware);
    stack.length = 0;
    stack.push({ route: "", handle: middleware }, ...rest);
    return;
  }
  server?.middlewares?.use?.(middleware);
}

function createApiMiddleware(rootDir) {
  const apiDir = path.resolve(rootDir, "functions", "api");
  const localDb = createLocalD1Database(rootDir);

  return async function pagesApiMiddleware(req, res, next) {
    const rawUrl = req.url || "/";
    const hostHeader = req.headers.host || "localhost:4321";
    let parsedUrl;
    try {
      parsedUrl = new URL(rawUrl, `http://${hostHeader}`);
    } catch {
      return next();
    }

    const match = parsedUrl.pathname.match(API_SLUG_REGEX);
    if (!match) {
      return next();
    }

    const slug = match[1];
    const handlerPath = path.resolve(apiDir, `${slug}.js`);
    if (!handlerPath.startsWith(apiDir + path.sep) || !fs.existsSync(handlerPath)) {
      res.statusCode = 404;
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify({ ok: false, error: `API endpoint /api/${slug} not found` }));
      return;
    }

    try {
      const modUrl = `${pathToFileURL(handlerPath).href}?t=${Math.floor(fs.statSync(handlerPath).mtimeMs)}`;
      const mod = await import(modUrl);
      const method = (req.method || "GET").toUpperCase();
      const methodSuffix = method.charAt(0) + method.slice(1).toLowerCase();
      const handler = mod[`onRequest${methodSuffix}`] || mod.onRequest;

      if (typeof handler !== "function") {
        res.statusCode = 405;
        res.setHeader("Content-Type", "application/json");
        res.end(JSON.stringify({ ok: false, error: "Method not allowed" }));
        return;
      }

      const hasBody = method !== "GET" && method !== "HEAD" && method !== "OPTIONS";
      const bodyBuffer = hasBody ? await readNodeRequestBody(req) : null;
      const reqHeaders = buildWebHeaders(req.headers);
      const lanRewrite = buildLanLocalhostRewrite(parsedUrl, reqHeaders);
      let reqUrlStr = parsedUrl.toString();

      if (lanRewrite) {
        const rewrittenUrl = new URL(reqUrlStr);
        rewrittenUrl.hostname = "localhost";
        reqUrlStr = rewrittenUrl.toString();
        if (reqHeaders.has("Origin")) {
          reqHeaders.set("Origin", lanRewrite.localhostOrigin);
        }
        if (reqHeaders.has("Referer")) {
          const refUrl = new URL(reqHeaders.get("Referer"));
          refUrl.hostname = "localhost";
          reqHeaders.set("Referer", refUrl.toString());
        }
      }

      const webReq = new Request(reqUrlStr, {
        method,
        headers: reqHeaders,
        ...(bodyBuffer && bodyBuffer.length > 0 ? { body: bodyBuffer } : {})
      });

      const webRes = await handler({
        request: webReq,
        env: loadLocalEnv(rootDir, localDb),
        params: {},
        next: () => new Response("Not Found", { status: 404 }),
        waitUntil: () => {}
      });

      res.statusCode = webRes.status;
      webRes.headers.forEach((value, key) => {
        if (
          lanRewrite &&
          key.toLowerCase() === "access-control-allow-origin" &&
          value === lanRewrite.localhostOrigin
        ) {
          res.setHeader(key, lanRewrite.lanOrigin);
        } else {
          res.setHeader(key, value);
        }
      });
      const buf = Buffer.from(await webRes.arrayBuffer());
      res.end(buf);
    } catch (err) {
      console.error(`[local-pages-api] Error executing /api/${slug}:`, err);
      if (!res.headersSent) {
        res.statusCode = 500;
        res.setHeader("Content-Type", "application/json");
      }
      res.end(JSON.stringify({ ok: false, error: "Local Pages Function error" }));
    }
  };
}

export function cloudflarePagesApiBridgePlugin(rootDir = process.cwd()) {
  const middleware = createApiMiddleware(rootDir);
  return {
    name: "lankawayfinder-local-pages-api",
    enforce: "post",
    configureServer(server) {
      prependMiddleware(server, middleware);
      server?.httpServer?.once?.("listening", () => prependMiddleware(server, middleware));
      return () => {
        prependMiddleware(server, middleware);
        queueMicrotask(() => prependMiddleware(server, middleware));
      };
    },
    configurePreviewServer(server) {
      prependMiddleware(server, middleware);
    }
  };
}
