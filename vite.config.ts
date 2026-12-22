import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import zlib from "node:zlib";
import type { IncomingMessage, ServerResponse } from "node:http";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";

const DISK_MODELS: Record<
  "lite" | "full" | "verifier",
  { filename: string; bytes: number; sha256: string }
> = {
  lite: {
    filename: "tilawa-v3-lite-c16-l256-int8-v1.onnx",
    bytes: 24_869_045,
    sha256: "532f6195f75e4801ce4f99797de891debc5dc6bde27d9cfc4d9a8ab87409533a",
  },
  full: {
    filename: "tilawa-v3-full-c16-l256-int8-v1.onnx",
    bytes: 68_114_094,
    sha256: "411d8e8b2767953c456bb0fe1daa937b7de8631f8e88e8fbed647c3b09c4f6b0",
  },
  verifier: {
    filename: "tilawa-v5-word-microscope-int8-v1.onnx",
    bytes: 2_293_351,
    sha256: "419d9d508b8898e015043e64611961d63cbcee956f963f965b62f63827058013",
  },
};

const MIME_BY_EXT: Readonly<Record<string, string>> = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".tsv": "text/tab-separated-values; charset=utf-8",
  ".svg": "image/svg+xml",
  ".xml": "application/xml; charset=utf-8",
};

interface CachedCompressedAsset {
  mtimeMs: number;
  etag: string;
  contentType: string;
  cacheControl: string;
  raw: Buffer;
  br: Buffer;
  gz: Buffer;
}

function resolveCacheControl(pathname: string): string {
  if (
    pathname === "/" ||
    pathname === "/index.html" ||
    pathname === "/sw.js" ||
    pathname === "/manifest.json"
  ) {
    return "public, max-age=0, must-revalidate";
  }
  if (
    pathname.startsWith("/assets/") ||
    pathname.startsWith("/ort/") ||
    pathname.startsWith("/model/")
  ) {
    return "public, max-age=31536000, immutable";
  }
  return "public, max-age=3600";
}

function createFastProductionPreviewMiddleware(rootDir: string) {
  const distDir = path.join(rootDir, "dist");
  const memCache = new Map<string, CachedCompressedAsset>();

  return (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    if (req.method !== "GET" && req.method !== "HEAD") {
      next();
      return;
    }

    const rawUrl = req.url ?? "/";
    let pathname = "/";
    try {
      pathname = decodeURIComponent(rawUrl.split("?")[0] || "/");
    } catch {
      next();
      return;
    }

    res.setHeader("Cache-Control", resolveCacheControl(pathname));

    // Skip range requests or binary fonts/wasm/onnx (already compact binaries handled by Sirv)
    if (req.headers.range) {
      next();
      return;
    }

    const relPath = pathname === "/" ? "index.html" : pathname.replace(/^\/+/, "");
    const ext = path.extname(relPath).toLowerCase();
    const contentType = MIME_BY_EXT[ext];
    if (!contentType) {
      next();
      return;
    }

    const diskPath = path.resolve(distDir, relPath);
    if (!diskPath.startsWith(distDir)) {
      next();
      return;
    }

    let stat: fs.Stats;
    try {
      stat = fs.statSync(diskPath);
      if (!stat.isFile()) {
        next();
        return;
      }
    } catch {
      next();
      return;
    }

    let entry = memCache.get(diskPath);
    if (!entry || entry.mtimeMs !== stat.mtimeMs) {
      const raw = fs.readFileSync(diskPath);
      const hash = crypto.createHash("sha1").update(raw).digest("hex").slice(0, 16);
      const br = zlib.brotliCompressSync(raw, {
        params: {
          [zlib.constants.BROTLI_PARAM_QUALITY]: 5,
        },
      });
      const gz = zlib.gzipSync(raw, { level: 6 });
      entry = {
        mtimeMs: stat.mtimeMs,
        etag: `"${hash}"`,
        contentType,
        cacheControl: resolveCacheControl(pathname),
        raw,
        br,
        gz,
      };
      memCache.set(diskPath, entry);
    }

    if (req.headers["if-none-match"] === entry.etag) {
      res.statusCode = 304;
      res.end();
      return;
    }

    const acceptEnc = String(req.headers["accept-encoding"] ?? "");
    let payload = entry.raw;
    let encoding = "";
    if (/\bbr\b/.test(acceptEnc) && entry.br.length < entry.raw.length) {
      payload = entry.br;
      encoding = "br";
    } else if (/\bgzip\b/.test(acceptEnc) && entry.gz.length < entry.raw.length) {
      payload = entry.gz;
      encoding = "gzip";
    }

    res.statusCode = 200;
    res.setHeader("Content-Type", entry.contentType);
    res.setHeader("Cache-Control", entry.cacheControl);
    res.setHeader("ETag", entry.etag);
    res.setHeader("Vary", "Accept-Encoding");
    if (encoding) {
      res.setHeader("Content-Encoding", encoding);
    }
    res.setHeader("Content-Length", String(payload.length));

    if (req.method === "HEAD") {
      res.end();
      return;
    }
    res.end(payload);
  };
}

function createTilawaDiskModelMiddleware(rootDir: string) {
  const modelDir = path.join(rootDir, "public", "model");

  return (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    const rawUrl = req.url ?? "";
    const pathname = rawUrl.split("?")[0] ?? "";

    // Mark immutable heavy binary assets & study chunks cacheable across refreshes & CDNs
    if (
      (req.method === "GET" || req.method === "HEAD") &&
      (pathname.startsWith("/model/") ||
        pathname.startsWith("/ort/") ||
        pathname.startsWith("/assets/tilawa/") ||
        pathname.startsWith("/assets/fonts/") ||
        pathname.startsWith("/assets/data/") ||
        pathname.startsWith("/assets/study/"))
    ) {
      res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
    }

    // Serve the gitignored 68.11 MB Studio ("full") ONNX model directly from public/model/
    // in both `vite dev` and `vite preview`, even though `dist/model/` strips it for Cloudflare's 25 MiB limit.
    if (
      (req.method === "GET" || req.method === "HEAD") &&
      pathname === `/model/${DISK_MODELS.full.filename}`
    ) {
      const fullDiskPath = path.join(modelDir, DISK_MODELS.full.filename);
      try {
        const stat = fs.statSync(fullDiskPath);
        if (stat.isFile() && stat.size === DISK_MODELS.full.bytes) {
          res.statusCode = 200;
          res.setHeader("Content-Type", "application/octet-stream");
          res.setHeader("Content-Length", String(stat.size));
          res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
          if (req.method === "HEAD") {
            res.end();
            return;
          }
          fs.createReadStream(fullDiskPath).pipe(res);
          return;
        }
      } catch {
        // Fall through to default middleware / 404
      }
    }

    if (pathname === "/__tilawa_disk_models" && req.method === "GET") {
      const status: Record<string, boolean> = {
        lite: false,
        full: false,
        verifier: false,
      };
      for (const tier of ["lite", "full", "verifier"] as const) {
        try {
          const spec = DISK_MODELS[tier];
          const stat = fs.statSync(path.join(modelDir, spec.filename));
          status[tier] = stat.isFile() && stat.size === spec.bytes;
        } catch {
          status[tier] = false;
        }
      }
      res.statusCode = 200;
      res.setHeader("Content-Type", "application/json");
      res.setHeader("Cache-Control", "no-store");
      res.end(JSON.stringify(status));
      return;
    }

    if (pathname.startsWith("/__tilawa_disk_models/") && req.method === "PUT") {
      const tier = pathname.slice("/__tilawa_disk_models/".length);
      if (tier !== "lite" && tier !== "full" && tier !== "verifier") {
        res.statusCode = 400;
        res.end("Invalid tier");
        return;
      }
      const spec = DISK_MODELS[tier];
      const finalPath = path.join(modelDir, spec.filename);
      try {
        const existing = fs.statSync(finalPath);
        if (existing.isFile() && existing.size === spec.bytes) {
          req.resume();
          res.statusCode = 200;
          res.setHeader("Content-Type", "application/json");
          res.end(JSON.stringify({ ok: true, alreadyOnDisk: true }));
          return;
        }
      } catch {
        // File not on disk yet; receive and verify
      }

      const chunks: Buffer[] = [];
      let received = 0;
      let aborted = false;

      req.on("data", (chunk: Buffer) => {
        if (aborted) return;
        received += chunk.length;
        if (received > spec.bytes + 1024) {
          aborted = true;
          res.statusCode = 413;
          res.end("Payload too large");
          return;
        }
        chunks.push(chunk);
      });

      req.on("end", () => {
        if (aborted) return;
        try {
          const fullBuf = Buffer.concat(chunks);
          if (fullBuf.length !== spec.bytes) {
            res.statusCode = 422;
            res.end("Size mismatch");
            return;
          }
          const digest = crypto
            .createHash("sha256")
            .update(fullBuf)
            .digest("hex");
          if (digest.toLowerCase() !== spec.sha256.toLowerCase()) {
            res.statusCode = 422;
            res.end("SHA-256 mismatch");
            return;
          }
          fs.mkdirSync(modelDir, { recursive: true });
          const tmpPath = `${finalPath}.${process.pid}.${Date.now()}.tmp`;
          fs.writeFileSync(tmpPath, fullBuf);
          fs.renameSync(tmpPath, finalPath);
          res.statusCode = 200;
          res.setHeader("Content-Type", "application/json");
          res.end(JSON.stringify({ ok: true, saved: true }));
        } catch (err) {
          res.statusCode = 500;
          res.end(err instanceof Error ? err.message : "Write error");
        }
      });
      return;
    }

    next();
  };
}

function tilawaDiskModelPlugin(): Plugin {
  let rootDir = process.cwd();
  let outDir = "dist";
  return {
    name: "tilawa-disk-model-cache",
    configResolved(cfg) {
      rootDir = cfg.root;
      outDir = cfg.build.outDir || "dist";
    },
    configureServer(server) {
      server.middlewares.use(createTilawaDiskModelMiddleware(rootDir));
    },
    configurePreviewServer(server) {
      server.middlewares.use(createFastProductionPreviewMiddleware(rootDir));
      server.middlewares.use(createTilawaDiskModelMiddleware(rootDir));
    },
    closeBundle() {
      // Ensure gitignored >25 MiB Studio ("full") ONNX models in public/model/ are never left in dist/model/
      // so Cloudflare Workers / Pages static asset deployments strictly stay under 25 MiB per file.
      const distModelDir = path.resolve(rootDir, outDir, "model");
      try {
        if (!fs.existsSync(distModelDir)) return;
        const maxCloudflareBytes = 25 * 1024 * 1024;
        for (const name of fs.readdirSync(distModelDir)) {
          const fp = path.join(distModelDir, name);
          const stat = fs.statSync(fp);
          if (
            stat.isFile() &&
            (/^tilawa-v\d+-full-.*\.onnx$/i.test(name) ||
              stat.size >= maxCloudflareBytes)
          ) {
            fs.unlinkSync(fp);
          }
        }
      } catch {
        // ignore
      }
    },
  };
}

export default defineConfig({
  plugins: [react(), tilawaDiskModelPlugin()],
  resolve: {
    // Prevents Vite from bundling a redundant 29.5 MB WebGPU .jsep.wasm into dist/assets/
    conditions: ["onnxruntime-web-use-extern-wasm"],
  },
  optimizeDeps: {
    exclude: ["onnxruntime-web"],
  },
  assetsInclude: ["**/*.wasm"],
  worker: {
    format: "es",
  },
  build: {
    chunkSizeWarningLimit: 1600,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes("node_modules/react-dom") || id.includes("node_modules/react/")) {
            return "react";
          }
          if (
            id.includes("node_modules/adhan") ||
            id.includes("node_modules/@capacitor/")
          ) {
            return "prayer";
          }
          if (id.includes("node_modules/onnxruntime-web")) {
            return "ort";
          }
          return undefined;
        },
      },
    },
  },
  server: {
    port: 5179,
    host: true,
    allowedHosts: true,
  },
  preview: {
    port: 4179,
    host: true,
    allowedHosts: true,
  },
});
