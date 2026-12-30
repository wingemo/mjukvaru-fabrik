"""Tester för spårbarhetskontrollen.

@krav KRAV-001, KRAV-002
"""
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "scripts"))
import sparbarhet as s

T = "@" + "krav"  # delad så att exemplen nedan inte räknas som riktiga taggar


class Bas(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.rot = Path(tmp.name)
        self.krav("KRAV-001", "#1")
        self.skriv("CLAUDE.md", "@docs/INSTRUKTION.md\n@docs/BESLUT.md\n")
        self.skriv("docs/INSTRUKTION.md", "Gör så här.\n")
        self.beslut("| B-001 | 2026-01-01 | Beslut | Skäl | #1 |")
        self.skriv("src/a.py", f"# {T} KRAV-001\n")
        self.skriv("tests/test_a.py", f"# {T} KRAV-001\n")
        self.matris()

    def skriv(self, namn, text):
        fil = self.rot / namn
        fil.parent.mkdir(parents=True, exist_ok=True)
        fil.write_text(text, "utf-8")

    def krav(self, kid, tickets, status="aktivt"):
        self.skriv(f"docs/krav/{kid}.md",
                   f"---\nid: {kid}\ntitel: T\nstatus: {status}\ntickets: {tickets}\n---\n")

    def beslut(self, *rader):
        self.skriv("docs/BESLUT.md", "\n".join(
            ["| Nr | Datum | Beslut | Varför | Ticket |", "|---|---|---|---|---|",
             *rader]) + "\n")

    def matris(self):
        self.skriv("docs/sparbarhet.md", s.bygg_matris(
            s.las_krav(self.rot)[0], s.las_taggar(self.rot, s.KODMAPPAR),
            s.las_taggar(self.rot, s.TESTMAPPAR)))


class Kontrollera(Bas):
    def fel(self):
        self.matris()
        return s.kontrollera(self.rot)

    def test_hel_kedja_ar_ok(self):
        self.assertEqual(self.fel(), [])

    def test_krav_utan_test(self):
        (self.rot / "tests/test_a.py").unlink()
        self.assertEqual(self.fel(), ["KRAV-001: saknar test"])

    def test_krav_utan_kod(self):
        (self.rot / "src/a.py").unlink()
        self.assertEqual(self.fel(), ["KRAV-001: saknar kod"])

    def test_kod_utan_krav(self):
        self.skriv("src/b.py", "x = 1\n")
        self.assertEqual(self.fel(), ["src/b.py: saknar @krav-tagg"])

    def test_okant_krav(self):
        self.skriv("src/b.py", f"# {T} KRAV-999\n")
        self.assertEqual(self.fel(), ["src/b.py: KRAV-999 finns inte i docs/krav"])

    def test_flera_krav_i_en_fil(self):
        self.krav("KRAV-002", "#2")
        self.skriv("src/a.py", f"# {T} KRAV-001, KRAV-002\n")
        self.assertEqual(self.fel(), ["KRAV-002: saknar test"])

    def test_borttaget_krav_behover_ingen_kod(self):
        self.krav("KRAV-002", "#2", "borttaget")
        self.assertEqual(self.fel(), [])

    def test_krav_utan_ticket(self):
        self.krav("KRAV-001", "")
        self.assertIn("tickets måste anges", self.fel()[0])

    def test_inaktuell_matris(self):
        self.skriv("src/b.py", f"# {T} KRAV-001\n")
        self.assertIn("inaktuell", s.kontrollera(self.rot)[0])


class Styrning(Bas):
    def fel(self):
        return s.kontrollera(self.rot)

    def test_instruktion_saknas(self):
        (self.rot / "docs/INSTRUKTION.md").unlink()
        self.assertEqual(self.fel(), ["docs/INSTRUKTION.md saknas"])

    def test_beslutslogg_saknas(self):
        (self.rot / "docs/BESLUT.md").unlink()
        self.assertEqual(self.fel(), ["docs/BESLUT.md saknas"])

    def test_instruktionen_lases_inte_in(self):
        self.skriv("CLAUDE.md", "@docs/BESLUT.md\n")
        self.assertEqual(self.fel(), ["CLAUDE.md läser inte in docs/INSTRUKTION.md"])

    def test_beslut_utan_motivering(self):
        self.beslut("| B-001 | 2026-01-01 | Beslut |  | #1 |")
        self.assertEqual(self.fel(), ["docs/BESLUT.md: beslut 1 är inte helt ifyllt"])

    def test_beslut_med_fel_nummer(self):
        self.beslut("| B-001 | 2026-01-01 | A | B | #1 |",
                    "| B-003 | 2026-01-01 | A | B | #1 |")
        self.assertEqual(self.fel(), ["docs/BESLUT.md: B-003 borde vara B-002"])


class Historik(Bas):
    def setUp(self):
        super().setUp()
        self.git("init", "-q")
        self.commit("Första\n\nTicket: #1\nKrav: KRAV-001")

    def git(self, *arg):
        subprocess.run(["git", "-c", "user.name=t", "-c", "user.email=t@example.com",
                        "-c", "commit.gpgsign=false", *arg],
                       cwd=self.rot, check=True, capture_output=True)

    def commit(self, text):
        self.git("commit", "-q", "--allow-empty", "-m", text)

    def fel(self, **kw):
        return " ".join(s.historik(self.rot, **kw))

    def test_ticket_med_matchande_commit(self):
        self.assertEqual(self.fel(), "")

    def test_commit_utan_ticket(self):
        self.commit("Slarv")
        self.assertIn("exakt en rad 'Ticket:", self.fel())

    def test_tva_commits_for_samma_ticket(self):
        self.commit("Igen\n\nTicket: #1\nKrav: KRAV-001")
        self.assertIn("ticket #1 används redan", self.fel())

    def test_odokumenterad_ticket(self):
        self.commit("Ny\n\nTicket: #2\nKrav: KRAV-001")
        self.assertIn("ticket #2 står inte i docs/krav/KRAV-001.md", self.fel())

    def test_dokumenterad_ticket_utan_commit(self):
        self.krav("KRAV-001", "#1, #2")
        self.assertIn("ticket #2 saknar commit", self.fel())

    def test_forsta_commiten_fran_github_ar_undantagen(self):
        self.git("checkout", "-q", "--orphan", "ny")
        self.commit("Initial commit")
        self.commit("Första\n\nTicket: #1\nKrav: KRAV-001")
        self.assertEqual(self.fel(), "")

    def test_ofullstandig_klon_stoppas(self):
        with tempfile.TemporaryDirectory() as mapp:
            self.commit("Andra\n\nTicket: #2\nKrav: KRAV-001")
            self.git("clone", "-q", "--depth", "1", self.rot.as_uri(), mapp)
            self.assertIn("--unshallow", s.historik(Path(mapp))[0])

    def test_ticket_som_inte_finns_pa_github(self):
        with mock.patch.object(s, "ticket_finns", return_value=False):
            self.assertIn("finns inte på GitHub", self.fel(github=True))


if __name__ == "__main__":
    unittest.main()
