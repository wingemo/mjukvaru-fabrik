// Kopplar ihop formuläret, listan och lagringen.
// @krav KRAV-004
import { dagarKvar, frister, nastaFrist } from "./frister.js";
import { las, spara, tolka } from "./lager.js";

const BRADSKAR_DAGAR = 14;
const $ = (id) => document.getElementById(id);
const formular = $("formular");
let borttaget = null;

function idag() {
  const nu = new Date();
  return [nu.getFullYear(), nu.getMonth() + 1, nu.getDate()].map((n) => String(n).padStart(2, "0")).join("-");
}

const lasbart = (datum) =>
  new Date(`${datum}T12:00:00Z`).toLocaleDateString("sv-SE", { day: "numeric", month: "long", year: "numeric" });

function tidKvar(sistaDag) {
  const dagar = dagarKvar(sistaDag, idag());
  if (dagar < 0) return "har gått ut";
  if (dagar === 0) return "sista dagen är idag";
  if (dagar === 1) return "1 dag kvar";
  if (dagar < 60) return `${dagar} dagar kvar`;
  const manader = Math.floor(dagar / 30.44);
  return manader < 24 ? `${manader} månader kvar` : `${Math.floor(dagar / 365.25)} år kvar`;
}

function element(tagg, text, klass) {
  const e = document.createElement(tagg);
  if (text) e.textContent = text;
  if (klass) e.className = klass;
  return e;
}

function kort(kop) {
  const nasta = nastaFrist(kop, idag());
  const li = element("li", null, "kvitto");
  if (!nasta) li.classList.add("utgatt");
  else if (dagarKvar(nasta.sistaDag, idag()) <= BRADSKAR_DAGAR) li.classList.add("bradskar");
  li.append(element("h3", kop.vara));
  li.append(element("p", [kop.butik, `köpt ${lasbart(kop.datum)}`].filter(Boolean).join(", "), "kopt"));
  li.append(element("p", nasta ? `${nasta.namn}: ${tidKvar(nasta.sistaDag)}` : "Alla tider har gått ut", "nasta"));
  const lista = element("dl");
  for (const frist of frister(kop)) {
    const rad = element("div", null, dagarKvar(frist.sistaDag, idag()) < 0 ? "passerad" : "");
    rad.append(element("dt", frist.namn), element("dd", lasbart(frist.sistaDag)));
    lista.append(rad);
  }
  const knapp = element("button", "Ta bort");
  knapp.type = "button";
  knapp.setAttribute("aria-label", `Ta bort ${kop.vara}`);
  knapp.onclick = () => taBort(kop.id);
  li.append(lista, knapp);
  return li;
}

// Det som går ut först står överst. Köp där allt har gått ut står sist.
const ordning = (kop) => nastaFrist(kop, idag())?.sistaDag ?? "9999";

function rita() {
  let kop;
  try {
    kop = las(localStorage);
  } catch {
    visa("Dina sparade köp går inte att läsa. Inget har ändrats eller tagits bort.");
    formular.querySelector("fieldset").disabled = true;
    return;
  }
  kop.sort((a, b) => ordning(a).localeCompare(ordning(b)) || a.vara.localeCompare(b.vara, "sv"));
  $("lista").replaceChildren(...kop.map(kort));
  $("tomt").hidden = kop.length > 0;
}

function visa(text, kanAngra = false) {
  $("besked").textContent = text;
  $("angra").hidden = !kanAngra;
}

// Läser alltid om listan först, så att köp från en annan flik inte försvinner.
function andra(gorOm) {
  try {
    spara(localStorage, gorOm(las(localStorage)));
    rita();
    return true;
  } catch {
    visa("Det gick inte att spara. Webbläsaren kan vara full eller i privat läge.");
    return false;
  }
}

function taBort(id) {
  let kop;
  if (!andra((alla) => ((kop = alla.find((k) => k.id === id)), alla.filter((k) => k.id !== id)))) return;
  borttaget = kop;
  visa(`${kop.vara} togs bort.`, true);
  $("angra").focus();
}

$("angra").onclick = () => {
  if (!borttaget || !andra((alla) => [...alla, borttaget])) return;
  visa(`${borttaget.vara} är tillbaka.`);
  borttaget = null;
};

function visaFel(fel) {
  for (const falt of formular.querySelectorAll("input")) {
    const text = fel?.[falt.name] ?? "";
    $(`${falt.id}-fel`).textContent = text;
    falt.setAttribute("aria-invalid", String(Boolean(text)));
  }
  formular.querySelector("[aria-invalid=true]")?.focus();
}

formular.onsubmit = (handelse) => {
  handelse.preventDefault();
  const { kop, fel } = tolka(Object.fromEntries(new FormData(formular)), idag());
  visaFel(fel);
  if (fel) return visa("Rätta fälten som är markerade.");
  const id = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  if (!andra((alla) => [...alla, { id, ...kop }])) return;
  formular.reset();
  $("datum").value = idag();
  visa(`${kop.vara} är sparad.`);
  $("vara").focus();
};

$("datum").value = $("datum").max = idag();
addEventListener("storage", rita);
document.addEventListener("visibilitychange", () => document.hidden || rita());
rita();
