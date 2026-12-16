import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Columns2,
  Compass,
  Info,
  Mic,
  MicOff,
  Palette,
  Play,
  SlidersHorizontal,
  Square,
  X,
} from 'lucide-react';
import type {
  AppState,
  CompactWord,
  MushafDataset,
  MushafPage,
  PrayerId,
  RecitationNote,
  SurahMeta,
  WordCoordinate,
} from '../types';
import {
  TAJWEED_LEGEND_GROUPS,
  TAJWEED_RULES,
  extractWordRules,
  normalizeWordSegments,
  toArabicIndicDigits,
  wordPlainText,
} from '../lib/mushaf';
import { formatPageRange, wrapMushafPage } from '../lib/prayers';
import {
  prepareMicrophone,
  startDemoReadAlongSession,
  startMicReadAlongSession,
  type ActiveReadAlongHandle,
} from '../lib/tilawaClient';

interface ActiveSlotContext {
  slotId: PrayerId | 'extra';
  label: string;
  pages: number[];
  done: boolean;
}

interface Props {
  state: AppState;
  dataset: MushafDataset | null;
  activeSlotContext: ActiveSlotContext | null;
  onUpdateReader: (patch: Partial<AppState['reader']>) => void;
  onUpdateTilawa: (patch: Partial<AppState['tilawa']>) => void;
  onCompleteActiveSlot: (slotId: PrayerId | 'extra') => void;
  onOpenModelModal: () => void;
}

interface SelectedWordInspection {
  coord: WordCoordinate;
  word: CompactWord;
  surahName: string;
}

export const ReaderScreen: React.FC<Props> = ({
  state,
  dataset,
  activeSlotContext,
  onUpdateReader,
  onUpdateTilawa,
  onCompleteActiveSlot,
  onOpenModelModal,
}) => {
  const pageNum = wrapMushafPage(state.reader.activeViewPage || state.cursorPage);
  const [showJumpSheet, setShowJumpSheet] = useState(false);
  const [jumpTab, setJumpTab] = useState<'page' | 'surah' | 'juz'>('page');
  const [pageInput, setPageInput] = useState(String(pageNum));
  const [surahQuery, setSurahQuery] = useState('');
  const [showStyleSheet, setShowStyleSheet] = useState(false);
  const [showLegendSheet, setShowLegendSheet] = useState(false);

  const [selectedWord, setSelectedWord] =
    useState<SelectedWordInspection | null>(null);

  // Tilawa Read-Along session state
  const activeHandleRef = useRef<ActiveReadAlongHandle | null>(null);
  const [sessionMode, setSessionMode] = useState<'idle' | 'loading' | 'mic' | 'demo'>('idle');
  const [loadPct, setLoadPct] = useState<number | null>(null);
  const [trackerState, setTrackerState] = useState<
    'acquiring' | 'locked' | 'ambiguous' | 'lost'
  >('acquiring');
  const [trackerConf, setTrackerConf] = useState(0);
  const [activeWord, setActiveWord] = useState<WordCoordinate | null>(null);
  const [expectedWord, setExpectedWord] = useState<WordCoordinate | null>(null);
  const [notes, setNotes] = useState<RecitationNote[]>([]);
  const [levelDb, setLevelDb] = useState(-60);
  const [showPaceHint, setShowPaceHint] = useState(false);
  const [sessionError, setSessionError] = useState<string | null>(null);

  // Pinch-to-zoom & horizontal swipe state
  const pinchStartDistRef = useRef<number | null>(null);
  const pinchStartFontRef = useRef<number>(state.reader.fontPx);
  const swipeStartRef = useRef<{ x: number; y: number } | null>(null);

  const surahMap = useMemo(() => {
    const m = new Map<number, SurahMeta>();
    if (dataset) {
      for (const s of dataset.surahs) m.set(s.number, s);
    }
    return m;
  }, [dataset]);

  const primaryPage: MushafPage | null = dataset
    ? dataset.pages[pageNum - 1] ?? null
    : null;
  const secondaryPage: MushafPage | null =
    dataset && state.reader.dualPage
      ? dataset.pages[wrapMushafPage(pageNum + 1) - 1] ?? null
      : null;

  const stopSession = useCallback(async () => {
    const handle = activeHandleRef.current;
    activeHandleRef.current = null;
    if (handle) {
      await handle.stop().catch(() => {});
    }
    setSessionMode('idle');
    setLoadPct(null);
    setLevelDb(-60);
  }, []);

  // Stop & release microphone on unmount, page turn, or backgrounding (spec lifecycle requirement)
  useEffect(() => {
    const onVis = () => {
      if (document.hidden && activeHandleRef.current) {
        void stopSession();
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      void stopSession();
    };
  }, [stopSession]);

  const goToPage = useCallback(
    (target: number) => {
      const next = wrapMushafPage(target);
      if (activeHandleRef.current) {
        void stopSession();
      }
      setActiveWord(null);
      setExpectedWord(null);
      setNotes([]);
      setSelectedWord(null);
      setPageInput(String(next));
      onUpdateReader({ activeViewPage: next });
    },
    [onUpdateReader, stopSession]
  );

  // Auto-scroll active word gently into center view during read-along
  useEffect(() => {
    if (!activeWord) return;
    const selector = `[data-word-ref="${activeWord.surah}:${activeWord.ayah}:${activeWord.word}"]`;
    const el = document.querySelector(selector);
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }
  }, [activeWord]);

  const handleToggleMic = async () => {
    setSessionError(null);
    if (sessionMode !== 'idle') {
      await stopSession();
      return;
    }
    if (!primaryPage) return;

    // Acquire AudioContext & MediaStream synchronously inside tap gesture (required on iOS Safari)
    let prepared;
    try {
      prepared = prepareMicrophone();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setSessionError(
        `Microphone unavailable (${msg}). Tap "Demo" to preview live word-by-word read-along.`
      );
      return;
    }

    setSessionMode('loading');
    setNotes([]);
    setShowPaceHint(false);

    try {
      const handle = await startMicReadAlongSession({
        pageData: primaryPage,
        tier: state.tilawa.tier,
        pronunciation: state.tilawa.pronunciation,
        minConfidence: state.tilawa.minConfidence,
        confirmMode: state.tilawa.confirmMode,
        countSelfCorrections: state.tilawa.countSelfCorrections,
        prepared,
        onDownloadProgress: (p) => {
          setLoadPct(p.percent);
        },
        callbacks: {
          onTrackerState: (st, conf) => {
            setTrackerState(st);
            setTrackerConf(conf);
          },
          onActiveWord: (word, exp) => {
            setActiveWord(word);
            setExpectedWord(exp);
          },
          onNotesChange: (list) => setNotes(list),
          onLevelDb: (db) => setLevelDb(db),
          onLowConfidenceWarning: () => setShowPaceHint(true),
          onError: (msg) => setSessionError(msg),
        },
      });
      activeHandleRef.current = handle;
      setSessionMode('mic');
      setLoadPct(null);
      if (!state.tilawa.modelReady) {
        onUpdateTilawa({ modelReady: true });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setSessionMode('idle');
      setLoadPct(null);
      if (msg.toLowerCase().includes('denied') || msg.toLowerCase().includes('permission')) {
        setSessionError(
          'Microphone permission was denied. Enable microphone access or tap "Demo" to preview tracking.'
        );
      } else {
        setSessionError(
          `Could not start live Tilawa model (${msg}). Download the 25 MB model on Wi-Fi or use Demo Read-Along.`
        );
      }
    }
  };

  const handleToggleDemo = async () => {
    setSessionError(null);
    if (sessionMode !== 'idle') {
      await stopSession();
      return;
    }
    if (!primaryPage) return;
    setNotes([]);
    setShowPaceHint(false);

    const handle = startDemoReadAlongSession({
      pageData: primaryPage,
      pronunciation: state.tilawa.pronunciation,
      callbacks: {
        onTrackerState: (st, conf) => {
          setTrackerState(st);
          setTrackerConf(conf);
        },
        onActiveWord: (w, exp) => {
          setActiveWord(w);
          setExpectedWord(exp);
        },
        onNotesChange: (list) => setNotes(list),
        onLevelDb: (db) => setLevelDb(db),
        onLowConfidenceWarning: () => setShowPaceHint(true),
        onPassageCompleted: () => {
          setSessionMode('idle');
          activeHandleRef.current = null;
        },
        onError: (m) => setSessionError(m),
      },
    });
    activeHandleRef.current = handle;
    setSessionMode('demo');
  };

  // Pinch-to-zoom & Swipe handlers
  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length === 2) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      pinchStartDistRef.current = Math.hypot(dx, dy);
      pinchStartFontRef.current = state.reader.fontPx;
      swipeStartRef.current = null;
    } else if (e.touches.length === 1) {
      swipeStartRef.current = {
        x: e.touches[0].clientX,
        y: e.touches[0].clientY,
      };
    }
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (e.touches.length === 2 && pinchStartDistRef.current) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const dist = Math.hypot(dx, dy);
      const scale = dist / pinchStartDistRef.current;
      const nextPx = Math.min(
        40,
        Math.max(20, Math.round(pinchStartFontRef.current * scale))
      );
      if (nextPx !== state.reader.fontPx) {
        onUpdateReader({ fontPx: nextPx });
      }
    }
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    pinchStartDistRef.current = null;
    if (swipeStartRef.current && e.changedTouches.length === 1) {
      const dx = e.changedTouches[0].clientX - swipeStartRef.current.x;
      const dy = e.changedTouches[0].clientY - swipeStartRef.current.y;
      swipeStartRef.current = null;
      if (Math.abs(dx) > 68 && Math.abs(dx) > Math.abs(dy) * 1.6) {
        // RTL Mushaf physical page turn: swipe right -> next page (page + 1), swipe left -> previous page (page - 1)
        if (dx > 0) {
          goToPage(pageNum + 1);
        } else {
          goToPage(pageNum - 1);
        }
      }
    }
  };

  const noteCoordSet = useMemo(() => {
    const map = new Map<string, RecitationNote>();
    for (const n of notes) {
      map.set(`${n.location.surah}:${n.location.ayah}:${n.location.word}`, n);
    }
    return map;
  }, [notes]);

  const levelPct = Math.min(100, Math.max(6, Math.round(((levelDb + 60) / 52) * 100)));

  if (!dataset || !primaryPage) {
    return (
      <div className="card" style={{ textAlign: 'center', padding: '36px 16px' }}>
        Loading bundled 604-page Uthmani Tajweed Mushaf…
      </div>
    );
  }

  const firstSurahOnPage = surahMap.get(primaryPage.a[0]?.s ?? 1);
  const slotStepIndex = activeSlotContext
    ? activeSlotContext.pages.indexOf(pageNum)
    : -1;

  const renderSinglePageSheet = (pg: MushafPage) => {
    const pgFirstSurah = surahMap.get(pg.a[0]?.s ?? 1);
    const hizbNum = Math.ceil(pg.hq / 4);
    const rubInHizb = ((pg.hq - 1) % 4) + 1;

    return (
      <article className="mushaf-sheet" key={pg.p}>
        <header className="mushaf-sheet-header">
          <span>
            Juz {pg.j} • Hizb {hizbNum}
            {rubInHizb > 1 ? ` (${rubInHizb}/4)` : ''}
          </span>
          <span style={{ fontWeight: 800, color: 'var(--ink)' }}>
            Page {pg.p} / 604
          </span>
          <span style={{ fontFamily: 'AmiriLocal, serif', fontSize: '14px' }}>
            {pgFirstSurah?.name ?? ''}
          </span>
        </header>

        <div
          className={`mushaf-verses-flow ${
            state.reader.fontFamily === 'amiri' ? 'font-amiri' : 'font-uthmani'
          } ${state.reader.showTajweedColors ? 'tajweed-on' : ''}`}
          style={{ fontSize: `${state.reader.fontPx}px` }}
          dir="rtl"
        >
          {pg.a.map((ayah) => {
            const sMeta = surahMap.get(ayah.s);
            const showSurahBanner = ayah.a === 1;
            const showBasmala =
              ayah.a === 1 && ayah.s !== 1 && ayah.s !== 9;

            return (
              <React.Fragment key={`${ayah.s}:${ayah.a}`}>
                {showSurahBanner && sMeta && (
                  <div className="surah-ornament-banner">
                    <span className="surah-ar-title">{sMeta.name}</span>
                    <div className="surah-en-meta">
                      <strong>
                        {sMeta.number}. {sMeta.englishName}
                      </strong>
                      <div>
                        {sMeta.revelationType} • {sMeta.ayahCount} Ayahs
                      </div>
                    </div>
                  </div>
                )}

                {showBasmala && (
                  <div className="basmala-line">
                    بِسْمِ ٱللَّهِ ٱلرَّحْمَـٰنِ ٱلرَّحِيمِ
                  </div>
                )}

                {ayah.w.map((word, wIdx) => {
                  const wordNumber = wIdx + 1;
                  const coordKey = `${ayah.s}:${ayah.a}:${wordNumber}`;
                  const isActive =
                    activeWord?.surah === ayah.s &&
                    activeWord?.ayah === ayah.a &&
                    activeWord?.word === wordNumber;
                  const isExpected =
                    !isActive &&
                    expectedWord?.surah === ayah.s &&
                    expectedWord?.ayah === ayah.a &&
                    expectedWord?.word === wordNumber;
                  const hasNote = noteCoordSet.has(coordKey);
                  const isSelected =
                    selectedWord?.coord.surah === ayah.s &&
                    selectedWord?.coord.ayah === ayah.a &&
                    selectedWord?.coord.word === wordNumber;

                  const segments = normalizeWordSegments(word);

                  return (
                    <React.Fragment key={coordKey}>
                      <span
                        data-word-ref={coordKey}
                        className={`mushaf-word ${isActive ? 'is-active' : ''} ${
                          isExpected ? 'is-expected' : ''
                        } ${hasNote ? 'has-note' : ''} ${
                          isSelected ? 'is-selected' : ''
                        }`}
                        onClick={() =>
                          setSelectedWord({
                            coord: {
                              surah: ayah.s,
                              ayah: ayah.a,
                              word: wordNumber,
                            },
                            word,
                            surahName:
                              sMeta?.englishName ?? `Surah ${ayah.s}`,
                          })
                        }
                      >
                        {segments.map(([txt, rule], sIdx) =>
                          rule ? (
                            <span key={sIdx} className={`tj-${rule}`}>
                              {txt}
                            </span>
                          ) : (
                            <React.Fragment key={sIdx}>{txt}</React.Fragment>
                          )
                        )}
                      </span>{' '}
                    </React.Fragment>
                  );
                })}

                <span
                  className="ayah-end-medallion"
                  title={`${sMeta?.englishName ?? 'Surah'} ${ayah.s}:${ayah.a}`}
                >
                  ﴿{toArabicIndicDigits(ayah.a)}﴾
                </span>{' '}
              </React.Fragment>
            );
          })}
        </div>
      </article>
    );
  };

  const filteredSurahs = dataset.surahs.filter((s) => {
    if (!surahQuery.trim()) return true;
    const q = surahQuery.trim().toLowerCase();
    return (
      String(s.number) === q ||
      s.englishName.toLowerCase().includes(q) ||
      s.englishNameTranslation.toLowerCase().includes(q) ||
      s.name.includes(q)
    );
  });

  return (
    <>
      {/* Active Prayer Slot Reading Banner */}
      {activeSlotContext && (
        <section
          className="callout-box accent"
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '10px',
          }}
        >
          <div style={{ minWidth: 0 }}>
            <div style={{ fontWeight: 750, fontSize: '13px' }}>
              {activeSlotContext.label} •{' '}
              {formatPageRange(activeSlotContext.pages)}
            </div>
            <div style={{ fontSize: '11.5px', color: 'var(--ink-muted)' }}>
              {slotStepIndex >= 0
                ? `Viewing page ${slotStepIndex + 1} of 4 in this slot`
                : `Slot range: ${activeSlotContext.pages.join(', ')}`}
            </div>
          </div>

          <button
            type="button"
            className={`btn-done-toggle ${
              activeSlotContext.done ? 'done' : ''
            }`}
            onClick={() => onCompleteActiveSlot(activeSlotContext.slotId)}
          >
            <Check size={14} />
            {activeSlotContext.done ? 'Completed' : 'Finish +4p'}
          </button>
        </section>
      )}

      {/* Reader Top Control Bar */}
      <section className="reader-toolbar" aria-label="Mushaf controls">
        <button
          type="button"
          className="page-jump-trigger tnum"
          onClick={() => {
            setPageInput(String(pageNum));
            setShowJumpSheet(true);
          }}
        >
          <Compass size={15} color="var(--accent)" />
          <span>
            p. {pageNum} • {firstSurahOnPage?.englishName ?? 'Mushaf'}
          </span>
        </button>

        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <button
            type="button"
            className={`icon-btn ${
              state.reader.showTajweedColors ? 'active' : ''
            }`}
            onClick={() => setShowLegendSheet(true)}
            title="Tajweed color rules & legend"
            aria-label="Tajweed color legend"
          >
            <Palette size={16} />
          </button>

          <button
            type="button"
            className={`icon-btn ${state.reader.dualPage ? 'active' : ''}`}
            onClick={() =>
              onUpdateReader({ dualPage: !state.reader.dualPage })
            }
            title="Toggle dual-page tablet spread"
            aria-label="Toggle dual-page spread"
          >
            <Columns2 size={16} />
          </button>

          <button
            type="button"
            className="icon-btn"
            onClick={() => setShowStyleSheet(true)}
            title="Font size, script & theme"
            aria-label="Typography and theme settings"
          >
            <SlidersHorizontal size={16} />
          </button>
        </div>
      </section>

      {/* Calm Pronunciation Mode Confidence Hint (Spec Gotcha) */}
      {showPaceHint && (
        <section className="callout-box warn" role="status">
          <div className="row-between">
            <strong
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
              }}
            >
              <AlertTriangle size={14} /> Calm Tartil Pace Hint
            </strong>
            <button
              type="button"
              onClick={() => setShowPaceHint(false)}
              style={{
                border: 0,
                background: 'transparent',
                fontSize: '11.5px',
                color: 'var(--ink-muted)',
              }}
            >
              Hide
            </button>
          </div>
          <span>
            Confidence dipped across recent frames. Tilawa&rsquo;s Pronunciation
            Mode works best at a steady <em>Tartil</em> pace &mdash; fast{' '}
            <em>Hadr</em> recitation and kids&rsquo; voices aren&rsquo;t
            supported yet.
          </span>
        </section>
      )}

      {sessionError && (
        <section className="callout-box warn">
          <div className="row-between">
            <strong>Recitation Audio Notice</strong>
            <button
              type="button"
              onClick={() => setSessionError(null)}
              style={{
                border: 0,
                background: 'transparent',
                fontSize: '11.5px',
              }}
            >
              Dismiss
            </button>
          </div>
          <span>{sessionError}</span>
          {!state.tilawa.modelReady && (
            <div>
              <button
                type="button"
                className="btn-chip"
                onClick={onOpenModelModal}
              >
                Open 25 MB Model Download
              </button>
            </div>
          )}
        </section>
      )}

      {/* Mushaf Page Surface (supports touch pinch-to-zoom 20..40px & RTL swipe) */}
      <div
        className={`mushaf-spread-grid ${
          state.reader.dualPage ? 'dual' : ''
        }`}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
      >
        {renderSinglePageSheet(primaryPage)}
        {secondaryPage && renderSinglePageSheet(secondaryPage)}
      </div>

      {/* Nice-to-have: Word-level Tap Tajweed Rule Inspector */}
      {selectedWord && (
        <section
          className="card"
          style={{ padding: '12px 14px' }}
          aria-label="Word Tajweed inspector"
        >
          <div className="row-between">
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <span
                dir="rtl"
                style={{
                  fontFamily: 'UthmanicHafs, AmiriQuranLocal, serif',
                  fontSize: '24px',
                  padding: '2px 10px',
                  borderRadius: '12px',
                  background: 'var(--bg-subtle)',
                }}
              >
                {wordPlainText(selectedWord.word)}
              </span>
              <div>
                <div style={{ fontSize: '13px', fontWeight: 750 }}>
                  {selectedWord.surahName} {selectedWord.coord.surah}:
                  {selectedWord.coord.ayah} • Word #{selectedWord.coord.word}
                </div>
                <div style={{ fontSize: '11.5px', color: 'var(--ink-muted)' }}>
                  Tap any word to preview its Tajweed rules
                </div>
              </div>
            </div>
            <button
              type="button"
              className="icon-btn"
              onClick={() => setSelectedWord(null)}
              aria-label="Close word inspector"
            >
              <X size={15} />
            </button>
          </div>

          <div
            style={{
              marginTop: '10px',
              display: 'flex',
              flexDirection: 'column',
              gap: '6px',
            }}
          >
            {extractWordRules(selectedWord.word).length === 0 ? (
              <div style={{ fontSize: '12.5px', color: 'var(--ink-muted)' }}>
                Standard Uthmani articulation (no special elongation or nasal
                rule marked on this word).
              </div>
            ) : (
              extractWordRules(selectedWord.word).map((rule) => (
                <div
                  key={rule.code}
                  className="tajweed-on"
                  style={{
                    padding: '8px 10px',
                    borderRadius: '12px',
                    background: 'var(--bg-subtle)',
                    fontSize: '12.5px',
                  }}
                >
                  <div className="row-between">
                    <strong className={rule.cssClass}>{rule.nameEn}</strong>
                    <span
                      className={rule.cssClass}
                      style={{
                        fontFamily: 'AmiriLocal, serif',
                        fontSize: '14px',
                        fontWeight: 700,
                      }}
                    >
                      {rule.nameAr}
                    </span>
                  </div>
                  <div
                    style={{
                      color: 'var(--ink-muted)',
                      fontSize: '12px',
                      marginTop: '2px',
                    }}
                  >
                    {rule.description}
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      )}

      {/* Live Recitation Mistake / Pronunciation Stream Chips */}
      {notes.length > 0 && (
        <section className="card" style={{ padding: '12px 14px' }}>
          <div
            style={{
              fontSize: '12px',
              fontWeight: 750,
              marginBottom: '8px',
              color: 'var(--ink-muted)',
            }}
          >
            Live Tilawa Recitation &amp; Tajweed Feedback ({notes.length})
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            {notes.slice(-4).map((n) => (
              <div
                key={n.id}
                className="row-between"
                style={{
                  fontSize: '12.5px',
                  padding: '7px 10px',
                  borderRadius: '10px',
                  background: n.isPronunciation
                    ? 'var(--warn-soft)'
                    : 'var(--danger-soft)',
                }}
              >
                <span>
                  <strong>{n.label}</strong> at {n.location.surah}:
                  {n.location.ayah} (word {n.location.word})
                </span>
                <span className="badge tnum">
                  {Math.round(n.confidence * 100)}%
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Reader Bottom Dock: Tilawa Read-Along Mic + Demo + RTL Page Navigation */}
      <section className="reader-dock" aria-label="Read-along and page turn">
        <div className="mic-bar">
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <button
              type="button"
              className={`mic-fab ${
                sessionMode === 'mic' || sessionMode === 'demo'
                  ? 'recording'
                  : ''
              }`}
              onClick={handleToggleMic}
              disabled={sessionMode === 'loading'}
            >
              {sessionMode === 'mic' || sessionMode === 'demo' ? (
                <>
                  <MicOff size={17} /> Stop Tilawa
                </>
              ) : sessionMode === 'loading' ? (
                <>
                  <Mic size={17} /> Loading{' '}
                  {loadPct !== null ? `${loadPct}%` : 'AI…'}
                </>
              ) : (
                <>
                  <Mic size={17} /> Read-Along AI
                </>
              )}
            </button>

            {sessionMode === 'idle' && (
              <button
                type="button"
                className="btn-chip"
                onClick={handleToggleDemo}
                title="Simulate word-by-word recitation highlight on this page"
              >
                <Play size={14} /> Demo
              </button>
            )}
          </div>

          {/* Live Audio Level & Tracker Lock Pill */}
          {sessionMode !== 'idle' ? (
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'flex-end',
                gap: '4px',
              }}
            >
              <span className="badge accent tnum" style={{ fontSize: '11px' }}>
                {sessionMode === 'demo' ? 'Demo' : trackerState} •{' '}
                {Math.round(trackerConf * 100)}%
              </span>
              <div className="level-meter" title="16 kHz microphone input">
                <div
                  className="level-fill"
                  style={{ width: `${levelPct}%` }}
                />
              </div>
            </div>
          ) : (
            <span
              style={{
                fontSize: '11.5px',
                color: 'var(--ink-muted)',
                textAlign: 'right',
              }}
            >
              {state.tilawa.pronunciation
                ? 'Tajweed AI: ON'
                : 'Hifz Tracker: ON'}
            </span>
          )}
        </div>

        {/* RTL Mushaf Page Turn Row: Next Page is on the Left in Arabic Mushaf order */}
        <div
          className="row-between"
          style={{
            paddingTop: '8px',
            borderTop: '1px solid var(--border)',
          }}
        >
          <button
            type="button"
            className="btn-secondary tnum"
            onClick={() =>
              goToPage(pageNum + (state.reader.dualPage ? 2 : 1))
            }
          >
            <ChevronLeft size={16} />
            Next (p. {wrapMushafPage(pageNum + (state.reader.dualPage ? 2 : 1))})
          </button>

          <span
            className="tnum"
            style={{ fontSize: '12px', color: 'var(--ink-muted)' }}
          >
            {state.reader.fontPx}px
          </span>

          <button
            type="button"
            className="btn-secondary tnum"
            onClick={() =>
              goToPage(pageNum - (state.reader.dualPage ? 2 : 1))
            }
          >
            Prev (p. {wrapMushafPage(pageNum - (state.reader.dualPage ? 2 : 1))})
            <ChevronRight size={16} />
          </button>
        </div>
      </section>

      {/* Sheet 1: Tap-to-Jump Page (1-604), Surah (1-114), or Juz (1-30) */}
      {showJumpSheet && (
        <div
          className="sheet-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Jump to Page, Surah, or Juz"
          onClick={() => setShowJumpSheet(false)}
        >
          <div className="sheet-panel" onClick={(e) => e.stopPropagation()}>
            <div className="row-between">
              <strong style={{ fontSize: '17px' }}>Jump in Mushaf</strong>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setShowJumpSheet(false)}
              >
                <X size={16} />
              </button>
            </div>

            <div className="preset-row">
              {(['page', 'surah', 'juz'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  className={`preset-chip ${jumpTab === tab ? 'active' : ''}`}
                  onClick={() => setJumpTab(tab)}
                >
                  {tab === 'page'
                    ? 'Page (1–604)'
                    : tab === 'surah'
                    ? 'Surah (1–114)'
                    : 'Juz (1–30)'}
                </button>
              ))}
            </div>

            {jumpTab === 'page' && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const n = Number(pageInput);
                  if (Number.isFinite(n) && n >= 1 && n <= 604) {
                    goToPage(n);
                    setShowJumpSheet(false);
                  }
                }}
                style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}
              >
                <div style={{ display: 'flex', gap: '8px' }}>
                  <input
                    type="number"
                    min={1}
                    max={604}
                    value={pageInput}
                    onChange={(e) => setPageInput(e.target.value)}
                    placeholder="Page 1–604"
                    style={{
                      flex: 1,
                      height: '44px',
                      borderRadius: '14px',
                      border: '1px solid var(--border-strong)',
                      background: 'var(--bg-subtle)',
                      padding: '0 14px',
                      fontSize: '16px',
                      fontWeight: 700,
                    }}
                  />
                  <button type="submit" className="btn-primary">
                    Go
                  </button>
                </div>

                <input
                  type="range"
                  min={1}
                  max={604}
                  value={Number(pageInput) || pageNum}
                  onChange={(e) => setPageInput(e.target.value)}
                />

                <div className="preset-row">
                  <button
                    type="button"
                    className="btn-chip"
                    onClick={() => {
                      goToPage(state.cursorPage);
                      setShowJumpSheet(false);
                    }}
                  >
                    <BookOpen size={13} /> Daily Cursor (p. {state.cursorPage})
                  </button>
                  {[1, 2, 293, 582, 604].map((p) => (
                    <button
                      key={p}
                      type="button"
                      className="btn-chip tnum"
                      onClick={() => {
                        goToPage(p);
                        setShowJumpSheet(false);
                      }}
                    >
                      p. {p}
                    </button>
                  ))}
                </div>
              </form>
            )}

            {jumpTab === 'surah' && (
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '8px',
                }}
              >
                <input
                  type="search"
                  value={surahQuery}
                  onChange={(e) => setSurahQuery(e.target.value)}
                  placeholder="Search Surah (e.g. Kahf, 18, الملك)…"
                  style={{
                    height: '42px',
                    borderRadius: '12px',
                    border: '1px solid var(--border)',
                    background: 'var(--bg-subtle)',
                    padding: '0 12px',
                  }}
                />
                <div
                  style={{
                    maxHeight: '320px',
                    overflowY: 'auto',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '5px',
                  }}
                >
                  {filteredSurahs.map((s) => (
                    <button
                      key={s.number}
                      type="button"
                      onClick={() => {
                        goToPage(s.startPage);
                        setShowJumpSheet(false);
                      }}
                      className="row-between"
                      style={{
                        padding: '10px 12px',
                        borderRadius: '12px',
                        border: '1px solid var(--border)',
                        background: 'var(--bg-subtle)',
                        textAlign: 'left',
                      }}
                    >
                      <div>
                        <strong className="tnum">
                          {s.number}. {s.englishName}
                        </strong>
                        <div
                          style={{
                            fontSize: '11.5px',
                            color: 'var(--ink-muted)',
                          }}
                        >
                          {s.englishNameTranslation} • p. {s.startPage}
                        </div>
                      </div>
                      <span
                        style={{
                          fontFamily: 'AmiriLocal, serif',
                          fontSize: '18px',
                        }}
                      >
                        {s.name}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {jumpTab === 'juz' && (
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(5, minmax(0, 1fr))',
                  gap: '6px',
                }}
              >
                {Array.from({ length: 30 }, (_, idx) => {
                  const j = idx + 1;
                  const firstPg =
                    dataset.pages.find((pg) => pg.j === j)?.p ??
                    (j === 1 ? 1 : (j - 1) * 20 + 2);
                  return (
                    <button
                      key={j}
                      type="button"
                      className="btn-chip tnum"
                      style={{ justifyContent: 'center' }}
                      onClick={() => {
                        goToPage(firstPg);
                        setShowJumpSheet(false);
                      }}
                    >
                      Juz {j}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Sheet 2: Reader Typography, Font Size (20-40px), Script & Theme */}
      {showStyleSheet && (
        <div
          className="sheet-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Reader Appearance"
          onClick={() => setShowStyleSheet(false)}
        >
          <div className="sheet-panel" onClick={(e) => e.stopPropagation()}>
            <div className="row-between">
              <strong style={{ fontSize: '17px' }}>Reader Appearance</strong>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setShowStyleSheet(false)}
              >
                <X size={16} />
              </button>
            </div>

            <div>
              <div
                style={{
                  fontSize: '12.5px',
                  fontWeight: 700,
                  marginBottom: '8px',
                }}
              >
                Reading Surface Theme
              </div>
              <div className="preset-row">
                {(
                  [
                    { id: 'light', label: 'Light Daylight' },
                    { id: 'sepia', label: 'Sepia Mushaf' },
                    { id: 'dark', label: 'Dark Tahajjud' },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    className={`preset-chip ${
                      state.reader.theme === t.id ? 'active' : ''
                    }`}
                    onClick={() => onUpdateReader({ theme: t.id })}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="row-between" style={{ marginBottom: '6px' }}>
                <span style={{ fontSize: '12.5px', fontWeight: 700 }}>
                  Arabic Font Size (Pinch or Slide)
                </span>
                <span className="badge accent tnum">
                  {state.reader.fontPx} px
                </span>
              </div>
              <div
                style={{ display: 'flex', alignItems: 'center', gap: '10px' }}
              >
                <button
                  type="button"
                  className="step-btn"
                  onClick={() =>
                    onUpdateReader({
                      fontPx: Math.max(20, state.reader.fontPx - 2),
                    })
                  }
                >
                  A&minus;
                </button>
                <input
                  type="range"
                  min={20}
                  max={40}
                  value={state.reader.fontPx}
                  onChange={(e) =>
                    onUpdateReader({ fontPx: Number(e.target.value) })
                  }
                  style={{ flex: 1 }}
                />
                <button
                  type="button"
                  className="step-btn"
                  onClick={() =>
                    onUpdateReader({
                      fontPx: Math.min(40, state.reader.fontPx + 2),
                    })
                  }
                >
                  A+
                </button>
              </div>
            </div>

            <div>
              <div
                style={{
                  fontSize: '12.5px',
                  fontWeight: 700,
                  marginBottom: '8px',
                }}
              >
                Bundled Offline Mushaf Script (.woff2)
              </div>
              <div className="preset-row">
                <button
                  type="button"
                  className={`preset-chip ${
                    state.reader.fontFamily === 'uthmani' ? 'active' : ''
                  }`}
                  onClick={() => onUpdateReader({ fontFamily: 'uthmani' })}
                >
                  KFGQPC Uthmanic Script
                </button>
                <button
                  type="button"
                  className={`preset-chip ${
                    state.reader.fontFamily === 'amiri' ? 'active' : ''
                  }`}
                  onClick={() => onUpdateReader({ fontFamily: 'amiri' })}
                >
                  Amiri Quran
                </button>
              </div>
            </div>

            <div className="row-between">
              <div>
                <div style={{ fontSize: '13.5px', fontWeight: 700 }}>
                  Tajweed Color Spans
                </div>
                <div style={{ fontSize: '12px', color: 'var(--ink-muted)' }}>
                  Active word highlight uses a translucent wash so colors stay
                  intact
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={state.reader.showTajweedColors}
                className={`switch-btn ${
                  state.reader.showTajweedColors ? 'on' : ''
                }`}
                onClick={() =>
                  onUpdateReader({
                    showTajweedColors: !state.reader.showTajweedColors,
                  })
                }
              >
                <span className="switch-knob" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Sheet 3: Tajweed Color Legend */}
      {showLegendSheet && (
        <div
          className="sheet-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Tajweed Color Legend"
          onClick={() => setShowLegendSheet(false)}
        >
          <div className="sheet-panel" onClick={(e) => e.stopPropagation()}>
            <div className="row-between">
              <strong style={{ fontSize: '17px' }}>
                Tajweed Color Guide
              </strong>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setShowLegendSheet(false)}
              >
                <X size={16} />
              </button>
            </div>

            <div className="row-between">
              <span style={{ fontSize: '13px', fontWeight: 650 }}>
                Show Tajweed rule colors in Mushaf
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={state.reader.showTajweedColors}
                className={`switch-btn ${
                  state.reader.showTajweedColors ? 'on' : ''
                }`}
                onClick={() =>
                  onUpdateReader({
                    showTajweedColors: !state.reader.showTajweedColors,
                  })
                }
              >
                <span className="switch-knob" />
              </button>
            </div>

            <div
              className="tajweed-on"
              style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}
            >
              {TAJWEED_LEGEND_GROUPS.map((g) => {
                const rule = TAJWEED_RULES[g.sampleCode];
                return (
                  <div
                    key={g.key}
                    style={{
                      padding: '10px 12px',
                      borderRadius: '14px',
                      background: 'var(--bg-subtle)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '10px',
                    }}
                  >
                    <div>
                      <div
                        className={rule?.cssClass}
                        style={{ fontSize: '13.5px', fontWeight: 750 }}
                      >
                        {g.label}
                      </div>
                      <div
                        style={{
                          fontSize: '12px',
                          color: 'var(--ink-muted)',
                        }}
                      >
                        {g.detail}
                      </div>
                    </div>
                    <Square
                      size={16}
                      className={rule?.cssClass}
                      fill="currentColor"
                    />
                  </div>
                );
              })}
            </div>

            <div
              className="callout-box"
              style={{ flexDirection: 'row', alignItems: 'center', gap: '8px' }}
            >
              <Info size={16} color="var(--accent)" />
              <span>
                Tap any Arabic word on the Mushaf page to inspect its exact
                character-by-character Tajweed rule breakdown.
              </span>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
