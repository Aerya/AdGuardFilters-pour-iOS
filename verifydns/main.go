// Vérifie les décisions DNS avant publication, sans résolution réseau.
package main

import (
	"fmt"
	"os"
	"regexp"
	"strings"

	"github.com/AdguardTeam/urlfilter"
	"github.com/AdguardTeam/urlfilter/filterlist"
)

var simple = regexp.MustCompile(`^(?:@@)?\|\|((?:[a-zA-Z0-9_](?:[a-zA-Z0-9_-]*[a-zA-Z0-9_])?\.)+[a-zA-Z0-9-]+)\^(?:\$important)?$`)

func reference(data string) (string, map[string]bool) {
	var b strings.Builder
	hosts := make(map[string]bool)
	for _, line := range strings.Split(data, "\n") {
		rule := strings.TrimSpace(line)
		if m := simple.FindStringSubmatch(rule); m != nil {
			host := strings.ToLower(m[1])
			hosts[host] = true
			if len(host)+len("probe.") <= 253 {
				hosts["probe."+host] = true
			}
			b.WriteString(rule + "\n")
		}
	}
	return b.String(), hosts
}

func decision(e *urlfilter.DNSEngine, h string, q uint16) string {
	r, ok := e.MatchRequest(&urlfilter.DNSRequest{Hostname: h, DNSType: q})
	switch {
	case len(r.DNSRewrites()) > 0:
		return "réécriture"
	case !ok:
		return "absent"
	case r.NetworkRule != nil && r.NetworkRule.Whitelist:
		return "autorisé"
	default:
		return "bloqué"
	}
}

func check(ref *urlfilter.DNSEngine, hosts map[string]bool, path string) error {
	list, err := filterlist.NewFile(&filterlist.FileConfig{ID: 1, Path: path, IgnoreCosmetic: true})
	if err != nil {
		return err
	}
	db, err := filterlist.NewRuleStorage([]filterlist.Interface{list})
	if err != nil {
		return err
	}
	defer db.Close()
	actual := urlfilter.NewDNSEngine(db)
	for h := range hosts {
		for _, q := range []uint16{1, 28, 65} { // A, AAAA, HTTPS
			want, got := decision(ref, h, q), decision(actual, h, q)
			if want == "absent" || got != want {
				return fmt.Errorf("%s, domaine %s, type %d, attendu %s, obtenu %s", path, h, q, want, got)
			}
		}
	}
	fmt.Printf("%s, %d décisions DNS conformes\n", path, len(hosts)*3)
	return nil
}

func run(args []string) error {
	if len(args) < 2 {
		return fmt.Errorf("usage : verifydns custom_rules.txt export...")
	}
	data, err := os.ReadFile(args[0])
	if err != nil {
		return err
	}
	text, hosts := reference(string(data))
	if len(hosts) == 0 {
		return fmt.Errorf("aucune règle personnelle simple à vérifier")
	}
	list := filterlist.NewString(&filterlist.StringConfig{ID: 1, RulesText: text, IgnoreCosmetic: true})
	db, err := filterlist.NewRuleStorage([]filterlist.Interface{list})
	if err != nil {
		return err
	}
	defer db.Close()
	ref := urlfilter.NewDNSEngine(db)
	for _, path := range args[1:] {
		if err := check(ref, hosts, path); err != nil {
			return err
		}
	}
	return nil
}

func main() {
	if err := run(os.Args[1:]); err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
}
