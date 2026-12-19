import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../api/client";
export function useRemote<T>(url: string, poll = false) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const tracker = useRef<{ pending: Promise<T> | null }>({ pending: null });
  const load = useCallback(() => {
    const state = tracker.current;
    const request: Promise<T> = api.get(url);
    state.pending = request;
    return request.then(
      (value) => {
        if (state.pending !== request) return;
        setData(value);
        setError("");
      },
      (e: unknown) => {
        if (state.pending !== request) return;
        setError(e instanceof Error ? e.message : "Chargement impossible");
      },
    ).finally(() => {
      if (state.pending === request) {
        state.pending = null;
        setLoading(false);
      }
    });
  }, [url]);
  useEffect(() => {
    const state = tracker.current;
    void load();
    const timer = poll ? setInterval(() => {
      if (!document.hidden && !state.pending) void load();
    }, 20000) : undefined;
    return () => {
      state.pending = null;
      clearInterval(timer);
    };
  }, [load, poll]);
  return { data, error, loading, load };
}
