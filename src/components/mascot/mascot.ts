// Chef mascot: one chibi 3D chef character, one looping video clip per state.
// Clips live in /public/mascot/<state>.mp4 (optionally also <state>.webm).

export type MascotState =
  | "idle" | "hello" | "cooking" | "tasting" | "waiting" | "celebrate" | "serving" | "sleep"
  | "feedback" | "vanakkam";

export const MASCOT_STATES: MascotState[] = [
  "idle", "hello", "cooking", "tasting", "waiting", "celebrate", "serving", "sleep", "feedback", "vanakkam",
];

/** States that play once and then hand back to the screen's resting state. */
export const ONE_SHOT: ReadonlySet<MascotState> = new Set(["hello", "celebrate", "serving", "vanakkam"]);

/** How long a one-shot clip may play before we move on, even if `ended` never fires. */
export const ONE_SHOT_MAX_MS = 10_000; // clips are ~8 s; only a safety net if a clip never reports "ended"

/** No interaction for this long → the chef falls asleep. */
export const SLEEP_AFTER_MS = 60_000;

export const mascotSrc = (state: MascotState, ext: "mp4" | "webm" = "mp4") => `/mascot/${state}.${ext}`;
