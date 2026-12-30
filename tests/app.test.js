// Provar Garantikoll som en användare, i en riktig webbläsare.
// @krav KRAV-004
import { after, afterEach, before, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import webblasaren from "./webblasare.cjs";

const TYPER = { html: "text/html", js: "text/javascript", css: "text/css" };
let server, webblasare, sida, fel, adress;

before(async () => {
  server = createServer(async (fraga, svar) => {
    const namn = fraga.url === "/" ? "index.html" : fraga.url.slice(1);
    try {
      const innehall = await readFile(new URL(`../src/${namn}`, import.meta.url));
      svar.setHeader("content-type", `${TYPER[namn.split(".").pop()]}; charset=utf-8`).end(innehall);
    } catch {
      svar.writeHead(404).end();
    }
  });
  await new Promise((klar) => server.listen(0, "127.0.0.1", klar));
  adress = `http://127.0.0.1:${server.address().port}/`;
  webblasare = await webblasaren.starta();
});
after(async () => { await webblasare.close(); server.close(); });
beforeEach(async () => {
  const profil = await webblasare.newContext({ timezoneId: "Europe/Stockholm", locale: "sv-SE" });
  sida = await profil.newPage();
  fel = [];
  sida.on("pageerror", (e) => fel.push(e.message));
  sida.on("console", (m) => m.type() === "error" && fel.push(m.text()));
  await sida.clock.setFixedTime(new Date("2026-12-30T23:30:00+01:00"));
  await sida.goto(adress);
});
afterEach(async () => { await sida.context().close(); assert.deepEqual(fel, []); });

async function laggTill(vara, datum, oppet = "", garanti = "") {
  await sida.getByLabel("Vad har du köpt?").fill(vara);
  await sida.getByLabel("Köpdatum").fill(datum);
  await sida.getByLabel("Öppet köp, dagar").fill(oppet);
  await sida.getByLabel("Garanti, månader").fill(garanti);
  await sida.getByRole("button", { name: "Spara köpet" }).click();
}
const varor = () => sida.locator("#lista h3").allInnerTexts();

test("ett köp sparas, visar tiderna och finns kvar efter omladdning", async () => {
  await laggTill("Hörlurar", "2026-12-20", "30", "12");
  await sida.reload();
  const kort = await sida.locator(".kvitto").innerText();
  assert.match(kort, /Öppet köp: 20 dagar kvar/);
  assert.match(kort, /19 januari 2027/);
  assert.match(kort, /20 december 2027/);
  assert.match(kort, /20 december 2029/);
});

test("det som går ut först står överst och utgångna köp sist", async () => {
  await laggTill("Gammal tv", "2020-01-01");
  await laggTill("Soffa", "2026-12-01", "365");
  await laggTill("Jacka", "2026-12-24", "14");
  assert.deepEqual(await varor(), ["Jacka", "Soffa", "Gammal tv"]);
  assert.equal(await sida.locator(".bradskar h3").innerText(), "Jacka");
  assert.match(await sida.locator(".utgatt").innerText(), /Alla tider har gått ut/);
});

test("sista dagen räknas efter svensk tid sent på kvällen", async () => {
  await laggTill("Lampa", "2026-12-16", "14");
  assert.match(await sida.locator(".nasta").innerText(), /sista dagen är idag/);
});

test("ett borttaget köp går att ångra", async () => {
  await laggTill("Cykel", "2026-12-01");
  await sida.getByRole("button", { name: "Ta bort Cykel" }).click();
  assert.deepEqual(await varor(), []);
  await sida.getByRole("button", { name: "Ångra" }).click();
  assert.deepEqual(await varor(), ["Cykel"]);
});

test("fel förklaras vid fältet och inget sparas", async () => {
  await laggTill("", "2027-01-01", "många");
  assert.equal(await sida.locator("#vara-fel").innerText(), "Skriv vad du har köpt.");
  assert.match(await sida.locator("#datum-fel").innerText(), /framtiden/);
  assert.match(await sida.locator("#oppet-fel").innerText(), /helt antal dagar/);
  assert.equal(await sida.evaluate(() => document.activeElement.id), "vara");
  assert.deepEqual(await varor(), []);
});

test("går att använda med bara tangentbord", async () => {
  await sida.getByLabel("Vad har du köpt?").focus();
  await sida.keyboard.type("Bok");
  await sida.keyboard.press("Enter");
  assert.deepEqual(await varor(), ["Bok"]);
  assert.equal(await sida.evaluate(() => document.activeElement.id), "vara");
});

test("text från användaren körs aldrig som kod", async () => {
  await laggTill("<img src=x onerror=alert(1)>", "2026-12-01");
  assert.deepEqual(await varor(), ["<img src=x onerror=alert(1)>"]);
  assert.equal(await sida.locator("img").count(), 0);
});

test("trasiga sparade data skrivs inte över", async () => {
  await sida.evaluate(() => localStorage.setItem("garantikoll.kop", "{trasigt"));
  await sida.reload();
  assert.match(await sida.locator("#besked").innerText(), /går inte att läsa/);
  assert.equal(await sida.getByRole("button", { name: "Spara köpet" }).isDisabled(), true);
  assert.equal(await sida.evaluate(() => localStorage.getItem("garantikoll.kop")), "{trasigt");
});

test("ett köp från en annan flik försvinner inte", async () => {
  const andra = await sida.context().newPage();
  await andra.goto(adress);
  await laggTill("Första", "2026-12-01");
  await andra.getByLabel("Vad har du köpt?").fill("Andra");
  await andra.getByRole("button", { name: "Spara köpet" }).click();
  await sida.waitForFunction(() => document.querySelectorAll("#lista h3").length === 2);
  assert.deepEqual((await varor()).sort(), ["Andra", "Första"]);
});

test("ryms på mobil utan att rulla i sidled, även med långa ord", async () => {
  await sida.setViewportSize({ width: 320, height: 640 });
  await laggTill("x".repeat(100), "2026-12-01", "30", "24");
  assert.ok((await sida.evaluate(() => document.documentElement.scrollWidth)) <= 320);
});
