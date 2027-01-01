"""Réduction de l'export DNS, inspirée de the-lazy-fox/Adguard-Custom-List."""

import re


# Seules ces formes simples en minuscules participent à la réduction.
_SIMPLE = re.compile(
    r"(?:(\|\|?)([a-z0-9._-]+)\^|(?:(?:0\.0\.0\.0|127\.0\.0\.1)[ \t]+)?([a-z0-9._-]+))"
)
_DOMAIN = re.compile(
    r"(?:[a-z0-9_](?:[a-z0-9_-]{0,61}[a-z0-9])?\.)+[a-z0-9-]{1,62}[a-z]"
)


def _candidate(rule):
    """Renvoie le nom et la portée sous-domaines, ou None en cas de doute."""
    match = _SIMPLE.fullmatch(rule)
    if not match:
        return None
    host = match[2] or match[3]
    if len(host) > 253 or host == "localhost.localdomain" or not _DOMAIN.fullmatch(host):
        return None
    return host, match[1] == "||"


def _disabled(rules):
    # Même avec d'autres modificateurs, écarter par prudence le motif entier.
    return {r.partition("$")[0].lower() for r in rules if "badfilter" in r.lower()}


def _covered(rule, rules, disabled):
    candidate = _candidate(rule)
    if candidate is None or rule in disabled:
        return False

    host, subtree = candidate
    # Une règle de sous-arbre ne peut pas justifier sa propre suppression.
    if subtree:
        host = host.partition(".")[2]
    while "." in host:
        parent = f"||{host}^"
        if parent in rules and parent not in disabled:
            return True
        host = host.partition(".")[2]
    return False


def verify_coverage(rules, kept, protected):
    """Vérifie chaque retrait contre les seules règles réellement conservées."""
    disabled = _disabled(rules)
    for rule in rules:
        if rule in kept:
            continue
        candidate = _candidate(rule)
        if rule in protected or rule in disabled or candidate is None:
            raise ValueError(f"Retrait interdit lors de la déduplication DNS : {rule!r}")

        host, subtree = candidate
        labels = host.split(".")
        for start in range(1 if subtree else 0, len(labels) - 1):
            parent = "||" + ".".join(labels[start:]) + "^"
            if parent in kept and parent not in disabled:
                break
        else:
            raise ValueError(f"Règle sans couverture DNS après déduplication : {rule!r}")


def minimize_dns(rules, protected):
    """Filtre les clés d'un ensemble ou dictionnaire sans modifier la provenance."""
    disabled = _disabled(rules)
    kept = {rule for rule in rules if rule in protected or not _covered(rule, rules, disabled)}
    verify_coverage(rules, kept, protected)
    return kept
