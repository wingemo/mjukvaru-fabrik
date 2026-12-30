// @krav KRAV-005
const { test, before, after, beforeEach, afterEach } = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { starta } = require("./webblasare.cjs");

const SIDA = pathToFileURL(path.join(__dirname, "../panel/index.html")).href;
const NU = { rubrik: "Bygger panelen", arbetar: true, ticket: 6, steg: "kod", regel: "agare",
  vad: "Skriver sidan", varfor: "Ägaren bad om den", harnast: "Testar",
  tester: { ok: 21, totalt: 22 }, uppdaterad: new Date().toISOString() };
const ANDRINGAR = [
  { ticket: 1, titel: "Grunden", krav: ["KRAV-001"], steg: "kontroll", gren: "claude/1-x", commit: "1c01949",
    pushad: true, pr: 2, kontroll: "köar", kod: ["scripts/a.py"], test: ["tests/b.py"], tester: { ok: 17, totalt: 17 } },
  { ticket: 4, titel: "Räkna frister", krav: ["KRAV-003"], steg: "ticket" },
  { ticket: 6, titel: "<img src=x onerror=window.hackad=1>", krav: ["KRAV-005"], steg: "kod", gren: "claude/6-x" },
];
const LOGG = [
  { tid: "2026-12-30T18:00:00Z", ticket: 6, steg: "kod", vad: "Skrev sidan", varfor: "Efterfrågad" },
  { tid: "2026-12-30T17:00:00Z", ticket: 1, steg: "pr", vad: "Öppnade pull request" },
];

let webblasare, sida, sidfel;
before(async () => { webblasare = await starta(); });
after(() => webblasare.close());
beforeEach(async () => {
  sida = await webblasare.newPage();
  sidfel = [];
  sida.on("pageerror", (e) => sidfel.push(e.message));
  await sida.route(/^https?:/, (r) => r.abort());
});
afterEach(() => sida.close());

// Efterliknar claude.use("db") med en databas som testet kan ändra i.
async function oppna(data, bredd = 1280) {
  await sida.setViewportSize({ width: bredd, height: 900 });
  await sida.addInitScript((d) => {
    if (!d) return;
    const lyssnare = {};
    const dok = (x) => ({ exists: x != null, data: () => x, metadata: { fromCache: false } });
    const svar = { "fabrik/nu": dok, andringar: (l) => ({ docs: l.map(dok), metadata: { fromCache: false } }) };
    svar.logg = svar.andringar;
    const ref = (p) => ({ orderBy: () => ref(p), limit: () => ref(p),
      onSnapshot: (f) => { lyssnare[p] = f; f(svar[p](d[p])); } });
    window.andra = (p, v) => lyssnare[p](svar[p](v));
    window.claude = { use: async (n) => (n === "db" ? { doc: ref, collection: ref } : null) };
  }, data);
  await sida.goto(SIDA);
}
const allt = { "fabrik/nu": NU, andringar: ANDRINGAR, logg: LOGG };
const text = (v) => sida.locator(v).innerText();

test("varje ändring står på rätt station", async () => {
  await oppna(allt);
  for (const [steg, nr] of [["kontroll", "#1"], ["ticket", "#4"], ["kod", "#6"]])
    assert.equal(await text(`[data-steg=${steg}] .lada`), nr);
  assert.equal(await sida.locator(".linje li").count(), 8);
  assert.equal(await sida.locator(".aktiv").getAttribute("data-steg"), "kod");
  assert.deepEqual(sidfel, []);
});

test("visar vad som görs, varför och vilken regel som gäller", async () => {
  await oppna(allt);
  assert.equal(await text("#rubrik"), "Bygger panelen");
  assert.equal(await text("#varfor"), "Ägaren bad om den");
  assert.match(await text(".galler"), /ägaren bett om/);
  assert.match(await text("#tal"), /21 av 22/);
});

test("spårbarheten länkar till GitHub", async () => {
  await oppna(allt);
  const lankar = await sida.locator("#spar tr:last-child a").evaluateAll((l) => l.map((a) => a.href));
  const repo = "https://github.com/wingemo/mjukvaru-fabrik";
  assert.deepEqual(lankar, ["/issues/1", "/blob/claude/1-x/docs/krav/KRAV-001.md", "/tree/claude/1-x",
    "/commit/1c01949", "/blob/claude/1-x/scripts/a.py", "/blob/claude/1-x/tests/b.py", "/pull/2"].map((v) => repo + v));
});

test("filer på en gren som inte är pushad länkas inte", async () => {
  await oppna({ ...allt, andringar: [{ ...ANDRINGAR[0], pushad: false, pr: undefined }] });
  const lankar = await sida.locator("#spar a").evaluateAll((l) => l.map((a) => a.textContent));
  assert.deepEqual(lankar, ["#1"]);
});

test("text från data körs aldrig som kod", async () => {
  await oppna(allt);
  assert.equal(await sida.locator("img").count(), 0);
  assert.equal(await sida.evaluate(() => window.hackad), undefined);
});

test("uppdateras utan omladdning", async () => {
  await oppna(allt);
  await sida.evaluate((a) => window.andra("andringar", a), ANDRINGAR.map((a) => ({ ...a, steg: "main" })));
  assert.match(await text("[data-steg=main] .hylla"), /\+2\s*#6/);
  assert.equal(await sida.getByText("Klar i main").count(), 3);
  assert.equal(await sida.locator("[data-steg=kod] .lada").count(), 0);
});

test("lådan glider till nästa station och pipelinen fylls", async () => {
  await oppna(allt);
  await sida.waitForFunction(() => document.getAnimations().every((a) => a.effect.getTiming().iterations === Infinity || a.playState === "finished"));
  const fore = (await sida.locator(".lada[data-ticket='6']").boundingBox()).x;
  const full = () => sida.locator(".bana[data-ticket='6'] i.full").count();
  assert.equal(await full(), 2);
  await sida.evaluate((a) => window.andra("andringar", a), ANDRINGAR.map((a) => (a.ticket === 6 ? { ...a, steg: "commit" } : a)));
  const strax = (await sida.locator(".lada[data-ticket='6']").boundingBox()).x;
  await sida.waitForTimeout(1700);
  const efter = (await sida.locator(".lada[data-ticket='6']").boundingBox()).x;
  assert.ok(strax < efter - 50 && efter > fore + 100, `${fore} ${strax} ${efter}`);
  assert.equal(await full(), 4);
});

test("grenarna ritas som ett träd", async () => {
  await oppna(allt);
  const trad = await sida.locator("#trad").evaluate((s) => s.textContent);
  assert.match(trad, /main.*#1 1c01949.*Pull request 2, köar.*#6/);
  assert.doesNotMatch(trad, /#4/);
});

test("reprisen spelar upp loggen och går tillbaka till nuläget", async () => {
  await oppna(allt);
  await sida.clock.install();
  await sida.click("#spela");
  assert.match(await text("#farsk"), /^Repris/);
  assert.equal(await text("#rubrik"), "Öppnade pull request");
  assert.equal(await sida.locator(".lada").count(), 1);
  await sida.clock.runFor(2300);
  assert.equal(await text("#rubrik"), "Skrev sidan");
  await sida.clock.runFor(2300);
  assert.equal(await text("#rubrik"), "Bygger panelen");
  assert.equal(await sida.locator(".lada").count(), 3);
  assert.deepEqual(sidfel, []);
});

test("inget rör sig för den som har stängt av rörelser", async () => {
  await sida.emulateMedia({ reducedMotion: "reduce" });
  await oppna(allt);
  assert.equal(await sida.evaluate(() => document.getAnimations().length), 0);
});

test("klick på en låda visar bara den ändringen", async () => {
  await oppna(allt);
  await sida.click("[data-steg=kontroll] .lada");
  assert.equal(await sida.locator("#spar tr").count(), 1);
  assert.equal(await sida.locator("#logg li").count(), 1);
  await sida.click("#alla");
  assert.equal(await sida.locator("#spar tr").count(), 3);
});

test("förklarar när data saknas", async () => {
  await oppna(null);
  assert.equal(await text("#rubrik"), "Panelen når inte fabriken");
});

test("ryms på mobil utan att rulla i sidled", async () => {
  await oppna(allt, 360);
  assert.ok(await sida.evaluate(() => document.documentElement.scrollWidth) <= 360);
});
