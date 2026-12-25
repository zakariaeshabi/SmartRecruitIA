# SmartRecruit IA · Guide de recette Docker

Le [guide de la branche devops-infra](../infra/README.md) complète ce scénario avec Kubernetes, Terraform, Ansible et la promotion manuelle. Ce document décrit le banc de test Docker.

Le même dépôt contient l’application du PFA et sa chaîne de livraison. Le parcours habituel dans IntelliJ reste disponible. Pour une démonstration sans données personnelles, utiliser la préproduction Docker.

[Exécutions GitHub Actions](https://github.com/zakariaeshabi/SmartRecruitIA/actions/workflows/ci.yml?query=branch%3Adevops-infra) · [Workflow](../.github/workflows/ci.yml) · [Orchestration](../compose.devops.yml) · [Supervision](../devops/monitoring/)

## Du commit à la livraison

~~~mermaid
flowchart LR
  A[Push ou pull request] --> B[Gitleaks]
  A --> C[Maven et PostgreSQL]
  A --> D[React et TypeScript]
  C -->|JAR| E
  D -->|dist| E
  B --> E[Images Docker]
  E --> F[Déploiement isolé]
  F --> G[Playwright et redémarrage]
  G --> H[Trivy et inventaires]
  H -->|Push validé| I[GitHub Container Registry]
  I -->|SHA choisi| J[Préproduction locale]
  J --> K[Prometheus et Grafana]
~~~

| Étape | Preuve à présenter |
|---|---|
| Intégration | Gitleaks analyse les sources. Maven exécute les tests avec PostgreSQL réel dans Testcontainers. Le frontend passe l’audit npm, le lint, le typage, les tests de démarrage et la compilation. |
| Déploiement continu de test | Chaque exécution réussie des étapes précédentes installe le JAR et le site compilé dans deux images. Docker Compose démarre une pile éphémère sur le runner GitHub. |
| Recette | Chrome parcourt les espaces candidat et recruteur. Un compte synthétique vérifié via Mailpit retrouve sa session après arrêt et redémarrage de PostgreSQL, de l’API et du site. Seuls les volumes créés pour cet essai sont détruits. |
| Contrôle des images | L’artefact **inventaires-et-controles** contient deux nomenclatures CycloneDX et deux rapports Trivy. Toute alerte critique bloque la publication. Le résumé distingue les niveaux élevé et critique. |
| Livraison continue | Sur un push validé vers `devops-infra` du dépôt d’origine, un job dédié contrôle la somme SHA-256 de l’archive et publie les images déjà testées. Une pull request ou une exécution manuelle ne publie aucune image. |

Le travail de livraison est le seul à demander le droit `packages: write`. Il utilise le jeton temporaire de GitHub Actions. Les Dockerfiles utilisent des images de base référencées par empreinte, puis mettent à jour leurs paquets système. Les sources locales privées sont exclues des contextes Docker par les deux fichiers `.dockerignore`. Les rapports CI excluent les traces de navigation, les codes de confirmation et les fichiers de configuration privés.

## Démonstration en trois minutes

1. Dans **Actions**, ouvrir **SmartRecruit CI/CD** sur la branche `devops`. Montrer les trois jobs parallèles puis le déploiement de test. Dans le résumé, montrer les résultats JUnit et Trivy.
2. Sur le PC de soutenance, lancer les commandes suivantes dans le terminal IntelliJ à la racine du projet. Elles utilisent les compilations locales existantes. Pour un nouveau clone, suivre la section suivante.

~~~powershell
node devops/stage.mjs up
node devops/stage.mjs monitor
~~~

3. Ouvrir [l’application de test](http://127.0.0.1:15174/login). Créer un compte avec une adresse fictive, puis lire le code dans [Mailpit](http://127.0.0.1:18026). Les emails restent sur le PC. L’IA externe est désactivée dans cet environnement.
4. Afficher [Grafana](http://127.0.0.1:13000/d/smartrecruit) et [les règles Prometheus](http://127.0.0.1:19090/alerts). Les sondes contrôlent toutes les dix secondes la page de connexion et le trajet Nginx → Spring Boot → PostgreSQL. La disponibilité et le 95ᵉ percentile de latence portent sur cinq minutes. Une minute d’échec déclenche une alerte locale. Une latence API supérieure à deux secondes pendant deux minutes déclenche un avertissement.
5. Revenir dans **Docker Desktop**. Montrer les services sous `smartrecruitia-devops` et la séparation avec la base `smartrecruitia-db` du PFA.

## Nouveau clone et vérification complète

La compilation et les tests locaux nécessitent Git, Java 17, Node.js 24 avec npm, Docker Desktop en mode Linux avec Compose v2 récent et Google Chrome. Aucune clé Google ni configuration Gmail n’est nécessaire pour la préproduction.

~~~powershell
git clone --branch devops https://github.com/zakariaeshabi/SmartRecruitIA.git
cd SmartRecruitIA
Push-Location backend
.\mvnw.cmd -B -ntp verify
Pop-Location
Push-Location frontend
npm.cmd ci
npm.cmd run lint -- --deny-warnings
.\node_modules\.bin\tsc.cmd -p tsconfig.tests.json
npm.cmd run test:startup
npm.cmd run build
Pop-Location
$env:PW_CHANNEL = 'chrome'
node devops/stage.mjs check
~~~

Terminer chaque étape avec succès avant de poursuivre. La commande `check` utilise des ports distincts et un projet Docker au nom aléatoire. Le test n’a pas besoin de l’instance IntelliJ. Relancer la compilation du composant modifié avant `up` pour intégrer de nouveaux changements. Sur Windows, attendre la fin de la compilation IntelliJ avant de lancer Maven.

| Environnement | Application | Email | Données |
|---|---|---|---|
| PFA dans IntelliJ | 5173, API 18080 | SMTP configuré par le propriétaire | PostgreSQL 15432 et CV habituels |
| Démonstration Docker | 15174 | Mailpit 18026 | Volumes `stage_pg` et `stage_cv` du groupe de démonstration |
| Test éphémère | 15175 | Mailpit 18027 | Base et fichiers temporaires, détruits à la fin |

Les ports publiés sont liés à `127.0.0.1`. Les API et bases de test restent internes à Docker. Les paramètres aléatoires de la démonstration sont conservés dans `.smartrecruit/devops/sandbox.json`, exclu de Git. Conserver ce fichier aussi longtemps que les volumes. Les tableaux de bord sont en lecture seule et réservés à l’usage local. La télémétrie de test est temporaire.

## Déployer une version livrée ou revenir en arrière

Depuis le résumé d’un **push réussi**, copier la commande de déploiement contenant les 40 caractères du commit. Elle télécharge la paire API et web portant la même révision. Elle ne recompile rien. Si les paquets sont privés, se connecter à `ghcr.io` avec un compte autorisé à les lire. Ne placer aucun jeton dans une commande versionnée.

- `node devops/stage.mjs deploy <SHA_COMPLET>` déploie les images `ghcr.io/zakariaeshabi/smartrecruitia-{api,web}:sha-<SHA_COMPLET>` dans la préproduction locale.
- `node devops/stage.mjs status` affiche les conteneurs et vérifie le site, l’API, PostgreSQL et Mailpit.
- `node devops/stage.mjs down` arrête la démonstration et sa supervision en conservant les volumes métier. Le projet Docker du PFA reste indépendant.

Pour un retour arrière, redéployer le SHA d’une livraison précédente après vérification de la compatibilité du schéma Flyway. Un changement d’image ne restaure ni la base ni les CV. La préproduction locale est à déclenchement manuel. Aucun serveur public de production n’est configuré.

## Diagnostic rapide

| Symptôme | Contrôle |
|---|---|
| Le site tarde à répondre | Attendre la réussite de la sonde de disponibilité et consulter les journaux du service `api` dans Docker Desktop. |
| La publication est ignorée | Vérifier le type d’événement et le premier job rouge. Ouvrir le rapport Trivy si le contrôle des images échoue. |
| Un port local est occupé | Arrêter uniquement l’ancienne instance de démonstration avec `down`. Laisser la base du PFA active. |
| Aucun email reçu | Vérifier Mailpit sur le port du bon environnement. Utiliser exclusivement des données fictives. |

Pour approfondir, consulter les guides sur la [publication Docker dans GitHub Actions](https://docs.github.com/en/actions/tutorials/publish-packages/publish-docker-images) et le [registre de conteneurs GitHub](https://docs.github.com/en/packages/working-with-a-github-packages-registry/working-with-the-container-registry).
