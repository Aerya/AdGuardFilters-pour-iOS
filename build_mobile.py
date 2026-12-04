"""Build a small DNS subscription independently of the full mixed aggregate."""
from datetime import datetime, timezone
from pathlib import Path
import argparse
import re
import requests

SOURCE = 'https://adguardteam.github.io/AdGuardSDNSFilter/Filters/filter.txt'
URL = 'https://aerya.github.io/AdGuardFilters-pour-iOS/mobile.txt'
MAX_BYTES = 10_000_000
SIMPLE = re.compile(r'(?:@@)?\|\|(?:[a-zA-Z0-9](?:[a-zA-Z0-9-]*[a-zA-Z0-9])?\.)+[a-zA-Z0-9-]+\^')


def render(source, local, timestamp):
    if len(source.encode('utf-8')) > MAX_BYTES:
        raise ValueError('Source mobile trop volumineuse')
    if '<html' in source.lower() or '<!doctype' in source.lower():
        raise ValueError('La source contient une page HTML')
    lines = source.lstrip('\ufeff').splitlines()
    rules = [s for s in lines if s.strip() and not s.startswith(('!', '#', '['))]
    if not 10_000 <= len(rules) <= 300_000:
        raise ValueError('Nombre de règles DNS inattendu')
    if not any(s.startswith('! Title: AdGuard DNS filter') for s in lines[:20]):
        raise ValueError('En-tête de la source DNS manquant')
    # Preserve upstream exceptions, modifiers, comments and licence attribution.
    extra = sorted({s.strip() for s in local.splitlines() if SIMPLE.fullmatch(s.strip())} - set(rules))
    header = f'''[Adblock Plus 2.0]
! Title: Aerya - DNS mobile
! Description: AdGuard DNS filter + BADBOX/PEACHPIT + règles DNS personnalisées simples.
! Version: {timestamp.strftime('%Y%m%d%H%M%S')}
! Last modified: {timestamp.isoformat()}
! Expires: 1 day
! Homepage: https://github.com/Aerya/AdGuardFilters-pour-iOS
! Source: {SOURCE}
! URL: {URL}
!
'''
    # The upstream metadata remains documented without overriding our own title.
    body = '\n'.join('! Upstream ' + s[2:] if s.startswith(('! Title:', '! Description:', '! Homepage:', '! Last modified:', '! Expires:', '! Version:')) else s for s in lines if not s.startswith('[Adblock'))
    result = header + body + '\n! Compléments DNS locaux\n' + '\n'.join(extra) + '\n'
    if len(result.encode('utf-8')) > MAX_BYTES:
        raise ValueError('Filtre mobile trop volumineux')
    return result, len(rules) + len(extra)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--source-file', type=Path, help='Source déjà téléchargée pour validation locale')
    args = parser.parse_args()
    if args.source_file:
        source = args.source_file.read_text(encoding='utf-8')
    else:
        response = requests.get(SOURCE, timeout=60)
        response.raise_for_status()
        source = response.content.decode('utf-8-sig')
    local = '\n'.join(Path(p).read_text(encoding='utf-8') for p in ('badbox-peachpit-adguard.txt', 'custom_rules.txt'))
    content, count = render(source, local, datetime.now(timezone.utc))
    Path('pages').mkdir(exist_ok=True)
    Path('pages/mobile.txt').write_text(content, encoding='utf-8')
    print(f'Mobile : {count} règles, {len(content.encode())} octets')


if __name__ == '__main__':
    main()
