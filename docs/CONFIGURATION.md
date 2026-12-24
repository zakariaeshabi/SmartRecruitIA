# Configuration et accès à la base

## Services locaux

| Service | Adresse |
|---|---|
| Frontend Vite | http://127.0.0.1:5173 |
| API SmartRecruit | http://127.0.0.1:18080/api/health |
| PostgreSQL | 127.0.0.1:15432, base smartrecruit |

Un seul conteneur est nécessaire : smartrecruitia-db. Le volume PostgreSQL est externe et réutilisé ; ne pas le supprimer pour redémarrer. Sa valeur est conservée dans .smartrecruit/docker/compose.env. Ouvrir-Base.ps1 ouvre psql. Depuis IntelliJ, utiliser une source PostgreSQL avec hôte 127.0.0.1, port 15432 et base smartrecruit.

## Secrets

La configuration privée se trouve dans .smartrecruit/settings.secrets.xml, chiffrée par DPAPI pour le compte Windows. Elle contient DB_URL, DB_USER, DB_PASSWORD, JWT_SECRET, UPLOAD_DIR, OPENAI_API_KEY, OPENAI_MODEL, OPENAI_BASE_URL et les paramètres SMTP. Docker reçoit uniquement le mot de passe PostgreSQL par fichier secret ; les autres valeurs ne sont pas envoyées au navigateur ni publiées dans Git.

Gmail : smtp.gmail.com, port 587, authentification et STARTTLS activés, SSL implicite désactivé, mot de passe d'application Google. La disponibilité de Gmail et Gemini n'est pas une condition du démarrage de l'application ; une erreur de fournisseur est traitée au moment de l'opération.

## Démarrage et diagnostic

Dans IntelliJ, lancer le groupe **SmartRecruitIA**. L'alternative autonome est Start-SmartRecruit.ps1 (ou -NoBuild après compilation). L'ancien Start-SmartRecruitDocker.ps1 est un alias de compatibilité.

Le port API par défaut est **18080**. Le frontend transmet /api à cette API et attend son identité smartrecruit-api avant le démarrage. Pour les tests isolés, SMARTRECRUIT_API_URL configure la cible côté serveur Vite et SERVER_PORT le port Spring Boot. Aucune variable VITE_API_URL n'est nécessaire dans le navigateur.

~~~powershell
docker compose --env-file .smartrecruit/docker/compose.env ps
docker compose --env-file .smartrecruit/docker/compose.env logs --tail=80 db
~~~

Les journaux du lanceur autonome sont dans .smartrecruit/logs ; ceux d'IntelliJ sont dans la fenêtre Run. Un programme étranger sur un port SmartRecruit est conservé et le lancement est annulé avec son PID.

Les tests navigateur utilisent exclusivement 18081 (API), 15173 (frontend), 55432 (PostgreSQL), 11025 (SMTP) et 18025 (Mailpit). Leurs conteneurs et volumes temporaires sont supprimés à la fin ; la base principale reste intacte.
