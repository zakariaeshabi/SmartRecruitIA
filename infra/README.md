# SmartRecruit IA · Guide d'exploitation du laboratoire

[Pipeline](../.github/workflows/ci.yml) · [Exécutions de devops-infra](https://github.com/zakariaeshabi/SmartRecruitIA/actions/workflows/ci.yml?query=branch%3Adevops-infra) · [Chart Helm](chart/) · [Plan de cloud privé](cloud/)

Le PFA demeure sur ses branches existantes. Ce laboratoire fonctionne avec des comptes synthétiques, des volumes dédiés et une messagerie Mailpit sans destinataire externe. Ne copiez aucun fichier de configuration personnel. Ne démarrez pas en parallèle une deuxième pile Compose du PFA.

## 1. Reproduire la démonstration locale

Prérequis testés sur architecture x86-64 : Docker avec conteneurs Linux, Java 17, Node.js et npm, Python 3.12, OpenSSL 3, Terraform 1.12.2, k3d 5.8.3, Helm 3.18.6 et kubectl. Prévoir 8 Gio pour Docker, de l’espace pour les images et un premier téléchargement. Sous Windows, utiliser PowerShell depuis la racine du dépôt, avec le dossier usr/bin de Git pour OpenSSL si nécessaire. Les commandes suivantes utilisent le nom python pour Python 3.

~~~powershell
git switch devops-infra
Push-Location backend
.\mvnw.cmd -B -ntp clean verify
Pop-Location
python devops/quality.py
Push-Location frontend
npm ci
npm run lint -- --deny-warnings
npm run test:startup
npm run build
Pop-Location
python infra/lab.py up --monitoring
~~~

Sous Linux, utiliser bash ./mvnw dans backend et python3. Un échec du build doit être corrigé avant de poursuivre. La commande up construit les deux images à partir du JAR et de dist, crée le cluster local sr-emsi-24 par Terraform, puis déploie dev et recette. Le port 16553 reste local, 18443 sert HTTPS. Aucun port PostgreSQL hôte n'est requis. Le mode --verified est réservé aux images déjà contrôlées par la CI.

~~~powershell
$env:KUBECONFIG = (Resolve-Path infra/.lab/kubeconfig).Path
kubectl config current-context
kubectl -n sr-recette get deploy,svc,ingress,hpa,pvc
python infra/verify.py --ca infra/.lab/recette.crt
curl.exe --resolve recette.sr.test:18443:127.0.0.1 --cacert infra/.lab/recette.crt https://recette.sr.test:18443/api/health
~~~

Pour un navigateur de démonstration isolé, associer les noms dev.sr.test, recette.sr.test et production.sr.test à 127.0.0.1 dans son résolveur. N'accorder la confiance qu'aux certificats publics correspondants du dossier .lab, dans le profil dédié. Les sondes Python vérifient le nom et la chaîne de confiance sans modifier le poste. La page de connexion est /login. Pour lire les codes de test, lancer kubectl -n sr-recette port-forward svc/mail 18025:8025 et ouvrir http://127.0.0.1:18025. Les droits et les données des comptes restent propres à chaque namespace.

## 2. Approuver la production pédagogique

Contrôler les images et tester la recette. Après validation humaine, comparer la version affichée en fin de déploiement puis la saisir. Un identifiant différent est refusé. Cette commande ne reconstruit aucune image.

~~~powershell
kubectl -n sr-recette get deploy api web -o custom-columns=NAME:.metadata.name,IMAGE:.spec.template.spec.containers[0].image
$version = Read-Host "Version de la paire validée"
python infra/lab.py promote --approve $version
python infra/lab.py check
helm history sr -n sr-recette
~~~

check confirme le statut UP et la protection de /api/me. Il déploie temporairement une révision candidate de configuration en recette puis revient à la révision initiale. Le chronomètre s'arrête après les sondes HTTPS. Ce test ne restaure ni les données ni une migration SQL. Attendre le démarrage des collecteurs puis relancer le contrôle de télémétrie si nécessaire.

## 3. Observer et diagnostiquer

~~~powershell
kubectl -n sr-recette port-forward svc/grafana 13000:3000
~~~

Ouvrir [le tableau Grafana](http://127.0.0.1:13000/d/sr-ops) en lecture seule. Utiliser un autre terminal avec le même KUBECONFIG pour les commandes suivantes.

~~~powershell
python infra/check_monitoring.py
kubectl -n sr-recette get events --sort-by=.metadata.creationTimestamp
kubectl -n sr-recette describe hpa api
kubectl auth can-i get secrets --as=system:serviceaccount:sr-recette:smartrecruit -n sr-recette
~~~

Le dernier contrôle doit répondre no. Dans Grafana, filtrer Loki avec {job="smartrecruit"}. Les journaux d'accès contiennent le composant, la méthode, le statut et la durée. Les métriques et journaux sont temporaires. Les quatre règles ont des tests promtool dans chart/config. Trois notifications synthétiques sont vérifiées dans Mailpit. Une alerte réelle exige de corréler les événements, la santé des pods et les journaux avant tout retour arrière.

| Symptôme | Diagnostic et action |
|---|---|
| Traefik absent | Vérifier les pulls dans kube-system puis relancer up si le téléchargement a été interrompu. |
| Prometheus sans cible | Vérifier la disponibilité de l'API, la résolution de api-metrics et la politique réseau du port 9091. |
| p95 élevé | Comparer la sonde interne au p95 applicatif et aux ressources JVM. Attendre la fin du démarrage avant de conclure. |
| Régression | Identifier la dernière révision saine dans helm history. Utiliser helm rollback sr avec son numéro, -n sr-recette --wait --timeout 4m puis contrôler la version et la santé. |

## 4. Recréer et arrêter

Les commandes suivantes détruisent **les données du laboratoire**. Elles sont réservées aux jeux synthétiques. Le script vérifie le propriétaire du cluster par son étiquette Docker et ne cible aucun volume du PFA. Ne pas effacer l'état Terraform à la main.

~~~powershell
python infra/lab.py rebuild --erase-lab --monitoring
python infra/lab.py down --erase-lab
Remove-Item Env:KUBECONFIG
~~~

La première instruction recrée dev et recette sans intervention. La promotion en production reste volontaire. La deuxième arrête et détruit seulement le laboratoire. Le poste utilise un état local. Pour un backend HTTP partagé, copier terraform/remote.tf.example en terraform/remote.tf avant la première initialisation et fournir un service d'état avec verrouillage.

## 5. Cible facultative sur cloud privé institutionnel

**Aucune VM permanente n'est fournie par ce dépôt.** La CI valide le module OpenStack par simulation. Cette cible nécessite une infrastructure autorisée de l'établissement, distincte du runner éphémère. Vérifier les quotas, les coûts et la sauvegarde avant toute opération. Le réseau de gestion n'accepte que l'IP de l'opérateur, sur SSH et HTTPS.

Sur un contrôleur Linux, installer OpenStack CLI, Terraform, Ansible (ansible/requirements.txt), Docker CLI, OpenSSH, Python, OpenSSL, Helm et kubectl. Utiliser un projet dédié, une image Ubuntu 24.04 amd64 cloud-init avec console accessible et une VM dimensionnée pour le laboratoire. Les paramètres restent hors du dépôt.

| Groupe | Entrées |
|---|---|
| Projet | Profil OpenStack autorisé, OS_PROJECT_ID et SR_SSH_KEY vers la clé locale dont la partie publique est enregistrée dans le projet. |
| État distinct du groupe détruit | TF_HTTP_ADDRESS, TF_HTTP_LOCK_ADDRESS et TF_HTTP_UNLOCK_ADDRESS en HTTPS. Le service doit accepter LOCK et UNLOCK. Injecter ses identifiants par le gestionnaire de secrets. |
| Terraform | TF_VAR_external_network_id, TF_VAR_pool, TF_VAR_ubuntu_image_id, TF_VAR_flavor, TF_VAR_keypair et TF_VAR_operator au format IPv4/32. |
| Images | Checkout propre du SHA livré sur devops-infra. Pour des images privées, authentification Docker lecture seule et GHCR_USER, GHCR_READ_TOKEN injectés hors Git. |

Exécuter bash infra/cloud.sh plan. L'opérateur autorisé vérifie le plan et confirme le projet avec SR_AUTHORIZE_PROJECT égal à son identifiant. bash infra/cloud.sh up suivi du SHA Git complet déploie le réseau, le volume système de 64 Gio, la VM, K3s et les deux premiers espaces. Le script vérifie la clé de l'hôte via la console du fournisseur. Il utilise un tunnel temporaire pour l'API Kubernetes. Pour un second passage Ansible, contrôler changed=0 dans le récapitulatif. Les certificats publics destinés aux sondes sont dans infra/.lab.

Après validation de la recette, SR_APPROVE_PRODUCTION doit correspondre exactement au SHA donné à bash infra/cloud.sh promote. Le mode rebuild, suivi du SHA, et le mode destroy exigent en plus SR_ERASE_LAB égal à sr-emsi- suivi de l'identifiant de projet. Ils suppriment également le disque. Ces actions ne sont jamais déclenchées par une pull request.

## 6. Limites et sécurité

Les sondes HTTPS ne constituent ni une mesure de disponibilité mensuelle ni une preuve de performance sous charge. Le nœud unique et les volumes locaux ne garantissent aucune haute disponibilité. L'entrée et les flux applicatifs sont chiffrés. La télémétrie et le SMTP de démonstration sont internes, sans TLS généralisé. Prévoir un transport mutuellement authentifié, une autorité renouvelable, une sauvegarde restaurée et un relais sécurisé avant tout traitement de données réelles. Aucun mot de passe, CV ou fichier d'état ne doit rejoindre Git.
