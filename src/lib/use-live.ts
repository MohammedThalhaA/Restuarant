"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Polls a JSON endpoint (every `intervalMs`, paused while the tab is hidden) and keeps
 * the offset between the server clock and this phone's clock, so countdowns line up.
 * `post` sends an action and adopts the returned state straight away.
 */
export function useLive<T extends { now: number }>(url: string, intervalMs = 2000) {
  const [data, setData] = useState<T | null>(null);
  const [offset, setOffset] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const urlRef = useRef(url);
  const epochRef = useRef(0);
  const fetchingRef = useRef(false);
  useEffect(() => {
    urlRef.current = url;
  }, [url]);

  const adopt = useCallback((json: T) => {
    setData(json);
    setOffset(json.now - Date.now());
    setError(null);
  }, []);

  const refresh = useCallback(async () => {
    if (fetchingRef.current) return;
    fetchingRef.current = true;
    const startEpoch = epochRef.current;
    try {
      const res = await fetch(urlRef.current, { cache: "no-store" });
      if (!res.ok) throw new Error((await res.json().catch(() => null))?.error ?? "Couldn't reach the restaurant");
      const json = (await res.json()) as T;
      // Ignore stale GET responses if a POST or optimistic mutation happened while in-flight
      if (epochRef.current === startEpoch) adopt(json);
    } catch (e) {
      if (epochRef.current === startEpoch) setError(e instanceof Error ? e.message : "Offline");
    } finally {
      fetchingRef.current = false;
    }
  }, [adopt]);

  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | undefined;
    const start = () => {
      void refresh();
      clearInterval(timer);
      timer = setInterval(() => void refresh(), intervalMs);
    };
    const onVisibility = () => (document.hidden ? clearInterval(timer) : start());
    start();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [refresh, intervalMs, url]);

  const mutate = useCallback((updater: (prev: T | null) => T | null) => {
    epochRef.current += 1;
    setData(updater);
  }, []);

  const post = useCallback(
    async (path: string, payload: unknown = {}) => {
      epochRef.current += 1;
      const res = await fetch(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload) });
      const json = await res.json().catch(() => null);
      if (!res.ok) throw new Error(json?.error ?? "Something went wrong");
      epochRef.current += 1;
      adopt(json as T);
      return json as T;
    },
    [adopt],
  );

  return { data, offset, error, refresh, post, mutate };
}

/** Current server time, ticking every `tickMs`. */
export function useServerNow(offset: number, tickMs = 1000) {
  const offsetRef = useRef(offset);
  useEffect(() => {
    offsetRef.current = offset;
  }, [offset]);

  const [now, setNow] = useState(() => Date.now() + offset);
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now() + offsetRef.current), tickMs);
    return () => clearInterval(id);
  }, [tickMs]);
  return now;
}

/** 754_000 → "12:34" */
export function mmss(ms: number) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
