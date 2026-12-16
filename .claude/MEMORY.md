# Repository Memory (offline-tajweed-prayer-reader)

## Operational Learnings
- [2026-12-16] Offline Tajweed & Prayer Reader runs on Vite + React + TypeScript + Capacitor; self-host onnxruntime-web WASM assets in public/ort/ (wasmPaths: window.location.origin + '/ort/') and pass bundled public/data/ref-v3.json to createTilawa() so @tilawa/core/web boots offline after a one-time 25 MB Cache API model download.
