---
id: KRAV-001
titel: Varje ändring är spårbar från krav till test
status: aktivt
tickets: #1
---

## Krav

Varje ändring i git hör till exakt en ticket och har exakt en commit. Från ett
krav går det att följa kedjan till ticket, commit, kod och test, och tillbaka.

## Så vet vi att det fungerar

- En commit utan ticket eller krav stoppas.
- Två commits för samma ticket stoppas.
- Kod eller test utan krav stoppas.
- Ett krav utan kod eller test stoppas.
- En ticket som inte är dokumenterad i kravet stoppas.
