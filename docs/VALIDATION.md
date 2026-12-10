# Validation de la livraison

Vérifications locales du **10 décembre 2026**, Java 17, Node.js 24, Chrome et Docker Desktop. Comptes et CV de test fictifs ; base principale conservée.

| Vérification | Résultat |
|---|---|
| Maven verify / PostgreSQL Testcontainers | **17 tests réussis**, 0 échec, 0 erreur, 0 ignoré |
| TypeScript / build Vite / lint oxlint | Réussis |
| Protection du démarrage frontend | **4 tests réussis** : identité SmartRecruit, refus d'une autre API, refus 404, attente d'un démarrage retardé |
| Playwright / Chrome | **3 scénarios réussis** |
| Démarrage IntelliJ | Groupe SmartRecruitIA lancé deux fois ; frontend et API identifiée disponibles |
| Lanceur autonome -NoBuild | Démarrage réussi après arrêt des anciens services de ce même dossier |
| Coexistence avec Med-RDV | Med-RDV reste sur 8080 ; SmartRecruit utilise 18080 ; processus Med-RDV conservé |
| Protection des processus | Un port étranger est refusé sans arrêt du processus propriétaire |
| Docker principal | Uniquement PostgreSQL smartrecruitia-db, volume existant conservé |
| Routage de connexion | /api/auth/login atteint SmartRecruit via le frontend ; une identité invalide reçoit 401, au lieu du 404 d'un autre projet |
| CORS | Origine locale autorisée, origine étrangère refusée ; configuration de test isolée |
| Contrôle de publication | Gitleaks : aucune fuite détectée dans les fichiers de la correction ; secrets et données personnelles exclus |

Les tests backend couvrent les rôles, autorisations, profils, préférences, offres, CV, candidatures, OTP, réinitialisation, entretiens, migrations, partage et identité du service.

Les parcours navigateur couvrent l'inscription avec réception SMTP dans Mailpit, la connexion, la modification du profil, les préférences, les offres, le partage candidat, le dépôt et téléchargement du CV, les candidatures, les entretiens, les notifications, le contraste du mode sombre et l'affichage mobile.

Les tests navigateur utilisent des ports séparés : API 18081, interface 15173, PostgreSQL 55432, SMTP 11025 et Mailpit 18025. Ils n'utilisent pas les comptes ou CV réels. Les conteneurs et volumes temporaires sont supprimés en fin de test.

Les vérifications Gemini et Gmail réelles de la livraison précédente ne sont pas réexécutées par ces tests. Le démarrage ne dépend plus d'un appel préalable à ces fournisseurs. La réception d'un email externe, la disponibilité des fournisseurs et la qualité de chaque réponse libre de l'IA restent à vérifier selon l'usage.
