# SmartRecruit IA · Validation

## Version du 2 janvier 2027

La suite regroupe **87 tests automatisés**. Les essais qui écrivent des données utilisent une base isolée et des comptes fictifs.

| Suite | Nombre | Contrôles |
|---|---:|---|
| Spring Boot et PostgreSQL | 33 | Comptes, droits d’accès, isolation des offres, scores, rendez-vous, historique et migrations |
| Profil à partir du CV | 2 | Données explicites et refus de suggestion en cas de conflit |
| Sessions JWT | 4 | Signature, identité, durée de validité, compression et format |
| Service IA | 16 | Contexte transmis, séparation des messages, questions d’entretien, conseils et repli local |
| Importation de CV | 5 | PDF, DOCX, fichiers vides ou invalides |
| Démarrage de React | 4 | Disponibilité et identité de l’API |
| Chrome et Playwright | 23 | Parcours des deux rôles, Kanban, agenda, simulation, mode sombre, affichage mobile et emails dans Mailpit |

### Sessions JWT

La [CVE-2026-142242](https://www.vulncheck.com/advisories/jjwt-through-0.13.0-memory-exhaustion-via-unbounded-jwe-payload-decompression) concerne la décompression de JWE. JJWT 0.13.0 reste dans la plage signalée. Le parseur utilise les [réglages disponibles depuis la version 0.12.7](https://github.com/jwtk/jjwt/discussions/1013) pour désactiver la compression et le déchiffrement. Le filtre conserve les contrôles de signature, d’expiration, de compte et de version de session.

La chaîne de livraison de `devops-infra` conserve le signalement Trivy dans les inventaires. Si Trivy annonce un correctif pour cette CVE, la publication des images est bloquée jusqu’à résolution. Mettre alors à jour la propriété Maven `jjwt.version`, relancer `mvnw.cmd verify` et vérifier le nouvel inventaire des images.

### Profils et suppression

Le préremplissage utilise le dernier CV du compte connecté, sans écriture lors de la lecture. Les contrôles couvrent les modifications manuelles et le retrait des suggestions. Le parcours de recrutement vérifie la suppression du dossier de test et la conservation du CV personnel. Les tests PostgreSQL vérifient aussi le refus d’une sélection appartenant à plusieurs recruteurs.

### Navigation et connexion

Le contrôle de la connexion vérifie que le profil inclus dans la réponse ouvre directement l’espace du bon rôle. Les tests d’affichage utilisent des profils fictifs sur des largeurs de 320 à 1 536 pixels. Ils couvrent les thèmes, les listes, la navigation, l’arrêt sur quota et l’assistant avec un clavier simulé. La saisie tactile conserve le zoom manuel.

Les essais complémentaires sur la version [37b0c01](https://github.com/zakariaeshabi/SmartRecruitIA/actions/runs/53187773379) ont exécuté les cinq scénarios d’affichage sur chacun des trois profils Chrome avec émulation Pixel 8, WebKit avec émulation iPhone 15 et Firefox. Les 15 exécutions ont réussi sur chacun des deux sites publics. Les API métier sont simulées pour ces contrôles visuels. Les parcours réels avec ajout de CV et lecture des e-mails de test sont réservés à la recette.

### Reproduction

Le test de recrutement utilise un nom de recruteur et un titre d’offre propres à chaque lancement pour éviter les homonymes sur une base persistante. Le contrôle porte sur le dossier créé pendant ce lancement, y compris les favoris et la simulation d’entretien.

Pour le développement quotidien, Docker Desktop héberge uniquement **smartrecruitia-db**. Le port Windows **15432** correspond au port PostgreSQL **5432** dans le conteneur. La configuration IntelliJ reconnaît aussi les anciennes adresses locales. La vérification de restauration a comparé les 13 tables de la base et de sa copie temporaire. Les deux jeux de données étaient identiques.

Les contrôles GitHub Actions utilisent une pile temporaire. Les commandes de reproduction figurent dans le [README](../README.md#validation).

---

## Historique du 16 décembre 2026

**51 tests automatisés réussis** sous Windows avec Java 17, Node.js, Chrome, Docker Desktop et PostgreSQL 16. Les contrôles de restauration, des services externes, des dépendances et de disponibilité sont comptés séparément. Les tests qui créent ou modifient des dossiers utilisent une base isolée et des données fictives.

| Suite | Résultat | Vérifications principales |
|---|---:|---|
| Spring Boot et PostgreSQL | 26/26 | Connexion, codes à usage unique, profils, permissions, candidatures, fichiers, entretiens, migrations et limitation des requêtes |
| Contrat du service IA | 4/4 | Contexte transmis, historique invalide, quota et réponses mal formées |
| Extraction de CV | 5/5 | PDF, DOCX, accents, fichiers vides, corrompus ou non pris en charge |
| Démarrage de React | 4/4 | Identité de l’API, mauvaise application, route absente et démarrage retardé |
| Parcours Playwright dans Chrome | 12/12 | Authentification, navigation, visibilité des actions, partage et synchronisation entre les deux rôles |

## Corrections vérifiées

| Cas reproduit | Comportement après correction |
|---|---|
| Quatre réservations simultanées pour le même recruteur et le même créneau aboutissaient toutes. | Une réservation aboutit. Les trois autres reçoivent HTTP 409. Un décalage de 59 minutes reste en conflit, un décalage de 60 minutes est accepté. |
| Une date absente ou impossible provoquait une erreur serveur. | Le serveur renvoie HTTP 400. Les contrôles de date sont communs à la création et à la replanification. |
| Un entretien annulé pouvait être réactivé. | Le créneau est libéré. La confirmation et la modification de cet entretien renvoient HTTP 409. Le formulaire de modification et l’export disparaissent. |
| Les tableaux de bord affichaient une demande de report comme une attente de confirmation. | Le candidat et le recruteur voient « Nouveau créneau demandé ». Les disponibilités déjà envoyées sont effacées du champ de saisie. |
| Le retrait du partage était proposé pour un dossier lié à une candidature. | Le bouton reste disponible pour un partage indépendant. Pour une candidature, l’interface invite à contacter le recruteur. |
| Une réponse HTTP 401 tardive pouvait fermer une nouvelle session. | Le navigateur vérifie que le jeton de la requête est encore celui de la session avant de la fermer. Une réponse de chargement plus ancienne ne remplace plus une actualisation récente. |

## Connexion et récupération du compte

Le message « Identifiants invalides » correspond à un refus de connexion par l’API. Il ne permet pas à lui seul de déterminer quelle valeur a été saisie. Le formulaire lit maintenant les valeurs présentes dans les champs au moment de l’envoi. Le test Chrome reproduit le cas où un gestionnaire de mots de passe les remplit sans déclencher d’événement React.

Après cinq échecs, la connexion est suspendue quinze minutes. Le serveur signale le blocage dès le cinquième échec et réinitialise le compteur après expiration. La modification du mot de passe efface aussi les anciens échecs. Le parcours de récupération vérifie la réception du code dans Mailpit, le changement de mot de passe, le refus d’une deuxième utilisation du code, la révocation de l’ancienne session et la connexion avec le nouveau mot de passe.

L’inscription peut reprendre après fermeture de la page. Quand le mot de passe est correct et que l’adresse reste à confirmer, le formulaire affiche l’étape du code.

## Parcours de recrutement

Les essais ont utilisé des comptes et CV fictifs. Les tests ont ouvert 12 pages recruteur et 10 pages candidat à 1 440 et 390 pixels de largeur. Ils contrôlent la route, le contenu principal, le débordement horizontal, les erreurs JavaScript et les réponses serveur en erreur. Les cartes du tableau de bord peuvent désormais rétrécir et leurs commandes passer à la ligne.

Le parcours commun couvre la publication d’une offre, le partage du profil, l’import et le téléchargement du CV, la candidature, la sélection, la confirmation d’entretien et les notifications. Les scénarios complémentaires couvrent le thème sombre, le contraste des boutons, le refus d’accès entre rôles, une session invalide, une panne réseau simulée et la récupération de la session. Le profil, le téléphone, les préférences et le jeton de test sont revérifiés après redémarrage du serveur.

## Vérifications complémentaires

| Contrôle | Résultat |
|---|---|
| Compilation | Maven `verify`, TypeScript, Vite et oxlint réussis. Les fichiers de test Playwright ont également été vérifiés par TypeScript. |
| IntelliJ IDEA | Le groupe `SmartRecruitIA` lance `Frontend React` et `Backend Spring Boot`. L’API et le proxy répondent avec l’identité `smartrecruit-api`. |
| HTTP | Les ports 18080 et 5173 renvoient les statuts attendus pour la santé du service (200), l’accès sans session (401), une route absente (404), une méthode refusée (405), un format non accepté (415) et du JSON incorrect (400). Les origines CORS locale et étrangère ont été contrôlées. |
| Sauvegarde | Déchiffrement et restauration dans une base temporaire. Les nombres de lignes et les empreintes des 12 tables correspondent. La base d’origine est restée intacte pendant le contrôle. Les fichiers de CV ont été vérifiés séparément par SHA-256. |
| Email | Authentification Gmail avec certificat TLS vérifié. Les emails applicatifs ont été livrés à Mailpit en local. Aucun email de test n’a été envoyé à une adresse externe. |
| Gemini | Le premier appel réel via `/api/agent/chat` a renvoyé HTTP 502. Un appel de diagnostic direct a réussi, puis le deuxième essai complet via le backend a obtenu une réponse de `gemini-3.5-flash` citant Java et PostgreSQL dans le CV fictif. La cause du premier échec reste indéterminée. |
| Dépendances | `npm audit` n’a signalé aucun avis pour les 220 dépendances recensées. Sur le JAR final, [OSV](https://osv.dev/) n’a signalé aucun avis connu pour les 103 bibliothèques identifiées. Les coordonnées ont été établies à partir des empreintes des JAR locaux et du manifeste de l’outil Spring Boot. |
| Configuration et secrets | 13 scripts PowerShell analysés, configurations XML et Docker Compose valides. Gitleaks n’a signalé aucune fuite dans les sources examinées et les sept commits locaux. Les fichiers privés et les CV personnels sont exclus de Git. |

Apache POI OOXML a été mis à jour de 5.3.0 vers 5.5.1 pour corriger le problème de validation des documents décrit dans [l’avis CVE-2025-31672](https://github.com/advisories/GHSA-gmg8-593g-7mv3). Le test d’intégration compare les octets du DOCX importé et téléchargé, puis vérifie que des fichiers incorrects n’altèrent pas le dossier existant.

## Disponibilité et limites

Les 12 scénarios Chrome ont réussi lors des deux exécutions après correction. L’appel externe à Gemini est un contrôle distinct. Le script de test conserve maintenant le diagnostic renvoyé par l’application lorsqu’il est disponible. Les fichiers de la compilation utilisée par le lanceur PowerShell avec `-NoBuild` ont été alignés sur la version testée.

Après recompilation et redémarrage du backend dans IntelliJ, les 48 appels à `/api/health` via le port 5173 ont abouti avec six requêtes en parallèle. La médiane était de 48,1 ms et le 95ᵉ percentile de 62,4 ms.

Cette mesure locale vérifie le chemin entre le serveur web, l’API et PostgreSQL. La capacité maximale du serveur reste à mesurer. Sur l’instance de développement, l’accès sans session à une page privée a redirigé vers la connexion. Les formulaires de connexion, de récupération du mot de passe et d’inscription ont été ouverts dans Chrome et Edge à 320, 390 et 1 366 pixels de largeur sans débordement horizontal.

Les essais mobiles utilisent des fenêtres de navigateur redimensionnées. La réception dans une boîte externe, le classement en courrier indésirable et l’exactitude de chaque réponse de l’IA restent en dehors du périmètre vérifié.

## Reproduire les contrôles

Les [commandes du README](../README.md#validation) sont à exécuter dans l’ordre. Attendre la fin de la compilation IntelliJ avant Maven, puis la fin de Maven avant Playwright. Les deux compilateurs partagent le dossier `backend/target`. Une compilation simultanée a perturbé une première exécution. Le test d’inscription attend désormais explicitement la réponse HTTP de création du compte avant de vérifier l’affichage du code.

- `Test-SmartRecruitUI.ps1` utilise les ports 18081, 15173, 55432, 11025 et 18025. Il supprime ses conteneurs et volumes temporaires en fin de test.
- `-CheckLiveAi` active l’appel réel au fournisseur configuré, avec des données fictives. Si ce contrôle échoue, le script le signale par un code de sortie en erreur.
- `Test-SmartRecruitRecovery.ps1` nécessite le compte Windows ayant chiffré la configuration et le droit de créer une base temporaire. Éviter toute modification de la base pendant la comparaison. La sauvegarde chiffrée reste privée dans `.smartrecruit/audit-recovery`.
- Les journaux et le rapport Playwright restent sous `.smartrecruit`. La base habituelle utilise uniquement le conteneur `smartrecruitia-db`.
