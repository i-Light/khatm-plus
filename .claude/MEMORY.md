# Repository Memory (offline-tajweed-prayer-reader)

## Operational Learnings
- [2026-12-16] Offline Tajweed & Prayer Reader runs on Vite + React + TypeScript + Capacitor; self-host onnxruntime-web WASM assets in public/ort/ (wasmPaths: window.location.origin + '/ort/') and pass bundled public/data/ref-v3.json to createTilawa() so @tilawa/core/web boots offline after a one-time 25 MB Cache API model download.
- [2026-12-16] Plain HTTP LAN IPs lack crypto.subtle and window.caches; keep sha256PureJs + IndexedDB model storage in tilawaWebEngine.ts, bundle public/model/tilawa-v2-lite-c16-l128-int8-v1.onnx locally, and keep allowedHosts: true in vite.config.ts so cloudflared HTTPS phone tunnels grant getUserMedia mic access without 403 host blocks.
