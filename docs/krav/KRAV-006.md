---
id: KRAV-006
titel: Fabrikens uppgifter går att kontrollera
status: aktivt
tickets: #9
---

## Krav

Ägaren ska kunna låta fabriken arbeta helt själv och ändå kunna kontrollera vad
den har gjort. Panelen visar därför bevis som ett skript hämtar direkt från git,
GitHub och testerna, inte bara det som fabriken själv skriver.

## Så vet vi att det fungerar

- Varje ändring visar vad som skulle uppfyllas, vad som är avbockat, vilka filer
  och rader som ändrades, commit, pull request och kontrollens resultat.
- Panelen säger ifrån när fabrikens egna uppgifter inte stämmer med git.
- Varje test visas med namn och resultat, röda först.
- Panelen visar vad som blockerar just nu och hur länge det har gjort det.
- Buggar och bortvalda tickets visas öppet, med vad som gjordes åt dem.
- Besluten visas med motivering.
- Det framgår när uppgifterna hämtades och från vilken commit.
- Saknas ett testresultat stoppas insamlingen i stället för att visa grönt.
- Det som inte finns i main får inga bevis, och reprisen visar inga i förväg.
