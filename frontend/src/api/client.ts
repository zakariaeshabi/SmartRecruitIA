// Keep credentials and API calls on the application origin.
const BASE = "";
export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}
async function request(
  url: string,
  method = "GET",
  body?: unknown,
  file?: File,
  binary = false,
) {
  const headers: Record<string, string> = {};
  const token = sessionStorage.getItem("token");
  if (token) headers.Authorization = "Bearer " + token;
  let payload: BodyInit | undefined;
  if (file) {
    const fd = new FormData();
    fd.append("file", file);
    payload = fd;
  } else if (body !== undefined) {
    headers["Content-Type"] = "application/json";
    payload = JSON.stringify(body);
  }
  const timeout = url === "/api/auth/login" || url === "/api/me" && method === "GET"
    ? 25000
    : url.endsWith("/chat") || url.startsWith("/api/candidate/simulation/") ? 18000 : 75000;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  let r: Response;
  let text: string;
  try {
    r = await fetch(BASE + url, {
      method,
      headers,
      body: payload,
      signal: controller.signal,
    });
    if (binary && r.ok) return await r.blob();
    text = await r.text();
  } catch (e) {
    throw new Error(
      e instanceof DOMException &&
        (e.name === "TimeoutError" || e.name === "AbortError")
        ? "Le serveur met trop de temps à répondre."
        : "Connexion à SmartRecruit impossible. Vérifiez votre connexion, puis réessayez.",
    );
  } finally {
    clearTimeout(timer);
  }
  if (!r.ok) {
    let message = "Erreur HTTP " + r.status;
    try {
      const data = JSON.parse(text);
      message = Array.isArray(data.error)
        ? data.error.join(" ; ")
        : data.error || data.message || message;
    } catch {
      /* A proxy may return a non-JSON error. */
    }
    if (url.startsWith("/api/auth/") && [404, 502, 503, 504].includes(r.status)) {
      message = "Le service de connexion SmartRecruit est indisponible. Patientez quelques secondes avant de réessayer.";
    }
    // A delayed response from a previous account must not end the current session.
    if (r.status === 401 && token && token === sessionStorage.getItem("token") && !url.startsWith("/api/auth/")) {
      sessionStorage.removeItem("token");
      window.dispatchEvent(new Event("session-expired"));
    }
    throw new ApiError(r.status, message);
  }
  if (!text || r.status === 204) return null;
  try {
    return JSON.parse(text);
  } catch {
    throw new Error("Réponse inattendue du serveur. Réessayez dans un instant.");
  }
}
export const api = {
  get: (url: string) => request(url),
  post: (url: string, body: unknown) => request(url, "POST", body),
  put: (url: string, body: unknown) => request(url, "PUT", body),
  del: (url: string) => request(url, "DELETE"),
  login: (email: string, password: string) =>
    request("/api/auth/login", "POST", { email, password }),
  upload: (url: string, file: File) => request(url, "POST", undefined, file),
  download: async (id: number, filename: string) => {
    const blob = (await request(
      "/api/resumes/" + id + "/download",
      "GET",
      undefined,
      undefined,
      true,
    )) as Blob;
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  },
};
