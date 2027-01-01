"""Priorité des décisions DNS personnelles dans les deux exports AdGuard."""

import re


# Les règles de domaine, y compris celles déjà prioritaires, sont portables.
DOMAIN = re.compile(r"(@@)?(\|\|?)([a-zA-Z0-9._-]+)\^(\$important)?")
_REGEX = re.compile(r"(?:@@)?/.+/")
_HOST = re.compile(r"(?:(?:0\.0\.0\.0|127\.0\.0\.1)[ \t]+)?([a-zA-Z0-9_-]+(?:\.[a-zA-Z0-9_-]+)+)")


def _personal_rules(custom):
    """Ne pas transformer les directives, redirections ou filtres web."""
    for rule in custom:
        if DOMAIN.fullmatch(rule):
            yield rule
        elif _REGEX.fullmatch(rule):
            yield rule
        elif match := _HOST.fullmatch(rule):
            # Un nom hosts reste exact, sans étendre le blocage à ses enfants.
            yield "|" + match[1] + "^"


def _overlap(first, second):
    """Les deux motifs DNS simples peuvent-ils viser le même nom ?"""
    a, b = first[3].lower(), second[3].lower()
    return (a == b or (first[2] == "||" and b.endswith("." + a))
            or (second[2] == "||" and a.endswith("." + b)))


def _check_conflicts(personal):
    """Refuser une décision ambiguë avant de promouvoir les règles des exports."""
    decisions = {}
    for rule in personal:
        match = DOMAIN.fullmatch(rule)
        if not match:
            continue
        pattern = match[2] + match[3].lower() + "^"
        normal, important = decisions.setdefault(pattern, (set(), set()))
        level = important if match[4] else normal
        level.add(bool(match[1]))

    conflicts = sorted(pattern for pattern, (normal, important) in decisions.items()
                       if len(important or normal) > 1)
    if conflicts:
        raise ValueError(
            "Blocage et autorisation de même priorité dans custom_rules.txt pour "
            + ", ".join(conflicts)
            + ". Conservez une seule décision ou précisez sa priorité avec $important."
        )


def priority_changes(rules, custom):
    """Renvoie les retraits et ajouts pour l'export, sans modifier la provenance.

    L'ordre des lignes ne fixe pas la priorité DNS. À importance égale,
    l'exception gagne. Une exception personnelle ordinaire ne doit donc pas
    être promue face à un blocage personnel explicitement prioritaire.
    """
    personal = set(_personal_rules(custom))
    _check_conflicts(personal)
    forced = [m for r in personal if (m := DOMAIN.fullmatch(r)) and m[4] and not m[1]]
    priority = set()
    for rule in personal:
        match = DOMAIN.fullmatch(rule)
        if match and match[1] and not match[4] and any(_overlap(m, match) for m in forced):
            continue
        priority.add(rule.removesuffix("$important") + "$important")

    removed = set()
    added = set(priority)
    targets = [m for r in priority if (m := DOMAIN.fullmatch(r))]
    for rule in rules:
        if "$" not in rule or rule in custom or rule in priority:
            continue
        # Une désactivation externe ne doit pas neutraliser la décision locale.
        pattern, _, options = rule.rpartition("$")
        modifiers = options.lower().split(",")
        if "badfilter" in modifiers:
            if set(modifiers) == {"important", "badfilter"} and pattern + "$important" in priority:
                removed.add(rule)
            continue

        match = DOMAIN.fullmatch(pattern)
        if not match:
            continue
        if match[1] and "important" in modifiers:
            # Préserver les autres conditions de l'exception importée.
            if any(not m[1] and _overlap(m, match) for m in targets):
                rest = [opt for opt in options.split(",") if opt.lower() != "important"]
                removed.add(rule)
                added.add(pattern + ("$" + ",".join(rest) if rest else ""))
        elif not match[1] and any(opt.startswith("dnsrewrite=") for opt in modifiers):
            # Les réécritures passent avant le filtrage. N'exempter que la
            # partie commune, sans toucher aux autres noms du domaine parent.
            for target in targets:
                if _overlap(match, target):
                    narrower = max((match, target), key=lambda m: (len(m[3]), -len(m[2])))
                    added.add(f"@@{narrower[2]}{narrower[3]}^$dnsrewrite,important")

    return removed, added
