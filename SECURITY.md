# Configuration et protection des données

## Signaler un problème

Ne pas publier de clé, de mot de passe, de jeton, de donnée personnelle ou de fichier utilisateur dans une issue publique. Utiliser le signalement privé GitHub lorsque cette fonctionnalité est disponible ; sinon demander un canal privé au propriétaire sans joindre le détail sensible.

## Configuration locale

Les fichiers d'environnement réels, clés de signature, configurations cloud personnelles, exports de base, pièces jointes et journaux ne doivent pas être versionnés. Les modèles portant le suffixe .example contiennent uniquement des paramètres à renseigner sur sa propre machine.

L'ajout à .gitignore ne retire pas un fichier déjà suivi et n'efface pas ses versions antérieures. Une clé réellement compromise doit être remplacée auprès du fournisseur ; supprimer une ligne du dernier commit ne révoque pas la clé. Toute réécriture de l'historique doit être coordonnée avec les autres clones et contributeurs.

## Démonstrations et captures

Utiliser des comptes fictifs et des documents synthétiques. Masquer les emails personnels, informations médicales, dossiers de candidats, données industrielles réelles et identifiants visibles avant une capture ou un export.

## Contrôle automatique

Le workflow Repository hygiene analyse les fichiers du checkout avec Gitleaks, sans envoyer leur contenu à un service d'analyse externe. Il ne constitue ni un audit complet de sécurité, ni une validation des règles d'accès ou des données hébergées. Les résultats concernent la branche analysée ; ils ne garantissent pas l'absence de secret dans tous les anciens tags ou forks.
