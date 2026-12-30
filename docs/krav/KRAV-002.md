---
id: KRAV-002
titel: Fabrikens instruktion och beslut finns i repot
status: aktivt
tickets: #3
---

## Krav

Varje körning ska kunna läsa samma instruktion och se vilka beslut som redan är
fattade, utan att känna till tidigare samtal.

## Så vet vi att det fungerar

- `docs/INSTRUKTION.md` och `docs/BESLUT.md` måste finnas och läsas in av
  `CLAUDE.md`.
- Varje beslut har nummer i följd, datum, beslut, motivering och ticket.
