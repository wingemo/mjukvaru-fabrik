// Kontrollerar och sparar köp i användarens egen webbläsare.
// @krav KRAV-004
import { giltigtDatum } from "./frister.js";

const NYCKEL = "garantikoll.kop";
export const GRANSER = { vara: 100, butik: 100, oppetKopDagar: 3650, garantiManader: 600 };

// Kastar ett fel om innehållet är trasigt, så att det aldrig skrivs över av misstag.
export function las(lagring) {
  const text = lagring.getItem(NYCKEL);
  if (text === null) return [];
  const kop = JSON.parse(text);
  if (!Array.isArray(kop) || !kop.every((k) => k && typeof k.id === "string" && giltigtDatum(k.datum)))
    throw new Error("Sparade köp har fel format");
  return kop;
}

export const spara = (lagring, kop) => lagring.setItem(NYCKEL, JSON.stringify(kop));

function heltal(text, max, enhet) {
  const varde = String(text ?? "").trim();
  if (varde === "") return { tal: 0 };
  if (!/^\d+$/.test(varde) || Number(varde) > max) return { fel: `Skriv ett helt antal ${enhet}, högst ${max}.` };
  return { tal: Number(varde) };
}

// Gör om formulärets texter till ett köp. fel innehåller ett meddelande per felaktigt fält.
export function tolka(falt, idag) {
  const vara = (falt.vara ?? "").trim();
  const butik = (falt.butik ?? "").trim();
  const oppet = heltal(falt.oppetKopDagar, GRANSER.oppetKopDagar, "dagar");
  const garanti = heltal(falt.garantiManader, GRANSER.garantiManader, "månader");
  const fel = {};
  if (!vara) fel.vara = "Skriv vad du har köpt.";
  else if (vara.length > GRANSER.vara) fel.vara = `Högst ${GRANSER.vara} tecken.`;
  if (butik.length > GRANSER.butik) fel.butik = `Högst ${GRANSER.butik} tecken.`;
  if (!giltigtDatum(falt.datum)) fel.datum = "Välj vilken dag du köpte varan.";
  else if (falt.datum > idag) fel.datum = "Köpdatum kan inte ligga i framtiden.";
  else if (falt.datum < "1970-01-01") fel.datum = "Välj ett senare datum.";
  if (oppet.fel) fel.oppetKopDagar = oppet.fel;
  if (garanti.fel) fel.garantiManader = garanti.fel;
  if (Object.keys(fel).length) return { fel };
  return { fel: null, kop: { vara, butik, datum: falt.datum, oppetKopDagar: oppet.tal, garantiManader: garanti.tal } };
}
