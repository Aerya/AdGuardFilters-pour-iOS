# AdGuard Home · Provenance des règles 0.9.0

[Installer ou mettre à jour](https://raw.githubusercontent.com/Aerya/AdGuardFilters-pour-iOS/main/userscript/adgh-provenance.user.js) · [Liste complète et filtre mobile](../README.md) · [English](#english)

Quand une règle figure dans plusieurs listes, comment les retrouver après agrégation ? Survolez une ligne bloquée du journal pour consulter les sources indexées. La [réorganisation de mon infrastructure DNS](https://upandclear.org/2026/12/12/adguardhome-en-haute-disponibilite-bascule-actif-secours-avec-technitium-pour-la-resolution-dns-censure-limitee/) a été l'occasion de remplacer l'adresse fixe par une détection automatique.

## Installation et mise à jour

1. Sur Firefox ou Chromium, installez [Violentmonkey](https://violentmonkey.github.io/) ou [Tampermonkey](https://www.tampermonkey.net/) selon les extensions disponibles. Autorisez son exécution sur les interfaces concernées.
2. Ouvrez le [fichier .user.js](https://raw.githubusercontent.com/Aerya/AdGuardFilters-pour-iOS/main/userscript/adgh-provenance.user.js) et confirmez. Depuis la 0.8.0, utilisez la recherche de mises à jour du gestionnaire ou rouvrez ce lien. Nom, espace de noms, `@downloadURL` et `@updateURL` sont conservés. Le gestionnaire peut demander de confirmer les nouvelles permissions. Vérifiez la version et les exclusions ou inclusions locales. Les modifications manuelles du code ne sont pas migrées.
3. Rechargez le journal et filtrez sur "Bloqué". Survolez le domaine de la requête sur 1.0.x ou la réponse sur 0.107.x. Aucun serveur supplémentaire à installer.

## Menu du gestionnaire

Ouvrez le menu de l'extension depuis une interface reconnue. Saisissez une valeur proposée. Un changement recharge la page. Les préférences sont communes aux instances de ce profil. Rechargez aussi les autres onglets.

| Commande | Valeurs |
| --- | --- |
| Affichage | `tooltip` au survol uniquement par défaut, `badge` dans les lignes, `both` pour les deux |
| Langue | `auto` selon le navigateur, `fr` ou `en`. L'anglais sert de repli. |
| Instances autorisées | URLs de base séparées par des virgules, sans identifiants, paramètres ni fragment. Vide autorise toute interface reconnue. |

Exemple de restriction à deux instances derrière des chemins ou ports distincts

```text
https://adguard.example.org/dns/, http://[2001:db8::10]:8080/
```

Le protocole, l'hôte et le port doivent correspondre. Le chemin inclut ses sous-chemins. Le menu reste disponible sur les interfaces reconnues exclues pour modifier la liste.

### Aperçus

Démonstrations synthétiques avec le script réel. Le thème du badge suit le texte de la page. Faites défiler les longues listes dans le badge.

| Infobulle | Badge | Combiné |
| --- | --- | --- |
| [![Infobulle](tooltip.png)](tooltip.png) | [![Badge](badge.png)](badge.png) | [![Les deux](both.png)](both.png) |

## Interpréter le résultat

- "Domaine" indique les listes associées au nom exact. "Parent" signale une piste plus large qui peut ne pas s'appliquer au sous-domaine.
- "Règles personnalisées" désigne le fichier public `custom_rules.txt` du dépôt. Le script ne lit pas vos règles privées.
- "Aucune provenance indexée" signifie que les fragments consultés ne contiennent aucune correspondance. "Index indisponible" indique une erreur réseau, un fichier manquant ou des données invalides.

L'index de la liste complète reflète la date `collected_at` du [manifeste](https://aerya.github.io/AdGuardFilters-pour-iOS/index.json). Il regroupe les règles réductibles à un domaine, perd les conditions et chemins et écarte notamment les exceptions, jokers et expressions régulières. Une liste peut être absente de votre configuration ou avoir changé depuis la requête. Consultez le détail du journal pour connaître la règle effectivement appliquée.

## Permissions et confidentialité

- Les deux `@match` couvrent HTTP et HTTPS, y compris IPv4, IPv6, noms d'hôtes, sous-domaines et ports personnalisés. Les cadres sont exclus. Sans le titre AdGuard Home, la racine de l'application, l'icône et le script principal attendus, arrêt immédiat sans observateur, menu, modification de page ni requête. Cette détection reste heuristique. La liste locale limite le traitement après détection. Pour restreindre l'injection elle-même, utilisez les permissions de l'extension.
- `GM_registerMenuCommand`, `GM_getValue` et `GM_setValue` gèrent les préférences dans le gestionnaire. Vérifiez ses réglages de synchronisation avant d'enregistrer des URL privées.
- `GM_xmlhttpRequest` avec `anonymous` et `@connect aerya.github.io` récupère uniquement le manifeste et les fichiers statiques `shards/<numéro>.json`. Aucune télémétrie, aucun nom recherché, client, identifiant ou URL d'instance ajouté à la requête. GitHub voit l'adresse de sortie, les horaires et les numéros de fragments. Ces numéros, calculés par FNV-1a, réduisent l'ensemble des domaines possibles. Le mode infobulle limite les requêtes aux survols.
- Les badges lancent les recherches dès que les lignes bloquées sont présentes. Quatre téléchargements de fragments au maximum en parallèle. Cache en mémoire par onglet avec expiration à une heure par entrée, 64 fragments et 1 024 résultats. Rechargez pour vider le cache du script. Le navigateur peut conserver son propre cache HTTP.

## Compatibilité et dépannage

- Interfaces 1.0.2 testées en français sous Chromium avec les API du gestionnaire simulées. Tests synthétiques 0.107.x et 1.0.x sous Firefox et Chromium. Le script reconnaît les statuts "Bloqué" et "Blocked" sur 1.0.x et les lignes rouges du journal classique. D'autres versions, langues, thèmes modifiés ou mandataires qui réécrivent les ressources peuvent empêcher la détection.
- Menu absent ? Vérifiez que le gestionnaire peut exécuter des scripts sur le site et que la page est ouverte hors cadre. Le menu, les autorisations réseau et les mises à jour dépendent du navigateur et du gestionnaire.
- Aucun badge ? Sélectionnez `badge` ou `both`, vérifiez la liste autorisée et le statut de la ligne. Les adresses IP et noms sans point sont ignorés.
- Index indisponible ? Vérifiez le manifeste et l'autorisation GitHub Pages. Réessayez après 30 secondes par un nouveau survol ou changement du journal, ou rechargez la page.

## English

[Install or update 0.9.0](https://raw.githubusercontent.com/Aerya/AdGuardFilters-pour-iOS/main/userscript/adgh-provenance.user.js) with Violentmonkey or Tampermonkey where available on Firefox or Chromium. From 0.8.0, check for updates, review permissions and existing overrides, then reload all tabs. The script keeps its identity and update URLs. Local source edits are overwritten.

Open the query log and hover over the request on 1.0.x or the response on 0.107.x. In the extension menu, enter `tooltip` (default), `badge` or `both`. Choose `auto`, `fr` or `en`. To restrict processing, enter comma-separated base URLs such as `https://adguard.example.org/dns/`. Leave blank to accept all detected instances. The scheme, host, port and path prefix matter. Settings are shared across tabs through manager storage. Check its sync settings before saving private URLs.

HTTP and HTTPS matches allow multiple hosts, ports, IP versions and proxy paths. The script checks the page title, root, favicon and main bundle before registering menus or observing changes. Frames are excluded. A customized interface may fail detection. Restrict extension access separately if needed.

Only anonymous static JSON requests to GitHub Pages are requested through the manager. Matching is local. GitHub sees the outgoing IP, timing and numeric buckets, which may narrow down possible domains. Hover mode fetches on demand. Badges fetch for blocked rows. Reload to clear the in-memory cache.

"Domain" and "Parent" are index matches, not proof of enforcement. Custom rules refer to the public repository file. The daily index omits exceptions, wildcards and regexes and loses rule conditions. Check the original log for the applied rule. "No indexed source" means no match. For "Index unavailable", check Pages access and retry after 30 seconds or reload.

Live tests covered French 1.0.2 with simulated manager APIs. Synthetic tests covered both layouts in Firefox and Chromium. On 1.0.x only "Blocked" and "Bloqué" are recognized. Check extension permissions, the allowlist and the log language if nothing appears.

## Tests

Depuis la racine du dépôt, avec Node.js et Playwright dans un environnement de développement isolé. Le script installé ne dépend d'aucune bibliothèque.

```bash
npm install --no-save --no-package-lock playwright
npx playwright install chromium firefox
node userscript/test.cjs
```
