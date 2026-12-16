# Repository Memory (offline-tajweed-prayer-reader)

## Operational Learnings
- [2026-12-16] Offline Tajweed & Prayer Reader runs on Vite + React + TypeScript + Capacitor; self-host onnxruntime-web WASM assets in public/ort/ (wasmPaths: window.location.origin + '/ort/') and pass bundled public/data/ref-v3.json to createTilawa() so @tilawa/core/web boots offline after a one-time 25 MB Cache API model download.
- [2026-12-16] Plain HTTP LAN IPs lack crypto.subtle and window.caches; keep sha256PureJs + IndexedDB model storage in tilawaWebEngine.ts, bundle public/model/tilawa-v2-lite-c16-l128-int8-v1.onnx locally, and keep allowedHosts: true in vite.config.ts so cloudflared HTTPS phone tunnels grant getUserMedia mic access without 403 host blocks.
- [2026-12-16] Scholarly Tadabbur data lives in public/assets/study/ (built via scripts/build_scholarly_data.py + enrich_surah_intros.py; verses.tsv has 8 columns so split parts[5] on '|' for glyph count and parts[7] for Unicode Uthmani to avoid PUA glyphs); official Quran.com WBW audio streams/caches from https://audio.qurancdn.com/wbw/{s3}_{a3}_{w3}.mp3 via wordAudioService.ts without crossOrigin='anonymous'.
