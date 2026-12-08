# Configuration et accès à la base

## Variables

| Variable | Utilisation |
|---|---|
| DB_URL, DB_USER, DB_PASSWORD | Connexion PostgreSQL |
| JWT_SECRET | Secret aléatoire d’au moins 32 octets, encodé en Base64 |
| OPENAI_API_KEY | Clé Gemini pour l’API compatible OpenAI |
| OPENAI_MODEL | Modèle configuré, par défaut gemini-3.5-flash |
| OPENAI_BASE_URL | https://generativelanguage.googleapis.com/v1beta/openai |
| SMTP_HOST, SMTP_PORT | Serveur et port SMTP |
| SMTP_USER, SMTP_PASSWORD, SMTP_FROM | Identité SMTP et adresse d’envoi |
| SMTP_AUTH, SMTP_STARTTLS, SMTP_SSL | Sécurité du transport SMTP |
| UPLOAD_DIR | Stockage des CV |

Gmail : hôte smtp.gmail.com, port 587, authentification et STARTTLS activés, SSL implicite désactivé. Le mot de passe doit être un mot de passe d’application Google. Les champs hôte et port ne reçoivent jamais un mot de passe.

## PostgreSQL local

- Application de gestion : http://localhost:8081
- Système : PostgreSQL
- Serveur depuis Adminer : db
- Serveur depuis IntelliJ : localhost:5432
- Base : smartrecruit
- Utilisateur : la valeur DB_USER configurée, par défaut postgres
- Mot de passe : configuration locale, accessible avec Ouvrir-Base.ps1.

Le volume réellement utilisé est enregistré dans .smartrecruit/docker/compose.env. Une installation nouvelle crée smartrecruitia_pgdata. Une installation existante peut réutiliser smartrecruit-ai_pgdata. Ne pas supprimer ce volume pour redémarrer l’application.

## Commandes Docker

Le lanceur recommandé est Start-SmartRecruitDocker.ps1. Pour un contrôle manuel après configuration :

~~~powershell
docker compose --env-file .smartrecruit/docker/compose.env -f compose.full.yml ps
docker compose --env-file .smartrecruit/docker/compose.env -f compose.full.yml logs --tail=80 api
docker compose --env-file .smartrecruit/docker/compose.env -f compose.full.yml stop
~~~

Le mode Docker et le mode IntelliJ utilisent les mêmes ports. Arrêter les configurations Run de l’IDE avant de lancer le groupe Docker. Le lanceur IntelliJ arrête uniquement les services applicatifs Docker de ce projet et conserve la base.

## Documentation de référence

- [Secrets Docker Compose](https://docs.docker.com/compose/how-tos/use-secrets/)
- [Configuration externe Spring Boot](https://docs.spring.io/spring-boot/reference/features/external-config.html)
- [Mots de passe d’application Google](https://support.google.com/accounts/answer/185833?hl=fr)
