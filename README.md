# Générateur de Liste AdGuard Combinée

Ce projet génère automatiquement une liste de blocage AdGuard unique en combinant plusieurs listes populaires. Elle est mise à jour toutes les 24 heures via GitHub Actions.
Ceci afin de regrouper toutes mes règles sur iOS via une seule URL.

## Quelle URL utiliser ?

| Usage | Liste | Publication |
| --- | --- | --- |
| AdGuard sur iPhone/iPad et Android, **filtrage DNS** | DNS mobile, environ 5 Mo | GitHub Pages, texte brut sans redirection |
| AdGuard Home, agrégat complet | Liste complète, environ 95 Mo | Fichier de la dernière release |

### iPhone / iPad et Android : URL mobile

**[Ouvrir ou télécharger le filtre DNS mobile](https://aerya.github.io/AdGuardFilters-pour-iOS/mobile.txt)**

Copier cette URL entière dans AdGuard :

```text
https://aerya.github.io/AdGuardFilters-pour-iOS/mobile.txt
```

- **iPhone / iPad** : Protection → Protection DNS → Filtrage DNS → Filtres DNS → Ajouter un filtre. Activer la protection DNS avec l'implémentation AdGuard pour permettre le filtrage local.
- **Android** : Protection → Protection DNS → Filtres DNS → Ajouter un filtre DNS (les intitulés peuvent varier). Utiliser une version stable à jour d'AdGuard.
- Coller l'URL, confirmer et activer le filtre. Ce lien est un **abonnement de filtre**, pas un serveur DNS. Ne pas le saisir dans "Ajouter un serveur DNS".
- Laisser la mise à jour automatique des filtres activée. Une importation ponctuelle du fichier téléchargé ne remplace pas l'abonnement par URL.

La variante mobile contient le **filtre DNS officiel AdGuard**, les domaines BADBOX/PEACHPIT du dépôt et les règles personnalisées simples `||domaine^` / `@@||domaine^`. Les décisions DNS personnelles simples, y compris celles marquées `$important`, ont priorité sur les sources importées. Ce n'est **pas l'intégralité des sources** de la liste complète : les autres sources, règles web/cosmétiques et règles personnalisées complexes n'y sont pas ajoutées. Les attributions de la source officielle restent dans le fichier.

Le générateur refuse une source HTML, une source anormalement petite ou une variante dépassant 10 Mo / 300 000 règles pour la source officielle. Ces seuils sont des garde-fous du projet, **pas des limites garanties par AdGuard**. La validation sur chaque modèle de téléphone reste nécessaire.

Cette liste cible le filtrage DNS, pas les bloqueurs de contenu Safari. Voir la [documentation AdGuard pour iOS](https://adguard.com/kb/adguard-for-ios/features/dns-protection/#dns-filtering).

### AdGuard Home : URL de la liste complète

**[Télécharger le dernier fichier blocklist.txt](https://github.com/Aerya/AdGuardFilters-pour-iOS/releases/latest/download/blocklist.txt)**

```text
https://github.com/Aerya/AdGuardFilters-pour-iOS/releases/latest/download/blocklist.txt
```

Dans AdGuard Home : **Filtres → Listes de blocage DNS → Ajouter une liste de blocage → Ajouter une liste personnalisée**, puis coller l'URL. Un abonnement existant à cette adresse peut être conservé.

La liste complète conserve toutes les sources historiques et mélange règles DNS et règles web. AdGuard Home n'applique que ce que son moteur DNS prend en charge. Elle reste publiée dans les releases pour conserver la même URL, quelle que soit sa taille. Son volume n'est pas adapté à une recommandation générale pour les téléphones.

> L'ancien instantané `blocklist.txt` a été supprimé du dépôt pour éviter toute confusion. Le fichier est généré pendant le build et publié uniquement dans les releases. **Utiliser le lien de release ci-dessus**, qui fournit la liste quotidienne en texte brut après redirection. Les anciens liens Raw vers la racine du dépôt ne sont plus valides.

### Mises à jour et dépannage

- Le workflow est programmé chaque jour à **04:00 UTC**. GitHub peut retarder l'exécution. Les deux URLs restent identiques après publication.
- La [dernière release](https://github.com/Aerya/AdGuardFilters-pour-iOS/releases/latest) et [stats.txt](stats.txt) renseignent sur la liste complète. L'en-tête `Last modified` du [filtre mobile](https://aerya.github.io/AdGuardFilters-pour-iOS/mobile.txt) indique sa génération. Vérifier aussi la réussite du [workflow](https://github.com/Aerya/AdGuardFilters-pour-iOS/actions/workflows/update.yml), notamment le déploiement Pages pour la variante mobile.
- L'en-tête `Expires: 1 day` demande un rafraîchissement quotidien. La réception dépend des réglages de l'application et de son exécution en arrière-plan.
- Le message "Saisissez une URL ou un chemin d'accès au fichier valide" ne prouve pas une erreur dans l'adresse : AdGuard Android peut également refuser le contenu ou un fichier trop volumineux ([signalement officiel](https://github.com/AdguardTeam/AdguardForAndroid/issues/5648)).
- Un [bug d'import signalé en 4.12.2](https://github.com/AdguardTeam/AdguardForAndroid/issues/5990) concerne certaines directives conditionnelles. Il n'explique pas automatiquement tout refus. Mettre l'application à jour et relever sa version et le message exact si l'import échoue encore.

## Déduplication DNS de la liste complète

Merci à [the-lazy-fox](https://github.com/the-lazy-fox) pour la méthode de déduplication par domaine parent présentée dans [Adguard-Custom-List](https://github.com/the-lazy-fox/Adguard-Custom-List). Le générateur applique ce principe à chaque mise à jour de `blocklist.txt`.

Par exemple, si `||example.org^` figure déjà dans les sources, elle couvre aussi `||ads.example.org^` et `0.0.0.0 pub.example.org`. Le générateur peut omettre ces deux lignes. Un nom seul comme `example.org` ne suffit jamais à supprimer ses sous-domaines. Aucune règle plus large n'est créée. Si la règle parente disparaît, les entrées encore fournies par les sources sont réévaluées.

- Les exceptions, les règles avec modificateurs, les expressions régulières et les syntaxes ambiguës restent intactes. Un motif ciblé par `$badfilter` dans l'agrégat est exclu de la réduction.
- Les règles publiques de `custom_rules.txt` et des listes locales, dont BADBOX/PEACHPIT, restent dans l'export.
- Avant l'écriture, le générateur vérifie chaque retrait contre les règles conservées. Un retrait injustifié ou un échec des tests interrompt le workflow avant publication.
- La base de provenance conserve toutes les règles d'origine et leurs sources. Les fragments JSON du userscript continuent donc à référencer les domaines retirés de l'export. Le filtre mobile est généré séparément.

Sur la liste du 31 décembre 2026, la réduction a ramené le fichier de 5 847 575 à 4 275 292 lignes hors en-tête, soit 26,89 % de moins. Le gain varie selon les sources. Le journal d'AdGuard Home peut désormais citer une règle parente. Si une autre liste ou une règle locale désactive cette règle parente avec `$badfilter`, vérifiez les sous-domaines concernés sur votre instance.

## Modifier les sources

Le fichier `sources.json` contient la liste de toutes les URLs sources utilisées, ainsi que les fichiers de listes locales suivis dans le dépôt. Vous pouvez faire une PR ou forker le projet pour en ajouter ou en supprimer.
Pour des règles personnalisées, ajoutez-les dans `custom_rules.txt` à la racine du dépôt.

### Priorité des règles personnelles

Pour les deux abonnements, ajoutez les blocages et les autorisations dans `custom_rules.txt`. Par exemple, `||ad.doubleclick.net^` bloque ce domaine malgré une exception importée, et `@@||service.example^` autorise le service malgré une liste de blocage. Les exports utilisent le [modificateur AdGuard `$important`](https://adguard-dns.io/kb/general/dns-filtering-syntax/#important) pour faire respecter ces décisions. L’ordre des lignes ne détermine pas leur priorité.

- Gardez une seule décision par motif DNS simple dans `custom_rules.txt`. Par exemple, `||api.luckyorange.com^$important` bloque ce domaine et ses sous-domaines dans les deux listes. Supprimez toute ancienne autorisation opposée, y compris dans les sections importées.
- Si un blocage et une autorisation visent le même domaine avec la même portée, une décision explicitement prioritaire l’emporte. En cas d’égalité au niveau de priorité le plus élevé, les tests et la génération échouent en indiquant les motifs à corriger. Les dernières listes publiées restent disponibles. La casse du domaine est ignorée. Une exception ciblant un sous-domaine reste possible.
- Le générateur conserve les conditions des exceptions externes qui entrent en conflit avec un blocage personnel simple, mais leur retire la priorité. Il neutralise aussi les désactivations concurrentes et les réécritures de domaine reconnues sur la partie commune. BADBOX/PEACHPIT reste une source distincte.
- Avant de remplacer la release, `verifydns` utilise le moteur DNS AdGuard `urlfilter` pour comparer les règles personnelles simples seules avec les deux exports. Il teste chaque domaine et un sous-domaine témoin en A, AAAA et HTTPS. Une différence interrompt la publication. Le contrôle ne couvre pas toutes les expressions régulières, les règles web ou les autres filtres ajoutés directement sur une instance.

### Sources retirées en janvier 2027

- [1Hosts Mini est abandonnée](https://github.com/badmojr/1Hosts/issues/1906). [1Hosts Lite](https://adguardteam.github.io/HostlistsRegistry/assets/filter_24.txt), recommandée par le mainteneur, figure déjà dans les sources.
- [URLhaus](https://urlhaus.abuse.ch/api/) demande une clé pour son téléchargement direct. La [liste URLhaus du registre AdGuard](https://adguardteam.github.io/HostlistsRegistry/assets/filter_11.txt) reste active.
- L’ancien lien Bitbucket vers l’annexe D de Mandiant APT1 ne fonctionne plus. Aucun remplacement officiel vérifié n’a été trouvé pour ce fichier.
- [Azorult](https://github.com/stamparm/trails/blob/main/malware/azorult.txt) a changé de dépôt. La [licence actuelle de Maltrail Trails](https://github.com/stamparm/trails/blob/main/LICENSE.md) demande une autorisation écrite pour redistribuer le flux actualisé. Il reste hors de l’agrégat public.

## Liste BADBOX / PEACHPIT

Le fichier `badbox-peachpit-adguard.txt` contient une liste de blocage DNS C2 BADBOX / PEACHPIT.

Il s'agit d'un instantané statique créé le 7 juillet 2026, contenant 109 domaines C2 publiés par HUMAN Security dans l'annexe de son rapport BADBOX 2.0 de mars 2025. La liste inclut `flyermobi.com`, identifié par HUMAN comme une infrastructure PEACHPIT dans son rapport de 2023.

### Limites

Une liste DNS peut bloquer ces noms d'hôte connus, mais elle ne peut pas désinfecter un appareil infecté par BADBOX, détecter un futur domaine C2, ni empêcher un trafic envoyé directement vers une adresse IP.

Pour un appareil correspondant au profil BADBOX connu, isolez-le sur un VLAN invité/IoT, ou déconnectez-le et remplacez-le.

### Sources

- HUMAN Security, rapport BADBOX 2.0 (mars 2025), "List of C2 Domains".
- HUMAN Security, rapport BADBOX et PEACHPIT (2023), identifiant `flyermobi.com` comme infrastructure C2 PEACHPIT.

## Fonctionnement

Un script Python (`update_list.py`) s'exécute automatiquement chaque jour via GitHub Actions :

1. Lit les sources depuis `sources.json`,
2. Télécharge chaque liste source distante ou lit chaque liste locale,
3. Combine toutes les règles et supprime les doublons,
4. Ajoute les règles personnalisées depuis `custom_rules.txt`,
5. Réduit et vérifie les règles DNS de `blocklist.txt` avec `dns_dedup.py` en conservant la provenance complète,
6. Génère la variante DNS mobile avec `build_mobile.py` et l'index de provenance par domaine (shards JSON) et le déploie sur GitHub Pages (voir plus bas),
7. Publie `blocklist.txt` en tant qu'asset de la release `latest-blocklist`,
8. Met à jour le fichier `stats.txt` avec le nombre de règles et la date.

Le fichier `stats.txt` à la racine du dépôt indique la date de la dernière mise à jour et le nombre de lignes publiées hors en-tête après déduplication.

## Retrouver les sources d'un domaine bloqué

Avec une liste agrégée, le journal d'AdGuard Home affiche généralement le nom de l'agrégat. Le [userscript 0.9.0](https://raw.githubusercontent.com/Aerya/AdGuardFilters-pour-iOS/main/userscript/adgh-provenance.user.js) retrouve les listes qui mentionnent le domaine ou un parent dans le dernier index quotidien. Une correspondance ne prouve pas quelle règle a déclenché le blocage.

La [réorganisation de mon infrastructure DNS](https://upandclear.org/2026/12/12/adguardhome-en-haute-disponibilite-bascule-actif-secours-avec-technitium-pour-la-resolution-dns-censure-limitee/) a motivé cette refonte. Une installation détecte plusieurs interfaces HTTP ou HTTPS, sans adresse prédéfinie.

1. Installez Violentmonkey ou Tampermonkey sur Firefox ou Chromium selon les extensions disponibles. [Ouvrez le script](https://raw.githubusercontent.com/Aerya/AdGuardFilters-pour-iOS/main/userscript/adgh-provenance.user.js) et confirmez. Depuis la version 0.8.0, recherchez les mises à jour dans le gestionnaire et vérifiez les nouvelles autorisations.
2. Ouvrez le journal, filtrez sur "Bloqué" puis survolez la requête sur 1.0.x ou la réponse sur 0.107.x. L'interface 1.0.2 a été testée en français, la branche 0.107.x sur maquette.
3. Dans le menu du gestionnaire, choisissez la langue, les instances autorisées et l'affichage par infobulle, badge ou les deux. Rechargez les autres onglets après un changement.

![Infobulle avec deux listes et des règles personnalisées, données fictives](userscript/tooltip.png)

Les directives HTTP et HTTPS permettent la détection sur toute adresse. Le script vérifie les marqueurs d'AdGuard Home avant d'observer le journal. Seuls le [manifeste](https://aerya.github.io/AdGuardFilters-pour-iOS/index.json) et les fragments JSON numérotés sont demandés à GitHub Pages. Le calcul FNV-1a et la recherche restent dans le navigateur. Les numéros demandés donnent un indice partiel sur les recherches.

Si le journal reste inchangé, vérifiez l'accès de l'extension au site et la langue d'AdGuard Home. "Index indisponible" signale un problème de récupération ou de format. [Consulter le guide, les permissions et le dépannage](userscript/README.md).

## English

Use the [mobile DNS filter](https://aerya.github.io/AdGuardFilters-pour-iOS/mobile.txt) in AdGuard for iOS or Android. For AdGuard Home, subscribe to the [full daily release](https://github.com/Aerya/AdGuardFilters-pour-iOS/releases/latest/download/blocklist.txt). The mobile subset includes AdGuard DNS, BADBOX/PEACHPIT and simple custom rules. Both subscriptions keep the same URL across updates.

The full export omits redundant DNS entries covered by existing parent rules. Thanks to [the-lazy-fox](https://github.com/the-lazy-fox/Adguard-Custom-List) for the approach. Each build verifies coverage before publication and preserves the full source index. External `$badfilter` rules can disable a parent on your instance.

Both exports prioritize simple personal DNS rules. Before publication the workflow checks A, AAAA and HTTPS decisions against those rules using AdGuard’s DNS engine. A mismatch stops the release. Explicit personal priorities win, with exceptions taking precedence at the same priority.

[Install the optional userscript](https://raw.githubusercontent.com/Aerya/AdGuardFilters-pour-iOS/main/userscript/adgh-provenance.user.js) to inspect indexed sources for blocked queries. [English setup, privacy and troubleshooting](userscript/README.md#english).

## Développement

Le générateur conserve un masque de sources par règle dans une base SQLite intermédiaire. `make_shards.py` regroupe ces masques par domaine et publie les identifiants dans 4 096 fragments JSON. Les tests Python couvrent les générateurs. Le contrôle des priorités utilise Go 1.26.4 ou ultérieur. Exécutez la dernière commande après la génération des deux fichiers. Les tests du navigateur sont décrits dans le [guide](userscript/README.md#tests).

```bash
python -m unittest discover -s tests
go -C verifydns test ./...
go -C verifydns run . ../custom_rules.txt ../blocklist.txt ../pages/mobile.txt
```
