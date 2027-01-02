---
id: KRAV-005
titel: Ägaren kan följa fabrikens arbete live
status: aktivt
tickets: #6, #7, #8, #10, #17, #18, #19, #20, #21, #22, #31, #32, #33, #34, #9
---

## Krav

En panel visar varje ändring på väg från ticket till main, vad fabriken gör just
nu, varför, vilken regel den följer, hur testerna går och hur krav, commit, kod
och test hänger ihop.

## Så vet vi att det fungerar

- En ticket flödar genom fem roller till en kvalitetsgrind och en pull request.
  Rollernas läge räknas ut från ändringens verkliga station.
- Kvalitetsgrinden är automatisk och släpper bara igenom det som är grönt.
  Röda tester och en röd kontroll syns med text och färg i rollen och pipelinen,
  även när fabriken vilar. En röd kontroll stoppar grinden.
- Ticket, maskin, grind och pull request ligger alltid bredvid varandra som på
  ägarens bild. På små skärmar förminskas bilden. Den går att zooma
  in och ut utan att hamna fel.
- Rubrikerna i korten krymper så att vanliga ord inte bryts mitt i.
- Mätarna visar bara sådant som verkligen mäts. Räcker inte loggen till är tiden
  utelämnad, och panelen säger när äldre händelser saknas.
- Panelen uppdateras utan omladdning, och flödet flyttar till nästa roll när
  ändringen byter steg.
- Varje ändring har en pipeline där klara steg fylls, och grenarna ritas som ett
  träd. Pågående visas först, sedan kön och de senast
  sammanslagna. Det framgår hur
  många som är dolda.
- Flödet går att spela upp i repris från loggen. Reprisen är tydligt märkt
  och visar bara det som hade hänt vid varje steg. Bilden följer med även när en
  ändring är vald.
- Under bilden visas bevisen, testerna, misstagen och besluten enligt KRAV-006.
- Den som har stängt av rörelser i sin enhet slipper dem.
- Spårbarheten länkar till GitHub, men bara till sådant som är pushat.
- Text från data visas alltid som text.
- Tangentbordets fokus ligger kvar när panelen ritas om.
- Panelen förklarar när den inte når sina data.
- Den fungerar från 360 pixlars bredd och kan installeras som skrivbordsapp.
