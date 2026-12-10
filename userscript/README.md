# Userscript — Provenance dans le journal d'AdGuard Home

Affiche, pour chaque domaine bloqué dans le journal d'AdGuard Home, la ou les
**listes sources d'origine**, en interrogeant l'index de provenance (shards JSON
servis par GitHub Pages).

![Tooltip de provenance dans le journal d'AdGuard Home](screenshot.png)

> Utile uniquement si votre AGH charge la **liste unifiée** de ce dépôt : les
> shards traduisent *les règles de cette liste* → *leurs sources amont*.

## Compatibilité

La version **0.8.0** prend en charge **AdGuard Home 0.107.x et 1.0.x** :

- **0.107.x** : annotation de la cellule de réponse du journal.
- **1.0.x** : annotation de la cellule de requête, repérée par `data-testid="query-log-request-cell"`.
- Le tooltip suit le curseur et disparaît au défilement ou au changement de page.
- Les annotations sont actualisées lorsque React réutilise une ligne pour un autre domaine.
- Les requêtes simultanées sont mutualisées et les erreurs réseau peuvent être retentées après 10 secondes.

## Comment ça marche

```
Navigateur (journal AGH)
   userscript  --(fnv1a32(domaine) -> shard)-->  GitHub Pages : shards/<n>.json
   puis affiche "sources : EasyList, HaGeZi Pro" au survol
```

- Le domaine est lu directement dans la ligne du journal (pas d'appel à l'API AGH).
- Une seule petite requête par shard, mise en cache (RAM bornée + cache navigateur).
- **Vous n'hébergez rien et ne lancez aucun script** : les shards sont
  produits et publiés par le workflow `update.yml` (GitHub Actions), chaque jour.

## Mise en place

### 1. Côté dépôt (une seule fois)

- Activer GitHub Pages : **Settings → Pages → Source = "GitHub Actions"**.
- Lancer le workflow (`Actions → Update AdGuard List → Run workflow`, ou attendre
  le run quotidien). Il génère et publie `index.json` + `shards/` sur Pages.
- Vérifier que `https://aerya.github.io/AdGuardFilters-pour-iOS/index.json` répond.

### 2. Côté navigateur

- Installer en un clic (Tampermonkey/Violentmonkey requis), avec mises à jour
  automatiques : **[adgh-provenance.user.js](https://raw.githubusercontent.com/Aerya/AdGuardFilters-pour-iOS/main/userscript/adgh-provenance.user.js)**.
- **Adresse de votre AGH** : le script vise `http://192.168.0.64` par défaut. Pour une
  autre adresse, ne modifiez pas la source (l'auto-update l'écraserait) — ajoutez votre URL
  dans Tampermonkey : script → onglet *Réglages* → *Inclusions utilisateur*.
- Optionnel, dans le bloc `CONFIG` : `MODE` (`'tooltip'` défaut, `'badge'`, `'both'`),
  `BASE_URL` (défaut `https://aerya.github.io/AdGuardFilters-pour-iOS/`).
- Ouvrir le **journal des requêtes** d'AGH, filtre "Bloqué", puis survoler la cellule de requête
  (1.0.x) ou de réponse (0.107.x). Le mode par défaut affiche un tooltip ; `badge`
  affiche les sources dans la cellule et `both` active les deux affichages.

## Tester avant de partager le userscript

Le **userscript** n'a pas besoin d'être publié pour être testé : vous l'installez
en local et il interroge la Pages (qui, elle, ne contient que des données
publiques : domaine → nom de liste). Vous validez, puis vous décidez de partager le
`.user.js` ou non.

### Si rien ne s'affiche

Activez `DEBUG: true` dans `CONFIG` et regardez la console (F12) :
- "lignes trouvees 0" → le `ROW_SELECTOR` ne correspond pas au markup de votre
  version d'AGH. Inspectez une ligne et ajustez les sélecteurs de `CONFIG` si nécessaire.
- "domaine …" mais aucune provenance → domaine hors index (règle exotique : joker,
  regex, exception `@@`) ou shard 404.
- Erreur réseau → `BASE_URL` injoignable ou `@connect` à élargir.

## Limites

- Index par **domaine** : ne couvre pas les jokers, regex, `$modifiers` complexes
  ni les exceptions `@@`. Ce n'est pas une simulation du moteur AdGuard.
- L'index reflète l'état au dernier build (`collected_at` dans `index.json`).
