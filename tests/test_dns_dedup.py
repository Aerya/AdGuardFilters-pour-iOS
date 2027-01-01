import io
import json
from contextlib import chdir, redirect_stdout
from itertools import combinations
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import Mock, patch

from dns_dedup import minimize_dns, verify_coverage
import make_shards
import provenance
import update_list


class DnsDedupTests(unittest.TestCase):
    def test_nested_rules_and_exact_hosts(self):
        parent = "||example.org^"
        rules = {
            parent, "example.org", "||ad.example.org^", "||a.ad.example.org^",
            "|example.org^", "|ad.example.org^", "0.0.0.0 ad.example.org",
            "127.0.0.1\ta.ad.example.org",
        }
        self.assertEqual(minimize_dns(rules, set()), {parent})

    def test_same_coverage_for_all_combinations_of_simple_rules(self):
        # Modèle indépendant des fonctions de sélection et de vérification.
        hosts = ["example.org", "ad.example.org", "x.ad.example.org", "notexample.org"]
        coverage = {}
        for host in hosts[:3]:
            coverage[host] = {host}
            coverage[f"||{host}^"] = {h for h in hosts if h == host or h.endswith("." + host)}
        coverage["127.0.0.1 ad.example.org"] = {"ad.example.org"}
        coverage["|example.org^"] = {"example.org"}

        def blocked(rules):
            return set().union(*(coverage[rule] for rule in rules))

        for size in range(len(coverage) + 1):
            for subset in combinations(coverage, size):
                rules = set(subset)
                result = minimize_dns(rules, set())
                self.assertLessEqual(result, rules)
                self.assertEqual(blocked(result), blocked(rules))
                self.assertEqual(minimize_dns(result, set()), result)

    def test_exact_names_do_not_cover_children_or_similar_suffixes(self):
        rules = {
            "example.org", "|ad.example.org^", "0.0.0.0 a.example.org",
            "127.0.0.1 b.example.org", "||sub.ad.example.org^",
            "x.a.example.org", "x.b.example.org", "||org^",
            "||other.org^", "||notother.org^", "other.org.example",
        }
        self.assertEqual(minimize_dns(rules, set()), rules)

    def test_preserve_special_rules_and_ambiguous_syntax(self):
        rules = {
            "||example.org^", "@@||ok.example.org^", "@@|ok.example.org^",
            "||ad.example.org^$important", "||ad.example.org^$dnstype=A",
            "||ad.example.org^$dnsrewrite=ad-block.dns.adguard.com",
            "||ad.example.org^$client=office", "||*.example.org^",
            "/ad[0-9]+[.]example[.]org/", "example.org##.banner",
            "||example.org/path", "||ad.example.org", "||AD.example.org^",
            "0.0.0.0 ad.example.org another.test", "127.0.0.2 ad.example.org",
            "0.0.0.0 ad.example.org # comment", "192.0.2.1 ad.example.org",
            "::1 ad.example.org", "-invalid.example.org", "a..example.org",
            "x" * 64 + ".example.org", "||0.0.0.1^", "0.0.0.1",
        }
        self.assertEqual(minimize_dns(rules, set()), rules)

    def test_never_use_exceptions_or_modified_parents(self):
        for parent in ("@@||example.org^", "||example.org^$important",
                       "||example.org^$dnsrewrite=NXDOMAIN;;", "||example.org^$dnstype=A"):
            with self.subTest(parent=parent):
                rules = {parent, "ad.example.org", "||sub.example.org^"}
                self.assertEqual(minimize_dns(rules, set()), rules)

    def test_badfilter_recalculated_each_run(self):
        parent = "||example.org^"
        child = "ad.example.org"
        rules = {parent, child}
        self.assertEqual(minimize_dns(rules, set()), {parent})
        for option in ("$badfilter", "$important,BADFILTER"):
            disabled = rules | {parent + option}
            self.assertEqual(minimize_dns(disabled, set()), disabled)
        self.assertEqual(minimize_dns({child}, set()), {child})

    def test_guard_rejects_missing_parent_or_protected_rule(self):
        parent = "||example.org^"
        child = "ad.example.org"
        with self.assertRaises(ValueError):
            verify_coverage({parent, child}, {child}, set())
        with self.assertRaises(ValueError):
            verify_coverage({parent, child}, {parent}, {child})
        with self.assertRaises(ValueError):
            verify_coverage({parent, "@@||example.org^"}, {parent}, set())
        disabled = {parent, parent + "$badfilter"}
        with self.assertRaises(ValueError):
            verify_coverage(disabled | {child}, disabled, set())

    def test_generator_preserves_local_rules_and_full_provenance(self):
        with TemporaryDirectory() as tmp, chdir(tmp), redirect_stdout(io.StringIO()):
            urls = ["https://first.example", "https://second.example", "badbox-peachpit-adguard.txt"]
            Path("sources.json").write_text(json.dumps(urls), encoding="utf-8")
            Path(urls[2]).write_text("||badbox.example.org^", encoding="utf-8")
            Path("custom_rules.txt").write_text("custom.example.org", encoding="utf-8")
            lists = {
                urls[0]: "||example.org^\n||ad.example.org^\n@@||ok.example.org^",
                urls[1]: "||ad.example.org^\ncustom.example.org\n||badbox.example.org^",
            }
            with patch.object(update_list.requests, "get") as get:
                get.side_effect = lambda url, timeout: Mock(text=lists[url])
                update_list.main()
            lines = Path("blocklist.txt").read_text(encoding="utf-8").splitlines()[6:]
            self.assertEqual(lines, sorted([
                "||example.org^", "@@||ok.example.org^",
                "custom.example.org", "|custom.example.org^$important", "||badbox.example.org^",
            ]))
            domains, meta, sources, _ = make_shards.build_domain_index("provenance.db")
            self.assertEqual(meta["rule_count"], "5")
            self.assertEqual(provenance.mask_to_ids(domains["custom.example.org"]), [1, 3])
            self.assertEqual(provenance.mask_to_ids(domains["badbox.example.org"]), [1, 2])
            make_shards.write_shards(domains, sources, meta, "pages", 16)
            shard = provenance.shard_of("ad.example.org", 16)
            index = Path(f"pages/shards/{shard}.json").read_text(encoding="utf-8")
            self.assertEqual(json.loads(index)["ad.example.org"], [0, 1])
