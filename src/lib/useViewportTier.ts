import { useEffect, useState } from "react";

export interface ViewportTier {
  width: number;
  height: number;
  /** Phone & compact handsets (<= 768px) */
  isMobile: boolean;
  /** Tablet / narrow split-window (769px .. 1039px) */
  isTablet: boolean;
  /** Full desktop shell with persistent sidebar rail & multi-column layouts (>= 1040px) */
  isDesktop: boolean;
  /** Wide enough for side-by-side Quran Reader + Docked Tafsir/Word Inspector (>= 1100px) */
  isDesktopInspector: boolean;
  /** Expansive desktop monitor (>= 1340px) */
  isWideDesktop: boolean;
}

export function resolveViewportTier(width: number, height: number): ViewportTier {
  const safeW = Math.max(280, Math.round(width || 1280));
  const safeH = Math.max(320, Math.round(height || 800));
  return {
    width: safeW,
    height: safeH,
    isMobile: safeW <= 768,
    isTablet: safeW > 768 && safeW < 1040,
    isDesktop: safeW >= 1040,
    isDesktopInspector: safeW >= 1100,
    isWideDesktop: safeW >= 1340,
  };
}

export function useViewportTier(): ViewportTier {
  const [tier, setTier] = useState<ViewportTier>(() =>
    typeof window !== "undefined"
      ? resolveViewportTier(window.innerWidth, window.innerHeight)
      : resolveViewportTier(1280, 800)
  );

  useEffect(() => {
    if (typeof window === "undefined") return;
    let rafId = 0;
    const onResize = () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        setTier((prev) => {
          const next = resolveViewportTier(window.innerWidth, window.innerHeight);
          if (
            prev.width === next.width &&
            prev.height === next.height &&
            prev.isDesktop === next.isDesktop
          ) {
            return prev;
          }
          return next;
        });
      });
    };
    window.addEventListener("resize", onResize);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", onResize);
    };
  }, []);

  return tier;
}

/**
 * Returns true when a keyboard event originates from an editable control
 * so single-key desktop shortcuts never interfere with typing.
 */
export function isEditableEventTarget(target: EventTarget | null): boolean {
  if (!target || typeof target !== "object") return false;
  const el = target as {
    tagName?: unknown;
    type?: unknown;
    isContentEditable?: unknown;
  };
  if (typeof el.tagName !== "string") return false;
  const tag = el.tagName.toUpperCase();
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") {
    const type = typeof el.type === "string" ? el.type.toLowerCase() : "";
    return type !== "button" && type !== "checkbox" && type !== "radio";
  }
  return Boolean(el.isContentEditable);
}
