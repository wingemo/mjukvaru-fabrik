# mjukvaru-fabrik

En fabrik som varje dag bygger, testar, skriver tickets och spånar idéer, och en
levande kontrollpanel som visar arbetet medan det pågår.

- [Instruktion](docs/INSTRUKTION.md): uppdraget och den dagliga loopen
- [Beslutslogg](docs/BESLUT.md)
- [Krav](docs/krav/)
- [Spårbarhetsmatris](docs/sparbarhet.md): krav, ticket, kod och test på en rad
- [Arbetsregler](CLAUDE.md)

Hitta commiten för en ticket: `git log --grep '^Ticket: #12$'`

## Kom igång

```sh
git config core.hooksPath .githooks
python3 -m unittest discover -s tests
node --test tests/*.test.cjs   # kräver Playwright
python3 scripts/sparbarhet.py kontrollera
```
