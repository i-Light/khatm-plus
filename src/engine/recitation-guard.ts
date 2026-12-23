import type {
  CheckerEvent,
  EngineEvent,
  PositionEvent,
  WordRef,
} from "./tilawa-core/engine/index";

/**
 * Calibrated v5 recitation guard between Tilawa's streaming engine and the Mushaf UI:
 *
 * - Enforces `allowedSurahs` when scoped to a Surah or multi-Surah Wird (dynamically updatable via `setAllowedSurahs`
 *   without resetting the live session or Zipformer states).
 * - Snaps backward immediately on any locked repeat/review pass within the current Surah or already-visited range
 *   (mid-ayah or ayah-start) with zero extra confirmation delay.
 * - Gates distant cross-Surah / far-forward relocations (`FAR_CONFIRM = 2` words) against stray speech.
 * - NEVER fabricates unconfirmed `suspected` or `uncertain` findings: only posterior-verified `state === "confirmed"`
 *   findings and posterior-certified `due === true` omissions (`readOnPast` + `sureOf(o)`) are shown.
 * - Resolves a shown mistake when the reciter rewinds to (or before) it and reads cleanly past it, while immediately
 *   superseding and re-alerting if the reciter makes a confirmed mistake on the repeat attempt.
 */

export type WordInfo = WordRef & { start: number; end: number };

/** Forward moves within this many words are ordinary reading or small local skips. */
const NEAR_AHEAD = 6;
/** Backward moves within this many words or ayahs in the same Surah are intentional repeats/reviews (instant snap). */
const NEAR_BACK_WORDS = 40;
const NEAR_BACK_AYAHS = 12;
/** Ayah starts this many ayahs ahead are ordinary skips reported by the checker. */
const AYAH_AHEAD = 3;
/** Consecutive in-order locked words needed before a distant cross-Surah / far-forward move is shown. */
const FAR_CONFIRM = 2;
/** Words past a shown mark, after going back to it cleanly without a new mistake, that confirm self-correction. */
const CORRECTED_AFTER_WORDS = 2;

const MEMORIZATION_ERROR_CLASSES = new Set<string>([
  "wrong_word",
  "omitted_word",
  "added_word",
  "skipped_passage",
]);

export function isPronunciationOrTajweedErrorClass(errorClass: string): boolean {
  return Boolean(errorClass) && !MEMORIZATION_ERROR_CLASSES.has(errorClass);
}

interface Tracked {
  id: string;
  from: number;
  to: number;
  last: CheckerEvent;
  engineState: string;
  due: boolean;
  shown: boolean;
  /** After it was shown, the reciter went back to (or before) the word. */
  wentBack: boolean;
}

export class RecitationGuard {
  private readonly wordIdx = new Map<string, number>();
  private readonly ayahFirst = new Set<number>();
  private readonly ayahOf: number[] = [];
  private readonly maxAyahBySurah = new Map<number, number>();
  /** Global word index of the shown position, null before the first lock. */
  private shown: number | null = null;
  /** Furthest global word index shown so far in this session. */
  private maxShown = -1;
  /** Candidate far move being confirmed. */
  private far: { at: number; count: number } | null = null;
  /** True only while the tracker explicitly reported `state === "lost"` and has not re-locked yet. */
  private lostLock = false;
  private readonly tracked = new Map<string, Tracked>();
  private readonly blockedSurahIds = new Set<string>();
  private readonly words: WordInfo[];
  /** Allowed surahs on screen; places outside `allowedSurahs` are ignored unless free-jump (`null`). */
  private allowedSurahs: ReadonlySet<number> | null = null;
  /** Pure recitation following mode: suppresses all checker events. */
  private readonly pureFollowing: boolean;
  /** Block all distant (>1 ayah / cross-Surah) moves until explicitly confirmed via `authorizeConfirmedJump()`. */
  private readonly gatedJumps: boolean;
  private jumpAuthorizedOnce = false;
  /** Live visible viewport anchor ayah for initial lock disambiguation. */
  private viewportAnchor: { surah: number; ayah: number } | null = null;

  constructor(
    words: WordInfo[],
    options: {
      surah?: number | ReadonlySet<number> | null;
      pureFollowing?: boolean;
      gatedJumps?: boolean;
      viewportAnchor?: { surah: number; ayah: number } | null;
    } = {},
  ) {
    this.words = words;
    this.pureFollowing = options.pureFollowing === true;
    this.gatedJumps = options.gatedJumps ?? this.pureFollowing;
    this.viewportAnchor = options.viewportAnchor ?? null;
    this.setAllowedSurahs(options.surah);
    let a = -1;
    words.forEach((w, i) => {
      this.wordIdx.set(`${w.surah}:${w.ayah}:${w.word}`, i);
      const prevMax = this.maxAyahBySurah.get(w.surah) ?? 0;
      if (w.ayah > prevMax) this.maxAyahBySurah.set(w.surah, w.ayah);
      const prev = words[i - 1];
      if (!prev || prev.surah !== w.surah || prev.ayah !== w.ayah) {
        a++;
        this.ayahFirst.add(i);
      }
      this.ayahOf.push(a);
    });
  }

  setAllowedSurahs(surah?: number | ReadonlySet<number> | null): void {
    if (typeof surah === "number") {
      this.allowedSurahs = new Set([surah]);
    } else if (surah instanceof Set) {
      this.allowedSurahs = new Set(surah);
    } else {
      this.allowedSurahs = null;
    }
    this.blockedSurahIds.clear();
  }

  setViewportAnchor(anchor?: { surah: number; ayah: number } | null): void {
    this.viewportAnchor = anchor ?? null;
  }

  authorizeConfirmedJump(targetSurah?: number): void {
    this.jumpAuthorizedOnce = true;
    this.far = null;
    if (
      targetSurah !== undefined &&
      this.allowedSurahs !== null &&
      !this.allowedSurahs.has(targetSurah)
    ) {
      const expanded = new Set(this.allowedSurahs);
      expanded.add(targetSurah);
      this.allowedSurahs = expanded;
    }
  }

  private idx(w: WordRef | null | undefined): number | undefined {
    return w ? this.wordIdx.get(`${w.surah}:${w.ayah}:${w.word}`) : undefined;
  }

  reset(): void {
    this.shown = null;
    this.maxShown = -1;
    this.far = null;
    this.lostLock = false;
    this.jumpAuthorizedOnce = false;
    this.tracked.clear();
    this.blockedSurahIds.clear();
  }

  push(ev: EngineEvent): EngineEvent[] {
    if (ev.type === "position") return this.position(ev);
    if (ev.type === "checker") return this.pureFollowing ? [] : this.checker(ev);
    if (ev.type === "jump_proposal") return [ev];
    return [ev];
  }

  private isNear(from: number, to: number, runStart?: number): boolean {
    const d = to - from;
    const fromW = this.words[from];
    const toW = this.words[to];
    const sameSurah = fromW?.surah === toW?.surah;

    if (this.pureFollowing && this.gatedJumps && fromW && toW) {
      if (sameSurah) {
        const da = toW.ayah - fromW.ayah;
        if (da === 0 || da === 1) return true;
        if (da === -1 && from - to <= 28) return true;
        return false;
      }
      const maxAy = this.maxAyahBySurah.get(fromW.surah) ?? 1;
      if (
        toW.surah === fromW.surah + 1 &&
        fromW.ayah >= Math.max(1, maxAy - 1) &&
        toW.ayah <= 2 &&
        toW.word <= 4
      ) {
        return true;
      }
      return false;
    }

    if (this.pureFollowing && toW) {
      const da = this.ayahOf[to] - this.ayahOf[from];
      // Immediate 1-word snap for repeats within the same or previous ayah (<= 24 words back).
      if (d < 0 && sameSurah && d >= -24 && da >= -1) return true;
      // Immediate 1-word snap for forward reading/skips within 8 words or starting nearby ayahs.
      if (d >= 0 && sameSurah) {
        if (d <= 8) return true;
        if (this.ayahFirst.has(to) && da <= 10) return true;
      }
      // Immediate snap onto an earlier ayah's opening word (intentional verse-start review).
      if (d < 0 && sameSurah && this.ayahFirst.has(to) && da >= -18) return true;
      // Tracker already verified >= 2 contiguous words at the new destination inside the active Surah or Wird scope — no double FAR_CONFIRM delay!
      const inScopedSurah = sameSurah || (this.allowedSurahs !== null && this.allowedSurahs.has(toW.surah));
      if (inScopedSurah && runStart !== undefined && to - runStart >= 1) {
        return true;
      }
      // Smooth consecutive Surah transition (e.g. finishing a Surah into the next Surah's opening).
      if (fromW && toW.surah === fromW.surah + 1 && toW.ayah <= 2 && toW.word <= 2) {
        return true;
      }
      // Landing on an ayah start (or >=2-word run) right where the reader manually scrolled the viewport.
      if (
        this.viewportAnchor &&
        (this.ayahFirst.has(to) || (runStart !== undefined && to - runStart >= 1)) &&
        toW.surah === this.viewportAnchor.surah &&
        Math.abs(toW.ayah - this.viewportAnchor.ayah) <= 18
      ) {
        return true;
      }
      return false;
    }

    // Any backward review/repeat within the same Surah (mid-ayah or earlier ayah) or onto already-shown text is immediate.
    if (d < 0 && sameSurah) {
      const da = this.ayahOf[to] - this.ayahOf[from];
      if (d >= -NEAR_BACK_WORDS || da >= -NEAR_BACK_AYAHS || to <= this.maxShown) {
        return true;
      }
    }

    if (d >= 0 && d <= NEAR_AHEAD) return true;

    // Starting the next ayah or skipping an ayah or two ahead: ayah starts nearby are ordinary places to land.
    if (this.ayahFirst.has(to)) {
      const da = this.ayahOf[to] - this.ayahOf[from];
      if (da >= -NEAR_BACK_AYAHS && da <= AYAH_AHEAD) return true;
    }
    return false;
  }

  /** Supersede any existing shown mistake overlapping `[from, to]` when a new confirmed mistake lands on the same word(s). */
  private supersedeOverlappingShown(from: number, to: number, excludeId?: string): EngineEvent[] {
    const resolvedOut: EngineEvent[] = [];
    for (const [id, o] of [...this.tracked.entries()]) {
      if (id === excludeId) continue;
      if (o.from <= to && from <= o.to) {
        this.tracked.delete(id);
        if (o.shown) {
          resolvedOut.push({ ...o.last, state: "resolved" });
        }
      }
    }
    return resolvedOut;
  }

  private isReadyToShow(t: Tracked, at: number): boolean {
    if (this.lostLock) return false;
    if (isPronunciationOrTajweedErrorClass(t.last.errorClass)) {
      return t.engineState === "confirmed" && t.from <= at + 2 && t.to >= at - 14;
    }
    if (t.engineState === "confirmed") {
      return at >= t.to || t.from <= at + 1;
    }
    // Omissions may only surface ahead of two-ayah confirmation when `checker.ts` explicitly certified `due: true`
    // (`readOnPast` + posterior `sureOf(o)`). Raw unverified `suspected` events never surface.
    const isSkip = t.last.errorClass === "omitted_word" || t.last.errorClass === "skipped_passage";
    return isSkip && t.due && t.engineState === "suspected" && at > t.to;
  }

  private position(ev: PositionEvent): EngineEvent[] {
    if (ev.state !== "locked") {
      if (ev.state === "lost" && this.shown !== null) {
        this.lostLock = true;
      }
      return [ev];
    }

    const at = this.idx(ev.observed[0]?.word ?? ev.expected);
    if (at === undefined) return [ev];

    if (this.jumpAuthorizedOnce) {
      this.jumpAuthorizedOnce = false;
      const targetSurah = this.words[at].surah;
      if (this.allowedSurahs !== null && !this.allowedSurahs.has(targetSurah)) {
        const expanded = new Set(this.allowedSurahs);
        expanded.add(targetSurah);
        this.allowedSurahs = expanded;
      }
      const prev = this.shown;
      this.far = null;
      this.lostLock = false;
      this.shown = at;
      if (at > this.maxShown) this.maxShown = at;
      const out: EngineEvent[] = [ev];
      if (prev !== null) {
        out.push(...this.review(prev, at, this.idx(ev.observed[0]?.span?.start)));
      }
      return out;
    }

    if (this.allowedSurahs !== null && !this.allowedSurahs.has(this.words[at].surah)) {
      return [];
    }

    if (ev.hold !== "start") {
      this.lostLock = false;
    }

    if (this.shown === null) {
      this.shown = at;
      if (at > this.maxShown) this.maxShown = at;
      const out: EngineEvent[] = [ev];
      out.push(...this.review(at, at, this.idx(ev.observed[0]?.span?.start)));
      return out;
    }

    if (at === this.shown) {
      const runStart = this.idx(ev.observed[0]?.span?.start);
      if (ev.hold !== "start" && runStart !== undefined && runStart <= at) {
        for (const t of this.tracked.values()) {
          if (t.shown && runStart <= t.to && at >= t.from && runStart === at) {
            t.wentBack = true;
          }
        }
      }
      return [ev];
    }

    const runStart = this.idx(ev.observed[0]?.span?.start);
    if (!this.isNear(this.shown, at, runStart)) {
      if (this.pureFollowing && this.gatedJumps) {
        this.far = null;
        return [];
      }
      // Distant move (e.g., cross-Surah free jump): confirm over 2 consecutive locked words.
      if (this.far && at > this.far.at && at - this.far.at <= 3) {
        this.far = { at, count: this.far.count + 1 };
      } else if (!this.far || at !== this.far.at) {
        this.far = { at, count: 1 };
      }
      if (this.far.count < FAR_CONFIRM) return [];
      const prev = this.shown;
      this.far = null;
      this.lostLock = false;
      this.shown = at;
      if (at > this.maxShown) this.maxShown = at;
      const out: EngineEvent[] = [ev];
      out.push(...this.review(prev, at, this.idx(ev.observed[0]?.span?.start)));
      return out;
    }

    this.far = null;
    const prev = this.shown;
    this.shown = at;
    if (at > this.maxShown) this.maxShown = at;

    const out: EngineEvent[] = [ev];
    out.push(...this.review(prev, at, this.idx(ev.observed[0]?.span?.start)));
    return out;
  }

  /** After the position moved from `prev` to `at`: show posterior-verified issues, or resolve self-corrected ones. */
  private review(prev: number, at: number, runStart: number | undefined): EngineEvent[] {
    const out: EngineEvent[] = [];
    for (const t of [...this.tracked.values()]) {
      if (!t.shown) {
        if (t.engineState === "resolved" || t.engineState === "uncertain") {
          this.tracked.delete(t.id);
          continue;
        }
        if (this.isReadyToShow(t, at)) {
          out.push(...this.supersedeOverlappingShown(t.from, t.to, t.id));
          t.shown = true;
          t.wentBack = false;
          const confirmedEv: CheckerEvent = { ...t.last, state: "confirmed" };
          t.last = confirmedEv;
          out.push(confirmedEv);
        }
        continue;
      }

      // Went back over the word: landed on or before it, or started a run on or before it.
      if (at < prev && (at <= t.to || (runStart !== undefined && runStart <= t.from))) {
        t.wentBack = true;
      }
      if (t.wentBack && !this.lostLock && at >= t.to + CORRECTED_AFTER_WORDS) {
        this.tracked.delete(t.id);
        out.push({ ...t.last, state: "resolved" });
      }
    }
    return out;
  }

  private range(ev: CheckerEvent): [number, number] | null {
    const loc = ev.location as unknown as WordRef & { from?: WordRef; to?: WordRef };
    const from = this.idx(loc.from ?? loc);
    const to = this.idx(loc.to ?? loc.from ?? loc);
    if (from === undefined || to === undefined) return null;
    return [Math.min(from, to), Math.max(from, to)];
  }

  private checker(ev: CheckerEvent): EngineEvent[] {
    if (this.blockedSurahIds.has(ev.id)) return [];

    const existing = this.tracked.get(ev.id);
    if (existing) {
      existing.engineState = ev.state;
      if (ev.due) existing.due = true;

      if (ev.state === "resolved" || ev.state === "uncertain") {
        this.tracked.delete(ev.id);
        return existing.shown ? [{ ...existing.last, ...ev, state: "resolved" }] : [];
      }

      const updatedRange = this.range(ev);
      if (updatedRange) {
        existing.from = updatedRange[0];
        existing.to = updatedRange[1];
      }
      existing.last = { ...ev, state: existing.shown ? "confirmed" : ev.state };
      if (existing.shown) {
        existing.wentBack = false;
        return [];
      }
      if (this.shown !== null && this.isReadyToShow(existing, this.shown)) {
        const out: EngineEvent[] = this.supersedeOverlappingShown(existing.from, existing.to, existing.id);
        existing.shown = true;
        existing.wentBack = false;
        const confirmedEv: CheckerEvent = { ...ev, state: "confirmed" };
        existing.last = confirmedEv;
        out.push(confirmedEv);
        return out;
      }
      return [];
    }

    if (ev.state === "resolved" || ev.state === "uncertain") return [];
    const r = this.range(ev);
    if (!r) return [];

    if (this.allowedSurahs !== null && !this.allowedSurahs.has(this.words[r[0]].surah)) {
      this.blockedSurahIds.add(ev.id);
      return [];
    }

    const [from, to] = r;
    const isPronOrTajweed = isPronunciationOrTajweedErrorClass(ev.errorClass);
    if (isPronOrTajweed) {
      if (ev.state !== "confirmed") return [];
      if (this.shown !== null && (from > this.shown + 2 || to < this.shown - 14)) {
        return [];
      }
    }

    // Only cancel pending self-correction on an overlapping shown mark when a new confirmed/due issue arrives there.
    if (ev.state === "confirmed" || ev.due) {
      for (const o of this.tracked.values()) {
        if (o.shown && o.from <= to && from <= o.to) {
          o.wentBack = false;
        }
      }
    }

    const entry: Tracked = {
      id: ev.id,
      from,
      to,
      last: ev,
      engineState: ev.state,
      due: Boolean(ev.due),
      shown: false,
      wentBack: false,
    };

    const showNow =
      !this.lostLock &&
      this.shown !== null &&
      this.isReadyToShow(entry, this.shown);

    const out: EngineEvent[] = showNow ? this.supersedeOverlappingShown(from, to) : [];
    if (showNow) {
      const confirmedEv: CheckerEvent = { ...ev, state: "confirmed" };
      entry.last = confirmedEv;
      entry.shown = true;
      out.push(confirmedEv);
    }
    this.tracked.set(ev.id, entry);
    return out;
  }
}
