import { test, expect } from "@playwright/test";

test("une panne du script initial déclenche une seule reprise puis permet de réessayer", async ({ page }) => {
  const script = /\/(?:assets\/index-[^/]+\.js|src\/main\.tsx)(?:\?.*)?$/;
  let attempts = 0;
  await page.route(script, route => {
    attempts++;
    return route.abort("failed");
  });
  await page.goto("/login", { waitUntil: "commit" });
  await expect(page.getByRole("status")).toContainText("Chargement interrompu");
  expect(attempts).toBe(2);
  await page.unroute(script);
  await page.getByRole("link", { name: "Réessayer" }).click();
  await expect(page.getByRole("button", { name: "Se connecter" })).toBeVisible();
});

test("le formulaire reste disponible si les polices ou un ancien module de connexion manquent", async ({ page }) => {
  await page.route("https://fonts.googleapis.com/**", route => route.abort());
  await page.route("**/assets/Login-*.js", route => route.abort());
  await page.goto("/login", { waitUntil: "domcontentloaded" });
  await expect(page.locator("input[type=email]")).toBeVisible();
  await expect(page.getByRole("button", { name: "Se connecter" })).toBeEnabled();
});
