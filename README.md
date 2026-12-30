# mjukvaru-fabrik

**Garantikoll** är en webbapp där man sparar sina köp och ser när öppet köp,
garanti och reklamationsrätt går ut. Den byggs vidare varje dag av en fabrik som
bygger, testar, skriver tickets och spånar idéer.

- [Instruktion](docs/INSTRUKTION.md): uppdraget och den dagliga loopen
- [Beslutslogg](docs/BESLUT.md)
- [Krav](docs/krav/)
- [Spårbarhetsmatris](docs/sparbarhet.md): krav, ticket, kod och test på en rad
- [Arbetsregler](CLAUDE.md)

Hitta commiten för en ticket: `git log --grep '^Ticket: #12$'`

## Starta appen

```sh
python3 -m http.server -d src 8000   # öppna http://localhost:8000
```

## Utveckla

```sh
git config core.hooksPath .githooks
python3 -m unittest discover -s tests
node --test tests/*.test.*js   # kräver Playwright
python3 scripts/sparbarhet.py kontrollera
```
