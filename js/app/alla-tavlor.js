/* ======================================================================
   Alla tavlor: samma veckovy med posterna från projektets alla tavlor.
   Läsvy – inget dras eller skapas här. Klick på en post öppnar den
   (den tavlan blir aktiv i bakgrunden, så ändringar hamnar rätt).
   Ingen data ändras av själva vyn; valet sparas bara i webbläsaren.
   ====================================================================== */

let allaTavlor = false;
let allaDolda = new Set();   // tavlor som är bortfiltrerade i översikten

function allaNyckel() { return "wimo_allatavlor_" + (state && state.id ? state.id : "p"); }
function allaLas() {
    try {
        const v = JSON.parse(localStorage.getItem(allaNyckel()) || "null");
        allaTavlor = !!(v && v.pa);
        allaDolda = new Set(v && Array.isArray(v.dolda) ? v.dolda : []);
    } catch (e) { allaTavlor = false; allaDolda = new Set(); }
}
function allaSpara() { try { localStorage.setItem(allaNyckel(), JSON.stringify({ pa: allaTavlor, dolda: [...allaDolda] })); } catch (e) { } }

// Gäller översikten nu? Bara när projektet har minst två tavlor.
function allaPa() { return allaTavlor && state && state.tavlor && state.tavlor.length > 1; }
function allaSynliga() { return state.tavlor.filter(t => !allaDolda.has(t.id)); }

function visaAllaTavlor(pa) {
    allaTavlor = !!pa;
    if (pa) { valdKedja = null; }
    allaSpara();
    rita();
}

// Kör fn med en annan tavla som aktiv (kortEl och hjälpfunktionerna läser T()).
function medTavla(t, fn) {
    const forr = state.aktiv;
    state.aktiv = t.id;
    try { return fn(); } finally { state.aktiv = forr; }
}

function allaOppna(t, k) {
    // tavlan blir aktiv så att ändringar i posten hamnar på rätt tavla; översikten ligger kvar
    if (state.aktiv !== t.id) { state.aktiv = t.id; spara(); }
    visaKort(k);
}

function ritaAllaTavlor() {
    const body = document.body;
    body.classList.add("allatavlor");
    const pk = document.getElementById("pagaendeKnapp");
    if (pk) { pk.classList.remove("aktiv"); pk.textContent = "Pågående"; }
    const kc = document.getElementById("kedjechip"); if (kc) kc.classList.add("dold");
    document.getElementById("projektnamnText").textContent = state.projekt || "Projekt";
    try { ritaHindermark(); } catch (e) { }
    const namn = document.getElementById("tavlanamn");
    if (!namn.dataset.alla) { namn.dataset.alla = "1"; namn.dataset.forraRo = namn.readOnly ? "1" : ""; }
    namn.readOnly = true;
    namn.value = "Alla tavlor";
    const vs = ritStart();
    document.getElementById("spann").textContent = "v" + veckonr(vs) + "–v" + veckonr(plus(vs, 21)) + " · " + kortDatum(vs) + "–" + kortDatum(plus(vs, 25));
    const chip = document.getElementById("vychip");
    chip.classList.toggle("dold", vyOffset === 0);
    chip.firstChild.textContent = vyOffset === 0 ? "" : "Du bläddrar — planen börjar v" + veckonr(tavlaStart()) + " ";
    ritaFlikar();
    ritaAllaFilter();

    const synliga = allaSynliga();
    const g = document.getElementById("rutnat");
    g.innerHTML = "";
    const horn = document.createElement("div");
    horn.className = "hornruta";
    g.appendChild(horn);
    DAGNAMN.forEach(n => { const c = document.createElement("div"); c.className = "dagrubrik"; c.textContent = n; g.appendChild(c); });
    const antal = antalVeckor();
    body.classList.toggle("v1", body.classList.contains("visning") && antal === 1);
    body.classList.toggle("v2", body.classList.contains("visning") && antal === 2);
    body.classList.toggle("v4", body.classList.contains("visning") && antal === 4);
    document.querySelectorAll("#veckoval button").forEach(b => b.classList.toggle("vald", +b.dataset.v === antal));
    for (let v = 0; v < antal; v++) {
        const vStart = plus(vs, v * 7);
        const vh = document.createElement("div");
        vh.className = "vhuvud";
        vh.innerHTML = '<span class="vnr">v' + veckonr(vStart) + '</span><span class="vdatum">' + kortDatum(vStart) + "–" + kortDatum(plus(vStart, 4)) + '</span>';
        g.appendChild(vh);
        for (let d = 0; d < 5; d++) {
            const iso = plus(vs, v * 7 + d);
            const ruta = document.createElement("div");
            ruta.className = "ruta" + (iso === IDAG ? " idag" : "");
            ruta.dataset.dag = iso;
            const nr = document.createElement("span");
            nr.className = "dagnr";
            const dnr = document.createElement("span");
            dnr.textContent = kortDatum(iso);
            nr.appendChild(dnr);
            ruta.appendChild(nr);
            // posterna från alla synliga tavlor, sorterade på tid som på en vanlig tavla
            const lista = [], tavlaFor = new Map();
            synliga.forEach(t => medTavla(t, () => {
                virtuella(iso, t).concat(kortForDag(t, iso).filter(k => !ueDoldSomKort(t, k)), attGoraForDag(t, iso, projektForTavla(t)))
                    .forEach(k => { lista.push(k); tavlaFor.set(k, t); });
            }));
            sorteraDag(lista).forEach(k => {
                const t = tavlaFor.get(k);
                const el = medTavla(t, () => kortEl(k)).cloneNode(true);   // kopia = utan tavlans dra- och klickhändelser
                el.draggable = false;
                el.classList.add("alla-kort");
                el.title = t.namn + " · klicka för att öppna";
                const tagg = document.createElement("span");
                tagg.className = "alla-tagg";
                tagg.textContent = t.namn;
                (el.querySelector(".txt") || el).appendChild(tagg);   // egen rad under texten, så att titeln får full bredd
                el.addEventListener("click", e => { e.stopPropagation(); allaOppna(t, k); });
                ruta.appendChild(el);
            });
            const pag = [];
            synliga.forEach(t => medTavla(t, () => {
                const pm = pagaendeForDag(t, iso), somKort = pagaendeSomKort(t) && !arHelg(iso);
                if (somKort) pm.forEach(x => {
                    const el = pagarKortEl(x, () => allaOppna(t, x.kort));
                    el.classList.add("alla-kort");
                    const tagg = document.createElement("span"); tagg.className = "alla-tagg"; tagg.textContent = t.namn;
                    el.querySelector(".txt").appendChild(tagg);
                    ruta.appendChild(el);
                });
                (somKort ? [] : pm).concat(ueSerieForDag(t, iso)).forEach(x => pag.push({ x, t }));
            }));
            if (pag.length) {
                const pd = document.createElement("div");
                pd.innerHTML = pagaendeHtml(pag.map(o => Object.assign({}, o.x, { text: o.x.text + " · " + o.t.namn })));
                const pel = pd.firstChild;
                pel.querySelectorAll("[data-pk]").forEach((r, i) => r.addEventListener("click", e => {
                    e.stopPropagation();
                    const o = pag[i], k2 = o.t.kort.find(x => x.id === r.dataset.pk);
                    if (k2) allaOppna(o.t, k2);
                }));
                ruta.appendChild(pel);
            }
            g.appendChild(ruta);
        }
    }
    document.getElementById("tomtavla").classList.add("dold");
    const remsa = document.getElementById("varningsremsa"); if (remsa) remsa.innerHTML = "";
    filtrera();
    try { ritaLogga(); } catch (e) { }
    try { ritaVader(); } catch (e) { }
    try { hamtaVader(); } catch (e) { }
}

// Lämnar översikten: återställ det som översikten ändrade i sidhuvudet.
function allaAterstall() {
    document.body.classList.remove("allatavlor");
    const namn = document.getElementById("tavlanamn");
    if (namn && namn.dataset.alla) { namn.readOnly = namn.dataset.forraRo === "1"; delete namn.dataset.alla; delete namn.dataset.forraRo; }
    const f = document.getElementById("allaFilter"); if (f) f.remove();
}

// Val av vilka tavlor som syns i översikten.
function ritaAllaFilter() {
    let f = document.getElementById("allaFilter");
    if (!f) {
        f = document.createElement("div");
        f.id = "allaFilter";
        f.className = "p4-filter alla-filter";
        f.setAttribute("role", "group");
        f.setAttribute("aria-label", "Visa tavlor");
        const filter = document.querySelector(".p4-tavlasida .p4-filter");
        if (filter) filter.insertAdjacentElement("afterend", f); else document.getElementById("rutnat").parentNode.insertAdjacentElement("beforebegin", f);
    }
    f.innerHTML = '<span class="p4-filter-rubrik">Tavlor</span>' + state.tavlor.map(t =>
        '<label class="p4-chip alla-chip"><input type="checkbox" data-allat="' + esc(t.id) + '"' + (allaDolda.has(t.id) ? "" : " checked") + '><span class="p4-chipprick"></span>' + esc(t.namn) + '</label>').join("") +
        '<span class="alla-info">Översikt – klicka på en post för att öppna den. Flytta och lägg till poster på respektive tavla.</span>';
    f.querySelectorAll("[data-allat]").forEach(c => c.addEventListener("change", () => {
        if (c.checked) allaDolda.delete(c.dataset.allat); else allaDolda.add(c.dataset.allat);
        allaSpara();
        rita();
    }));
}

// Läs in valet när ett annat projekt öppnas.
let allaProjektet = null;
function allaKollaProjekt() { if (allaProjektet !== state) { allaProjektet = state; allaLas(); } }
