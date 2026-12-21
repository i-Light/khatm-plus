import { afterEach, describe, expect, it, vi } from "vitest";
import {
  isSystemAudioCaptureSupported,
  TilawaWebEngine,
} from "../engine/tilawaWebEngine";
import { getVoiceModeShortBadge } from "../components/VoiceAudioSourceModal";

describe("Windows + Mic Group Audio Source Mode (Discord Halaqah)", () => {
  const originalNavigator = globalThis.navigator;

  afterEach(() => {
    vi.restoreAllMocks();
    Object.defineProperty(globalThis, "navigator", {
      value: originalNavigator,
      configurable: true,
    });
  });

  it("detects desktop system audio capture support when getDisplayMedia is available on desktop UA", () => {
    Object.defineProperty(globalThis, "navigator", {
      value: {
        userAgent:
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36",
        mediaDevices: {
          getDisplayMedia: vi.fn(),
          getUserMedia: vi.fn(),
        },
      },
      configurable: true,
    });

    expect(isSystemAudioCaptureSupported()).toBe(true);

    const engine = new TilawaWebEngine();
    engine.setAudioInputMode("mic+system");
    expect(engine.getState().audioInputMode).toBe("mic+system");
    expect(engine.getEffectiveAudioInputMode()).toBe("mic+system");

    engine.setAudioInputMode("system");
    expect(engine.getState().audioInputMode).toBe("system");
    expect(engine.getEffectiveAudioInputMode()).toBe("system");
  });

  it("falls back safely to mic-only on mobile user agents even if getDisplayMedia stub exists", () => {
    Object.defineProperty(globalThis, "navigator", {
      value: {
        userAgent:
          "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/131.0.0.0 Mobile Safari/537.36",
        mediaDevices: {
          getDisplayMedia: vi.fn(),
          getUserMedia: vi.fn(),
        },
      },
      configurable: true,
    });

    expect(isSystemAudioCaptureSupported()).toBe(false);

    const engine = new TilawaWebEngine();
    engine.setAudioInputMode("mic+system");
    expect(engine.getState().audioInputMode).toBe("mic");
    expect(engine.getEffectiveAudioInputMode()).toBe("mic");
  });

  it("stores preferred microphone device ID and formats localized mode badges cleanly", () => {
    const engine = new TilawaWebEngine();
    engine.setSelectedMicDeviceId("  usb-headset-mic-1  ");
    expect(engine.getState().selectedMicDeviceId).toBe("usb-headset-mic-1");
    engine.setSelectedMicDeviceId("");
    expect(engine.getState().selectedMicDeviceId).toBe("");

    expect(getVoiceModeShortBadge("mic", true)).toBeNull();
    expect(getVoiceModeShortBadge("mic+system", true)).toBe("مايك + ويندوز");
    expect(getVoiceModeShortBadge("system", false)).toBe("Win Audio");
  });
});
