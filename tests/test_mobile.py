import unittest
from datetime import datetime, timezone
from build_mobile import render, MAX_BYTES

class MobileTests(unittest.TestCase):
    def source(self):
        return '! Title: AdGuard DNS filter\n! License: upstream\n' + '\n'.join(f'||ad{i}.example^' for i in range(10000)) + '\n@@||allowed.example^\n'

    def test_preserves_exceptions_and_excludes_private_or_web_rules(self):
        result, count = render(self.source(), '||extra.example^\n@@||ok.example^\n||ad1.example^\n||private.example^$dnsrewrite=192.168.0.1\nexample.org##.ad', datetime.now(timezone.utc))
        self.assertTrue(result.startswith('[Adblock Plus 2.0]\n'))
        self.assertIn('@@||allowed.example^', result)
        self.assertIn('@@||ok.example^', result)
        self.assertIn('! License: upstream', result)
        self.assertNotIn('dnsrewrite', result)
        self.assertNotIn('##.ad', result)
        self.assertIn("||ad1.example^$important", result)
        self.assertIn("@@||ok.example^$important", result)
        self.assertEqual(count, 10006)

    def test_rejects_bad_source(self):
        for source in ('<html>error</html>', '! Title: AdGuard DNS filter\n||tiny.example^', 'x' * (MAX_BYTES + 1), self.source().replace('AdGuard DNS filter', 'unexpected')):
            with self.subTest(source=source[:30]), self.assertRaises(ValueError):
                render(source, '', datetime.now(timezone.utc))
