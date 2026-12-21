import type { CheckerEvent, EngineEvent, PositionEvent, WordRef } from "./tilawa-core/engine/index";

/**
 * Low-friction v5 recitation guard between Tilawa's streaming engine and the Mushaf UI:
 *
 * - Enforces `allowedSurahs` when scoped to a Surah or multi-Surah Wird.
 * - Snaps backward immediately on any locked repeat/review pass within the current Surah or already-visited range
 *   (mid-ayah or ayah-start) with zero extra confirmation delay.
 * - Only gates distant cross-Surah / far-forward relocations (`FAR_CONFIRM = 2` words) against stray speech.
 * - Never poisons or drops memorization / V5 Tajweed & Pronunciation findings after pauses or backward jumps.
 * - Resolves a shown mistake when the reciter rewinds to (or before) it and reads cleanly past it, while immediately
 *   superseding and re-alerting if the reciter makes the same or another mistake on the repeat attempt.
 */

export type WordInfo = WordRef & { start: number; end: number };

/** Forward moves within this many words are ordinary reading or small local skips. */
const NEAR_AHEAD = 6;
/** Backward moves within this many words or ayahs in the same Surah are intentional repeats/reviews (instant snap). */
const NEAR_BACK_WORDS = 40;
const NEAR_BACK_AYAHS = 12;
/** Ayah starts this many ayahs ahead are ordinary skips reported by the checker. */
const AYAH_AHEAD = 3;
/** Consecutive in-order locked words needed before a truly distant cross-Surah / far-forward move is shown. */
const FAR_CONFIRM = 2;
/** Plausibility window around the shown cursor for newly raised issues. */
const ISSUE_BEHIND = 4;
const ISSUE_AHEAD = 3;
/** Pronunciation & Tajweed judgments (V5 word verifier + delayed madd duration calibration) can arrive several words or during a waqf pause after the word was spoken. */
const PRONUNCIATION_ISSUE_BEHIND = 12;
/** In-order words past a skip that make it a mistake even before the engine confirms it. */
const SHOW_AFTER_WORDS = 3;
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
  shown: boolean;
  /** Position step counter at the time the issue was raised / last re-raised. */
  raisedSeq: number;
  /** After it was shown, the reciter went back to (or before) the word. */
  wentBack: boolean;
  /** Open when the tracker lost lock: requires engine confirmation before showing. */
  needsConfirm: boolean;
}

export class RecitationGuard {
  private readonly wordIdx = new Map<string, number>();
  private readonly ayahFirst = new Set<number>();
  private readonly ayahOf: number[] = [];
  /** Global word index of the shown position, null before the first lock. */
  private shown: number | null = null;
  /** Furthest global word index shown so far in this session. */
  private maxShown = -1;
  /** Candidate far move being confirmed. */
  private far: { at: number; count: number } | null = null;
  /** True only while the tracker explicitly reported `state === "lost"` and has not re-locked yet. */
  private lostLock = false;
  /** Increases with every accepted forward step: lets an issue know how far reading went since it was raised. */
  private seq = 0;
  private readonly tracked = new Map<string, Tracked>();
  private readonly blockedSurahIds = new Set<string>();
  /** The last forward jump of more than two words: where reading left off and where it landed. */
  private lastJump: { from: number; to: number } | null = null;
  private readonly words: WordInfo[];
  /** Allowed surahs on screen; places outside `allowedSurahs` are ignored unless free-jump (`null`). */
  private allowedSurahs: ReadonlySet<number> | null;

  constructor(words: WordInfo[], options: { surah?: number | ReadonlySet<number> | null } = {}) {
    this.words = words;
    if (typeof options.surah === "number") {
      this.allowedSurahs = new Set([options.surah]);
    } else if (options.surah instanceof Set) {
      this.allowedSurahs = options.surah;
    } else {
      this.allowedSurahs = null;
    }
    let a = -1;
    words.forEach((w, i) => {
      this.wordIdx.set(`${w.surah}:${w.ayah}:${w.word}`, i);
      const prev = words[i - 1];
      if (!prev || prev.surah !== w.surah || prev.ayah !== w.ayah) {
        a++;
        this.ayahFirst.add(i);
      }
      this.ayahOf.push(a);
    });
  }

  private idx(w: WordRef | null | undefined): number | undefined {
    return w ? this.wordIdx.get(`${w.surah}:${w.ayah}:${w.word}`) : undefined;
  }

  reset(): void {
    this.shown = null;
    this.maxShown = -1;
    this.far = null;
    this.lostLock = false;
    this.seq = 0;
    this.tracked.clear();
    this.blockedSurahIds.clear();
    this.lastJump = null;
  }

  push(ev: EngineEvent): EngineEvent[] {
    if (ev.type === "position") return this.position(ev);
    if (ev.type === "checker") return this.checker(ev);
    return [ev];
  }

  private isNear(from: number, to: number): boolean {
    const d = to - from;
    const sameSurah = this.words[from]?.surah === this.words[to]?.surah;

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

  private markLost(): void {
    for (const t of this.tracked.values()) {
      if (!t.shown) t.needsConfirm = true;
    }
    this.lostLock = true;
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

  private position(ev: PositionEvent): EngineEvent[] {
    if (ev.state !== "locked") {
      if (ev.state === "lost" && this.shown !== null) {
        this.markLost();
      }
      return [ev];
    }

    const at = this.idx(ev.observed[0]?.word ?? ev.expected);
    if (at === undefined) return [ev];

    if (this.allowedSurahs !== null && !this.allowedSurahs.has(this.words[at].surah)) {
      return [];
    }

    if (ev.hold !== "start") {
      this.lostLock = false;
    }

    if (this.shown === null) {
      this.shown = at;
      if (at > this.maxShown) this.maxShown = at;
      return [ev];
    }

    if (at === this.shown) {
      // Even when repeating the exact currently shown word (`span.start` restarted on `at`), mark `wentBack` on any shown mistake at `at`.
      const runStart = this.idx(ev.observed[0]?.span?.start);
      if (ev.hold !== "start" && runStart !== undefined && runStart <= at) {
        for (const t of this.tracked.values()) {
          if (t.shown && runStart <= t.to && at >= t.from) {
            // Only arm wentBack on same-word repeat if `span.start` explicitly restarted at `at`.
            if (runStart === at) t.wentBack = true;
          }
        }
      }
      return [ev];
    }

    if (!this.isNear(this.shown, at)) {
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

    const forward = at > prev && at - prev <= 3;
    if (at - prev > 2) {
      this.lastJump = { from: prev, to: at };
    }
    if (forward && ev.hold !== "start") {
      this.seq++;
    }

    const out: EngineEvent[] = [ev];
    out.push(...this.review(prev, at, this.idx(ev.observed[0]?.span?.start)));
    return out;
  }

  /** After the position moved from `prev` to `at`: show issues reading has passed, or resolve self-corrected ones. */
  private review(prev: number, at: number, runStart: number | undefined): EngineEvent[] {
    const out: EngineEvent[] = [];
    for (const t of [...this.tracked.values()]) {
      if (!t.shown) {
        if (t.engineState === "resolved" || t.engineState === "uncertain") {
          this.tracked.delete(t.id);
          continue;
        }
        const past = this.seq - t.raisedSeq;
        const skip = t.last.errorClass === "omitted_word" || t.last.errorClass === "skipped_passage";
        const skipThreshold = t.last.due ? 2 : SHOW_AFTER_WORDS;
        const ready =
          t.engineState === "confirmed"
            ? past >= 1 || at > t.to
            : skip && !t.needsConfirm && past >= skipThreshold;
        if (!this.lostLock && at > t.to && ready) {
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
      if (ev.state === "resolved") {
        this.tracked.delete(ev.id);
        return existing.shown ? [{ ...ev, state: "resolved" }] : [];
      }
      if (ev.state === "uncertain") {
        if (!existing.shown) this.tracked.delete(ev.id);
        return [];
      }
      // Refresh `[from, to]` if the checker refined a suspected `skipped_passage` into a single-word `wrong_word` / `omitted_word`!
      if (ev.errorClass !== "skipped_passage") {
        const updatedRange = this.range(ev);
        if (updatedRange) {
          existing.from = updatedRange[0];
          existing.to = updatedRange[1];
        }
      }
      existing.last = { ...ev, state: existing.shown ? "confirmed" : ev.state };
      if (existing.shown) {
        existing.wentBack = false;
        return [];
      }
      // If a tracked memorization suspicion just became confirmed and the reciter is already past (or on/past) the word, show it immediately!
      if (ev.state === "confirmed" && !this.lostLock && this.shown !== null && this.shown >= existing.to) {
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

    let [from, to] = r;
    const here = this.shown;
    const isPronOrTajweed = isPronunciationOrTajweedErrorClass(ev.errorClass);

    if (isPronOrTajweed) {
      if (ev.state !== "confirmed") return [];
      const pronPlausible =
        !this.lostLock &&
        here !== null &&
        to >= here - PRONUNCIATION_ISSUE_BEHIND &&
        from <= here + ISSUE_AHEAD;
      if (!pronPlausible) return [];

      const out: EngineEvent[] = this.supersedeOverlappingShown(from, to);
      const confirmedEv: CheckerEvent = { ...ev, state: "confirmed" };
      this.tracked.set(ev.id, {
        id: ev.id,
        from,
        to,
        last: confirmedEv,
        engineState: "confirmed",
        shown: true,
        raisedSeq: this.seq,
        wentBack: false,
        needsConfirm: false,
      });
      out.push(confirmedEv);
      return out;
    }

    // Memorization mistakes (`wrong_word`, `omitted_word`, `added_word`, `skipped_passage`)
    const skip = ev.errorClass === "omitted_word" || ev.errorClass === "skipped_passage";
    const jump = this.lastJump;
    const skipOfJump =
      skip &&
      here !== null &&
      jump !== null &&
      from >= jump.from - 1 &&
      from <= jump.from + 2 &&
      jump.to <= here;
    if (skipOfJump && ev.errorClass === "skipped_passage" && to < jump!.to - 1) {
      to = jump!.to - 1;
      const a = this.words[from];
      const b = this.words[to];
      ev = {
        ...ev,
        location: {
          surah: a.surah,
          ayah: a.ayah,
          word: a.word,
          from: { surah: a.surah, ayah: a.ayah, word: a.word },
          to: { surah: b.surah, ayah: b.ayah, word: b.word },
        } as unknown as WordRef,
      };
    }

    const plausible =
      !this.lostLock &&
      here !== null &&
      (skipOfJump || (to >= here - ISSUE_BEHIND && from <= here + ISSUE_AHEAD));
    if (!plausible) return [];

    // Cancel pending self-correction on any overlapping shown mark while a new suspicion/confirmation is active there.
    for (const o of this.tracked.values()) {
      if (o.shown && o.from <= to && from <= o.to) {
        o.wentBack = false;
      }
    }

    const showImmediately = ev.state === "confirmed" && here !== null && here >= to;
    const out: EngineEvent[] = showImmediately ? this.supersedeOverlappingShown(from, to) : [];
    const trackedEv: CheckerEvent = showImmediately ? { ...ev, state: "confirmed" } : ev;
    this.tracked.set(ev.id, {
      id: ev.id,
      from,
      to,
      last: trackedEv,
      engineState: ev.state,
      shown: showImmediately,
      raisedSeq: this.seq,
      wentBack: false,
      needsConfirm: false,
    });
    if (showImmediately) {
      out.push(trackedEv);
    }
    return out;
  }
}
