<div align="center">

  <img src="frontend/public/brand-mark.svg" width="88" alt="Logo SmartRecruit IA" />
  <h1>SmartRecruit IA</h1>
  <p>Plateforme de recrutement avec espaces candidat et recruteur, analyse de CV explicable et suivi des candidatures.</p>
  <p>React · TypeScript · Spring Boot · Java 17 · PostgreSQL · Gemini · Docker</p>
  <p><a href="#aperçu">Aperçu</a> · <a href="#démarrage">Démarrage</a> · <a href="#devops-et-livraison">CI/CD</a> · <a href="#architecture">Architecture</a> · <a href="#validation">Validation</a> · <a href="docs/SECURITY.md">Sécurité</a></p>
  <p>
    <a href="https://github.com/zakariaeshabi/SmartRecruitIA/actions/workflows/ci.yml?query=branch%3Adevops-infra"><img src="https://github.com/zakariaeshabi/SmartRecruitIA/actions/workflows/ci.yml/badge.svg?branch=devops-infra" alt="État du workflow DevOps" /></a>
    · <a href="https://github.com/zakariaeshabi/SmartRecruitIA/blob/devops-infra/infra/README.md">Guide Kubernetes</a>
    · <a href="https://github.com/zakariaeshabi/SmartRecruitIA/tree/devops">Branche devops</a>
    · <a href="https://github.com/zakariaeshabi/SmartRecruitIA/actions/workflows/ci.yml?query=branch%3Adevops-infra">Exécutions de cette branche</a>
  </p>
</div>

## Accéder à SmartRecruit IA

SmartRecruit IA relie les deux côtés d’une candidature. Le candidat peut compléter son profil à partir d’un CV, postuler et préparer ses entretiens. Le recruteur suit les dossiers et confronte les résultats de l’analyse au CV d’origine avant de décider.

[Application Vercel](https://smartrecruit-ia.vercel.app/login) · [Démonstration Azure](https://smartrecruitia-emsi-zs.belgiumcentral.cloudapp.azure.com/login) · [Chaîne GitHub Actions](https://github.com/zakariaeshabi/SmartRecruitIA/actions?query=branch%3Adevops-infra) · [Installation et exploitation](infra/README.md)

En local, IntelliJ exécute React et Java. Docker héberge uniquement PostgreSQL sur le port 15432. Le laboratoire Kubernetes se lance séparément pour les exercices de livraison. Ne lancez pas une seconde base pour ouvrir le PFA.

| Environnement | Architecture | Contrôle |
|---|---|---|
| Vercel | Services web et API Java définis dans [vercel.json](vercel.json), PostgreSQL Supabase, CV en base, limite de 4 Mo | [État de l’API Vercel](https://smartrecruit-ia.vercel.app/api/health) |
| Azure for Students | VM Linux, K3s et Helm. Espaces dev, recette et production. Seule l’application de production est publique en HTTPS. PostgreSQL et les fichiers utilisent des volumes persistants | [État de l’API Azure](https://smartrecruitia-emsi-zs.belgiumcentral.cloudapp.azure.com/api/health) |
| Poste de développement | React sur 5173, Spring Boot sur 18080 et PostgreSQL sur 15432. CV limités à 10 Mo | [État de l’API locale](http://127.0.0.1:18080/api/health) |

Les bases sont indépendantes. L’inscription, le mot de passe et les codes de vérification sont propres au site utilisé. En cas de mot de passe oublié, demander un code **sur le site d’origine** puis saisir le dernier code reçu sous dix minutes. Le message de confirmation reste identique pour une adresse inconnue afin de protéger la confidentialité des comptes. Le logo du projet est intégré au courriel en PNG, avec une version texte pour les clients sans images.

### Exploitation Azure

Le [module Terraform Azure](infra/azure/main.tf) décrit le réseau, la VM, le disque et l’arrêt quotidien à **04 h UTC**. La VM reste désallouée jusqu’à sa prochaine mise en marche. Le disque et l’adresse IP restent réservés. Le [lanceur Windows](infra/azure/Demarrer-SmartRecruitIA.cmd) est destiné au poste de l’opérateur déjà configuré. Il vérifie l’abonnement étudiant, la limite de dépenses et l’identité de la VM, puis attend que la page de connexion et l’API répondent. Les fichiers de configuration privés et l’état Terraform restent hors du dépôt.

Le [script de livraison](infra/azure/release.sh) déploie les images web et API portant le même SHA dans les espaces dev puis recette. La production exige la validation de cette paire en recette et une approbation explicite du SHA. Helm revient à la révision précédente si la mise à niveau atomique échoue. Le contrôle vérifie les migrations Flyway V1 à V4, le certificat TLS, la santé de l’API et le refus d’accès au profil sans session. Les [contrôles de supervision](infra/check_monitoring.py) couvrent Prometheus, Grafana et Loki. Les alertes de test sont réservées à la recette.

### Données de démonstration et accès

Les trois installations peuvent présenter les mêmes dossiers après une synchronisation ponctuelle. Chaque serveur conserve ses propres comptes, codes de vérification, sessions et journaux. Un changement ultérieur sur un site reste local à ce site. Les comparaisons portent sur le profil recruteur, les offres, les fiches, les versions des CV, les candidatures, les analyses et les entretiens. Plusieurs versions peuvent appartenir à la même fiche. Les homonymes ne sont pas fusionnés sur leur seul nom.

Pour une démonstration publique, utiliser uniquement les [données fictives](demo/donnees-demo.json). Garder les dossiers réels, les exports et les paramètres privés hors de Git. Après une compilation interrompue dans IntelliJ, arrêter la compilation et lancer `Start-SmartRecruit.ps1` sans `-NoBuild` pour reconstruire les classes et vérifier le JAR avant le lancement.

### Connexion et ergonomie mobile

La connexion renvoie le profil public avec la session. Une reconnexion après rechargement vérifie le profil auprès du serveur. Si la connexion tarde, le formulaire affiche un message puis permet de réessayer au bout de 25 secondes. Un démarrage à froid peut rallonger le premier accès.

Les offres, les profils et les listes s’adaptent à la largeur disponible. Le bouton de thème permet de basculer entre clair et sombre. Le mode système reste disponible dans les paramètres. Sur écran tactile, le tiroir de l’assistant tient compte de la hauteur disponible lorsque le clavier s’ouvre et attend un appui sur le champ pour lui donner le focus. Le zoom manuel reste disponible.

## Projet DevOps individuel

Cette branche isole le travail d’infrastructure du PFA. Le [guide d’installation et de démonstration](infra/README.md) décrit les prérequis, les tests et la promotion manuelle. Le parcours IntelliJ du PFA reste indépendant.

~~~mermaid
flowchart LR
  A[Push ou PR] --> B[Tests et couverture]
  A --> C[Gitleaks et CodeQL]
  A --> D[Terraform et Ansible]
  B & C & D --> E[Docker et Playwright]
  E --> F[Trivy et SBOM]
  F --> G[K3s sur runner temporaire]
  G --> H[Recréation et rollback]
  H -->|Push validé| I[GHCR par SHA]
~~~

**Portée.** GitHub Actions détruit son cluster de recette en fin de job. La démonstration indépendante sur le poste permet de promouvoir la paire d’images testée et d’observer les métriques. Le module de cloud privé nécessite une infrastructure institutionnelle autorisée. Aucune donnée du PFA n’est requise.

## Quel environnement lancer ?

| Objectif | Services à lancer | Accès local |
|---|---|---|
| Développer ou présenter le PFA | Docker Desktop pour PostgreSQL, puis **SmartRecruitIA** dans IntelliJ | [Application](http://127.0.0.1:5173/login) |
| Démontrer la livraison sur la [branche devops](https://github.com/zakariaeshabi/SmartRecruitIA/tree/devops) | Docker Compose via le script de préproduction | [Site de test](http://127.0.0.1:15174/login) et [Mailpit](http://127.0.0.1:18026) |
| Observer la préproduction | Profil de supervision de la branche devops | [Grafana](http://127.0.0.1:13000/d/smartrecruit) et [Prometheus](http://127.0.0.1:19090/alerts) |

**Un seul environnement suffit.** Chaque base conserve ses propres comptes et ses CV. Si la connexion échoue, vérifier d’abord le port du site. La préproduction utilise Mailpit pour les codes et désactive les appels externes à Gemini.

## Le projet

SmartRecruit IA est un PFA de développement full stack consacré au parcours de recrutement. Il relie la création d’une offre, le partage d’un profil, l’import d’un CV, la candidature et l’entretien dans une base persistante. L’IA fournit des pistes de lecture fondées sur le contenu des documents ; la décision appartient au recruteur.

### Deux espaces, un parcours commun

| Candidat | Recruteur |
|---|---|
| Compte et email vérifiés par code | Offres en brouillon, publiées ou archivées |
| Profil, photo et CV PDF/DOCX | Dossiers candidats et notes internes |
| Partage volontaire avec un recruteur choisi | Réception des profils partagés et candidatures |
| Recherche d’offres et favoris | Association d’un candidat à une offre |
| Candidature et suivi du statut | Comparaison CV/offre et extraits justificatifs |
| Calendrier personnel, confirmation et demande de déplacement | Calendrier interactif, proposition de créneaux et contrôle des conflits |
| Simulation privée en cinq questions avec conseils et bilan | Suivi Kanban et mise à jour des candidatures |
| Conseils sur le CV et assistant contextuel | Indicateurs et rapports issus de la base |

Un compte candidat nouvellement créé reste personnel. Il devient visible dans l’espace d’un recruteur après un **partage explicite** ou une **candidature à l’une de ses offres**. Les CV et coordonnées sont synchronisés avec les dossiers concernés.

### Préparer et suivre un entretien

- **Recruteur · Tableau de bord → Suivi** ou **Candidatures → Kanban**. Filtrez par offre, puis faites glisser une carte ou utilisez son menu de statut. Les huit étapes restent accessibles par défilement horizontal. Chaque carte représente une candidature. Un score n’apparaît que si ce CV a déjà été analysé pour cette offre. Le candidat retrouve le statut dans son espace après actualisation.
- **Entretiens**. Naviguez par jour, semaine ou mois. Un clic sur une date ouvre la journée. Une case libre préremplit la date et l’heure côté recruteur. Sélectionnez un rendez-vous pour afficher ses actions. Le serveur contrôle les conflits sur des créneaux d’une heure. Les annulations restent dans la liste. Le candidat peut confirmer ou proposer un autre horaire depuis **Mes entretiens**.
- **Candidat · Simulation IA**. Choisissez une offre ouverte ou démarrez depuis sa fiche. Répondez aux cinq questions et consultez les conseils après chaque réponse. Le bilan disparaît en quittant la page. Aucune réponse ne rejoint le dossier du recruteur.

En mode IA, le serveur transmet au fournisseur le descriptif du poste, les compétences et, pour chaque conseil, la question et la réponse. Le CV et les coordonnées du profil sont exclus de la requête. Évitez les informations personnelles dans vos réponses. Le **mode local** utilise des règles sans appel au modèle et prend le relais en cas d’indisponibilité. La dictée facultative dépend du navigateur et de son service de transcription.

## Aperçu

| Préremplissage du profil | Dossiers du recruteur |
|---|---|
| ![Profil candidat avec suggestions du dernier CV](docs/screenshots/profil-cv.png) | ![Sélection et consultation des dossiers](docs/screenshots/dossiers.png) |

**Candidat.** Dans *Mes CV*, importer un PDF ou un DOCX avec texte, puis ouvrir *Mon profil*. Le serveur lit le dernier CV personnel et repère les informations explicitement présentes. Le traitement ne sollicite aucun fournisseur externe. Les suggestions laissent intacts les champs déjà renseignés, la photo et l’adresse de connexion. Les vérifier, les corriger ou les retirer avant de cliquer sur *Enregistrer mon profil*. Une adresse de contact différente dans l’en-tête empêche le préremplissage automatique.

**Recruteur.** Depuis *Candidats*, sélectionner une ou plusieurs fiches puis choisir *Supprimer*. La confirmation supprime de cet espace les fiches, copies de CV, candidatures, rendez-vous et analyses associés. Le compte du candidat et ses fichiers personnels sont préservés. L’opération est transactionnelle et réservée au propriétaire. Pour conserver l’historique, choisir *Archiver*.

<details>
<summary>Voir la demande de confirmation</summary>

![Confirmation de suppression d’une fiche fictive](docs/screenshots/suppression.png)

</details>

Les captures ci-dessous utilisent des données de démonstration. Les comptes, mots de passe, clés et CV personnels sont exclus du dépôt.

| Tableau de bord | Mode sombre |
|---|---|
| ![Tableau de bord](docs/screenshots/dashboard-light.jpg) | ![Mode sombre](docs/screenshots/dashboard-dark.jpg) |

| Espace candidat | Candidats et CV |
|---|---|
| ![Espace candidat](docs/screenshots/candidate.jpg) | ![Dossiers candidats](docs/screenshots/candidates.jpg) |

<details><summary>Interface mobile et assistant IA</summary>

| Offres | Assistant tactile | Candidats |
|---|---|---|
| ![Offres en thème clair](docs/screenshots/mobile-offres.png) | ![Assistant ouvert sans clavier](docs/screenshots/mobile-assistant.png) | ![Candidats en thème sombre](docs/screenshots/mobile-candidats.png) |

</details>

<details><summary>E-mail de réinitialisation</summary>

![E-mail avec le logo SmartRecruit IA et un code fictif](docs/screenshots/confirmation-email.jpg)

</details>

## DevOps et livraison

La branche [devops](https://github.com/zakariaeshabi/SmartRecruitIA/tree/devops) reprend le PFA et ajoute le [workflow GitHub Actions](https://github.com/zakariaeshabi/SmartRecruitIA/blob/devops/.github/workflows/ci.yml). Le [guide de déploiement](https://github.com/zakariaeshabi/SmartRecruitIA/blob/devops/docs/DEVOPS.md) décrit la préparation du JAR et du site React, la configuration de la supervision et le retour à une révision précédente.

~~~mermaid
flowchart LR
    G["Gitleaks"] --> D["Recette Docker"]
    J["Java et PostgreSQL"] --> D
    F["React et TypeScript"] --> D
    D --> P["Chrome et redémarrage"]
    P --> T["Trivy et CycloneDX"]
    T -->|Push autorisé| R["Registre GHCR"]
    R -->|Révision choisie| S["Préproduction locale"]
    S --> M["Prometheus et Grafana"]
~~~

Après avoir compilé les deux composants **sur la branche devops-infra**, lancer ces commandes depuis la racine du projet.

~~~powershell
node devops/stage.mjs up
node devops/stage.mjs monitor
node devops/stage.mjs status
~~~

La commande `node devops/stage.mjs check` lance une recette isolée et éphémère. Pour arrêter la démonstration en conservant ses volumes, utiliser `node devops/stage.mjs down`.

Lors de [l’exécution du 19 décembre 2026](https://github.com/zakariaeshabi/SmartRecruitIA/actions/runs/50541521759), les cinq tâches ont réussi sur la révision `d2956cf`. Le registre a reçu les deux images testées. Trivy n’a signalé aucune alerte élevée ou critique sur ces images lors de ce contrôle. Une demande de fusion vérifie le code sans publier d’images. Le choix de la révision à déployer en préproduction reste manuel.

**Paquets GitHub Container Registry** · [API](https://github.com/zakariaeshabi/SmartRecruitIA/pkgs/container/smartrecruitia-api) · [Site web](https://github.com/zakariaeshabi/SmartRecruitIA/pkgs/container/smartrecruitia-web)

## Démarrage

### Prérequis

- Windows PowerShell 5.1 pour les lanceurs et le stockage local DPAPI.
- Java 17, Node.js 24 et Docker Desktop en mode conteneurs Linux.
- Une clé Gemini pour l’assistant et un serveur SMTP pour les courriels du PFA. La démonstration DevOps utilise Mailpit et fonctionne sans ces identifiants.

### Installation locale

~~~powershell
git clone --branch devops-infra https://github.com/zakariaeshabi/SmartRecruitIA.git
cd SmartRecruitIA
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\Configure-SmartRecruit.ps1
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\Start-SmartRecruit.ps1
~~~

Le premier lancement installe les dépendances, compile et exécute les tests. Après compilation, utiliser -NoBuild pour relancer rapidement. Le nom historique Start-SmartRecruitDocker.ps1 appelle désormais le même lanceur.

| Service local | Adresse | Usage |
|---|---|---|
| Application | http://127.0.0.1:5173 | Espaces candidat et recruteur |
| API SmartRecruit | http://127.0.0.1:18080/api/health | Identité du service et disponibilité PostgreSQL |
| PostgreSQL | 127.0.0.1:15432 | IntelliJ ou console SQL |

Dans Docker Desktop, le groupe **smartrecruitia** contient uniquement **db (PostgreSQL)**. Le frontend et le backend s'exécutent dans IntelliJ ou via le lanceur. Le volume existant et les CV sont conservés. Les anciens conteneurs web, api et database ne sont plus nécessaires.

Pour le lancement quotidien, gardez uniquement le conteneur **smartrecruitia-db** et démarrez **SmartRecruitIA** dans IntelliJ. Le port local **15432** évite le conflit avec PostgreSQL installé sur Windows. Le port interne du conteneur reste **5432**. Le groupe de préproduction est facultatif. La commande `node devops/stage.mjs down` depuis la branche devops-infra retire son groupe sans effacer ses volumes.

### Ouvrir PostgreSQL sous Windows

Le lien de Docker Desktop sur le port 15432 lance une requête HTTP. PostgreSQL attend une connexion SQL, ce qui explique la page vide dans Chrome.

- **Navigateur** — ouvrir [l’application](http://127.0.0.1:5173/login) ou [la sonde de connexion à la base](http://127.0.0.1:5173/api/health). La sonde effectue un SELECT 1.
- **Console** — après configuration, ouvrir [Ouvrir-Base.cmd](Ouvrir-Base.cmd) dans le dossier du projet. Saisir `\dt` pour lister les tables et `\q` pour quitter. Pour un diagnostic seul, exécuter `.\Ouvrir-Base.cmd -Check` dans PowerShell.
- **IntelliJ IDEA** — ouvrir *Database → Data Source → PostgreSQL*, utiliser `jdbc:postgresql://127.0.0.1:15432/smartrecruit` et les identifiants locaux, puis *Test Connection*. Ne pas publier de mot de passe dans le fichier de configuration.

### Exécuter dans IntelliJ IDEA

1. Ouvrir le dossier racine et importer backend/pom.xml comme module Maven.
2. Choisir un JDK 17 et le Node.js local.
3. Sélectionner **SmartRecruitIA**, puis **Run**. Les configurations **Backend Spring Boot** et **Frontend React** démarrent ensemble.

PostgreSQL démarre automatiquement si nécessaire. Le backend charge les secrets DPAPI à chaque Run. Le frontend attend une réponse contenant status=UP et service=smartrecruit-api avant de démarrer. Il n'accepte pas la réponse d'un autre projet. Le port 18080 évite le conflit avec les applications utilisant 8080, notamment Med-RDV. Un port occupé par un autre programme provoque un message explicite. Aucun processus étranger n'est arrêté.

Ne pas lancer simultanément les configurations individuelles et le groupe complet. Pour relancer, arrêter le groupe puis utiliser Run ; la préparation sait aussi fermer les anciens services de ce même dossier.

## Architecture

~~~mermaid
flowchart LR
  C[Candidat] --> WEB[React / TypeScript]
  R[Recruteur] --> WEB
  WEB --> V[Vite : 5173]
  V --> API[Spring Boot / Java 17 : 18080]
  API --> DB[(PostgreSQL 16 / Docker · 15432 vers 5432)]
  API --> CV[Stockage local des CV]
  API --> AI[Gemini API]
  API --> SMTP[SMTP / codes de vérification]
~~~

Le backend distingue les contrôleurs HTTP, les services métier, les repositories JPA et la sécurité JWT. Flyway gère les évolutions du schéma. Les dossiers candidats et les offres sont rattachés à leur recruteur ; les accès sont contrôlés côté serveur.

### De la candidature à l’entretien

~~~mermaid
sequenceDiagram
  actor C as Candidat
  participant W as Interface
  participant A as API Spring Boot
  participant D as PostgreSQL
  actor R as Recruteur
  C->>W: Importer le CV et postuler
  W->>A: POST candidature avec JWT
  A->>D: Vérifier offre, CV et absence de doublon
  A->>D: Enregistrer dossier et candidature
  A-->>W: Candidature enregistrée
  R->>A: Consulter et proposer un entretien
  A->>D: Enregistrer créneau et notifications
  C->>A: Confirmer ou demander un autre créneau
  A->>D: Mettre à jour le statut
~~~

### Modèle de données principal

~~~mermaid
erDiagram
  USERS ||--o{ JOB_OFFER : possede
  USERS ||--o{ CANDIDATE : partage
  CANDIDATE ||--o{ RESUME : contient
  JOB_OFFER ||--o{ JOB_APPLICATIONS : recoit
  CANDIDATE ||--o{ JOB_APPLICATIONS : concerne
  JOB_APPLICATIONS ||--o{ INTERVIEWS : planifie
  CANDIDATE ||--o{ MATCH_RECORD : analyse
  JOB_OFFER ||--o{ MATCH_RECORD : compare
  USERS ||--o{ NOTICE : recoit
  USERS ||--o{ AUDIT_EVENT : historise
~~~

## Structure du dépôt

~~~text
SmartRecruitIA/
├── backend/
│   ├── src/main/java/com/smartrecruit/
│   │   ├── config/          # Sécurité et initialisation
│   │   ├── controller/      # API REST
│   │   ├── dto/             # Validation des requêtes
│   │   ├── model/           # Entités JPA
│   │   ├── repository/      # Accès PostgreSQL
│   │   ├── security/        # JWT et limitation des tentatives
│   │   └── service/         # Parcours métier, CV, IA et OTP
│   ├── src/main/resources/  # Configuration, migrations et email HTML
│   └── src/test/            # Tests PostgreSQL / Testcontainers
├── frontend/
│   ├── src/api/             # Client HTTP commun
│   ├── src/components/      # Composants et identité visuelle
│   ├── src/pages/           # Espaces candidat et recruteur
│   ├── public/              # Logos SVG
│   └── tests/               # Parcours Playwright
├── demo/                    # Profils et CV entièrement fictifs
├── docs/                    # Captures et documentation
├── scripts/                 # Chargement et protection des secrets
├── .run/                    # Configurations IntelliJ
├── docker-compose.yml       # PostgreSQL uniquement
├── compose.devops.yml       # Préproduction isolée
├── devops/                  # Déploiement, supervision et analyse des images
└── .github/workflows/       # Intégration et livraison continues
~~~

## Configuration

Les valeurs attendues sont décrites dans [docs/CONFIGURATION.md](docs/CONFIGURATION.md). La configuration locale est chiffrée pour le compte Windows dans .smartrecruit/settings.secrets.xml. Docker reçoit uniquement le mot de passe PostgreSQL. Les secrets IA et SMTP restent côté backend, dans un dossier protégé et ignoré par Git.

La clé Gemini n’est jamais envoyée au navigateur. Les mots de passe de connexion sont hachés. Les codes OTP sont hachés, limités dans le temps et en nombre d’essais.

## Gestion du compte

Dans **Mon profil**, la photo peut être remplacée ou retirée. Enregistrez le profil pour conserver le changement. Les fichiers PNG, JPEG et WebP sont acceptés jusqu’à 1 Mo.

| Rôle | Action dans Mon profil | Effets après confirmation |
|---|---|---|
| Recruteur | Supprimer définitivement mon compte | Le compte disparaît. Les offres et les candidatures en cours sont archivées, les entretiens à venir sont annulés et les candidats conservent leur historique. |
| Candidat | Archiver mon compte | L’accès est désactivé. Le profil, les CV et les candidatures sont conservés. Les recruteurs gardent accès aux dossiers déjà transmis. L’adresse reste associée au compte archivé. |

La saisie du mot de passe actuel déclenche l’envoi d’un code à six chiffres. Le code est lié au compte et à l’action, valable dix minutes et limité à cinq essais. Le compte reste actif tant que le code n’a pas été validé. Après confirmation, les sessions sont révoquées. Un second email confirme l’opération. Si le serveur SMTP est indisponible, SmartRecruit réessaie d’envoyer ce reçu pendant 24 heures.

## Analyse des CV

Les PDF contenant du texte et les DOCX sont extraits côté serveur. La couverture des compétences requises est calculée à partir des mentions textuelles. Gemini fournit des explications et des suggestions. Les citations sont confrontées au contenu du CV. Les erreurs de clé, de quota et de délai sont affichées clairement.

Le score mesure une couverture textuelle, pas la compétence globale, la personnalité ou l’aptitude professionnelle. Aucune décision d’embauche n’est automatisée.

Le bouton **Poser une question** ouvre une discussion générale pour les deux rôles. Aucun dossier n’est chargé et seuls les derniers messages de cette discussion accompagnent la question. **Agent IA** analyse un dossier explicitement choisi par le recruteur. **Assistant carrière** utilise le dernier CV du candidat. Les conversations sont séparées.

Les salutations et les demandes simples de score sont traitées localement. Une question sur un dossier utilise le contexte fourni et les sept derniers messages au maximum. L’assistant général ne consulte aucun dossier. Avec le fournisseur Google et le modèle de base par défaut, le chat et les analyses utilisent Gemini 3.1 Flash-Lite. Les variables serveur `OPENAI_CHAT_MODEL` et `OPENAI_DOCUMENT_MODEL` permettent de les configurer séparément. Les délais de lecture sont de 12 secondes pour les échanges interactifs et de 22 secondes pour les documents.

L’extraction conserve uniquement les champs accompagnés d’une citation vérifiable. Le classement enchaîne les analyses une par une, sans pause fixe. On peut l’arrêter après le dossier en cours. En cas de quota épuisé, le traitement s’interrompt et indique combien de dossiers restent à traiter. En cas de panne, la vérification locale du CV et les conseils de secours sont identifiés comme tels.

## Validation

La [suite de régression responsive](frontend/tests/viewport.spec.ts) utilise des offres et des profils fictifs. Elle vérifie les deux rôles, les thèmes, le menu, les largeurs de 320 à 1 536 pixels, le tiroir de discussion et l’arrêt sur quota. Les tests de bout en bout avec inscription, dépôt de CV, candidature, entretien et réinitialisation utilisent un PostgreSQL de test et Mailpit. Ne jamais lancer ces scénarios de création de comptes sur une URL de production.

**Authentification.** L’API accepte uniquement les sessions signées au format JWS compact, limitées à 4 096 caractères. La décompression et le déchiffrement JWE sont désactivés. Voir le [suivi de CVE-2026-142242](docs/VALIDATION.md#sessions-jwt).

La suite comporte **87 tests**. Les résultats des exécutions sont disponibles dans [GitHub Actions](https://github.com/zakariaeshabi/SmartRecruitIA/actions).

| Suite | Tests | Périmètre |
|---|---:|---|
| Préremplissage | 2 | Extraction littérale et identité incohérente |
| Java et PostgreSQL | 33 | Comptes, rôles, candidatures, entretiens, migrations, clôture et reprise des envois |
| Sessions JWT | 4 | Signature, identité, durée de validité, compression et format |
| Contrat IA | 16 | Contexte, réponses locales, délai, quotas et erreurs simulées |
| Extraction de CV | 5 | PDF, DOCX et fichiers invalides |
| Démarrage React | 4 | Identité de l’API et disponibilité au démarrage |
| Playwright avec Chrome | 23 | Parcours candidat et recruteur, Kanban, calendrier, simulation, navigation mobile, thèmes, assistant tactile, délais et e-mails |

Le [parcours candidat et recruteur](frontend/tests/recruitment.spec.ts) identifie le recruteur et son offre par un nom unique à chaque exécution. Il peut donc être relancé dans une recette contenant déjà des offres. Exécuter les tests qui créent des dossiers uniquement sur une base isolée avec Mailpit.

Les parcours utilisent des comptes fictifs et Mailpit pour contrôler les messages SMTP. La délivrabilité dans une boîte externe et la tenue en charge restent à mesurer. Le contrôle facultatif du fournisseur IA utilise un CV et des réponses d’entretien fictifs et distingue les réponses locales des réponses du modèle.

Laisser IntelliJ terminer sa compilation avant de lancer Maven. Exécuter les étapes dans l’ordre pour que Playwright utilise le dernier JAR et la dernière version de l’interface.

~~~powershell
# Depuis backend, Docker actif
.\mvnw.cmd -B -ntp verify

# Depuis frontend
npm.cmd ci
npm.cmd audit --audit-level=high
npm.cmd run lint -- --deny-warnings
.\node_modules\.bin\tsc.cmd -p tsconfig.tests.json
npm.cmd run test:startup
npm.cmd run build

# Depuis la racine, ports de test libres
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\Test-SmartRecruitUI.ps1

# Facultatif, avec la configuration locale chiffrée sous Windows
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\Test-SmartRecruitRecovery.ps1
~~~

Les tests backend utilisent PostgreSQL dans Testcontainers. Les parcours navigateur utilisent une base isolée et un serveur Mailpit pour vérifier réellement le passage du code par SMTP, sans envoyer d’emails de test à une boîte externe. Voir [docs/VALIDATION.md](docs/VALIDATION.md) pour le détail des contrôles du 16 décembre.

L’option `-CheckLiveAi` du script UI ajoute un appel réel à Gemini sur un CV fictif et utilise le quota du compte configuré. Le test de restauration compare les tables de la base locale à une copie temporaire, puis supprime cette copie. Éviter les écritures pendant cette comparaison.

Si la connexion est refusée, vérifier le mot de passe proposé par le navigateur. La commande **Mot de passe oublié ?** envoie un code valable dix minutes. Au cinquième échec, la connexion est bloquée pendant quinze minutes. La réinitialisation par code reste disponible.

## Données et sauvegardes

Utiliser uniquement des valeurs fictives dans les exemples et les captures. Conserver les paramètres locaux dans `.smartrecruit/`, hors du dépôt. Ne jamais publier les clés, les identifiants SMTP, les fichiers de session, les CV réels ou les sauvegardes. En cas d’exposition, révoquer la valeur concernée et la remplacer dans la configuration locale. Voir les [consignes de sécurité](SECURITY.md).

Le dossier demo contient 12 profils et CV fictifs ainsi que 6 offres pour la présentation. Les comptes réels, données PostgreSQL, uploads personnels, journaux et sauvegardes ne sont pas publiés. Les sauvegardes PostgreSQL locales sont chiffrées. Read-SmartRecruitBackup.ps1 permet leur lecture autorisée par le même compte Windows.

**Équipe : [Zakariae SHABI](https://github.com/zakariaeshabi), Mohamed ARHAM et El Mehdi OUKADA** · EMSI, DSIO-G2 · 2026–2027.

## Autres projets

[SmartRecruit IA](https://github.com/zakariaeshabi/SmartRecruitIA) · [SmartParking Android](https://github.com/zakariaeshabi/SmartParking-project) · [API SmartParking](https://github.com/zakariaeshabi/smartparking-backend) · [Med-RDV](https://github.com/zakariaeshabi/Med-RDV) · [EMSI Connect](https://github.com/zakariaeshabi/EMSI_Connect_Supabase) · [Prototype Flutter](https://github.com/zakariaeshabi/Trying_flutter)
