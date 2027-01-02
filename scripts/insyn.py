#!/usr/bin/env python3
"""Hämtar bevisen till kontrollpanelen direkt från git, GitHub och testerna.

@krav KRAV-006

Kommando:
  samla MAPP   skriv bevis.json, tester.json, beslut.json och lage.json i MAPP

Filerna skrivs till panelens databas som fakta/bevis, fakta/tester, fakta/beslut
och fakta/lage. Ingen uppgift i dem får ändras för hand.
"""
import json
import re
import subprocess
import sys
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import sparbarhet

PUNKT = re.compile(r"^\s*[-*] \[([ xX])\] (.+?)\s*$", re.M)
PYTEST = re.compile(r"^(test_\w+) \(([\w.]+)\) \.\.\. (\w+)", re.M)
MAXSTORLEK = 200_000


def nu():
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def utc(tid):
    return datetime.fromisoformat(tid).astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def kor(rot, *kommando):
    return subprocess.run(kommando, cwd=rot, capture_output=True, text=True, check=True).stdout


def github(rot, sokvag, falt):
    """Hämtar alla sidor av en lista på GitHub och behåller bara de valda fälten."""
    svar = kor(rot, "gh", "api", "--paginate", f"repos/{{owner}}/{{repo}}/{sokvag}", "--jq", falt)
    return [json.loads(rad) for rad in svar.splitlines() if rad.strip()]


def las_kriterier(text):
    """Punkterna i ticketen och om de är avbockade."""
    return [{"text": t, "klar": ruta != " "} for ruta, t in PUNKT.findall(text or "")]


def las_commits(rot, gren="HEAD"):
    """Returnerar {ticket: commit med ändrade rader per fil}."""
    logg = kor(rot, "git", "log", gren, "--no-merges", "--no-renames", "--numstat",
               "--format=%x1e%h%x1f%H%x1f%cI%x1f%s%x1f%B%x1f")
    commits = {}
    for post in filter(str.strip, logg.split("\x1e")):
        kort, sha, tid, titel, text, rader = post.split("\x1f")
        ticket, krav, _ = sparbarhet.tolka_meddelande(text)
        if ticket is None:
            continue
        filer = []
        for rad in filter(str.strip, rader.splitlines()):
            plus, minus, fil = rad.split("\t")
            # Git skriver "-" för binära filer, där rader inte går att räkna.
            filer.append({"fil": fil, "plus": None if plus == "-" else int(plus),
                          "minus": None if minus == "-" else int(minus)})
        commits[ticket] = {"commit": kort, "sha": sha, "tid": utc(tid), "atgard": titel,
                           "krav": krav, "filer": filer}
    return commits


def bygg_bevis(tickets, commits, pulls, korningar):
    """Kopplar varje ticket till det som git och GitHub vet om den."""
    pr_for = {p["merge"]: p for p in pulls if p["sammanslagen"]}
    # GitHub listar den senaste körningen först.
    korning_for = {}
    for k in korningar:
        korning_for.setdefault(k["sha"], k)
    bevis = {}
    for t in tickets:
        post = {"titel": t["titel"], "skapad": t["skapad"], "kriterier": las_kriterier(t["text"])}
        commit = commits.get(t["nr"])
        if commit:
            post |= {k: v for k, v in commit.items() if k != "sha"}
            pr = pr_for.get(commit["sha"])
            if pr:
                post["pr"] = pr["nr"]
                korning = korning_for.get(pr["sha"])
                if korning:
                    post["kontroll"] = {"id": korning["id"],
                                        "resultat": korning["resultat"] or korning["status"]}
        bevis[str(t["nr"])] = post
    return bevis


def bygg_misstag(tickets, commits):
    """Buggar och bortvalda tickets, nyast först, med vad som gjordes åt dem."""
    misstag = []
    for t in sorted(tickets, key=lambda t: -t["nr"]):
        bortvald = t["orsak"] == "not_planned"
        if "bugg" not in t["etiketter"] and not bortvald:
            continue
        post = {"ticket": t["nr"], "titel": t["titel"], "hittad": t["skapad"]}
        commit = commits.get(t["nr"])
        if commit:
            post |= {"rattad": commit["tid"], "commit": commit["commit"], "atgard": commit["atgard"]}
        elif bortvald:
            post["bortvald"] = t["stangd"]
        misstag.append(post)
    return misstag


def las_beslut(text):
    rader = [[c.strip() for c in r.strip("|").split("|")] for r in text.splitlines()
             if sparbarhet.BESLUTSRAD.fullmatch(r)]
    return [{"nr": nr, "datum": datum, "beslut": beslut, "varfor": varfor,
             "ticket": int(ticket.strip("#"))} for nr, datum, beslut, varfor, ticket in rader]


def tolka_python(utskrift):
    sviter = {}
    for namn, klass, resultat in PYTEST.findall(utskrift):
        fil = f"tests/{klass.split('.')[0]}.py"
        text = namn.removeprefix("test_").replace("_", " ")
        sviter.setdefault(fil, []).append({"namn": text, "ok": resultat == "ok"})
    return sviter


def tolka_node(fil, xml):
    fall = ET.fromstring(xml).iter("testcase")
    return {fil: [{"namn": f.get("name"), "ok": f.find("failure") is None
                   and f.find("skipped") is None} for f in fall]}


def kor_tester(rot):
    python = subprocess.run([sys.executable, "-m", "unittest", "discover", "-s", "tests", "-v"],
                            cwd=rot, capture_output=True, text=True)
    sviter = tolka_python(python.stderr)
    for fil in sorted((rot / "tests").glob("*.test.cjs")):
        namn = fil.relative_to(rot).as_posix()
        node = subprocess.run(["node", "--test", "--test-reporter=junit", namn],
                              cwd=rot, capture_output=True, text=True)
        sviter |= tolka_node(namn, node.stdout)
    vantade = {f.relative_to(rot).as_posix() for m in ("test_*.py", "*.test.cjs")
               for f in (rot / "tests").glob(m)}
    saknas = sorted(f for f in vantade if not sviter.get(f))
    if saknas:
        raise SystemExit(f"Inga testresultat från {', '.join(saknas)}")
    return [{"fil": fil, "tester": tester} for fil, tester in sorted(sviter.items())]


def samla(rot, mapp):
    tickets = github(rot, "issues?state=all&per_page=100",
                     '.[]|select(.pull_request|not)|{nr:.number,titel:.title,text:.body,'
                     'skapad:.created_at,stangd:.closed_at,orsak:.state_reason,'
                     'etiketter:[.labels[].name]}')
    pulls = github(rot, "pulls?state=all&per_page=100",
                   '.[]|{nr:.number,sammanslagen:.merged_at,merge:.merge_commit_sha,sha:.head.sha}')
    korningar = github(rot, "actions/runs?per_page=100",
                       '.workflow_runs[]|{id,sha:.head_sha,status,resultat:.conclusion}')
    commits = las_commits(rot, "origin/main")
    kalla = {"tid": nu(), "commit": kor(rot, "git", "rev-parse", "--short", "HEAD").strip(),
             "andrad": bool(kor(rot, "git", "status", "--porcelain").strip())}
    dokument = {
        "bevis": {"andringar": bygg_bevis(tickets, commits, pulls, korningar)},
        "tester": {"sviter": kor_tester(rot)},
        "beslut": {"beslut": las_beslut((rot / "docs/BESLUT.md").read_text("utf-8"))},
        "lage": {"misstag": bygg_misstag(tickets, commits)},
    }
    mapp.mkdir(parents=True, exist_ok=True)
    for typ, innehall in dokument.items():
        text = json.dumps({"typ": typ, **kalla, **innehall}, ensure_ascii=False)
        if len(text.encode()) > MAXSTORLEK:
            raise SystemExit(f"{typ} är för stort för panelens databas")
        (mapp / f"{typ}.json").write_text(text, "utf-8")
    alla = [t for s in dokument["tester"]["sviter"] for t in s["tester"]]
    print(f"{len(commits)} ändringar, {len(tickets)} tickets, "
          f"{sum(t['ok'] for t in alla)} av {len(alla)} tester gröna, commit {kalla['commit']}"
          + (" med osparade ändringar" if kalla["andrad"] else ""))


if __name__ == "__main__":
    match sys.argv[1:]:
        case ["samla", mapp]:
            samla(Path(__file__).resolve().parent.parent, Path(mapp).resolve())
        case _:
            print(__doc__)
            sys.exit(2)
