// @krav KRAV-005, KRAV-006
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
    svar.logg = svar.fakta = svar.andringar;
    d = d && { fakta: [], ...d };
    const ref = (p, n) => ({ orderBy: () => ref(p, n), limit: (m) => ref(p, m),
      onSnapshot: (f) => { lyssnare[p] = f; f(svar[p](n ? d[p].slice(0, n) : d[p])); } });
    window.andra = (p, v) => lyssnare[p](svar[p](v));
    window.claude = { use: async (n) => (n === "db" ? { doc: ref, collection: ref } : null) };
  }, data);
  await sida.goto(SIDA);
}
const allt = { "fabrik/nu": NU, andringar: ANDRINGAR, logg: LOGG };
// Läser innehållet, inte hur det ritas. Stilen gör en del rubriker till versaler.
const text = (v) => sida.locator(v).textContent();

const roller = () => sida.locator(".roll").evaluateAll((l) =>
  Object.fromEntries(l.map((r) => [r.dataset.roll, r.className.replace("roll ", "")])));

test("rollernas läge följer ändringens verkliga station", async () => {
  await oppna(allt);
  assert.deepEqual(await roller(), { plan: "klar", kod: "arbetar", test: "vantar", dok: "vantar", gransk: "vantar" });
  assert.match(await text("#ticket"), /Ticket #6/);
  assert.equal(await text("#faser .nu"), "Koda");
  assert.equal(await sida.locator(".bana").count(), 3);
  assert.deepEqual(sidfel, []);
});

test("grinden öppnas bara när kontrollen är grön", async () => {
  const med = (a) => ({ "fabrik/nu": { ...NU, ticket: 1, steg: "kontroll" }, andringar: [{ ...ANDRINGAR[0], ...a }], logg: LOGG });
  await oppna(med({}));
  const dom = () => text(".dom");
  const andra = (a) => sida.evaluate((v) => window.andra("andringar", v), med(a).andringar);
  assert.equal(await dom(), "Stängd");
  await andra({ kontroll: "röd" });
  assert.equal(await dom(), "Stoppad");
  await andra({ kontroll: "grön", tester: { ok: 16, totalt: 17 } });
  assert.equal(await dom(), "Stängd");
  await andra({ kontroll: "grön" });
  assert.equal(await dom(), "Släpps igenom");
  assert.equal(await sida.locator(".grind li.ok").count(), 5);
});

test("en ticket i kön har inte startat någon roll", async () => {
  await oppna(allt);
  await sida.click(".bana[data-ticket='4']");
  assert.deepEqual([...new Set(Object.values(await roller()))], ["vantar"]);
  assert.match(await text("#pr"), /Inte öppnad än/);
});

test("mätarna visar bara det som mäts", async () => {
  await oppna(allt);
  assert.deepEqual(await sida.locator("#matare span").allTextContents(), ["Loggar", "Spår", "Tester", "I main", "Tid"]);
});

test("visar vad som görs, varför och vilken regel som gäller", async () => {
  await oppna(allt);
  assert.equal(await text("#rubrik"), "Bygger panelen");
  assert.equal(await text("#varfor"), "Ägaren bad om den");
  assert.match(await text(".galler"), /ägaren bett om/);
  assert.match(await text("#matare"), /21\/22/);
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
  assert.equal(await sida.getByText("Klar i main").count(), 3);
  assert.deepEqual([...new Set(Object.values(await roller()))], ["klar"]);
  assert.match(await text("#pr"), /Inne i main/);
});

test("flödet flyttar till nästa roll och pipelinen fylls", async () => {
  await oppna(allt);
  const full = () => sida.locator(".bana[data-ticket='6'] i.full").count();
  const paket = () => sida.locator("#ledning .arb animateMotion").count();
  assert.equal(await full(), 2);
  assert.equal(await paket(), 3);
  const vag = () => sida.locator("#ledning .arb .ka").getAttribute("d");
  const fore = await vag();
  await sida.evaluate((a) => window.andra("andringar", a), ANDRINGAR.map((a) => (a.ticket === 6 ? { ...a, steg: "commit" } : a)));
  assert.equal(await full(), 4);
  assert.deepEqual(await roller(), { plan: "klar", kod: "klar", test: "klar", dok: "arbetar", gransk: "vantar" });
  assert.notEqual(await vag(), fore);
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
  assert.equal(await sida.locator(".bana").count(), 1);
  await sida.clock.runFor(2300);
  assert.equal(await text("#rubrik"), "Skrev sidan");
  await sida.clock.runFor(2300);
  assert.equal(await text("#rubrik"), "Bygger panelen");
  assert.equal(await sida.locator(".bana").count(), 3);
  assert.deepEqual(sidfel, []);
});

test("inget rör sig för den som har stängt av rörelser", async () => {
  await sida.emulateMedia({ reducedMotion: "reduce" });
  await oppna(allt);
  assert.equal(await sida.evaluate(() => document.getAnimations().length), 0);
  assert.equal(await sida.locator("animateMotion").count(), 0);
});

test("klick på en pipeline visar bara den ändringen", async () => {
  await oppna(allt);
  await sida.click(".bana[data-ticket='1']");
  assert.match(await text("#pr"), /Pull request #2/);
  assert.equal(await sida.locator("#spar tr").count(), 1);
  assert.equal(await sida.locator("#logg li").count(), 1);
  await sida.click("#alla");
  assert.equal(await sida.locator("#spar tr").count(), 3);
});

test("förklarar när data saknas", async () => {
  await oppna(null);
  assert.equal(await text("#rubrik"), "Panelen når inte fabriken");
});

test("bilden behåller sin liggande form på mobil och kan zoomas in", async () => {
  await oppna(allt, 390);
  const ruta = (id) => sida.locator(id).boundingBox();
  const [t, m, g, p] = [await ruta("#ticket"), await ruta("#maskin"), await ruta("#grind"), await ruta("#pr")];
  assert.ok(t.x < m.x && m.x < g.x && g.x < p.x && p.x + p.width <= 392, "ligger bredvid varandra inom skärmen");
  await sida.click("#zoom");
  assert.ok((await ruta("#maskin")).width > m.width * 2);
  assert.equal(await text("#zoom"), "Visa hela bilden");
  assert.ok((await sida.evaluate(() => document.documentElement.scrollWidth)) <= 390);
});

test("ledningarna sitter rätt även när bilden är förminskad", async () => {
  for (const bredd of [390, 1400]) {
    await oppna(allt, bredd);
    const fel = await sida.evaluate(() => {
      const vag = document.querySelector("#ledning .arb .ka"), slut = vag.getPointAtLength(vag.getTotalLength());
      const p = slut.matrixTransform(vag.getScreenCTM()), r = document.querySelector(".arbetar .ikon").getBoundingClientRect();
      return Math.hypot(p.x - r.left, p.y - (r.top + r.height / 2));
    });
    assert.ok(fel < 4, `${bredd}: ${fel}`);
  }
});

test("kodrutorna syns och grinden fyller sin ram i alla bredder", async () => {
  for (const bredd of [390, 720, 1360, 1900]) {
    await oppna(allt, bredd);
    const m = await sida.evaluate(() => {
      const g = document.querySelector("#grind"), d = document.querySelector(".dom");
      return { kod: Math.min(...[...document.querySelectorAll(".kod")].map((k) => k.offsetWidth)),
        luft: g.offsetHeight - d.offsetTop - d.offsetHeight };
    });
    assert.ok(m.kod > 220, `${bredd}: kodrutan är ${m.kod}`);
    assert.ok(m.luft < 30, `${bredd}: ${m.luft} tomt under domen`);
  }
});

test("tangentbordet kan öppna ticketen även i den lilla bilden", async () => {
  await oppna(allt, 390);
  await sida.evaluate(() => addEventListener("click", (e) => { window.stoppad = e.defaultPrevented; e.preventDefault(); }));
  await sida.locator("#ticket a").focus();
  await sida.keyboard.press("Enter");
  assert.equal(await sida.evaluate(() => window.stoppad), false);
  assert.equal(await text("#zoom"), "Zooma in");
});

test("bilden ligger rätt efter att man har zoomat in, rullat och zoomat ut", async () => {
  const lage = () => sida.evaluate(() => Math.round(document.querySelector("#scen").getBoundingClientRect().left));
  const rulla = () => sida.evaluate(() => { const d = document.querySelector("#duk"); d.scrollLeft = 9999; return d.scrollLeft + d.clientWidth; });
  await oppna(allt, 390);
  await sida.click("#zoom");
  assert.ok((await rulla()) <= 1351, "går att rulla förbi bildens högerkant");
  await sida.click("#zoom");
  assert.equal(await lage(), 0);
  await sida.click("#zoom");
  await rulla();
  await sida.setViewportSize({ width: 1360, height: 900 });
  await sida.waitForFunction(() => document.querySelector("#zoom").hidden);
  assert.equal(await lage(), 0);
});

test("de nyaste klara ändringarna syns och det framgår hur många som är dolda", async () => {
  const klara = Array.from({ length: 15 }, (_, i) => ({ ...ANDRINGAR[0], ticket: i + 1, steg: "main" }));
  const rader = () => sida.locator(".bana").evaluateAll((l) => l.map((e) => +e.dataset.ticket));
  await oppna({ ...allt, andringar: klara });
  assert.deepEqual(await rader(), [15, 14, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4]);
  assert.equal(await text("#flerbanor"), "Visa 3 till");
  await sida.click("#flerbanor");
  assert.equal((await rader()).length, 15);
  await oppna(allt);
  assert.equal(await sida.locator("#flerbanor").isHidden(), true);
});

test("reprisen visar bara det som hade hänt då", async () => {
  const klar = { ...ANDRINGAR[0], steg: "main", kontroll: "grön" };
  const logg = ["ticket", "kod", "test", "commit", "kontroll", "main"]
    .map((steg, i) => ({ tid: `2026-12-30T17:0${i}:00Z`, ticket: 1, steg, vad: steg })).reverse();
  await oppna({ "fabrik/nu": { ...NU, ticket: 1, steg: "main" }, andringar: [klar], logg });
  await sida.clock.install();
  await sida.click("#spela");
  const ser = async () => (await text("#pr")) + (await text("#spar")) + (await text("#matare"));
  const vidare = () => sida.clock.runFor(2200);
  assert.doesNotMatch(await ser(), /#2|17 av 17|17\/17|1c01949|a\.py|21\/22/);
  assert.equal(await sida.locator(".grind li.ok").count(), 0);
  assert.equal(await sida.locator("#logg li").count(), 1);
  await vidare();
  assert.match(await ser(), /a\.py/);
  assert.doesNotMatch(await ser(), /b\.py|17 av 17/);
  await vidare();
  assert.match(await ser(), /b\.py/);
  assert.doesNotMatch(await ser(), /17 av 17|1c01949/);
  await vidare();
  assert.match(await ser(), /17 av 17.*1c01949/);
  assert.doesNotMatch(await ser(), /#2/);
  await vidare();
  assert.match(await ser(), /Pull request #2.*Kontroll köar/);
  await vidare();
  assert.equal(await text(".dom"), "Släpps igenom");
  await vidare();
  assert.match(await text("#matare"), /21\/22/);
  assert.equal(await sida.locator("#logg li").count(), 6);
});

test("bilden följer reprisen även när en ändring är vald", async () => {
  await oppna(allt);
  await sida.clock.install();
  await sida.click(".bana[data-ticket='1']");
  await sida.click("#spela");
  await sida.clock.runFor(2300);
  assert.equal(await text("#rubrik"), "Skrev sidan");
  assert.match(await text("#ticket"), /Ticket #6/);
  assert.equal(await sida.locator("#alla").isHidden(), true);
  await sida.clock.runFor(2300);
  assert.match(await text("#ticket"), /Ticket #1/);
  await sida.click("#spela");
  await sida.click(".bana[data-ticket='1']");
  assert.equal(await text("#spela"), "Spela upp flödet");
  assert.match(await text("#ticket"), /Ticket #1/);
});

test("en röd kontroll syns med text och färg i pipelinen", async () => {
  for (const arbetar of [true, false]) {
    await oppna({ "fabrik/nu": { ...NU, arbetar, ticket: 1, steg: "kontroll" }, andringar: [{ ...ANDRINGAR[0], kontroll: "röd" }], logg: LOGG });
    assert.equal(await text(".bana > span:last-child"), "Kontroll röd");
    const station = sida.locator(".bana .ror > span").nth(6);
    assert.equal(await station.textContent(), "✕");
    assert.equal(await station.evaluate((e) => getComputedStyle(e).borderColor), "rgb(255, 138, 122)");
  }
});

test("tangentbordets fokus ligger kvar när panelen ritas om", async () => {
  await oppna(allt);
  const fokus = () => sida.evaluate(() => { const e = document.activeElement, r = e.closest("[data-ticket]"); return `${r?.dataset.ticket} ${e.tagName}`; });
  const ny = (steg) => sida.evaluate((a) => window.andra("andringar", a), ANDRINGAR.map((a) => (a.ticket === 6 ? { ...a, steg } : a)));
  await sida.locator(".bana[data-ticket='6']").focus();
  await sida.keyboard.press("Enter");
  assert.equal(await fokus(), "6 BUTTON");
  await sida.keyboard.press("Enter");
  await ny("test");
  assert.equal(await fokus(), "6 BUTTON");
  await sida.locator("#spar a", { hasText: "#1" }).focus();
  await ny("commit");
  assert.equal(await fokus(), "1 A");
  await sida.locator("#ticket a").focus();
  await ny("pr");
  assert.equal(await sida.evaluate(() => document.activeElement.textContent), "Öppna ticketen");
});

test("röda tester syns med text och färg i pipelinen och rollen", async () => {
  for (const arbetar of [true, false]) {
    await oppna({ "fabrik/nu": { ...NU, arbetar, ticket: 1, steg: "test" }, logg: LOGG,
      andringar: [{ ...ANDRINGAR[0], steg: "test", kontroll: null, pr: null, tester: { ok: 14, totalt: 18 } }] });
    assert.equal(await text(".bana > span:last-child"), "Tester röda");
    assert.equal(await text(".bana .ror > span.rod"), "✕");
    assert.equal((await roller()).test, "rod");
    assert.equal(await sida.locator("[data-roll=test] .prickar").getAttribute("aria-label"), "Rött");
    assert.equal(await sida.locator("[data-roll=test] .ikon").evaluate((e) => getComputedStyle(e).borderColor), "rgb(255, 138, 122)");
  }
  await oppna({ ...allt, andringar: [{ ...ANDRINGAR[0], kontroll: "röd" }] });
  assert.equal((await roller()).gransk, "rod");
  assert.equal((await roller()).test, "klar");
});

test("pipelinen och trädet följer ordningen som ändringarna slogs ihop", async () => {
  const klar = (ticket, klar) => ({ ...ANDRINGAR[0], ticket, steg: "main", klar });
  await oppna({ ...allt, andringar: [klar(9, "2027-01-02T10:00:00Z"), klar(10, "2026-12-31T09:00:00Z"), klar(21, "2027-01-01T08:00:00Z"),
    klar(22, "2027-01-01T09:00:00Z"), klar(23, "2027-01-02T09:00:00Z"), klar(3, undefined)] });
  assert.deepEqual(await sida.locator(".bana").evaluateAll((l) => l.map((e) => +e.dataset.ticket)), [9, 23, 22, 21, 10, 3]);
  assert.deepEqual(await sida.locator("#trad text").allTextContents(), ["main", "#21", "#22", "#23", "#9"]);
});

test("tiden och reprisen stämmer när loggen är lång", async () => {
  const STEG = ["ticket", "kod", "test", "commit", "kontroll", "main"];
  const logg = (antal) => Array.from({ length: antal * 6 }, (_, i) => ({ ticket: Math.floor(i / 6) + 1, steg: STEG[i % 6],
    tid: new Date(Date.UTC(2026, 11, 1) + Math.floor(i / 6) * 36e5 + (i % 6) * 42e4).toISOString(), vad: `${Math.floor(i / 6) + 1} ${STEG[i % 6]}` })).reverse();
  const klara = (antal) => Array.from({ length: antal }, (_, i) => ({ ...ANDRINGAR[0], ticket: i + 1, steg: "main" }));
  const tid = () => sida.locator("#matare > div").last().textContent();
  await oppna({ "fabrik/nu": { ...NU, arbetar: false, ticket: 1, steg: "main" }, andringar: klara(12), logg: logg(12) });
  assert.equal(await tid(), "Tid35 min");
  assert.equal(await sida.locator("#logg li").count(), 60);
  assert.equal(await text("#flerlogg"), "Visa 12 äldre");
  await sida.click("#flerlogg");
  assert.equal(await sida.locator("#logg li").count(), 72);
  assert.equal(await sida.locator("#avkortad").isHidden(), true);
  await sida.clock.install();
  await sida.click("#spela");
  assert.equal(await text("#rubrik"), "1 ticket");
  await sida.clock.runFor(95e3);
  assert.equal(await text("#spela"), "Spela upp flödet");
  await oppna({ "fabrik/nu": { ...NU, arbetar: false, ticket: 1, steg: "main" }, andringar: klara(84), logg: logg(84).concat() });
  assert.equal(await tid(), "Tid–");
  assert.equal(await sida.locator("#avkortad").isHidden(), false);
});

test("långa ord i korten bryts inte mitt i", async () => {
  for (const titel of ["Tangentbordets fokus försvinner", "Spårbarhetskontrollen stoppar ändringar", "x".repeat(120)]) {
    await oppna({ "fabrik/nu": { ...NU, ticket: 1 }, andringar: [{ ...ANDRINGAR[0], titel }], logg: LOGG });
    const m = await sida.evaluate(() => [...document.querySelectorAll(".kort h3")].map((h) => {
      const r = document.createRange();
      r.setStart(h.firstChild, 0);
      r.setEnd(h.firstChild, h.textContent.split(" ")[0].length);
      return { rader: new Set([...r.getClientRects()].map((x) => Math.round(x.top))).size, utanfor: h.scrollWidth > h.clientWidth + 1 || h.clientWidth > 190, storlek: parseFloat(h.style.fontSize) };
    }));
    assert.equal(m.length, 2);
    for (const k of m) {
      assert.equal(k.utanfor, false, titel);
      if (titel[0] !== "x") assert.equal(k.rader, 1, titel);
      assert.ok(k.storlek >= 13, titel);
    }
  }
});

const KALLA = { tid: "2026-12-30T19:00:00Z", commit: "aaa1111", andrad: false };
const BEVIS = { typ: "bevis", ...KALLA, andringar: {
  1: { titel: "Grunden", skapad: "2026-12-30T16:00:00Z", kriterier: [{ text: "Stoppar fel", klar: true }, { text: "<b>Snabb</b>", klar: false }],
    commit: "1c01949", tid: "2026-12-30T18:00:00Z", pr: 2, kontroll: { id: 77, resultat: "success" },
    filer: [{ fil: "scripts/a.py", plus: 30, minus: 10 }, { fil: "bild.png", plus: null, minus: null }] },
  4: { titel: "Räkna", skapad: "2026-12-30T16:00:00Z", kriterier: [] } } };
const FAKTA = [BEVIS,
  { typ: "tester", ...KALLA, sviter: [{ fil: "tests/b.py", tester: [{ namn: "går bra", ok: true }, { namn: "går sönder", ok: false }] },
    { fil: "tests/c.js", tester: [{ namn: "fin", ok: true }] }] },
  { typ: "lage", ...KALLA, misstag: [{ ticket: 9, titel: "Öppet fel", hittad: "2026-12-30T17:00:00Z" },
    ...[8, 7, 6, 5, 4, 3].map((ticket) => ({ ticket, titel: "Rättat fel", hittad: "2026-12-30T17:00:00Z", rattad: "2026-12-30T18:00:00Z", commit: "bbb2222", atgard: "Laga det" })),
    { ticket: 2, titel: "Fel app", hittad: "2026-12-30T17:00:00Z", bortvald: "2026-12-30T18:00:00Z" }] },
  { typ: "beslut", ...KALLA, beslut: [{ nr: "B-001", datum: "2026-12-30", beslut: "Gör så", varfor: "För att", ticket: 3 }] }];
const IMAIN = [{ ...ANDRINGAR[0], steg: "main", kontroll: "grön" }, ANDRINGAR[1]];

test("bevisen visar punkter, ändrade rader och kontroll för ändringen i fokus", async () => {
  await oppna({ "fabrik/nu": { ...NU, ticket: 1, steg: "main" }, andringar: IMAIN, logg: LOGG, fakta: FAKTA });
  assert.equal(await text("#bevisrubrik"), "Bevis för #1");
  assert.match(await text("#bevisom"), /Det tog 120 min|Det tog 2 h/);
  assert.equal(await text("#kritrubrik"), "Skulle uppfylla: 1 av 2 avbockade");
  assert.deepEqual(await sida.locator("#krit li").evaluateAll((l) => l.map((e) => e.className + e.textContent)), ["okStoppar fel", "<b>Snabb</b>"]);
  assert.equal(await text("#diffrubrik"), "Ändrade rader: +30 −10");
  assert.match(await text("#diff"), /\+30 −10.*binär fil/);
  assert.equal(await sida.locator("#kollat li.ok").count(), 4);
  assert.match(await text("#kollat"), /Panelen och git säger samma sak/);
  assert.equal(await sida.locator("#kollat a").last().getAttribute("href"), "https://github.com/wingemo/mjukvaru-fabrik/actions/runs/77");
  assert.match(await text("#bevis .kalla"), /Hämtat av skript.*commit aaa1111\./);
  await sida.click(".bana[data-ticket='4']");
  assert.match(await text("#bevis"), /Bevis för #4.*Inte inne i main än.*inga punkter att bocka av.*Ingen commit i main än/s);
  assert.deepEqual(sidfel, []);
});

test("panelen säger ifrån när den inte stämmer med git", async () => {
  await oppna({ "fabrik/nu": { ...NU, ticket: 1, steg: "main" }, andringar: [{ ...IMAIN[0], commit: "fffffff" }], logg: LOGG, fakta: FAKTA });
  assert.match(await text("#kollat li.nej"), /Panelen säger fffffff.*men git säger 1c01949/);
  await sida.evaluate((f) => window.andra("fakta", f), [{ ...BEVIS, andringar: { 1: { ...BEVIS.andringar[1], kontroll: { id: 78, resultat: "failure" } } } }]);
  assert.deepEqual((await sida.locator("#kollat li.nej").allTextContents()).map((r) => r.split(" ").slice(0, 2).join(" ")), ["Kontrollen gav", "Panelen säger"]);
});

test("alla tester visas med namn och röda först", async () => {
  await oppna({ ...allt, fakta: FAKTA });
  assert.match(await text("#testlage"), /^2 av 3 gröna/);
  assert.deepEqual(await sida.locator(".svit").evaluateAll((l) => l.map((d) => d.open)), [true, false]);
  assert.deepEqual(await sida.locator(".svit").first().locator("li").allTextContents(), ["går sönder", "går bra"]);
  assert.equal(await sida.locator(".svit .rutor .nej").count(), 1);
});

test("misstag och beslut visas öppet", async () => {
  await oppna({ ...allt, fakta: FAKTA });
  assert.equal(await text("#misstagslage"), "8 hittade, 1 inte åtgärdade än.");
  const rader = () => sida.locator("#misstagen li").allTextContents();
  assert.match((await rader())[0], /#9 Öppet fel.*Inte åtgärdat än/);
  assert.match((await rader())[1], /Rättat .*: Laga det \(bbb2222\)/);
  assert.equal((await rader()).length, 6);
  await sida.click("#flermisstag");
  assert.match((await rader()).at(-1), /Fel app.*Bortvalt/);
  assert.match(await text("#besluten"), /B-001 Gör så.*För att.*#3/);
});

test("det som blockerar visas med hur länge", async () => {
  const logg = [{ tid: new Date(Date.now() - 75 * 6e4).toISOString(), ticket: 1, steg: "kontroll", vad: "Väntar" }];
  await oppna({ ...allt, logg });
  assert.equal(await text("#hinder"), "#1 väntar på kontrollen hos GitHub sedan 75 min.");
  await sida.evaluate((a) => window.andra("andringar", a), [{ ...ANDRINGAR[0], kontroll: "röd" }]);
  assert.equal(await text("#hinder li.nej"), "Kontrollen är röd för #1 sedan 75 min.");
  await sida.evaluate((a) => window.andra("andringar", a), IMAIN);
  assert.equal(await text("#hinder li.ok"), "Inget blockerar just nu.");
});

test("bevis och fakta visas inte i förväg i reprisen", async () => {
  const logg = ["ticket", "main"].map((steg, i) => ({ tid: `2026-12-30T17:0${i}:00Z`, ticket: 1, steg, vad: steg })).reverse();
  await oppna({ "fabrik/nu": { ...NU, ticket: 1, steg: "main" }, andringar: IMAIN, logg, fakta: FAKTA });
  const synliga = () => sida.locator("#bevis,.fakta").evaluateAll((l) => l.filter((e) => !e.hidden).map((e) => e.id));
  await sida.clock.install();
  await sida.click("#spela");
  assert.deepEqual(await synliga(), []);
  assert.equal(await text("#hinder"), "");
  await sida.clock.runFor(2300);
  assert.deepEqual(await synliga(), ["bevis"]);
  await sida.clock.runFor(2300);
  assert.deepEqual(await synliga(), ["bevis", "tester", "misstag", "beslut"]);
});

test("ryms på mobil och i smal ruta utan att rulla i sidled", async () => {
  await oppna({ ...allt, andringar: [...ANDRINGAR, { ...ANDRINGAR[2], ticket: 9, titel: "x".repeat(120), gren: "claude/9-" + "y".repeat(80) }], "fabrik/nu": { ...NU, ticket: 9 }, fakta: [{ ...BEVIS, andringar: { 9: { ...BEVIS.andringar[1], filer: [{ fil: "a/" + "z".repeat(90) + ".js", plus: 1, minus: 2 }] } } }, ...FAKTA.slice(1)] });
  for (const width of [360, 720, 1281]) {
    await sida.setViewportSize({ width, height: 900 });
    assert.ok((await sida.evaluate(() => document.documentElement.scrollWidth)) <= width, `${width}`);
  }
});
