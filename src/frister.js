// Räknar ut vilka tidsgränser som gäller för ett köp.
// Datum är texter på formen ÅÅÅÅ-MM-DD och räknas i UTC, så att sommartid
// aldrig ändrar antalet dagar.
// @krav KRAV-003

const DYGN = 86_400_000;
const REKLAMATION_MANADER = 36;

const tillTid = (datum) => Date.parse(`${datum}T00:00:00Z`);
const tillText = (tid) => new Date(tid).toISOString().slice(0, 10);

export function giltigtDatum(datum) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(datum)) return false;
  const tid = tillTid(datum);
  return !Number.isNaN(tid) && tillText(tid) === datum;
}

export const laggTillDagar = (datum, dagar) => tillText(tillTid(datum) + dagar * DYGN);

// Finns inte dagen i målmånaden används månadens sista dag: 31 jan + 1 mån = 28 feb.
export function laggTillManader(datum, manader) {
  const [ar, manad, dag] = datum.split("-").map(Number);
  const sistaDagen = new Date(Date.UTC(ar, manad + manader, 0)).getUTCDate();
  return tillText(Date.UTC(ar, manad - 1 + manader, Math.min(dag, sistaDagen)));
}

export const dagarKvar = (sistaDag, idag) => (tillTid(sistaDag) - tillTid(idag)) / DYGN;

// Köpets tidsgränser, den tidigaste först.
export function frister({ datum, oppetKopDagar = 0, garantiManader = 0 }) {
  const alla = [
    { typ: "reklamation", namn: "Reklamationsrätt", sistaDag: laggTillManader(datum, REKLAMATION_MANADER) },
  ];
  if (oppetKopDagar > 0)
    alla.push({ typ: "oppetkop", namn: "Öppet köp", sistaDag: laggTillDagar(datum, oppetKopDagar) });
  if (garantiManader > 0)
    alla.push({ typ: "garanti", namn: "Garanti", sistaDag: laggTillManader(datum, garantiManader) });
  return alla.sort((a, b) => a.sistaDag.localeCompare(b.sistaDag));
}

// Den tidsgräns som går ut härnäst, eller null när alla har passerat.
export const nastaFrist = (kop, idag) =>
  frister(kop).find((frist) => dagarKvar(frist.sistaDag, idag) >= 0) ?? null;
