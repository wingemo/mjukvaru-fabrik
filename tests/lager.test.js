// @krav KRAV-004
import { test } from "node:test";
import assert from "node:assert/strict";
import { las, spara, tolka } from "../src/lager.js";

const IDAG = "2026-12-30";
const minne = (text = null) => ({ getItem: () => text, setItem: (_, v) => { text = v; } });
const falt = (andrat) => ({ vara: "Kaffebryggare", butik: "", datum: "2026-12-01", oppetKopDagar: "30", garantiManader: "24", ...andrat });

test("ett sparat köp kommer tillbaka likadant", () => {
  const lagring = minne();
  const { kop } = tolka(falt(), IDAG);
  spara(lagring, [{ id: "1", ...kop }]);
  assert.deepEqual(las(lagring), [{ id: "1", vara: "Kaffebryggare", butik: "", datum: "2026-12-01", oppetKopDagar: 30, garantiManader: 24 }]);
});

test("tom lagring ger en tom lista, trasig ger fel", () => {
  assert.deepEqual(las(minne()), []);
  for (const text of ["{", "{}", "[null]", '[{"id":"1","datum":"igår"}]']) assert.throws(() => las(minne(text)), undefined, text);
});

test("tomma antal betyder noll och mellanslag tas bort", () => {
  const { kop } = tolka(falt({ vara: "  Sko ", oppetKopDagar: "", garantiManader: " " }), IDAG);
  assert.deepEqual([kop.vara, kop.oppetKopDagar, kop.garantiManader], ["Sko", 0, 0]);
});

test("varje felaktigt fält får ett eget meddelande", () => {
  const { fel, kop } = tolka({ vara: " ", butik: "x".repeat(101), datum: "", oppetKopDagar: "-1", garantiManader: "2,5" }, IDAG);
  assert.equal(kop, undefined);
  assert.deepEqual(Object.keys(fel).sort(), ["butik", "datum", "garantiManader", "oppetKopDagar", "vara"]);
});

test("datum får vara idag men inte i framtiden, och antal har ett tak", () => {
  assert.equal(tolka(falt({ datum: IDAG }), IDAG).fel, null);
  assert.ok(tolka(falt({ datum: "2026-12-31" }), IDAG).fel.datum);
  assert.ok(tolka(falt({ oppetKopDagar: "3651" }), IDAG).fel.oppetKopDagar);
});
