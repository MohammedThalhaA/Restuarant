"use client";

import { useEffect, useRef, useState } from "react";
import type { MascotState } from "./mascot";
import { ONE_SHOT, mascotSrc } from "./mascot";

interface Props {
  state: MascotState;
  /** Clips that exist in /public/mascot (listed by the server). */
  clips: readonly MascotState[];
  /** Called when a one-shot clip (hello, celebrate, serving) has finished. */
  onOneShotEnd: () => void;
  /** Shown while a clip for this state does not exist yet. */
  fallback: React.ReactNode;
}

/**
 * Plays the chef mascot: round crop, muted, autoplay.
 *
 * Every clip starts and ends on the same base pose, so:
 * - all clips are loaded up front and stacked; only the active one is visible,
 * - a running action is allowed to FINISH before switching (the cut is then invisible),
 * - only urgent changes cut in right away: a one-shot (hello / celebrate / serving)
 *   or waking up from sleep.
 */
export function ChefMascot({ state, clips, onOneShotEnd, fallback }: Props) {
  const refs = useRef(new Map<MascotState, HTMLVideoElement>());
  const has = (s: MascotState) => clips.includes(s);

  const [shown, setShown] = useState<MascotState | null>(has(state) ? state : null);
  const [clipEnded, setClipEnded] = useState(false);
  const wantedRef = useRef(state);
  useEffect(() => {
    wantedRef.current = state;
  }, [state]);

  // Decide (during render) whether to switch now or let the current action finish.
  const next = has(state) ? state : null;
  if (next !== shown) {
    const urgent = shown === null || next === null || ONE_SHOT.has(state) || shown === "sleep";
    if (urgent || clipEnded) {
      setShown(next);
      if (clipEnded) setClipEnded(false);
    }
  }

  // Start the shown clip from the beginning; pause the rest on their first frame.
  useEffect(() => {
    refs.current.forEach((video, s) => {
      if (s === shown) {
        video.currentTime = 0;
        void video.play().catch(() => {});
      } else {
        video.pause();
        video.currentTime = 0;
      }
    });
  }, [shown]);

  // A one-shot whose clip is missing ends right away.
  useEffect(() => {
    if (ONE_SHOT.has(state) && !has(state)) onOneShotEnd();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  const handleEnded = (s: MascotState) => {
    if (s !== shown) return;
    if (ONE_SHOT.has(s)) {
      // hand back to the resting state; switch as soon as the parent tells us what it is
      setClipEnded(true);
      onOneShotEnd();
      return;
    }
    if (wantedRef.current === s) {
      // same action again: seamless replay
      const v = refs.current.get(s);
      if (v) {
        v.currentTime = 0;
        void v.play().catch(() => {});
      }
    } else {
      setClipEnded(true);
    }
  };

  return (
    <>
      <span
        className="absolute inset-0 transition-opacity duration-300"
        style={{ opacity: shown === null ? 1 : 0 }}
        aria-hidden={shown !== null}
      >
        {fallback}
      </span>
      {clips.map((s) => (
        <video
          key={s}
          ref={(el) => {
            if (el) refs.current.set(s, el);
            else refs.current.delete(s);
          }}
          className="absolute inset-0 h-full w-full object-cover"
          style={{ opacity: s === shown ? 1 : 0, transition: "opacity 120ms linear" }}
          src={mascotSrc(s)}
          muted
          playsInline
          preload="auto"
          disablePictureInPicture
          aria-hidden="true"
          onEnded={() => handleEnded(s)}
        />
      ))}
    </>
  );
}
