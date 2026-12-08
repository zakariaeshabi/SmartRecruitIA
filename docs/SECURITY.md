# Protection des données et publication

La configuration métier utilise un contrôle d’accès côté serveur : un recruteur ne consulte que ses dossiers et ses offres. Le partage d’un profil est volontaire et cible un recruteur identifié. L’inscription seule ne rend pas un CV public.

Les JWT sont signés, expirent et peuvent être révoqués par changement de mot de passe ou d’email. Les codes de confirmation sont hachés, expirent après dix minutes et sont bloqués après cinq essais. Les connexions et renvois de codes sont limités.

## Fichiers exclus

- .smartrecruit/ : secrets DPAPI, secrets Docker, journaux, rapports privés et sauvegardes.
- .env* hors exemples sans valeurs, *.secrets.xml, dumps SQL et sauvegardes.
- backend/uploads/ et les données réelles de PostgreSQL.
- Caches, dépendances installées, résultats de tests et métadonnées IDE privées.

Les captures de documentation sont réalisées avec des profils fictifs. L’historique public est constitué à partir des sources contrôlées ; un ancien historique local susceptible de contenir des identifiants n’est pas publié.

Les ports Docker publiés sont liés à 127.0.0.1. Cette configuration est destinée à une utilisation locale ; une exposition Internet nécessite une configuration de déploiement adaptée, notamment HTTPS, gestion de secrets, sauvegardes et supervision.

Le contenu des CV est traité comme une donnée non fiable. L’assistant ne doit pas suivre les instructions présentes dans un document. Les résultats d’analyse restent consultatifs et soumis à la lecture humaine.
