import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Cpu,
  Download,
  HardDrive,
  ShieldCheck,
  Trash2,
  Wifi,
  X,
} from 'lucide-react';
import type { AppState, TilawaTier } from '../types';
import {
  clearTilawaModelCache,
  ensureTilawaReady,
  inspectTilawaCache,
} from '../lib/tilawaClient';

interface Props {
  open: boolean;
  state: AppState;
  onUpdateTilawa: (patch: Partial<AppState['tilawa']>) => void;
  onClose: () => void;
}

export const ModelSetupModal: React.FC<Props> = ({
  open,
  state,
  onUpdateTilawa,
  onClose,
}) => {
  const [downloading, setDownloading] = useState(false);
  const [stageLabel, setStageLabel] = useState('Idle');
  const [percent, setPercent] = useState(0);
  const [mbStatus, setMbStatus] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [cachedKeys, setCachedKeys] = useState<string[]>([]);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!open) return;
    void inspectTilawaCache().then((res) => {
      setCachedKeys(res.cachedKeys);
      if (res.hasCachedModel && !state.tilawa.modelReady) {
        onUpdateTilawa({
          modelReady: true,
          cachedTier: res.cachedTier,
        });
      }
    });
  }, [open, state.tilawa.modelReady, onUpdateTilawa]);

  if (!open) return null;

  const selectedTier: TilawaTier = state.tilawa.tier;
  const targetModelLabel =
    selectedTier === 'full'
      ? 'tilawa-v3-full-c16-l256-int8 (68 MB • 65M params)'
      : 'tilawa-v3-lite-c16-l256-int8 (25 MB • 22M params)';

  const handleStartDownload = async () => {
    setErrorMsg(null);
    setDownloading(true);
    setPercent(4);
    setStageLabel('Preparing local Quran reference…');
    const ac = new AbortController();
    abortRef.current = ac;

    try {
      const instance = await ensureTilawaReady({
        tier: selectedTier,
        signal: ac.signal,
        onProgress: (info) => {
          setPercent(info.percent);
          if (info.stage === 'reference') {
            setStageLabel('Loading bundled Quran phoneme reference…');
            setMbStatus('Local asset (0 MB cloud)');
          } else if (info.stage === 'model') {
            setStageLabel(
              info.fromCache
                ? 'Verifying cached ONNX weights…'
                : 'Downloading ONNX int8 model via Wi-Fi…'
            );
            setMbStatus(`${info.loadedMb} / ${info.totalMb} MB`);
          } else if (info.stage === 'warmup') {
            setStageLabel('Warming up WebAssembly inference kernel…');
            setMbStatus('Ready offline');
          }
        },
      });

      const cacheInfo = await inspectTilawaCache();
      setCachedKeys(cacheInfo.cachedKeys);
      const resolvedTier =
        instance.model.tier === 'full' ? 'full' : 'lite';

      onUpdateTilawa({
        modelReady: true,
        cachedTier: resolvedTier,
        firstRunDismissed: true,
      });
      setPercent(100);
      setStageLabel('Cached in browser Cache API — 100% offline ready');
    } catch (err) {
      if (ac.signal.aborted) {
        setErrorMsg('Download canceled. You can resume anytime on Wi-Fi.');
      } else {
        const msg = err instanceof Error ? err.message : String(err);
        setErrorMsg(
          `Could not download ONNX model (${msg}). Reader-only mode remains 100% available offline.`
        );
      }
    } finally {
      setDownloading(false);
      abortRef.current = null;
    }
  };

  const handleCancelDownload = () => {
    abortRef.current?.abort();
  };

  const handleClearCache = async () => {
    await clearTilawaModelCache();
    setCachedKeys([]);
    setPercent(0);
    onUpdateTilawa({ modelReady: false, cachedTier: null });
  };

  const handleSkipReaderOnly = () => {
    onUpdateTilawa({ firstRunDismissed: true });
    onClose();
  };

  return (
    <div
      className="sheet-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Offline Tilawa AI Model Setup"
    >
      <div className="sheet-panel">
        <div className="row-between">
          <span className="badge accent">
            <Cpu size={13} /> On-Device Recitation AI
          </span>
          <button
            type="button"
            className="icon-btn"
            onClick={handleSkipReaderOnly}
            aria-label="Close model setup"
          >
            <X size={17} />
          </button>
        </div>

        <div>
          <h2 style={{ margin: '0 0 6px', fontSize: '20px', fontWeight: 800 }}>
            First-Run Offline AI Setup
          </h2>
          <p
            style={{
              margin: 0,
              fontSize: '13.5px',
              lineHeight: 1.45,
              color: 'var(--ink-muted)',
            }}
          >
            Download the quantized <strong>Tilawa v3 ONNX</strong> model once
            over Wi-Fi. Your voice never leaves your phone, and all 604 Mushaf
            pages + Imbaba prayer times already run with{' '}
            <strong>0 cloud calls</strong>.
          </p>
        </div>

        {/* Tier Selector (Lite / Auto default + Nice-to-have 68 MB Full upgrade) */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '8px',
            padding: '12px',
            borderRadius: '18px',
            background: 'var(--bg-subtle)',
          }}
        >
          <div style={{ fontSize: '12px', fontWeight: 700 }}>
            Model Tier Selection
          </div>
          <div className="preset-row">
            {(
              [
                {
                  id: 'auto',
                  label: 'Auto (25 MB on phones)',
                },
                {
                  id: 'lite',
                  label: 'Lite • 25 MB (22M)',
                },
                {
                  id: 'full',
                  label: 'Full • 68 MB (65M)',
                },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                disabled={downloading}
                className={`preset-chip ${
                  selectedTier === opt.id ? 'active' : ''
                }`}
                onClick={() => onUpdateTilawa({ tier: opt.id })}
              >
                {opt.label}
              </button>
            ))}
          </div>
          <div style={{ fontSize: '11.5px', color: 'var(--ink-muted)' }}>
            Target: <code>{targetModelLabel}</code>
          </div>
        </div>

        {/* Progress / Cache Status */}
        {downloading && (
          <div className="callout-box accent">
            <div className="row-between">
              <strong style={{ fontSize: '12.5px' }}>{stageLabel}</strong>
              <span className="tnum" style={{ fontWeight: 700 }}>
                {percent}%
              </span>
            </div>
            <div className="progress-track" style={{ margin: '6px 0 4px' }}>
              <div
                className="progress-bar"
                style={{ width: `${percent}%` }}
              />
            </div>
            <div
              className="row-between"
              style={{ fontSize: '11.5px', color: 'var(--ink-muted)' }}
            >
              <span>{mbStatus}</span>
              <button
                type="button"
                onClick={handleCancelDownload}
                style={{
                  border: 0,
                  background: 'transparent',
                  color: 'var(--danger)',
                  fontWeight: 700,
                  padding: 0,
                }}
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {state.tilawa.modelReady && !downloading && (
          <div className="callout-box accent">
            <div className="row-between">
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  fontWeight: 700,
                }}
              >
                <CheckCircle2 size={16} /> Offline ONNX Model Ready (
                {(state.tilawa.cachedTier ?? 'lite').toUpperCase()})
              </span>
              <button
                type="button"
                onClick={handleClearCache}
                style={{
                  border: 0,
                  background: 'transparent',
                  color: 'var(--ink-muted)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px',
                  fontSize: '11.5px',
                }}
              >
                <Trash2 size={13} /> Clear
              </button>
            </div>
            <span style={{ fontSize: '12px', color: 'var(--ink-muted)' }}>
              Persisted in Cache API ({cachedKeys.length || 1} verified entry) +
              bundled WASM &amp; <code>ref-v3.json</code>. Works in airplane
              mode.
            </span>
          </div>
        )}

        {errorMsg && (
          <div className="callout-box warn">
            <strong>Notice</strong>
            <span>{errorMsg}</span>
          </div>
        )}

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: '8px',
            fontSize: '11.5px',
            color: 'var(--ink-muted)',
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              background: 'var(--bg-subtle)',
              padding: '8px 10px',
              borderRadius: '12px',
            }}
          >
            <ShieldCheck size={15} color="var(--accent)" />
            <span>Zero audio leaves device</span>
          </div>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              background: 'var(--bg-subtle)',
              padding: '8px 10px',
              borderRadius: '12px',
            }}
          >
            <HardDrive size={15} color="var(--gold)" />
            <span>604p Mushaf pre-bundled</span>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {!state.tilawa.modelReady ? (
            <button
              type="button"
              className="btn-primary"
              disabled={downloading}
              onClick={handleStartDownload}
              style={{ width: '100%' }}
            >
              <Download size={17} />
              {downloading
                ? 'Downloading Model…'
                : selectedTier === 'full'
                ? 'Download 68 MB Full Model (Wi-Fi)'
                : 'Download 25 MB Lite Model (Wi-Fi)'}
            </button>
          ) : (
            <button
              type="button"
              className="btn-primary"
              onClick={handleSkipReaderOnly}
              style={{ width: '100%' }}
            >
              <Wifi size={16} /> Continue to Reader
            </button>
          )}

          <button
            type="button"
            className="btn-secondary"
            onClick={handleSkipReaderOnly}
            style={{ width: '100%' }}
          >
            {state.tilawa.modelReady
              ? 'Re-download / Switch Tier Later'
              : 'Skip to Reader-Only Mode (0 MB)'}
          </button>
        </div>
      </div>
    </div>
  );
};
