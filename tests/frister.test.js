// @krav KRAV-003
import { test } from "node:test";
import assert from "node:assert/strict";
import { dagarKvar, frister, giltigtDatum, laggTillDagar, laggTillManader, nastaFrist } from "../src/frister.js";

test("öppet köp räknas i dagar, garanti i månader och reklamation i tre år", () => {
  assert.deepEqual(
    frister({ datum: "2026-12-30", oppetKopDagar: 30, garantiManader: 12 }).map((f) => [f.typ, f.sistaDag]),
    [["oppetkop", "2027-01-29"], ["garanti", "2027-12-30"], ["reklamation", "2029-12-30"]],
  );
});

test("utan öppet köp och garanti finns bara reklamationsrätten", () => {
  assert.deepEqual(frister({ datum: "2026-01-01" }).map((f) => f.typ), ["reklamation"]);
});

test("garanti längre än tre år hamnar efter reklamationsrätten", () => {
  assert.deepEqual(frister({ datum: "2026-01-01", garantiManader: 60 }).map((f) => f.typ), ["reklamation", "garanti"]);
});

test("månader med olika längd och skottår", () => {
  assert.equal(laggTillManader("2026-01-31", 1), "2026-02-28");
  assert.equal(laggTillManader("2028-01-31", 1), "2028-02-29");
  assert.equal(laggTillManader("2028-02-29", 36), "2031-02-28");
  assert.equal(laggTillManader("2026-11-30", 3), "2027-02-28");
  assert.equal(laggTillManader("2026-12-15", 12), "2027-12-15");
});

test("sommartid ändrar inte antalet dagar", () => {
  assert.equal(laggTillDagar("2026-03-28", 2), "2026-03-30");
  assert.equal(dagarKvar("2026-03-30", "2026-03-28"), 2);
  assert.equal(dagarKvar("2026-10-26", "2026-10-24"), 2);
});

test("sista dagen räknas som noll dagar kvar och dagen efter som passerad", () => {
  assert.equal(dagarKvar("2026-05-01", "2026-05-01"), 0);
  assert.equal(dagarKvar("2026-05-01", "2026-05-02"), -1);
});

test("nästa tidsgräns hoppar över det som har passerat", () => {
  const kop = { datum: "2026-01-01", oppetKopDagar: 30, garantiManader: 12 };
  assert.equal(nastaFrist(kop, "2026-01-31").typ, "oppetkop");
  assert.equal(nastaFrist(kop, "2026-02-01").typ, "garanti");
  assert.equal(nastaFrist(kop, "2030-01-01"), null);
});

test("ogiltiga datum upptäcks", () => {
  assert.equal(giltigtDatum("2028-02-29"), true);
  for (const datum of ["2026-02-29", "2026-13-01", "26-01-01", "", undefined, "2026-01-01T00"])
    assert.equal(giltigtDatum(datum), false, String(datum));
});
