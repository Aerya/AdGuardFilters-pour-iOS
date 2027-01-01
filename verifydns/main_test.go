package main

import (
	"os"
	"path/filepath"
	"testing"
)

// Le fichier personnel sert de référence aux exports. Une exception héritée
// d'un domaine parent pourrait fausser cette référence et les deux exports.
func TestLuckyOrange(t *testing.T) {
	want := filepath.Join(t.TempDir(), "blocage.txt")
	if err := os.WriteFile(want, []byte("||api.luckyorange.com^\n"), 0600); err != nil {
		t.Fatal(err)
	}
	if err := run([]string{want, "../custom_rules.txt"}); err != nil {
		t.Fatal(err)
	}
}

func TestPriorities(t *testing.T) {
	dir := t.TempDir()
	write := func(name, content string) string {
		path := filepath.Join(dir, name)
		if err := os.WriteFile(path, []byte(content), 0600); err != nil {
			t.Fatal(err)
		}
		return path
	}
	local := write("local", "||ads.example.org^\n@@||ok.example.org^\n")
	upstream := "@@||example.org^\n||ok.example.org^$important\n"
	good := upstream + "||ads.example.org^$important\n@@||ok.example.org^$important\n"
	full := write("full", good)
	for _, tc := range []struct {
		name, content string
		valid         bool
	}{
		{"conforme", good, true},
		{"inversion", upstream, false},
		{"sous-domaine", good + "@@||probe.ads.example.org^$important\n", false},
		{"reecriture", good + "||ok.example.org^$dnsrewrite=NXDOMAIN;;\n", false},
		{"desactivation", good + "||ads.example.org^$important,badfilter\n", false},
		{"vide", "", false},
	} {
		t.Run(tc.name, func(t *testing.T) {
			err := run([]string{local, full, write(tc.name, tc.content)})
			if (err == nil) != tc.valid {
				t.Fatalf("validation inattendue, erreur %v", err)
			}
		})
	}
}
