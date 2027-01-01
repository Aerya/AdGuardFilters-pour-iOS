from datetime import datetime, timezone
import io
import json
from pathlib import Path
from contextlib import chdir, redirect_stdout
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import Mock, patch

import build_mobile
from dns_priority import priority_changes
import update_list


class PriorityTests(unittest.TestCase):
    def export(self, custom, imported):
        original = custom | imported
        removed, added = priority_changes(original, custom)
        return (original - removed) | added

    def test_external_important_exception_and_badfilter(self):
        custom = {"||ad.example.net^", "@@||safe.example.net^"}
        result = self.export(custom, {
            "@@||example.net^$important", "@@||other.net^$important",
            "||ad.example.net^$badfilter,important",
            "@@||ad.example.net^$dnstype=A,important",
            "||safe.example.net^$important",
        })
        self.assertIn("||ad.example.net^$important", result)
        self.assertIn("@@||safe.example.net^$important", result)
        self.assertNotIn("||ad.example.net^$badfilter,important", result)
        self.assertIn("@@||example.net^", result)
        self.assertNotIn("@@||example.net^$important", result)
        self.assertIn("@@||ad.example.net^$dnstype=A", result)
        self.assertIn("@@||other.net^$important", result)

    def test_rewrite_exception_stays_within_overlap(self):
        result = self.export({"||ads.example.org^", "@@||safe.test^"}, {
            "||example.org^$dnsrewrite=0.0.0.0",
            "||x.safe.test^$dnsrewrite=NXDOMAIN;;,important",
            "||notads.example.org^$dnsrewrite=0.0.0.0",
        })
        self.assertEqual({r for r in result if r.endswith("$dnsrewrite,important")}, {
            "@@||ads.example.org^$dnsrewrite,important",
            "@@||x.safe.test^$dnsrewrite,important",
        })

    def test_explicit_local_priority_survives(self):
        result = self.export({"||forced.example^$important", "@@||forced.example^",
                              "||both.example^", "@@||both.example^"}, set())
        self.assertNotIn("@@||forced.example^$important", result)
        self.assertIn("@@||both.example^$important", result)
        self.assertFalse(any(r.count("$important") > 1 for r in result))

    def test_only_dns_decisions_are_promoted(self):
        other = {"example.org##.ad", "||ad.example^$badfilter",
                 "||ad.example^$xmlhttprequest,redirect-rule=noop.txt,badfilter"}
        regex = r"/(^|\.)utiq\.[a-z0-9.-]+$/"
        result = self.export(other | {regex, "0.0.0.0 host.example"}, set())
        self.assertEqual(result - other, {
            regex, regex + "$important", "0.0.0.0 host.example", "|host.example^$important",
        })

    def test_mobile_includes_explicit_priorities_not_private_rewrites(self):
        source = "! Title: AdGuard DNS filter\n" + "".join(
            f"||ad{i}.example^\n" for i in range(10000)
        ) + "@@||ad.doubleclick.net^$important\n"
        custom = ("||ad.doubleclick.net^\n@@||default._bimi.example^$important\n"
                  "||lan.example^$dnsrewrite=192.168.1.1\n")
        output, count = build_mobile.render(source, custom, datetime.now(timezone.utc),
                                            badbox="||ioc.example^")
        self.assertIn("||ad.doubleclick.net^$important\n", output)
        self.assertNotIn("@@||ad.doubleclick.net^$important", output)
        self.assertIn("@@||default._bimi.example^$important", output)
        self.assertNotIn("lan.example", output)
        self.assertNotIn("||ioc.example^$important", output)
        self.assertEqual(count, len([s for s in output.splitlines() if s and s[0] not in "![#"]))

    def test_main_keeps_local_block_against_doubleclick_exception(self):
        with TemporaryDirectory() as tmp, chdir(tmp), redirect_stdout(io.StringIO()):
            Path("sources.json").write_text(json.dumps(["https://feed.example"]))
            Path("custom_rules.txt").write_text("||ad.doubleclick.net^\n||private.example^$client=test")
            with patch.object(update_list.requests, "get", return_value=Mock(
                    text="@@||ad.doubleclick.net^\n||ads.example^")):
                update_list.main()
            result = Path("blocklist.txt").read_text()
            self.assertIn("\n||ad.doubleclick.net^$important\n", result)
            self.assertNotIn("private.example", result)
