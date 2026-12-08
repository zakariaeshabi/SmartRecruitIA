import { useCallback, useEffect, useState } from "react";
import { api } from "../api/client";
export function useRemote<T>(url: string, poll = false) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const load = useCallback(async () => {
    try {
      setData((await api.get(url)) as T);
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Chargement impossible");
    } finally {
      setLoading(false);
    }
  }, [url]);
  useEffect(() => {
    const pending = api.get(url);
    pending.then((value: T) => {setData(value);setError("");}, (e: unknown) => setError(e instanceof Error ? e.message : "Chargement impossible")).finally(() => setLoading(false));
    if (!poll) return;
    const timer = setInterval(() => {
      if (!document.hidden) load();
    }, 20000);
    return () => clearInterval(timer);
  }, [url, load, poll]);
  return { data, error, loading, load };
}
