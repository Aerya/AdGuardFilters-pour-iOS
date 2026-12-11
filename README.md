# Générateur de Liste AdGuard Combinée

Ce projet génère automatiquement une liste de blocage AdGuard unique en combinant plusieurs listes populaires. Elle est mise à jour toutes les 24 heures via GitHub Actions.
Ceci afin de regrouper toutes mes règles sur iOS via une seule URL.

## Quelle URL utiliser ?

| Usage | Liste | Publication |
| --- | --- | --- |
| AdGuard sur iPhone/iPad et Android, **filtrage DNS** | DNS mobile, environ 5 Mo | GitHub Pages, texte brut sans redirection |
| AdGuard Home, agrégat complet | Liste complète, environ 150 Mo | Fichier de la dernière release |

### iPhone / iPad et Android : URL mobile

**[Ouvrir ou télécharger le filtre DNS mobile](https://aerya.github.io/AdGuardFilters-pour-iOS/mobile.txt)**

Copier cette URL entière dans AdGuard :

```text
https://aerya.github.io/AdGuardFilters-pour-iOS/mobile.txt
```

- **iPhone / iPad** : Protection → Protection DNS → Filtrage DNS → Filtres DNS → Ajouter un filtre. Activer la protection DNS avec l'implémentation AdGuard pour permettre le filtrage local.
- **Android** : Protection → Protection DNS → Filtres DNS → Ajouter un filtre DNS (les intitulés peuvent varier). Utiliser une version stable à jour d'AdGuard.
- Coller l'URL, confirmer et activer le filtre. Ce lien est un **abonnement de filtre**, pas un serveur DNS ; ne pas le saisir dans « Ajouter un serveur DNS ».
- Laisser la mise à jour automatique des filtres activée. Une importation ponctuelle du fichier téléchargé ne remplace pas l'abonnement par URL.

La variante mobile contient le **filtre DNS officiel AdGuard**, les domaines BADBOX/PEACHPIT du dépôt et les règles personnalisées simples `||domaine^` / `@@||domaine^`. Elle conserve les exceptions et règles du filtre DNS officiel. Ce n'est **pas l'intégralité des sources** de la liste complète : les autres sources, règles web/cosmétiques et règles personnalisées complexes n'y sont pas ajoutées. Les attributions de la source officielle restent dans le fichier.

Le générateur refuse une source HTML, une source anormalement petite ou une variante dépassant 10 Mo / 300 000 règles pour la source officielle. Ces seuils sont des garde-fous du projet, **pas des limites garanties par AdGuard**. La validation sur chaque modèle de téléphone reste nécessaire.

Cette liste cible le filtrage DNS, pas les bloqueurs de contenu Safari. Voir la [documentation AdGuard pour iOS](https://adguard.com/kb/adguard-for-ios/features/dns-protection/#dns-filtering).

### AdGuard Home : URL de la liste complète

**[Télécharger le dernier fichier blocklist.txt](https://github.com/Aerya/AdGuardFilters-pour-iOS/releases/latest/download/blocklist.txt)**

```text
https://github.com/Aerya/AdGuardFilters-pour-iOS/releases/latest/download/blocklist.txt
```

Dans AdGuard Home : **Filtres → Listes de blocage DNS → Ajouter une liste de blocage → Ajouter une liste personnalisée**, puis coller l'URL. Un abonnement existant à cette adresse peut être conservé.

La liste complète conserve toutes les sources historiques et mélange règles DNS et règles web ; AdGuard Home n'applique que ce que son moteur DNS prend en charge. Elle est publiée dans les releases car elle dépasse la limite de 100 Mo des fichiers GitHub. Son volume n'est pas adapté à une recommandation générale pour les téléphones.

> L'ancien instantané `blocklist.txt` a été supprimé du dépôt pour éviter toute confusion. Le fichier est généré pendant le build et publié uniquement dans les releases. **Utiliser le lien de release ci-dessus**, qui fournit la liste quotidienne en texte brut après redirection ; les anciens liens Raw vers la racine du dépôt ne sont plus valides.

### Mises à jour et dépannage

- Le workflow est programmé chaque jour à **04:00 UTC** ; GitHub peut retarder l'exécution. Les deux URLs restent identiques après publication.
- La [dernière release](https://github.com/Aerya/AdGuardFilters-pour-iOS/releases/latest) et [stats.txt](stats.txt) renseignent sur la liste complète. L'en-tête `Last modified` du [filtre mobile](https://aerya.github.io/AdGuardFilters-pour-iOS/mobile.txt) indique sa génération. Vérifier aussi la réussite du [workflow](https://github.com/Aerya/AdGuardFilters-pour-iOS/actions/workflows/update.yml), notamment le déploiement Pages pour la variante mobile.
- L'en-tête `Expires: 1 day` demande un rafraîchissement quotidien. La réception dépend des réglages de l'application et de son exécution en arrière-plan.
- Le message « Saisissez une URL ou un chemin d'accès au fichier valide » ne prouve pas une erreur dans l'adresse : AdGuard Android peut également refuser le contenu ou un fichier trop volumineux ([signalement officiel](https://github.com/AdguardTeam/AdguardForAndroid/issues/5648)).
- Un [bug d'import signalé en 4.12.2](https://github.com/AdguardTeam/AdguardForAndroid/issues/5990) concerne certaines directives conditionnelles ; il n'explique pas automatiquement tout refus. Mettre l'application à jour et relever sa version et le message exact si l'import échoue encore.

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
6. Génère la variante DNS mobile avec `build_mobile.py` et l'index de provenance par domaine (shards JSON) et le déploie sur GitHub Pages (voir plus bas),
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

Le userscript **0.8.0** prend en charge les interfaces **AdGuard Home 0.107.x et 1.0.x**.
Sur 1.0.x, survolez la cellule de requête ; sur 0.107.x, la cellule de réponse.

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
