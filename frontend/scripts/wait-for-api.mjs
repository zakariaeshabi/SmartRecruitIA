import { setTimeout as delay } from "node:timers/promises";

export async function waitForApi({
  baseUrl = process.env.SMARTRECRUIT_API_URL || "http://127.0.0.1:18080",
  timeoutMs = 180000,
  intervalMs = 1000,
  onWaiting = () => {},
} = {}) {
  const deadline = Date.now() + timeoutMs;
  let lastNotice = 0;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(new URL("/api/health", baseUrl), {
        signal: AbortSignal.timeout(Math.min(3000, Math.max(1, deadline - Date.now()))),
      });
      const health = response.ok ? await response.json() : null;
      if (health?.status === "UP" && health?.service === "smartrecruit-api") return;
    } catch {
      // The backend may still be compiling or connecting to PostgreSQL.
    }
    if (Date.now() - lastNotice >= 10000) {
      onWaiting();
      lastNotice = Date.now();
    }
    await delay(Math.min(intervalMs, Math.max(0, deadline - Date.now())));
  }
  throw new Error(
    "API SmartRecruit indisponible sur " + baseUrl +
    ". Lancez la configuration complète SmartRecruitIA dans IntelliJ. " +
    "Le frontend ne sera pas lancé vers une autre application.",
  );
}
