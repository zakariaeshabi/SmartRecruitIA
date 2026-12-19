const mailpitUrl = process.env.SMARTRECRUIT_MAILPIT_URL || "http://127.0.0.1:18025";
import {
  test,
  expect,
  type Page,
  type APIRequestContext,
} from "@playwright/test";
const password = "SmartRecruitQa123!";
const run = Date.now().toString(36);
const recruiterEmail = "recruiter-" + run + "@smartrecruit.test";
const candidateEmail = "candidate-" + run + "@smartrecruit.test";
const title = "Ingénieur Java — QA " + run;

async function otp(request: APIRequestContext, email: string, subject = "") {
  let code = "";
  await expect
    .poll(
      async () => {
        const listing = await (
          await request.get(mailpitUrl + "/api/v1/messages")
        ).json();
        const message = listing.messages?.find(
          (m: { To: { Address: string }[]; Subject: string }) =>
            m.To?.some((t) => t.Address === email) && m.Subject.includes(subject),
        );
        if (!message) return false;
        const full = await (
          await request.get(
            mailpitUrl + "/api/v1/message/" + message.ID,
          )
        ).json();
        code = full.Text?.match(/\b[0-9]{6}\b/)?.[0] ?? "";
        return !!code;
      },
      { timeout: 20000 },
    )
    .toBeTruthy();
  return code;
}
async function register(
  page: Page,
  request: APIRequestContext,
  email: string,
  role: "recruiter" | "candidate",
) {
  await page.goto("/login");
  await page
    .getByRole("button", { name: "Créer un compte", exact: true })
    .click();
  await page
    .getByRole("button", {
      name: role === "candidate" ? "Je candidate" : "Je recrute",
      exact: true,
    })
    .click();
  await page
    .getByLabel("Nom complet", { exact: true })
    .fill(role === "candidate" ? "Alice QA" : "Recruteur QA");
  await page.getByLabel("Adresse email", { exact: true }).fill(email);
  await page.getByLabel("Mot de passe", { exact: true }).fill(password);
  // Registration includes password hashing and an SMTP round trip before the form changes.
  const [registration] = await Promise.all([
    page.waitForResponse(
      response => new URL(response.url()).pathname === "/api/auth/register" &&
        response.request().method() === "POST",
      { timeout: 45000 },
    ),
    page.getByRole("button", { name: "Créer mon compte", exact: true }).click(),
  ]);
  expect(registration.status()).toBe(200);
  await expect(
    page.getByText("Vérifiez votre adresse.", { exact: true }),
  ).toBeVisible();
  await page.getByLabel("Code reçu par email").fill(await otp(request, email));
  await page.getByRole("button", { name: "Vérifier et continuer" }).click();
  await expect(page).toHaveURL(role === "candidate" ? /\/candidate$/ : /\/$/);
}
async function login(page: Page, email: string) {
  await page.goto("/login");
  await page.getByLabel("Adresse email", { exact: true }).fill(email);
  await page.getByLabel("Mot de passe", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Se connecter", exact: true }).click();
}
function cvPdf() {
  const text =
    "BT /F1 12 Tf 50 700 Td (Alice QA - Java PostgreSQL - Software development internship) Tj ET";
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    "<< /Length " +
      Buffer.byteLength(text) +
      " >>\nstream\n" +
      text +
      "\nendstream",
  ];
  let result = "%PDF-1.4\n";
  const positions = [0];
  objects.forEach((o, i) => {
    positions.push(Buffer.byteLength(result));
    result += i + 1 + " 0 obj\n" + o + "\nendobj\n";
  });
  const xref = Buffer.byteLength(result);
  result += "xref\n0 6\n0000000000 65535 f \n";
  positions.slice(1).forEach((n) => {
    result += String(n).padStart(10, "0") + " 00000 n \n";
  });
  result +=
    "trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n" + xref + "\n%%EOF";
  return Buffer.from(result);
}

test("recruteur et candidat : parcours réel synchronisé, emails SMTP et persistance", async ({
  browser,
  request,
}) => {
  const recruiterContext = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
  });
  const candidateContext = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
  });
  const recruiter = await recruiterContext.newPage(),
    candidate = await candidateContext.newPage();
  const browserErrors: string[] = [];
  recruiter.on("pageerror", (e) => browserErrors.push(e.message));
  candidate.on("pageerror", (e) => browserErrors.push(e.message));
  await register(recruiter, request, recruiterEmail, "recruiter");
  await expect(
    recruiter.getByText("Aucun candidat pour le moment.", { exact: true }),
  ).toBeVisible();
  await recruiter.goto("/profile");
  await recruiter
    .getByLabel("Nom affiché", { exact: true })
    .fill("Recruteur QA modifié");
  await recruiter
    .getByLabel("Téléphone", { exact: true })
    .fill("+212600000000");
  await recruiter
    .getByRole("button", { name: "Enregistrer mon profil" })
    .click();
  await expect(
    recruiter.getByText("Profil enregistré dans votre compte.", {
      exact: true,
    }),
  ).toBeVisible();
  await recruiter.reload();
  await expect(
    recruiter.getByLabel("Nom affiché", { exact: true }),
  ).toHaveValue("Recruteur QA modifié");
  await expect(recruiter.getByLabel("Téléphone", { exact: true })).toHaveValue(
    "+212600000000",
  );
  await recruiter.goto("/settings");
  await recruiter
    .getByRole("combobox", { name: "Apparence", exact: true })
    .selectOption("dark");
  await recruiter
    .getByLabel("Recevoir les notifications dans l’application")
    .uncheck();
  await expect(recruiter.getByText("Affichage compact des tableaux")).toHaveCount(0);
  await recruiter
    .getByRole("button", { name: "Enregistrer les préférences" })
    .click();
  await expect(recruiter.locator("html")).toHaveAttribute("data-theme", "dark");
  await recruiter.reload();
  await expect(
    recruiter.getByRole("combobox", { name: "Apparence", exact: true }),
  ).toHaveValue("dark");
  await expect(
    recruiter.getByLabel("Recevoir les notifications dans l’application"),
  ).not.toBeChecked();
  await recruiter
    .getByRole("button", { name: "Menu du profil", exact: true })
    .click();
  await recruiter.getByRole("menuitem", { name: "Déconnexion" }).click();
  await expect(recruiter).toHaveURL(/\/login$/);
  await login(recruiter, recruiterEmail);
  await expect(recruiter).toHaveURL(/\/$/);
  await expect(recruiter.locator("html")).toHaveAttribute("data-theme", "dark");
  await recruiter.goto("/offers");
  await recruiter
    .getByRole("button", { name: "Nouvelle offre", exact: true })
    .click();
  await recruiter.locator("#of-title").fill(title);
  await recruiter.locator("#of-department").fill("Tech");
  await recruiter.locator("#of-contractType").selectOption("CDI");
  await recruiter.locator("#of-location").fill("Casablanca");
  await recruiter.locator("#of-requiredSkills").fill("Java, PostgreSQL");
  await recruiter
    .locator("#of-description")
    .fill(
      "Développer des services Java et des applications avec PostgreSQL dans une équipe produit.",
    );
  await recruiter
    .getByRole("button", { name: "Publier l'offre", exact: true })
    .click();
  await expect(
    recruiter.getByRole("heading", { name: title, exact: true }),
  ).toBeVisible();
  await register(candidate, request, candidateEmail, "candidate");
  await candidate.getByRole("combobox", {name:"Recruteur destinataire"}).selectOption({label:"Recruteur QA modifié"});
  await candidate.getByRole("button",{name:"Partager mon profil et mes CV"}).click();
  await expect(candidate.getByText("Votre profil est visible par ce recruteur.")).toBeVisible();
  await expect(candidate.getByRole("button", { name: "Retirer le partage" })).toBeVisible();
  await expect(candidate.getByRole("button", { name: "Partager mon profil et mes CV" })).toBeDisabled();
  await recruiter.goto("/candidates");
  await expect(recruiter.getByRole("row",{name:"Consulter le profil de Alice QA",exact:true})).toBeVisible();
  await candidate.goto("/candidate/resumes");
  await candidate.locator("input[type=file]").setInputFiles({
    name: "cv-qa.pdf",
    mimeType: "application/pdf",
    buffer: cvPdf(),
  });
  await expect(
    candidate.getByText("CV enregistré et texte extrait.", { exact: true }),
  ).toBeVisible();
  const downloadPromise = candidate.waitForEvent("download");
  await candidate
    .getByRole("button", { name: "Télécharger", exact: true })
    .click();
  expect((await downloadPromise).suggestedFilename()).toBe("cv-qa.pdf");
  await candidate.goto("/candidate/offers");
  await candidate
    .getByRole("button", { name: "Ajouter aux favoris", exact: true })
    .click();
  await expect(
    candidate.getByRole("button", { name: "Retirer des favoris", exact: true }),
  ).toBeVisible();
  await candidate
    .getByRole("button", { name: "Voir l’offre", exact: true })
    .click();
  await candidate
    .getByLabel("Message au recruteur (facultatif)")
    .fill("Candidature de validation automatisée.");
  await candidate
    .getByRole("button", { name: "Envoyer ma candidature", exact: true })
    .click();
  await expect(
    candidate.getByText("Vous avez postulé à cette offre.", { exact: false }),
  ).toBeVisible();
  await candidate.goto("/candidate");
  await expect(candidate.getByText("Pour retirer ce dossier lié à une candidature", { exact: false })).toBeVisible();
  await expect(candidate.getByRole("button", { name: "Retirer le partage" })).toHaveCount(0);
  await candidate.goto("/candidate/applications");
  await expect(candidate.getByText("Nouveau", { exact: true })).toBeVisible();
  await recruiter.goto("/applications");
  await expect(
    recruiter.locator("tbody strong").filter({ hasText: /^Alice QA$/ }),
  ).toBeVisible();
  await recruiter
    .getByLabel("Statut de Alice QA pour " + title, { exact: true })
    .selectOption("SHORTLISTED");
  await expect(
    recruiter.getByText(
      "Statut enregistré. Le candidat peut le consulter dans son espace.",
      { exact: true },
    ),
  ).toBeVisible();
  await candidate.reload();
  await expect(
    candidate.getByText("Présélectionné", { exact: true }),
  ).toBeVisible();
  await recruiter.goto("/notifications");
  await expect(
    recruiter.getByText("Aucune notification.", { exact: false }),
  ).toBeVisible();
  await recruiter.goto("/settings");
  await recruiter
    .getByLabel("Recevoir les notifications dans l’application")
    .check();
  await recruiter
    .getByRole("button", { name: "Enregistrer les préférences" })
    .click();
  await expect(
    recruiter.getByText("Préférences enregistrées et appliquées.", {
      exact: true,
    }),
  ).toBeVisible();
  await recruiter.goto("/interviews");
  await recruiter
    .getByRole("combobox", { name: "Candidature", exact: true })
    .selectOption({ label: "Alice QA — " + title });
  const date = new Date(Date.now() + 7 * 86400000);
  date.setHours(10, 0, 0, 0);
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
  await recruiter.getByLabel("Date et heure locale").fill(local);
  await recruiter
    .getByRole("button", { name: "Proposer cet entretien", exact: true })
    .click();
  await expect(
    recruiter.getByText("Entretien proposé et notification enregistrée.", {
      exact: true,
    }),
  ).toBeVisible();
  await candidate.goto("/candidate/interviews");
  await candidate
    .getByRole("button", { name: "Confirmer ma disponibilité", exact: true })
    .click();
  await expect(candidate.getByText("Confirmé", { exact: true })).toBeVisible();
  await recruiter.reload();
  await expect(recruiter.getByText("Confirmé", { exact: true })).toBeVisible();
  const availability = candidate.getByLabel("Proposer d’autres disponibilités");
  await availability.fill("Je suis disponible le lendemain à 11 h.");
  await candidate.getByRole("button", { name: "Demander un autre créneau" }).click();
  await expect(availability).toHaveValue("");
  await expect(candidate.getByText("Nouveau créneau demandé", { exact: true })).toBeVisible();
  await candidate.goto("/candidate");
  await expect(candidate.getByText("Nouveau créneau demandé", { exact: true })).toBeVisible();
  await recruiter.goto("/");
  await expect(recruiter.getByText("Nouveau créneau demandé", { exact: true })).toBeVisible();
  await recruiter.goto("/interviews");
  await recruiter.getByRole("button", { name: "Modifier le créneau" }).click();
  await expect(recruiter.getByLabel("Nouveau créneau", { exact: true })).toBeVisible();
  recruiter.once("dialog", dialog => dialog.accept());
  await recruiter.getByRole("button", { name: "Annuler", exact: true }).click();
  await expect(recruiter.getByText("Annulé", { exact: true })).toBeVisible();
  await expect(recruiter.getByLabel("Nouveau créneau", { exact: true })).toHaveCount(0);
  await expect(recruiter.getByRole("button", { name: "Exporter au calendrier" })).toHaveCount(0);
  await candidate.goto("/candidate/interviews");
  await expect(candidate.getByText("Annulé", { exact: true })).toBeVisible();
  await expect(candidate.getByRole("button", { name: "Confirmer ma disponibilité" })).toHaveCount(0);
  await recruiter.goto("/notifications");
  await expect(
    recruiter.getByText("Alice QA : entretien confirmé", { exact: true }),
  ).toBeVisible();
  await recruiter.goto("/reports");
  await expect(
    recruiter.getByRole("heading", {
      name: "Sources déclarées des candidatures",
    }),
  ).toBeVisible();
  await expect(
    recruiter.getByText("Directe SmartRecruit", { exact: true }),
  ).toBeVisible();
  await candidate.goto("/candidate/resumes");
  await candidate
    .getByRole("button", { name: "Analyser mon CV", exact: true })
    .click();
  await expect(candidate.getByRole("alert")).toContainText(
    "Clé du fournisseur IA absente",
  );
  await candidate.goto("/offers");
  await expect(candidate).toHaveURL(/\/candidate$/);
  await candidate.setViewportSize({ width: 390, height: 844 });
  await candidate.goto("/candidate");
  await candidate
    .getByRole("button", { name: "Ouvrir le menu", exact: true })
    .click();
  await expect(
    candidate.getByRole("link", { name: "Mes candidatures", exact: true }),
  ).toBeVisible();
  await candidate
    .getByRole("link", { name: "Mes candidatures", exact: true })
    .click();
  await expect(
    candidate
      .getByRole("heading", { name: "Mes candidatures", exact: true })
      .last(),
  ).toBeVisible();
  expect(
    await candidate.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth + 1,
    ),
  ).toBe(true);
  await candidate.screenshot({
    path: "../.smartrecruit/candidat-mobile.png",
    fullPage: true,
    animations: "disabled",
  });
  await recruiter.screenshot({
    path: "../.smartrecruit/rapports-recruteur.png",
    fullPage: true,
    animations: "disabled",
  });
  expect(browserErrors).toEqual([]);
  await recruiterContext.close();
  await candidateContext.close();
});

test("connexion avec des valeurs remplies sans événement par le navigateur", async ({ page, request }) => {
  const email = "autocomplete-" + run + "@smartrecruit.test";
  await register(page, request, email, "recruiter");
  await page.evaluate(() => sessionStorage.clear());
  await page.goto("/login");
  await page.getByLabel("Mot de passe", { exact: true }).fill("Ancienne valeur fictive");
  await page.evaluate(({ email, password }) => {
    // Simulate a password manager updating both displayed values without input/change events.
    document.querySelector<HTMLInputElement>('input[name="email"]')!.value = email.toUpperCase();
    document.querySelector<HTMLInputElement>('input[name="password"]')!.value = password;
  }, { email, password });
  await page.getByRole("button", { name: "Se connecter", exact: true }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.locator("main.sr-content")).toBeVisible();
});

test("mot de passe oublié après un refus, code par email, nouvelle connexion et révocation", async ({ page, request }) => {
  const email = "recovery-" + run + "@smartrecruit.test";
  const replacement = "Nouveau mot fictif !";
  await register(page, request, email, "recruiter");
  const token = await page.evaluate(() => sessionStorage.getItem("token"));
  expect(token).toBeTruthy();
  await page.evaluate(() => sessionStorage.clear());
  await page.goto("/login");
  await page.getByLabel("Adresse email", { exact: true }).fill(email);
  await page.getByLabel("Mot de passe", { exact: true }).fill("Mot de passe incorrect");
  await page.getByRole("button", { name: "Afficher le mot de passe" }).click();
  await page.getByRole("button", { name: "Se connecter", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("Mot de passe oublié");
  await page.getByRole("button", { name: "Mot de passe oublié ?" }).click();
  await expect(page.getByLabel("Adresse email", { exact: true })).toHaveValue(email);
  await page.getByRole("button", { name: "Recevoir un code" }).click();
  const next = page.getByLabel("Nouveau mot de passe", { exact: true });
  await expect(next).toHaveAttribute("type", "password");
  await expect(next).toHaveValue("");
  const code = await otp(request, email, "Réinitialisez");
  await page.getByLabel("Code reçu par email").fill(code);
  await next.fill(replacement);
  await page.getByRole("button", { name: "Enregistrer le mot de passe" }).click();
  await expect(page.getByRole("status")).toContainText("Mot de passe modifié");
  const old = await request.get("/api/me", { headers: { Authorization: "Bearer " + token } });
  expect(old.status()).toBe(401);
  const replay = await request.post("/api/auth/reset", { data: { email, code, password } });
  expect(replay.status()).toBe(400);
  await expect(page.getByLabel("Mot de passe", { exact: true })).toHaveValue("");
  await page.getByLabel("Mot de passe", { exact: true }).fill(replacement);
  await page.getByRole("button", { name: "Se connecter", exact: true }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.locator("main.sr-content")).toBeVisible();
});

test("inscription interrompue, reprise de la vérification depuis la connexion", async ({ page, request }) => {
  const email = "pending-" + run + "@smartrecruit.test";
  const created = await request.post("/api/auth/register", {
    data: { email, password, fullName: "Profil fictif", role: "CANDIDATE" },
  });
  expect(created.status()).toBe(200);
  await login(page, email);
  await expect(page.getByLabel("Code reçu par email")).toBeVisible();
  await page.getByLabel("Code reçu par email").fill(await otp(request, email));
  await page.getByRole("button", { name: "Vérifier et continuer" }).click();
  await expect(page).toHaveURL(/\/candidate$/);
});

test("authentification responsive sans débordement", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/login");
  await expect(
    page.getByRole("button", { name: "Se connecter", exact: true }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth + 1,
    ),
  ).toBe(true);
  await page.screenshot({
    path: "../.smartrecruit/auth-mobile.png",
    fullPage: true,
    animations: "disabled",
  });
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.screenshot({
    path: "../.smartrecruit/auth-desktop.png",
    fullPage: true,
    animations: "disabled",
  });
});

test("mode sombre, contraste des boutons et identité visuelle", async ({page, request}) => {
 const email="contrast-"+run+"@smartrecruit.test";
 await register(page,request,email,"recruiter");
 await page.goto("/settings");
 await expect(page.getByText("Affichage compact des tableaux")).toHaveCount(0);
 await page.getByRole("combobox",{name:"Apparence"}).selectOption("dark");
 await page.getByRole("button",{name:"Enregistrer les préférences"}).click();
 await expect(page.locator("html")).toHaveAttribute("data-theme","dark");
 await page.goto("/");
 await expect(page.getByText("Profils candidats",{exact:true})).toBeVisible();
 for(const selector of ['button[aria-label="Inverser le tri par score"]','a.sr-mini-btn']){
   const ratio=await page.locator(selector).first().evaluate(el=>{
     const style=getComputedStyle(el);
     const lum=(value:string)=>{const rgb=(value.match(/[0-9.]+/g)??[]).slice(0,3).map(Number).map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4;});return .2126*rgb[0]+.7152*rgb[1]+.0722*rgb[2];};
     const a=lum(style.color),b=lum(style.backgroundColor);return (Math.max(a,b)+.05)/(Math.min(a,b)+.05);
   });
   expect(ratio).toBeGreaterThanOrEqual(4.5);
 }
 await expect(page.locator('.sr-assist img[alt="Assistant SmartRecruit IA"]')).toBeVisible();
 await expect(page.locator('.sr-assist h4')).not.toBeVisible();
 await page.getByRole("link",{name:"Voir tout",exact:true}).click();
 await expect(page).toHaveURL(new RegExp('/interviews$'));
});
