# Arbetsregler

@docs/INSTRUKTION.md
@docs/BESLUT.md

Kör först i varje ny klon:

    git config core.hooksPath .githooks
    git fetch --unshallow   # bara om klonen saknar äldre historik

## En ändring = en ticket = en commit

1. Det ska finnas en GitHub Issue innan koden ändras. Saknas den: skapa den.
2. Kravet beskrivs i `docs/krav/KRAV-NNN.md`. Skapa filen för ett nytt krav,
   annars lägg till ticketen i `tickets:` och uppdatera texten.
3. Varje kodfil och testfil har en kommentar med `@krav KRAV-NNN`.
4. Kör `python3 scripts/sparbarhet.py matris`, sedan testerna och `kontrollera`.
5. Krav, kod, test, matris och eventuellt beslut går i samma commit:

       Kort beskrivning av ändringen

       Ticket: #12
       Krav: KRAV-003

6. Arbeta på en gren som heter `claude/<ticket>-<kort-namn>`. Behöver en öppen
   pull request rättas: ändra dess commit (`--amend`) och pusha grenen med
   `--force-with-lease`.
7. Slå ihop med "Rebase and merge", så att commiten behåller sitt meddelande:
   `gh api -X PUT repos/wingemo/mjukvaru-fabrik/pulls/<nr>/merge -f merge_method=rebase`

Ett krav som inte längre gäller får `status: borttaget`. Radera inte filen.

`gh issue` och `gh pr` fungerar inte i molnsessioner. Använd `gh api repos/...`.
