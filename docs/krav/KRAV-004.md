---
id: KRAV-004
titel: Användaren sparar köp och ser vad som går ut härnäst
status: aktivt
tickets: #5
---

## Krav

Användaren lägger till ett köp med vara, butik, köpdatum, öppet köp och garanti.
Listan visar vilken tid som går ut härnäst och hur lång tid som är kvar. Det som
går ut först står överst, och det som går ut inom 14 dagar är markerat.

## Så vet vi att det fungerar

- Köpen finns kvar efter omladdning och delas mellan flikar i samma webbläsare.
- Ett borttaget köp går att ångra.
- Varje felaktigt fält får ett begripligt meddelande, och inget sparas.
- Trasiga sparade data skrivs aldrig över.
- "Idag" är dagen där användaren är, även sent på kvällen.
- Appen fungerar från 320 pixlars bredd och med bara tangentbord.
- Text från användaren körs aldrig som kod.

## Kända begränsningar

Köpen finns bara i en webbläsare. Rensas den försvinner de. Appen säger det till
användaren.
