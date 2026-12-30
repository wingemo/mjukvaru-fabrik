# mjukvaru-fabrik

Ett system som byggs vidare varje dag i en loop: bygga, testa, skriva tickets,
spåna idéer.

- [Krav](docs/krav/)
- [Spårbarhetsmatris](docs/sparbarhet.md): krav, ticket, kod och test på en rad
- [Arbetsregler](CLAUDE.md)

Hitta commiten för en ticket: `git log --grep '^Ticket: #12$'`

## Kom igång

```sh
git config core.hooksPath .githooks
python3 -m unittest discover -s tests
python3 scripts/sparbarhet.py kontrollera
```
