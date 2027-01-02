import { expect, test, type Page } from "@playwright/test";

// Regression fixture for populated pages. No calls to a production account.
const titles = ["Stagiaire Développement Web React", "UX / UI Designer",
  "Ingénieur QA Automation", "Développeur Full Stack Java et React",
  "Architecte des systèmes d’information", "Ingénieur DevOps et infrastructure cloud"];
const offers = titles.map((title, i) => ({
  id: i+1, title, requiredSkills: "JavaScript, React, TypeScript, CSS",
  location: "Casablanca", department: "Engineering", contractType: "Stage PFE",
  workMode: "Hybride", status: "OPEN", applications: 4,
}));
const candidates = Array.from({length:17}, (_,i) => ({
  id:i+1, fullName:"Prénom de démonstration " + i,
  email:"adresse.de.demonstration.tres.longue." + i + "@example.test",
  jobTitle:titles[i%6], bestOffer:titles[3], bestOfferId:4, status:"NEW", bestScore:86,
  location:"Casablanca", analyses:1, resumes:1, experienceYears:3, createdAt:"2026-12-01",
}));
async function fixture(page:Page, role:string) {
  const profile = {id:19, fullName:"Compte de démonstration", email:"demo@example.test",
    theme:"light", notificationsEnabled:true, role};
  const kpi = {candidates:17,openOffers:6,totalOffers:6,interviews:0,candidatesDelta:null,
    avgScore:86,analyses:1};
  let reads=0;
  await page.route(url=>url.pathname.startsWith("/api/"), async route => {
    const path = new URL(route.request().url()).pathname;
    if(path==="/api/me") reads++;
    if(path==="/api/me/preferences") Object.assign(profile,route.request().postDataJSON());
    const data: Record<string,unknown> = {
      "/api/auth/login":{token:"fixture",user:profile},
      "/api/me/assistant/chat":{reply:"Réponse de démonstration."},
      "/api/me":profile,"/api/me/preferences":profile,
      "/api/candidates":candidates,
      "/api/match/offer/1":[{id:1,offerId:1,candidateId:1,score:75,resultJson:'{"summary":"Exemple de synthèse"}'}],
      "/api/offers":offers,"/api/offers/summary":offers,"/api/candidates/summary":candidates,
      "/api/stats/dashboard":{kpi,trend:[],byStatus:[],top:[],upcoming:[]},
    };
    await route.fulfill({json:data[path]??[]});
  });
  return () => reads;
}

for (const role of ["RECRUITER","CANDIDATE"]) {
  test("navigation et thèmes sur écran étroit - "+role, async ({page})=>{
    const reads=await fixture(page,role);
    const prefix=role==="RECRUITER"?"":"/candidate";
    await page.setViewportSize({width:375,height:667});
    await page.goto("/login");
    await page.locator("input[type=email]").fill("demo@example.test");
    await page.locator("input[type=password]").fill("SyntheticDemo123!");
    await page.getByRole("button",{name:"Se connecter"}).click();
    await expect(page.locator(".sr-header h1")).toBeVisible();
    expect(reads()).toBe(0);
    for (const [name, theme] of [["sombre","dark"],["clair","light"]]) {
      await page.getByRole("button",{name:"Activer le thème "+name}).click();
      await expect(page.locator("html")).toHaveAttribute("data-theme",theme);
    }
    await page.getByRole("button",{name:"Ouvrir le menu"}).click();
    await page.getByRole("link",{name:"Paramètres",exact:true}).click();
    await expect(page).toHaveURL(new RegExp(prefix+"/settings$"));
    for(const theme of ["dark","light","system"]){
      await page.emulateMedia({colorScheme:"dark"});
      await page.getByRole("combobox",{name:"Apparence"}).selectOption(theme);
      await page.getByRole("button",{name:"Enregistrer les préférences"}).click();
      await expect(page.locator("html")).toHaveAttribute("data-theme",theme==="light"?"light":"dark");
      await expect(page.locator("main.sr-content")).toBeVisible();
      expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(376);
    }
    await page.emulateMedia({colorScheme:"light"});
    await expect(page.locator("html")).toHaveAttribute("data-theme","light");
  });
}

test("offres et candidatures sans décalage de la navigation",async ({page})=>{
  await fixture(page,"RECRUITER");
  await page.addInitScript(()=>sessionStorage.setItem("token","fixture"));
  const sizes = [1536,1440,1280,1024,820,768,430,390,360,320];
  for (const [path, target] of [["/","#reco-title"],["/offers",".of-card"],["/candidates",".cd-person"],["/profile",".profile-photo"],["/ranking",".ranking-results button"],["/applications",".sr-header h1"],["/agent",".sr-header h1"]]) {
    await page.goto(path);
    await expect(page.locator(target).first()).toBeVisible();
    for (const width of sizes) {
      await page.setViewportSize({width,height:780});
      await page.evaluate(()=>document.fonts.ready);
      const dimensions=await page.evaluate(()=>{
        const right=(s:string)=>Math.max(...Array.from(document.querySelectorAll(s),el=>el.getBoundingClientRect().right));
        return {total:document.documentElement.scrollWidth,edge:right(".of-card, .cd-table-card, .profile-photo, .sr-header"),
          nav:document.querySelector(".sr-side")!.getBoundingClientRect().left};
      });
      expect.soft(dimensions.total,path+" "+width).toBeLessThanOrEqual(width+1);
      expect.soft(dimensions.edge,path+" "+width).toBeLessThanOrEqual(width+1);
      if (path === "/") {
        const sort = page.getByRole("button", {name:"Inverser le tri par score"});
        const intact = await sort.evaluate(button => {
          const text = document.createRange();
          text.selectNodeContents(button.lastChild!);
          return text.getClientRects().length === 1 && button.scrollWidth <= button.clientWidth + 1;
        });
        expect.soft(intact, "Libellé du tri à " + width + " px").toBe(true);
      }
      if(width>=1280) await expect.poll(()=>page.locator(".sr-side").evaluate(el=>el.getBoundingClientRect().left)).toBe(0);
      if(process.env.SR_SHOTS && [1440,390,320].includes(width)){
        await page.evaluate(()=>document.documentElement.dataset.theme="dark");
        await page.screenshot({path:process.env.SR_SHOTS+(path==="/" ? "/dashboard" : path)+"-"+width+".png", animations:"disabled"});
        await page.evaluate(()=>document.documentElement.dataset.theme="light");
      }
    }
  }
});

test("classement interrompu dès le premier quota atteint", async ({page}) => {
  await fixture(page,"RECRUITER");
  await page.addInitScript(()=>sessionStorage.setItem("token","fixture"));
  let calls=0;
  await page.route("**/api/match/1/*", route => {
    calls++;
    return route.fulfill({status:429,json:{error:"Quota atteint"}});
  });
  await page.goto("/ranking");
  await page.getByRole("button",{name:"Analyser tous les candidats"}).click();
  await expect(page.getByRole("status")).toContainText("16 restant(s)");
  await expect(page.getByRole("button",{name:"Analyser tous les candidats"})).toBeEnabled();
  expect(calls).toBe(1);
});

test("assistant tactile sans zoom ni ouverture automatique du clavier",async ({page})=>{
  await fixture(page,"RECRUITER");
  await page.addInitScript(()=>sessionStorage.setItem("token","fixture"));
  await page.setViewportSize({width:375,height:675});
  await page.goto("/offers");
  await page.getByRole("button",{name:"Ouvrir le menu"}).click();
  await page.getByRole("button",{name:"Poser une question"}).click();
  const panel=page.getByRole("dialog",{name:"Assistant IA"});
  const input=panel.getByRole("textbox");
  await expect(input).toBeVisible();
  await expect(input).toHaveCSS("font-size","16px");
  if (await page.evaluate(()=>matchMedia("(pointer:coarse)").matches))
    await expect(input).not.toBeFocused();
  await input.fill("Bonjour");
  await panel.getByRole("button",{name:"Envoyer"}).click();
  await expect(panel.getByText("Réponse de démonstration.")).toBeVisible();
  for (const [width,height] of [[375,380],[667,320],[320,560]]) {
    await page.setViewportSize({width,height});
    await expect.poll(()=>panel.evaluate(el=>{
      const rect=el.getBoundingClientRect();
      const v=visualViewport!;
      return Math.abs(v.scale-1)<0.01 && rect.right<=v.width+1 &&
        rect.bottom<=v.height+v.offsetTop+1 && el.scrollWidth<=el.clientWidth+1;
    })).toBe(true);
    await expect(input).toBeInViewport();
  }
  await panel.getByRole("button",{name:"Fermer l'assistant"}).click();
  await expect(panel).toHaveCount(0);
});

test("le dernier CV complète les champs vides sans sauvegarde implicite", async ({page}) => {
  await fixture(page,"CANDIDATE");
  await page.addInitScript(() => sessionStorage.setItem("token","fixture"));
  const person = { id:19, fullName:"Lina El Amrani", email:"lina@example.test",
    role:"CANDIDATE", theme:"light", phone:"+1 202 555 0123", notificationsEnabled:true };
  let writes = 0;
  await page.route("**/api/me", route => {
    if (route.request().method() !== "GET") writes++;
    return route.fulfill({json:person});
  });
  await page.route("**/api/candidate/profile-from-cv", route => route.fulfill({json:{
    firstName:"Lina",lastName:"El Amrani", phone:"Autre téléphone", fullName:"Nom du fichier",
    location:"Casablanca", jobTitle:"Développeuse Java",company:"Atlas Démo",
    skills:"Java, Spring Boot, PostgreSQL", education:"Cycle ingénieur en informatique",
    experience:"Stage de développement web", bio:"Je développe des applications de gestion avec Java et React.",
  }}));
  await page.setViewportSize({width:1440,height:990});
  await page.goto("/candidate/profile");
  await expect(page.getByText("Profil prérempli à partir du dernier CV")).toBeVisible();
  await expect(page.getByLabel("Téléphone",{exact:true})).toHaveValue(person.phone);
  await expect(page.getByLabel("Nom affiché",{exact:true})).toHaveValue(person.fullName);
  const city = page.getByLabel("Localisation",{exact:true});
  await expect(city).toHaveValue("Casablanca");
  if (process.env.SR_DOCS) await page.screenshot({path:process.env.SR_DOCS+"/profil-cv.png",animations:"disabled"});
  await page.setViewportSize({width:360,height:800});
  await city.fill("Rabat");
  await page.getByRole("button",{name:"Retirer les suggestions"}).click();
  await expect(city).toHaveValue("Rabat");
  await expect(page.getByLabel("Formations")).toHaveValue("");
  await page.getByRole("button",{name:"Réappliquer"}).click();
  await expect(page.getByLabel("Formations")).toHaveValue("Cycle ingénieur en informatique");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
  expect(writes).toBe(0);
});

test("annuler la suppression conserve le dossier du recruteur", async ({page}) => {
  await fixture(page,"RECRUITER");
  await page.addInitScript(() => sessionStorage.setItem("token","fixture"));
  await page.setViewportSize({width:1440,height:900});
  const names = ["Lina El Amrani","Adam Benali","Nour Amine","Sami Idrissi","Inès Martin","Aya Salmi"];
  const rows = names.map((fullName,i)=>({...candidates[i],fullName,email:"demo."+i+"@example.test"}));
  await page.route("**/api/candidates/summary*", route => route.fulfill({json:rows}));
  await page.route("**/api/candidates", route => route.fulfill({json:rows}));
  let writes = 0;
  await page.route("**/api/candidates/removal", route => { writes++; return route.fulfill({status:204}); });
  await page.goto("/candidates");
  const check = page.getByLabel("Sélectionner Lina El Amrani",{exact:true});
  await expect(check).toBeVisible();
  if (process.env.SR_DOCS) await page.screenshot({path:process.env.SR_DOCS+"/dossiers.png",animations:"disabled"});
  await check.check();
  await page.getByRole("button",{name:"Supprimer",exact:true}).click();
  await expect(page.getByText(/Les comptes personnels/)).toBeVisible();
  if (process.env.SR_DOCS) await page.screenshot({path:process.env.SR_DOCS+"/suppression.png",animations:"disabled"});
  await page.setViewportSize({width:360,height:800});
  await page.getByRole("button",{name:"Annuler",exact:true}).click();
  await expect(check).toBeChecked();
  expect(writes).toBe(0);
});
