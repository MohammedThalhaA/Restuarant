"use client";

import { useCallback, useEffect, useState } from "react";
import type { MascotState } from "./mascot";
import { ONE_SHOT_MAX_MS, SLEEP_AFTER_MS } from "./mascot";

const WAKE_EVENTS = ["pointerdown", "keydown", "scroll", "touchstart"] as const;

/**
 * Decides which clip the chef plays.
 * - `resting` is the screen's normal state (e.g. cooking while the order is on the stove).
 * - `play(state)` runs a one-shot clip (hello, celebrate, serving) on top, then returns to resting.
 * - After 60 s without interaction the chef sleeps (only when `canSleep` — not while food is cooking);
 *   any interaction wakes him.
 * The page starts with a one-shot "hello".
 */
export function useMascot(resting: MascotState, { canSleep = true }: { canSleep?: boolean } = {}) {
  const [oneShot, setOneShot] = useState<MascotState | null>("hello");
  const [asleep, setAsleep] = useState(false);

  // inactivity → sleep, interaction → wake
  useEffect(() => {
    let timer = setTimeout(() => setAsleep(true), SLEEP_AFTER_MS);
    const wake = () => {
      setAsleep(false);
      clearTimeout(timer);
      timer = setTimeout(() => setAsleep(true), SLEEP_AFTER_MS);
    };
    WAKE_EVENTS.forEach((e) => window.addEventListener(e, wake, { passive: true }));
    return () => {
      clearTimeout(timer);
      WAKE_EVENTS.forEach((e) => window.removeEventListener(e, wake));
    };
  }, []);

  // safety net: a one-shot never blocks the resting state for long
  useEffect(() => {
    if (!oneShot) return;
    const t = setTimeout(() => setOneShot(null), ONE_SHOT_MAX_MS);
    return () => clearTimeout(t);
  }, [oneShot]);

  const play = useCallback((state: MascotState) => {
    setAsleep(false);
    setOneShot(state);
  }, []);

  const finish = useCallback(() => setOneShot(null), []);

  const state: MascotState = asleep && canSleep && !oneShot ? "sleep" : (oneShot ?? resting);
  return { state, play, finish };
}
