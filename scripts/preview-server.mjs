/**
 * Local preview server for built `dist/` output that mounts the Cloudflare Pages
 * Functions under `/api/*` via `cloudflarePagesApiBridgePlugin`, matching
 * Astro's directory/trailingSlash behavior while executing real local API handlers.
 */
import fs from "node:fs";
import path from "node:path";
import { preview } from "vite";
import { cloudflarePagesApiBridgePlugin } from "./local-pages-api-middleware.mjs";

const rootDir = process.cwd();
const distDir = path.join(rootDir, "dist");

function parseArgs(argv) {
  let port = Number(process.env.PORT || 4321);
  let host = true;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--port" || arg === "-p") {
      const next = Number(argv[++i]);
      if (Number.isFinite(next) && next > 0) port = next;
    } else if (arg.startsWith("--port=")) {
      const next = Number(arg.split("=")[1]);
      if (Number.isFinite(next) && next > 0) port = next;
    } else if (arg === "--host") {
      const next = argv[i + 1];
      if (next && !next.startsWith("-")) {
        host = next;
        i++;
      } else {
        host = true;
      }
    } else if (arg.startsWith("--host=")) {
      host = arg.split("=")[1] || true;
    }
  }

  return { port, host };
}

function createStaticFallbackPlugin() {
  return {
    name: "lankawayfinder-dist-clean-urls",
    configurePreviewServer(server) {
      server.middlewares.use((req, res, next) => {
        if (!req.url || (req.method !== "GET" && req.method !== "HEAD")) {
          return next();
        }
        let parsed;
        try {
          parsed = new URL(req.url, "http://localhost");
        } catch {
          return next();
        }
        const pathname = decodeURIComponent(parsed.pathname);
        if (pathname.startsWith("/api/")) return next();

        if (!pathname.endsWith("/") && !path.posix.basename(pathname).includes(".")) {
          const dirIndex = path.join(distDir, pathname.replace(/^\/+/, ""), "index.html");
          if (fs.existsSync(dirIndex)) {
            res.statusCode = 301;
            res.setHeader("Location", `${pathname}/${parsed.search || ""}`);
            res.end();
            return;
          }
        }

        if (pathname.endsWith("/")) {
          const dirIndex = path.join(distDir, pathname.replace(/^\/+/, ""), "index.html");
          if (fs.existsSync(dirIndex)) {
            req.url = `${pathname}index.html${parsed.search || ""}`;
          }
        }
        next();
      });

      return () => {
        server.middlewares.use((req, res, next) => {
          const notFoundPath = path.join(distDir, "404.html");
          if (fs.existsSync(notFoundPath) && !res.headersSent) {
            res.statusCode = 404;
            res.setHeader("Content-Type", "text/html; charset=utf-8");
            fs.createReadStream(notFoundPath).pipe(res);
            return;
          }
          next();
        });
      };
    }
  };
}

if (!fs.existsSync(distDir)) {
  console.error("Build output directory `dist/` not found. Run `npm run build` first.");
  process.exit(1);
}

const { port, host } = parseArgs(process.argv.slice(2));

const server = await preview({
  configFile: false,
  root: rootDir,
  base: "/",
  appType: "mpa",
  build: {
    outDir: "dist"
  },
  preview: {
    port,
    host,
    strictPort: false
  },
  plugins: [
    cloudflarePagesApiBridgePlugin(rootDir),
    createStaticFallbackPlugin()
  ]
});

server.printUrls();

const shutdown = async () => {
  await server.close();
  process.exit(0);
};
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
