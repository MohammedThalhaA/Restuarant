// The restaurant's calendar. Servers (Vercel) run on UTC, but "today's sales" must reset at
// midnight in the restaurant's own time zone. India has no daylight saving, so a fixed
// offset is enough: set RESTAURANT_UTC_OFFSET_MINUTES for another country (default +5:30).

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const OFFSET = (Number(process.env.RESTAURANT_UTC_OFFSET_MINUTES) || 330) * MIN;

/** Midnight (restaurant time) of the day containing `ms`. */
export const startOfDay = (ms = Date.now()) => Math.floor((ms + OFFSET) / DAY) * DAY - OFFSET;

/** Start of the restaurant-time hour containing `ms`. */
export const startOfHour = (ms = Date.now()) => {
  const day = startOfDay(ms);
  return day + Math.floor((ms - day) / HOUR) * HOUR;
};

/** "2026-12-07" in restaurant time. */
export const dayKey = (ms = Date.now()) => new Date(startOfDay(ms) + OFFSET).toISOString().slice(0, 10);
