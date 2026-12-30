#!/usr/bin/env python3
"""Kontrollerar spårbarheten krav <-> ticket <-> commit <-> kod <-> test.

@krav KRAV-001, KRAV-002

Kommandon:
  matris             skriv om docs/sparbarhet.md
  kontrollera        kontrollera krav, kod, test, matris, instruktion och beslut
  meddelande FIL     kontrollera ett commit-meddelande (används av git-hooken)
  historik           kontrollera alla commits (--github: även att ticketen finns)
"""
import re
import subprocess
import sys
from pathlib import Path

KODMAPPAR = ("src", "scripts", "panel")
TESTMAPPAR = ("tests",)
KODFILER = {".py", ".js", ".cjs", ".jsx", ".ts", ".tsx", ".css", ".html", ".sql", ".sh"}
HOPPA_OVER = {"node_modules", "__pycache__", "dist", "build"}
STATUSAR = {"aktivt", "borttaget"}

KRAV_ID = r"KRAV-\d{3,}"
LISTA = rf"{KRAV_ID}(?:[ \t]*,[ \t]*{KRAV_ID})*"
TAGG = re.compile(rf"@krav[ \t]+({LISTA})")
TICKETRAD = re.compile(r"^Ticket: #(\d+)[ \t]*$", re.M)
BESLUTSRAD = re.compile(
    r"\| B-(\d{3}) \| \d{4}-\d\d-\d\d \| [^|]*\w[^|]* \| [^|]*\w[^|]* \| #\d+ \|")
KRAVRAD = re.compile(rf"^Krav: ({LISTA})[ \t]*$", re.M)


def las_krav(rot):
    """Läs alla kravfiler. Returnerar (krav, fel)."""
    krav, fel = {}, []
    for fil in sorted((rot / "docs/krav").glob("KRAV-*.md")):
        namn = f"docs/krav/{fil.name}"
        huvud = re.match(r"---\n(.*?)\n---\n", fil.read_text("utf-8"), re.S)
        if not huvud:
            fel.append(f"{namn}: saknar huvud mellan ---")
            continue
        falt = {}
        for rad in huvud[1].splitlines():
            nyckel, _, varde = rad.partition(":")
            falt[nyckel.strip()] = varde.strip()
        if falt.get("id") != fil.stem or not re.fullmatch(KRAV_ID, fil.stem):
            fel.append(f"{namn}: id måste vara samma som filnamnet")
            continue
        tickets = falt.get("tickets", "")
        if not re.fullmatch(r"#\d+(\s*,\s*#\d+)*", tickets):
            fel.append(f"{namn}: tickets måste anges som '#1, #2'")
        if not falt.get("titel"):
            fel.append(f"{namn}: saknar titel")
        if falt.get("status") not in STATUSAR:
            fel.append(f"{namn}: status måste vara aktivt eller borttaget")
        krav[fil.stem] = {
            "titel": falt.get("titel", ""),
            "status": falt.get("status", ""),
            "tickets": [int(t) for t in re.findall(r"\d+", tickets)],
        }
    return krav, fel


def las_taggar(rot, mappar):
    """Returnerar {fil: [krav-id]} för alla kodfiler med innehåll."""
    resultat = {}
    for mapp in mappar:
        for fil in sorted((rot / mapp).rglob("*")):
            delar = fil.relative_to(rot)
            if fil.suffix not in KODFILER or HOPPA_OVER & set(delar.parts):
                continue
            text = fil.read_text("utf-8")
            if text.strip():
                traffar = re.findall(KRAV_ID, " ".join(TAGG.findall(text)))
                resultat[delar.as_posix()] = sorted(set(traffar))
    return resultat


def bygg_matris(krav, kod, test):
    def filer(taggar, kid):
        return "<br>".join(f"`{f}`" for f, ids in taggar.items() if kid in ids) or "–"

    rader = [
        "# Spårbarhetsmatris",
        "",
        "Skapas av `python3 scripts/sparbarhet.py matris`. Ändra inte för hand.",
        "",
        "| Krav | Titel | Status | Tickets | Kod | Test |",
        "|---|---|---|---|---|---|",
    ]
    for kid, k in krav.items():
        tickets = ", ".join(f"#{t}" for t in k["tickets"])
        titel = k["titel"].replace("|", "\\|")
        rader.append(
            f"| [{kid}](krav/{kid}.md) | {titel} | {k['status']} | {tickets} "
            f"| {filer(kod, kid)} | {filer(test, kid)} |"
        )
    return "\n".join(rader) + "\n"


def kontrollera_styrning(rot):
    """Instruktionen och beslutsloggen ska finnas, läsas in och vara hela."""
    fel = []
    regler = rot / "CLAUDE.md"
    inlasta = regler.read_text("utf-8").splitlines() if regler.exists() else []
    for namn in ("docs/INSTRUKTION.md", "docs/BESLUT.md"):
        if not (rot / namn).exists():
            fel.append(f"{namn} saknas")
        elif f"@{namn}" not in inlasta:
            fel.append(f"CLAUDE.md läser inte in {namn}")
    logg = rot / "docs/BESLUT.md"
    rader = logg.read_text("utf-8").splitlines() if logg.exists() else []
    beslut = [r for r in rader if r.startswith("|")][2:]
    for nr, rad in enumerate(beslut, 1):
        traff = BESLUTSRAD.fullmatch(rad)
        if not traff:
            fel.append(f"docs/BESLUT.md: beslut {nr} är inte helt ifyllt")
        elif int(traff[1]) != nr:
            fel.append(f"docs/BESLUT.md: B-{traff[1]} borde vara B-{nr:03}")
    return fel


def kontrollera(rot):
    krav, fel = las_krav(rot)
    fel += kontrollera_styrning(rot)
    kod, test = las_taggar(rot, KODMAPPAR), las_taggar(rot, TESTMAPPAR)
    for fil, ids in {**kod, **test}.items():
        if not ids:
            fel.append(f"{fil}: saknar @krav-tagg")
        for kid in ids:
            if kid not in krav:
                fel.append(f"{fil}: {kid} finns inte i docs/krav")
            elif krav[kid]["status"] == "borttaget":
                fel.append(f"{fil}: {kid} är borttaget")
    for kid, k in krav.items():
        if k["status"] == "aktivt":
            for sort, taggar in (("kod", kod), ("test", test)):
                if not any(kid in ids for ids in taggar.values()):
                    fel.append(f"{kid}: saknar {sort}")
    matris = rot / "docs/sparbarhet.md"
    if not matris.exists() or matris.read_text("utf-8") != bygg_matris(krav, kod, test):
        fel.append("docs/sparbarhet.md är inaktuell: kör 'sparbarhet.py matris'")
    return fel


def tolka_meddelande(text):
    """Returnerar (ticket, [krav-id], fel) för ett commit-meddelande."""
    tickets, kravrader, fel = TICKETRAD.findall(text), KRAVRAD.findall(text), []
    if len(tickets) != 1:
        fel.append("ska ha exakt en rad 'Ticket: #<nummer>'")
    if len(kravrader) != 1:
        fel.append("ska ha exakt en rad 'Krav: KRAV-<nummer>'")
    ids = re.findall(KRAV_ID, " ".join(kravrader))
    return (int(tickets[0]) if len(tickets) == 1 else None), ids, fel


def ticket_finns(nummer):
    """Sant om numret är en issue (inte en pull request) i repot på GitHub."""
    svar = subprocess.run(
        ["gh", "api", f"repos/{{owner}}/{{repo}}/issues/{nummer}",
         "--jq", 'has("pull_request")'],
        capture_output=True, text=True,
    )
    if svar.returncode and "404" not in svar.stderr and "410" not in svar.stderr:
        raise SystemExit(f"Kunde inte fråga GitHub: {svar.stderr.strip()}")
    return svar.returncode == 0 and svar.stdout.strip() == "false"


def historik(rot, github=False):
    krav, fel = las_krav(rot)
    grund = subprocess.run(["git", "rev-parse", "--is-shallow-repository"],
                           cwd=rot, capture_output=True, text=True, check=True)
    if grund.stdout.strip() == "true":
        return ["klonen saknar äldre historik: kör 'git fetch --unshallow' först"]
    logg = subprocess.run(
        ["git", "log", "--no-merges", "--reverse", "--format=%h%x1f%P%x1f%B%x1e"],
        cwd=rot, capture_output=True, text=True, check=True,
    ).stdout
    sedda = {}
    for post in filter(str.strip, logg.split("\x1e")):
        sha, foraldrar, text = post.strip("\n").split("\x1f")
        # GitHub skapar själv den allra första commiten i ett nytt repo.
        if not foraldrar and not TICKETRAD.search(text):
            continue
        ticket, ids, meddelandefel = tolka_meddelande(text)
        fel += [f"{sha}: {f}" for f in meddelandefel]
        if ticket is None:
            continue
        if ticket in sedda:
            fel.append(f"{sha}: ticket #{ticket} används redan av {sedda[ticket]}")
        sedda.setdefault(ticket, sha)
        for kid in ids:
            if kid not in krav:
                fel.append(f"{sha}: {kid} finns inte i docs/krav")
            elif ticket not in krav[kid]["tickets"]:
                fel.append(f"{sha}: ticket #{ticket} står inte i docs/krav/{kid}.md")
        if github and not ticket_finns(ticket):
            fel.append(f"{sha}: ticket #{ticket} finns inte på GitHub")
    for kid, k in krav.items():
        for ticket in k["tickets"]:
            if ticket not in sedda:
                fel.append(f"{kid}: ticket #{ticket} saknar commit")
    return fel


def main(argv):
    rot = Path(__file__).resolve().parent.parent
    match argv:
        case ["matris"]:
            krav, fel = las_krav(rot)
            if not fel:
                (rot / "docs/sparbarhet.md").write_text(
                    bygg_matris(krav, las_taggar(rot, KODMAPPAR),
                                las_taggar(rot, TESTMAPPAR)), "utf-8")
        case ["kontrollera"]:
            fel = kontrollera(rot)
        case ["meddelande", fil]:
            ticket, ids, fel = tolka_meddelande(Path(fil).read_text("utf-8"))
            krav, _ = las_krav(rot)
            fel += [f"ticket #{ticket} ska stå i docs/krav/{kid}.md" for kid in ids
                    if ticket and ticket not in krav.get(kid, {}).get("tickets", [])]
        case ["historik"] | ["historik", "--github"]:
            fel = historik(rot, github="--github" in argv)
        case _:
            print(__doc__)
            return 2
    for f in fel:
        print(f"FEL  {f}", file=sys.stderr)
    if not fel:
        print("OK")
    return 1 if fel else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
