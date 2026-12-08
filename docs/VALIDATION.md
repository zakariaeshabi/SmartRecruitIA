# Validation de la livraison

Vérifications locales du 8 décembre 2026, avec Java 17, Node.js 24 et Docker Desktop. Les comptes et CV de test sont fictifs.

| Vérification | Résultat |
|---|---|
| Maven verify / PostgreSQL Testcontainers | **16 tests réussis**, 0 échec, 0 erreur, 0 ignoré |
| TypeScript et build Vite | Réussis |
| Lint oxlint | 0 erreur, 0 avertissement |
| Playwright / Chrome | **3 scénarios réussis** |
| Persistance après redémarrage de l’API | Profil, téléphone, thème, notifications et JWT conservés |
| Contraste mode sombre | Ratio ≥ 4,5:1 pour Score et Voir tout |
| SMTP des tests | Codes reçus dans Mailpit via SMTP, versions HTML et texte |
| Configuration Gmail locale | Connexion SMTP authentifiée vérifiée au démarrage |
| Docker complet | Web, API, PostgreSQL et Adminer démarrés ; API et Adminer HTTP 200 |
| CV antérieurs au passage à Docker | 12 téléchargements protégés, contenus identiques aux PDF sources |
| Gemini réel | Réponse contextuelle reçue depuis le backend Docker |
| Partage candidat | Compte existant partagé, dossier visible par le recruteur choisi |
| IntelliJ IDEA | Backend et frontend lancés depuis les configurations Run ; API et interface HTTP 200 ; préparation répétable |
| Publication | Sources exportées sans ancien historique Git ; secrets, uploads et données réelles exclus |

- Backend : intégration des rôles, autorisations, profils, préférences, offres, CV, candidatures, OTP, réinitialisation, entretiens, migrations et partage de profil.
- Frontend : compilation TypeScript/Vite, lint et parcours Playwright.
- SMTP : réception de codes MIME HTML + texte dans Mailpit pour les tests ; authentification Gmail contrôlée dans la configuration locale.
- Docker : API, frontend, administration de base et conservation des CV importés.
- Publication : contrôle du contenu exporté et exclusion des secrets et des données personnelles.

Les scénarios navigateur couvrent l’inscription et son code, la connexion, les préférences, la création d’une offre, le partage du profil, l’import et le téléchargement du CV, la candidature, le suivi du statut, l’entretien, les notifications, les permissions de rôle et l’affichage mobile. L’envoi vers une boîte externe n’est pas inclus dans les tests de livraison ; la réception SMTP est contrôlée avec Mailpit.

Les tests ne garantissent ni la disponibilité permanente de Gemini/Gmail, ni la délivrabilité de tous les emails. Les réponses libres de l’IA et les décisions de recrutement nécessitent une vérification humaine.
