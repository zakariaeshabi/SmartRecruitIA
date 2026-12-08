<div align="center">
  <img src="frontend/public/brand-mark.svg" width="88" alt="Logo SmartRecruit IA" />
  <h1>SmartRecruit IA</h1>
  <p><strong>Le talent rencontre l’intelligence.</strong></p>
  <p>Plateforme de recrutement avec espaces candidat et recruteur, analyse de CV explicable et suivi des candidatures.</p>
  <p>React · TypeScript · Spring Boot · Java 17 · PostgreSQL · Gemini · Docker</p>
  <p><a href="#aperçu">Aperçu</a> · <a href="#démarrage">Démarrage</a> · <a href="#architecture">Architecture</a> · <a href="#validation">Validation</a> · <a href="docs/SECURITY.md">Sécurité</a></p>
</div>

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
| Confirmation ou demande de déplacement d’un entretien | Planification et suivi des entretiens |
| Conseils sur le CV et assistant contextuel | Indicateurs et rapports issus de la base |

Un compte candidat nouvellement créé reste personnel. Il devient visible dans l’espace d’un recruteur après un **partage explicite** ou une **candidature à l’une de ses offres**. Les CV et coordonnées sont synchronisés avec les dossiers concernés.

## Aperçu

Les captures ci-dessous utilisent des données de démonstration. Les comptes, mots de passe, clés et CV personnels sont exclus du dépôt.

| Tableau de bord | Mode sombre |
|---|---|
| ![Tableau de bord](docs/screenshots/dashboard-light.jpg) | ![Mode sombre](docs/screenshots/dashboard-dark.jpg) |

| Espace candidat | Candidats et CV |
|---|---|
| ![Espace candidat](docs/screenshots/candidate.jpg) | ![Dossiers candidats](docs/screenshots/candidates.jpg) |

<details><summary>Email de confirmation</summary>

![Email de confirmation avec code fictif](docs/screenshots/confirmation-email.jpg)

</details>

## Démarrage

### Prérequis

- Windows PowerShell 5.1 pour les lanceurs et le stockage local DPAPI.
- Java 17, Node.js 24 et Docker Desktop en mode conteneurs Linux.
- Une clé Gemini et un serveur SMTP ; Gmail nécessite un mot de passe d’application.

### Installation locale

~~~powershell
git clone https://github.com/zakariaeshabi/SmartRecruitIA.git
cd SmartRecruitIA
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\Configure-SmartRecruit.ps1
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\Start-SmartRecruitDocker.ps1
~~~

Le premier lancement installe les dépendances frontend, compile, exécute les tests backend et construit les images. Les suivants peuvent utiliser -NoBuild.

| Service local | Adresse | Usage |
|---|---|---|
| Application | http://localhost:5173 | Connexion, inscription, espaces métier |
| API | http://localhost:8080/api/health | État de l’API et de PostgreSQL |
| Administration PostgreSQL | http://localhost:8081 | Interface Adminer locale |
| PostgreSQL | localhost:5432 | IDE ou client SQL |

Dans Docker Desktop, le groupe **smartrecruitia** contient web, api, db et database. Les ports publiés sont limités à la boucle locale. Le volume PostgreSQL existant est réutilisé lorsqu’il est détecté ; aucune suppression de volume n’est nécessaire.

Pour accéder à la base, lancer **Ouvrir-Base.ps1** : le serveur, l’utilisateur et le nom de base sont préparés, et le mot de passe est copié localement pour être collé dans Adminer. Il n’est pas enregistré dans le README.

### Exécuter dans IntelliJ IDEA

1. Ouvrir le dossier racine et importer backend/pom.xml comme module Maven.
2. Choisir un JDK 17 et le Node.js local.
3. Lancer Ouvrir-IntelliJ.ps1 pour préparer PostgreSQL et libérer les ports de l’application Docker.
4. Sélectionner **SmartRecruit IA**, puis Run.

Les configurations **01 - Backend Spring Boot** et **02 - Frontend React** peuvent aussi être lancées séparément. La préparation automatique du mode IntelliJ conserve PostgreSQL et libère les ports occupés par le frontend/API Docker, même si le projet est ouvert directement dans l’IDE. Le backend lit les secrets DPAPI à chaque Run. Le frontend Vite et nginx utilisent tous deux le chemin /api.

## Architecture

~~~mermaid
flowchart LR
  C[Candidat] --> WEB[React / TypeScript]
  R[Recruteur] --> WEB
  subgraph Docker[Projet Docker : smartrecruitia]
    WEB --> N[Nginx : 5173]
    N --> API[Spring Boot / Java 17 : 8080]
    API --> DB[(PostgreSQL 16)]
    API --> CV[Stockage des CV]
    A[Adminer local : 8081] --> DB
  end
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
├── compose.full.yml         # Groupe Docker complet
└── .github/workflows/       # Vérification CI
~~~

## Configuration

Les valeurs attendues sont décrites dans [docs/CONFIGURATION.md](docs/CONFIGURATION.md). La configuration locale est chiffrée pour le compte Windows dans .smartrecruit/settings.secrets.xml. Le lanceur prépare les fichiers montés comme secrets Docker dans un dossier local protégé et ignoré par Git.

La clé Gemini n’est jamais envoyée au navigateur. Les mots de passe de connexion sont hachés ; les codes OTP sont hachés, limités dans le temps et en nombre d’essais.

## Analyse des CV

Les PDF contenant du texte et les DOCX sont extraits côté serveur. La couverture des compétences requises est calculée à partir des mentions textuelles ; Gemini fournit des explications et des suggestions. Les citations sont confrontées au contenu du CV. Les erreurs de clé, de quota et de délai sont affichées clairement.

Le score mesure une couverture textuelle, pas la compétence globale, la personnalité ou l’aptitude professionnelle. Aucune décision d’embauche n’est automatisée.

## Validation

~~~powershell
# Depuis backend, Docker actif
.\mvnw.cmd -B -ntp verify

# Depuis frontend
npm ci
npm run lint
npm run build

# Depuis la racine, ports de test libres
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\Test-SmartRecruitUI.ps1
~~~

Les tests backend utilisent PostgreSQL dans Testcontainers. Les parcours navigateur utilisent une base isolée et un serveur Mailpit pour vérifier réellement le passage du code par SMTP, sans envoyer d’emails de test à une boîte externe. Voir [docs/VALIDATION.md](docs/VALIDATION.md) pour les résultats et limites de la livraison.

## Données et sauvegardes

Le dossier demo contient 12 profils et CV fictifs ainsi que 6 offres pour la présentation. Les comptes réels, données PostgreSQL, uploads personnels, journaux et sauvegardes ne sont pas publiés. Les sauvegardes PostgreSQL locales sont chiffrées ; Read-SmartRecruitBackup.ps1 permet leur lecture autorisée par le même compte Windows.

**Équipe : [Zakariae SHABI](https://github.com/zakariaeshabi), Mohamed ARHAM et El Mehdi OUKADA** · EMSI, DSIO-G2 · 2026–2027.

## Rapport PFA

Le [rapport LaTeX](rapport/main.tex), sa [version en un seul fichier](rapport/Rapport-SmartRecruitIA-complet.tex) et les figures sont regroupés dans le dossier rapport. Le texte est en noir et présente l’étude de l’existant, Scrum, les sprints et le Gantt, les choix techniques, trois diagrammes UML, la réalisation et les résultats de validation.

## Autres projets

[SmartRecruit IA](https://github.com/zakariaeshabi/SmartRecruitIA) · [SmartParking Android](https://github.com/zakariaeshabi/SmartParking-project) · [API SmartParking](https://github.com/zakariaeshabi/smartparking-backend) · [Med-RDV](https://github.com/zakariaeshabi/Med-RDV) · [EMSI Connect](https://github.com/zakariaeshabi/EMSI_Connect_Supabase) · [Prototype Flutter](https://github.com/zakariaeshabi/Trying_flutter)
