import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";

const DISK_MODELS: Record<
  "lite" | "full",
  { filename: string; bytes: number; sha256: string }
> = {
  lite: {
    filename: "tilawa-v2-lite-c16-l128-int8-v1.onnx",
    bytes: 24_684_101,
    sha256: "46a9eb19dd20174dd7236364202f98d6f35027c6aba9e1c550d4ad69f34557af",
  },
  full: {
    filename: "tilawa-v2-full-c16-l128-int8-v1.onnx",
    bytes: 67_805_289,
    sha256: "755f72bd74d7a1867823ad1a5849c04439454a0fbf571713a49168a01c157f8a",
  },
};

function createTilawaDiskModelMiddleware(rootDir: string) {
  const modelDir = path.join(rootDir, "public", "model");

  return (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    const rawUrl = req.url ?? "";
    const pathname = rawUrl.split("?")[0] ?? "";

    // Mark immutable heavy binary assets cacheable across refreshes & browsers
    if (
      (req.method === "GET" || req.method === "HEAD") &&
      (pathname.startsWith("/model/") ||
        pathname.startsWith("/ort/") ||
        pathname.startsWith("/assets/tilawa/") ||
        pathname.startsWith("/assets/fonts/"))
    ) {
      res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
    }

    if (pathname === "/__tilawa_disk_models" && req.method === "GET") {
      const status: Record<string, boolean> = { lite: false, full: false };
      for (const tier of ["lite", "full"] as const) {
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
      if (tier !== "lite" && tier !== "full") {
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
  return {
    name: "tilawa-disk-model-cache",
    configResolved(cfg) {
      rootDir = cfg.root;
    },
    configureServer(server) {
      server.middlewares.use(createTilawaDiskModelMiddleware(rootDir));
    },
    configurePreviewServer(server) {
      server.middlewares.use(createTilawaDiskModelMiddleware(rootDir));
    },
  };
}

export default defineConfig({
  plugins: [react(), tilawaDiskModelPlugin()],
  optimizeDeps: {
    exclude: ["onnxruntime-web"],
  },
  assetsInclude: ["**/*.wasm"],
  build: {
    chunkSizeWarningLimit: 1600,
    rollupOptions: {
      output: {
        manualChunks: {
          react: ["react", "react-dom"],
          prayer: [
            "adhan",
            "@capacitor/core",
            "@capacitor/local-notifications",
            "@capacitor/preferences",
          ],
          ort: ["onnxruntime-web"],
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
