"""Tester för insamlingen av bevis.

@krav KRAV-006
"""
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "scripts"))
import insyn

TICKET = {"nr": 2, "titel": "Ny vy", "text": "- [x] Syns\n- [ ] Rör sig\ntext\n", "skapad": "2026-12-30T10:00:00Z",
          "stangd": None, "orsak": None, "etiketter": []}
COMMIT = {"commit": "abc1234", "sha": "abc1234ff", "tid": "2026-12-30T12:00:00Z", "atgard": "Bygg vyn",
          "krav": ["KRAV-001"], "filer": [{"fil": "a.py", "plus": 3, "minus": 1}]}


class Insamling(unittest.TestCase):
    def test_punkterna_i_ticketen_lases_med_rätt_läge(self):
        self.assertEqual(insyn.las_kriterier(TICKET["text"]),
                         [{"text": "Syns", "klar": True}, {"text": "Rör sig", "klar": False}])
        self.assertEqual(insyn.las_kriterier(None), [])

    def test_ändrade_rader_hämtas_från_git(self):
        with tempfile.TemporaryDirectory() as tmp:
            rot = Path(tmp)

            def git(*a):
                subprocess.run(["git", "-c", "user.name=T", "-c", "user.email=t@example.com", *a],
                               cwd=rot, check=True, capture_output=True)

            def commit(text):
                git("add", "-A")
                git("-c", "commit.gpgsign=false", "commit", "-m", text)

            git("init", "-q")
            (rot / "a.txt").write_text("ett\ntvå\n")
            commit("Utan ticket")
            (rot / "a.txt").write_text("ett\ntre\nfyra\n")
            (rot / "b.bin").write_bytes(b"\0\1")
            commit("Byt rader\n\nTicket: #2\nKrav: KRAV-001")
            commits = insyn.las_commits(rot)
        self.assertEqual(list(commits), [2])
        self.assertEqual(commits[2]["atgard"], "Byt rader")
        self.assertEqual(commits[2]["krav"], ["KRAV-001"])
        self.assertEqual(commits[2]["filer"], [{"fil": "a.txt", "plus": 2, "minus": 1},
                                               {"fil": "b.bin", "plus": None, "minus": None}])
        self.assertRegex(commits[2]["tid"], r"^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$")

    def test_bevisen_kopplar_ihop_ticket_commit_pull_request_och_kontroll(self):
        pulls = [{"nr": 5, "sammanslagen": "2026-12-30T12:00:00Z", "merge": "abc1234ff", "sha": "gren1"},
                 {"nr": 4, "sammanslagen": None, "merge": "abc1234ff", "sha": "gren0"}]
        korningar = [{"id": 9, "sha": "gren1", "status": "completed", "resultat": "failure"},
                     {"id": 8, "sha": "gren1", "status": "completed", "resultat": "success"}]
        post = insyn.bygg_bevis([TICKET], {2: COMMIT}, pulls, korningar)["2"]
        self.assertEqual((post["commit"], post["pr"]), ("abc1234", 5))
        self.assertEqual(post["kontroll"], {"id": 9, "resultat": "failure"})
        self.assertNotIn("sha", post)

    def test_en_ticket_utan_commit_får_inga_påhittade_bevis(self):
        post = insyn.bygg_bevis([TICKET], {}, [], [])["2"]
        self.assertEqual(set(post), {"titel", "skapad", "kriterier"})

    def test_misstag_är_buggar_och_bortvalda_tickets(self):
        bugg = {**TICKET, "nr": 3, "etiketter": ["bugg"]}
        rattad = {**bugg, "nr": 4}
        bort = {**TICKET, "nr": 5, "orsak": "not_planned", "stangd": "2026-12-31T10:00:00Z"}
        ut = insyn.bygg_misstag([TICKET, bugg, rattad, bort], {4: COMMIT})
        self.assertEqual([m["ticket"] for m in ut], [5, 4, 3])
        self.assertEqual(ut[0]["bortvald"], "2026-12-31T10:00:00Z")
        self.assertEqual(ut[1]["atgard"], "Bygg vyn")
        self.assertNotIn("rattad", ut[2])

    def test_besluten_läses_ur_beslutsloggen(self):
        text = "| Nr | Datum |\n|---|---|\n| B-001 | 2026-12-30 | Gör så | För att | #3 |\n"
        self.assertEqual(insyn.las_beslut(text), [{"nr": "B-001", "datum": "2026-12-30",
                         "beslut": "Gör så", "varfor": "För att", "ticket": 3}])

    def test_röda_tester_syns_i_resultatet(self):
        python = "test_a_b (test_x.K.test_a_b) ... ok\ntest_c (test_x.K.test_c) ... FAIL\n"
        self.assertEqual(insyn.tolka_python(python), {"tests/test_x.py": [
            {"namn": "a b", "ok": True}, {"namn": "c", "ok": False}]})
        node = ('<testsuites><testcase name="grön"/><testcase name="röd"><failure/></testcase>'
                '<testcase name="hoppad"><skipped/></testcase></testsuites>')
        self.assertEqual([t["ok"] for t in insyn.tolka_node("a", node)["a"]], [True, False, False])

    def test_en_svit_utan_resultat_stoppar_insamlingen(self):
        with tempfile.TemporaryDirectory() as tmp:
            (Path(tmp) / "tests").mkdir()
            (Path(tmp) / "tests/test_tom.py").write_text("")
            with self.assertRaisesRegex(SystemExit, "test_tom.py"):
                insyn.kor_tester(Path(tmp))


if __name__ == "__main__":
    unittest.main()
