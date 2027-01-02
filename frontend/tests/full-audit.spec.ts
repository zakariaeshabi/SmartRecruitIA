import { test, expect, type APIRequestContext, type Page } from "@playwright/test";

const mailpit = process.env.SMARTRECRUIT_MAILPIT_URL || "http://127.0.0.1:18025";
const password = "SyntheticAuditPass123!";

async function account(request: APIRequestContext, role: "RECRUITER" | "CANDIDATE") {
  const email = "audit-" + role.toLowerCase() + "-" + Date.now() + "-" + Math.random().toString(36).slice(2) + "@smartrecruit.test";
  const registration = await request.post("/api/auth/register", {
    data: { fullName: "Compte audit fictif", email, password, role },
  });
  expect(registration.status()).toBe(200);
  let code = "";
  await expect.poll(async () => {
    const messages = await (await request.get(mailpit + "/api/v1/messages")).json();
    const message = messages.messages?.find((m: { ID: string; To: { Address: string }[] }) =>
      m.To.some(t => t.Address === email),
    );
    if (!message) return false;
    const content = await (await request.get(mailpit + "/api/v1/message/" + message.ID)).json();
    code = content.Text?.match(/\b\d{6}\b/)?.[0] || "";
    return !!code;
  }).toBe(true);
  const verification = await request.post("/api/auth/verify", { data: { email, code } });
  expect(verification.status()).toBe(200);
  return (await verification.json()).token as string;
}

async function session(page: Page, token: string) {
  await page.addInitScript(value => sessionStorage.setItem("token", value), token);
}

const recruiterRoutes = ["/", "/offers", "/candidates", "/applications", "/ranking", "/agent",
  "/interviews", "/reports", "/profile", "/settings", "/notifications", "/activity"];
const candidateRoutes = ["/candidate", "/candidate/offers", "/candidate/resumes", "/candidate/applications",
  "/candidate/interviews", "/candidate/simulation", "/candidate/assistant", "/candidate/profile", "/candidate/settings",
  "/candidate/notifications", "/candidate/activity"];

for (const [role, routes] of [["RECRUITER", recruiterRoutes], ["CANDIDATE", candidateRoutes]] as const) {
  test(role + " : toutes les pages, rechargement et affichage mobile", async ({ page, request }) => {
    test.setTimeout(240000);
    await session(page, await account(request, role));
    const failures: string[] = [];
    page.on("pageerror", error => failures.push(error.message));
    page.on("response", response => {
      if (response.url().includes("/api/") && response.status() >= 500)
        failures.push(response.status() + " " + new URL(response.url()).pathname);
    });
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 1000 });
      for (const route of routes) {
        await test.step(width + "px : " + route, async () => {
          await page.goto(route);
          await expect(page.locator("main.sr-content")).toBeVisible();
          await expect(page.locator(".sr-topbar h1, .sr-header h1, .sr-main h1").first()).toBeVisible();
          await expect(page.getByRole("alert")).toHaveCount(0);
          await expect.poll(() => page.evaluate(() =>
            document.documentElement.scrollWidth <= window.innerWidth + 1,
          )).toBe(true);
          expect(new URL(page.url()).pathname).toBe(route);
        });
      }
    }
    await page.reload();
    await expect(page.locator("main.sr-content")).toBeVisible();
    expect(failures).toEqual([]);
  });
}

test("visiteur et session invalide : les pages privées restent fermées", async ({ page }) => {
  for (const route of ["/reports", "/agent", "/candidate/simulation", "/candidate/resumes", "/candidate/settings"]) {
    await page.goto(route);
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByRole("button", { name: "Se connecter", exact: true })).toBeVisible();
  }
  await page.addInitScript(() => sessionStorage.setItem("token", "invalid.jwt.value"));
  await page.goto("/profile");
  await expect(page).toHaveURL(/\/login$/);
  expect(await page.evaluate(() => sessionStorage.getItem("token"))).toBeNull();
});

test("navigation entre rôles et assistant sans CV : refus compréhensible", async ({ page, request }) => {
  const token = await account(request, "CANDIDATE");
  await session(page, token);
  await page.goto("/ranking");
  await expect(page).toHaveURL(/\/candidate$/);
  const forbidden = await request.get("/api/candidates", { headers: { Authorization: "Bearer " + token } });
  expect(forbidden.status()).toBe(403);
  await page.goto("/candidate/assistant");
  await page.getByLabel("Votre question", { exact: true }).fill("Comment améliorer mon CV ?");
  await page.getByRole("button", { name: "Envoyer", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("Importez un CV");
  await expect(page.getByRole("button", { name: "Envoyer", exact: true })).toBeEnabled();
});

test("une ancienne réponse 401 préserve la nouvelle session", async ({ page, request }) => {
  const first = await account(request, "RECRUITER");
  const next = await account(request, "RECRUITER");
  await session(page, first);
  await page.route("**/api/candidates/summary**", async (route) => {
    expect(route.request().headers().authorization === "Bearer " + first).toBe(true);
    await page.evaluate(value => sessionStorage.setItem("token", value), next);
    await route.fulfill({ status: 401, json: { error: "Ancienne session expirée" } });
  });
  await page.goto("/candidates");
  await expect(page.getByText("Ancienne session expirée", { exact: true })).toBeVisible();
  expect(await page.evaluate(value => sessionStorage.getItem("token") === value, next)).toBe(true);
});

test("panne réseau : message lisible, récupération sans perte de session", async ({ page, request }) => {
  await session(page, await account(request, "RECRUITER"));
  await page.route("**/api/candidates/summary**", route => route.abort("failed"));
  await page.goto("/candidates");
  await expect(page.getByText("Connexion à SmartRecruit impossible. Vérifiez votre connexion, puis réessayez.", { exact: false })).toBeVisible();
  await page.unroute("**/api/candidates/summary**");
  await page.reload();
  await expect(page.locator("main.sr-content")).toBeVisible();
  await expect(page.getByRole("alert")).toHaveCount(0);
  expect(await page.evaluate(() => !!sessionStorage.getItem("token"))).toBe(true);
});
