---
id: KRAV-005
titel: Ägaren kan följa fabrikens arbete live
status: aktivt
tickets: #6, #7
---

## Krav

En panel visar varje ändring på väg från ticket till main, vad fabriken gör just
nu, varför, vilken regel den följer, hur testerna går och hur krav, commit, kod
och test hänger ihop.

## Så vet vi att det fungerar

- Varje ändring står på rätt station.
- Panelen uppdateras utan omladdning, och en låda glider till nästa station när
  ändringen byter steg.
- Varje ändring har en pipeline där klara steg fylls, och grenarna ritas som ett
  träd.
- Flödet går att spela upp i repris från loggen. Reprisen är tydligt märkt.
- Den som har stängt av rörelser i sin enhet slipper dem.
- Spårbarheten länkar till GitHub, men bara till sådant som är pushat.
- Text från data visas alltid som text.
- Panelen förklarar när den inte når sina data.
- Den fungerar från 360 pixlars bredd och kan installeras som skrivbordsapp.
