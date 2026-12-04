# Générateur de Liste AdGuard Combinée

Ce projet génère automatiquement une liste de blocage AdGuard unique en combinant plusieurs listes populaires. Elle est mise à jour toutes les 24 heures via GitHub Actions.
Ceci afin de regrouper toutes mes règles sur iOS via une seule URL.

## Télécharger la liste à jour

**[Télécharger le dernier fichier blocklist.txt](https://github.com/Aerya/AdGuardFilters-pour-iOS/releases/latest/download/blocklist.txt)**

Ce lien fournit le fichier texte généré par la dernière exécution réussie. La liste est publiée dans les **releases GitHub**, car elle dépasse la limite de 100 Mo des fichiers du dépôt.

> Le `blocklist.txt` visible à la racine du dépôt est un ancien instantané qui n'est plus actualisé. **N'utilisez pas son lien Raw** : il ne donne pas la liste quotidienne.

## URL à copier dans AdGuard pour les mises à jour

Copiez cette URL entière dans AdGuard :

```text
https://github.com/Aerya/AdGuardFilters-pour-iOS/releases/latest/download/blocklist.txt
```

L'URL reste identique lorsque la liste est renouvelée. **Ajoutez-la comme abonnement par URL**, plutôt que d'importer un fichier téléchargé : un fichier importé une seule fois ne constitue pas un abonnement aux prochaines versions.

### Sur iPhone / iPad : filtrage DNS

1. Ouvrir **AdGuard**, puis **Protection → Protection DNS**.
2. Activer la protection DNS, avec l'implémentation **AdGuard**, pour permettre le filtrage local.
3. Aller dans **Filtrage DNS → Filtres DNS → Ajouter un filtre**.
4. Coller l'URL ci-dessus, confirmer et activer le filtre.
5. Laisser les mises à jour automatiques des filtres activées dans les réglages d'AdGuard. Pour récupérer immédiatement la nouvelle version, lancer une mise à jour des filtres dans l'application.

Les intitulés peuvent varier selon la version. Voir la [documentation officielle du filtrage DNS sur iOS](https://adguard.com/kb/adguard-for-ios/features/dns-protection/#dns-filtering).

**Cette URL est celle d'un filtre, pas celle d'un serveur DNS.** Ne la collez pas dans « Ajouter un serveur DNS ». Le menu **Protection Safari → Filtres** concerne un autre moteur de filtrage : ce n'est pas le parcours décrit ici.

### Vérifier les mises à jour et comprendre un refus d'import

- La génération est programmée chaque jour à **04:00 UTC** ; GitHub peut retarder son exécution. La publication dépend de la réussite du workflow.
- La [dernière release](https://github.com/Aerya/AdGuardFilters-pour-iOS/releases/latest) et [stats.txt](stats.txt) indiquent la date de publication et le nombre de règles. L'en-tête `! Time:` du fichier téléchargé indique sa date de génération.
- L'en-tête `! Expires: 1 day` demande un rafraîchissement quotidien ; le téléchargement effectif dépend aussi des réglages d'AdGuard et de l'exécution en arrière-plan autorisée par iOS.
- Le lien de release redirige vers le fichier brut. Il n'est pas nécessaire de le remplacer par une URL `raw.githubusercontent.com`.
- La liste agrégée est volumineuse et mélange des règles DNS et des règles destinées au filtrage web. Tous les types de règles ne sont pas applicables au moteur DNS d'iOS. L'URL correcte ne garantit donc pas que chaque règle sera utilisable, ni que chaque appareil pourra charger la liste entière.
- Si AdGuard refuse le format, vérifier d'abord le menu utilisé et l'URL copiée. Si le refus persiste dans **Filtres DNS**, relever le message exact et la version d'AdGuard : la taille, les règles et les redirections de téléchargement restent à diagnostiquer sur l'appareil.

## Modifier les sources

Le fichier `sources.json` contient la liste de toutes les URLs sources utilisées, ainsi que les fichiers de listes locales suivis dans le dépôt. Vous pouvez faire une PR ou forker le projet pour en ajouter ou en supprimer.
Pour des règles personnalisées, ajoutez-les dans `custom_rules.txt` à la racine du dépôt.

## Liste BADBOX / PEACHPIT

Le fichier `badbox-peachpit-adguard.txt` contient une liste de blocage DNS C2 BADBOX / PEACHPIT.

Il s'agit d'un instantané statique créé le 7 juillet 2026, contenant 109 domaines C2 publiés par HUMAN Security dans l'annexe de son rapport BADBOX 2.0 de mars 2025. La liste inclut `flyermobi.com`, identifié par HUMAN comme une infrastructure PEACHPIT dans son rapport de 2023.

### Limites

Une liste DNS peut bloquer ces noms d'hôte connus, mais elle ne peut pas désinfecter un appareil infecté par BADBOX, détecter un futur domaine C2, ni empêcher un trafic envoyé directement vers une adresse IP.

Pour un appareil correspondant au profil BADBOX connu, isolez-le sur un VLAN invité/IoT, ou déconnectez-le et remplacez-le.

### Sources

- HUMAN Security, rapport BADBOX 2.0 (mars 2025), « List of C2 Domains ».
- HUMAN Security, rapport BADBOX et PEACHPIT (2023), identifiant `flyermobi.com` comme infrastructure C2 PEACHPIT.

## Fonctionnement

Un script Python (`update_list.py`) s'exécute automatiquement chaque jour via GitHub Actions :

1. Lit les sources depuis `sources.json`,
2. Télécharge chaque liste source distante ou lit chaque liste locale,
3. Combine toutes les règles et supprime les doublons,
4. Ajoute les règles personnalisées depuis `custom_rules.txt`,
5. Génère le fichier `blocklist.txt`,
6. Génère l'index de provenance par domaine (shards JSON) et le déploie sur GitHub Pages (voir plus bas),
7. Publie `blocklist.txt` en tant qu'asset de la release `latest-blocklist`,
8. Met à jour le fichier `stats.txt` avec le nombre de règles et la date.

Le fichier `stats.txt` à la racine du dépôt indique la date de la dernière mise à jour et le nombre de règles actives.

## Retrouver la provenance d'un domaine bloqué (userscript)

**Pourquoi.** Charger 122 listes séparément dans AdGuard Home, c'est lourd à gérer et
coûteux en performances. L'intérêt de ce dépôt est de n'abonner AGH qu'à **une seule
liste agrégée** : gestion simplifiée, mises à jour par une seule URL, moteur allégé.

**Le compromis.** Cette agrégation **fait perdre la provenance** : quand AGH bloque un
domaine via la liste unifiée, son journal n'affiche plus que « All-In-One-Aerya », et
non la liste d'origine de la règle.

**La solution.** Le build génère en parallèle un **index de provenance par domaine**,
publié sur **GitHub Pages**. Un **userscript** (Tampermonkey/Violentmonkey) annote alors
le journal d'AGH : au survol d'un domaine bloqué, il affiche **toutes les listes sources**
qui le bloquent (y compris via une règle parente). Vous gardez une seule liste légère dans
AGH **et** vous retrouvez la provenance à la demande.

![Tooltip de provenance dans le journal d'AdGuard Home](userscript/screenshot.png)

### Installation

1. Gardez une **seule** liste dans AGH : l'URL de release ci-dessus.
2. Avec **Tampermonkey** ou **Violentmonkey** installé, cliquez pour installer (et bénéficier
   des mises à jour automatiques) :
   **[adgh-provenance.user.js](https://raw.githubusercontent.com/Aerya/AdGuardFilters-pour-iOS/main/userscript/adgh-provenance.user.js)**.
3. **Adaptez l'adresse de votre AGH** : le script vise `http://192.168.0.64` par défaut.
   Pour une autre adresse, ne modifiez pas la source (l'auto-update l'écraserait) — ajoutez
   votre URL dans Tampermonkey (script → onglet *Réglages* → *Inclusions utilisateur*).
4. Ouvrez le **journal des requêtes**, survolez un domaine bloqué → les sources s'affichent.

Détails et dépannage : [`userscript/README.md`](userscript/README.md).

### Architecture

```
Build quotidien (GitHub Actions, automatique) :
  sources.json + custom_rules.txt
    -> update_list.py  -> blocklist.txt (release) + provenance.db (intermédiaire)
    -> make_shards.py  -> pages/index.json + pages/shards/<n>.json
    -> déploiement GitHub Pages

Navigateur :
  userscript -> fnv1a32(domaine) -> shards/<n>.json (Pages) -> badge « sources : … »
```

Vous n'hébergez rien et ne lancez aucun script : tout est produit par le workflow
`update.yml`. Côté usage, il n'y a qu'un **userscript à installer**.

### Format de l'index

- `provenance.db` (intermédiaire, non publié) : base SQLite `rules(rule, sources BLOB)`
  où `sources` est un **masque de bits** des listes contenant la règle. Une règle
  présente dans plusieurs listes garde **toutes** ses provenances en 16 octets.
- `pages/shards/<n>.json` (publié) : `{ "domaine": [id_source, …] }`, ~4096 shards
  (~25 Ko chacun) ; `index.json` porte le manifeste (sources, hash, date).

### Recherche par domaine vs simulation du moteur

- **Recherche par domaine** (ce que fait le userscript) : domaine bloqué → listes
  sources contenant une règle qui le bloque. Couvre `||domaine^`, hosts-format, etc.
- **Hors périmètre** : la résolution des jokers (`*`), regex, `$modifiers` et de la
  priorité des exceptions `@@` relève du moteur d'AdGuard, pas de cet index.

### Limites

- L'index reflète l'état des sources **au dernier build** (`collected_at`).
- Le nom des sources est dérivé de l'URL (ex. `filter_1 (adguardteam.github.io)`).
- Ne couvre que les règles réductibles à un domaine (pas les jokers/regex/`@@`).

### Développement

```bash
python -m unittest discover -s tests   # tests (doublons, @@, jokers, shards, multi-listes…)
```
