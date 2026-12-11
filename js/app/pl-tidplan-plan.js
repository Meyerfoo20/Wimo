/* ======================================================================
   Wimo Plan · Tidplaner – Plan-delen (källfil, laddas inte själv)

   Plans tidplan är Formas tidplan (js/forma/fo-tidplan.js) utan aktivitets-
   banken. "Claude outputs/bygg-plan-tidplan.py" lägger Formas kod där det
   står FORMA_TIDPLAN nedan och skriver resultatet till js/app/pl-tidplan.js.
   Allt ligger i en egen funktion: Formas funktioner och data rörs aldrig.

   Data: state.tidplaner = [ samma form som Formas tidplaner + tavlor: [tavla-id] ]
   tavlor tom eller saknas = tidplanen syns på alla tavlor. Varje tidplan är ett
   eget dokument i molnet (projekt/{id}/tidplaner/{tid}).
   Ansvarig = ett företag i projektets register (sparas som { disc: företagets id }).
   ====================================================================== */

// ---------- det här scopets egna versioner av Formas uppslag ----------
const FO_OPS = {};              // tidplanens operationer (fylls av Formas kod nedan)
const FO_AVIS_HAKAR = {};       // Plan skickar inga aviseringar från tidplanen
let foVy = "";                  // "tidplaner" när Plans tidplan visas
let foP = null;                 // Plan-projektet i den form Formas kod väntar sig (plBygg)

const PL_YTA = "pltidplan";
function plYta() { return document.getElementById(PL_YTA); }
function plTidplanOppen() { const el = plYta(); return !!el && !el.classList.contains("dold"); }
function plKanAndra() { return !!state && !document.body.classList.contains("p4-projlas"); }
function plTavla() { try { return typeof T === "function" ? T() : null; } catch (e) { return null; } }
// Syns tidplanen på den aktiva tavlan? Ingen tavla vald = alla tavlor.
function plSynlig(tp) { const t = plTavla(); return !tp || !Array.isArray(tp.tavlor) || !tp.tavlor.length || !t || tp.tavlor.includes(t.id); }
function plKort(namn) { namn = String(namn || "").trim(); return namn.length > 14 ? namn.slice(0, 13) + "…" : namn; }
// Plan-projektet som Formas tidplankod läser. Företagen i registret står som "discipliner".
function plBygg() {
    if (!Array.isArray(state.tidplaner)) state.tidplaner = [];
    const fr = (state.foretag || []).filter(f => f && f.id && f.namn);
    return { id: state.id, namn: state.projekt || "Projekt", tidplaner: state.tidplaner,
        discipliner: fr.map((f, i) => ({ id: f.id, kod: plKort(f.namn), namn: f.namn, ordning: i + 1, aktiv: f.aktiv !== false })),
        personer: [], foretag: [], logg: [], logga: typeof state.logotyp === "string" ? state.logotyp : "" };
}
function foJagId() { const k = typeof foKonto === "function" ? foKonto() : null; return (k && (k.namn || k.epost)) || ""; }
function foPersonNamn(p, id) { return id || ""; }
function foKanLeda() { return plKanAndra(); }
function foSuper() { return plKanAndra(); }
function foKanSkriva() { return plKanAndra(); }
function foModulAktiv() { return plTidplanOppen() && !document.body.classList.contains("modul-forma"); }
function foGaTill() { plOppna(); }
function foAvisera() { }
function foLoggaImg(p, stil) { return p && p.logga && /^data:image\//.test(p.logga) ? '<img class="logga" src="' + esc(p.logga) + '" alt="" style="' + (stil || "max-height:46px;max-width:200px") + '">' : ""; }
function foTopp(rubrik, hoger) {
    const t = plTavla();
    return '<div class="fo-sidtopp"><div class="fo-sidrub"><div class="fo-ogon">' + esc(state.projekt || "Projekt") + (t ? " · " + esc(t.namn || "Tavla") : "") + '</div>' +
        '<h1>' + esc(rubrik) + '</h1></div>' + (hoger ? '<div class="fo-sidknappar">' + hoger + '</div>' : "") + '</div>';
}
// Ansvarig: företagen i projektets register
function foPartSelect(id, part, tomText, attr) {
    const p = foP || plBygg(), v = part && part.disc ? "d:" + part.disc : part && part.person ? "p:" + part.person : "";
    const fr = p.discipliner.filter(d => d.aktiv || "d:" + d.id === v);
    return '<select class="f" id="' + id + '"' + (attr || "") + '><option value="">' + esc(tomText || "Välj företag …") + '</option>' +
        fr.map(d => '<option value="d:' + esc(d.id) + '"' + (v === "d:" + d.id ? " selected" : "") + '>' + esc(d.namn) + '</option>').join("") +
        (v && !fr.some(d => "d:" + d.id === v) ? '<option value="' + esc(v) + '" selected>(borttaget)</option>' : "") + '</select>';
}
// Kör en av tidplanens operationer på en kopia; sparas bara om den lyckas.
function foGor(typ, a, tyst) {
    if (!state) return null;
    if (!plKanAndra()) { status("Du kan bara läsa i det här projektet.", true); return null; }
    const P = plBygg();
    P.tidplaner = JSON.parse(JSON.stringify(P.tidplaner));
    const ctx = { av: foJagId(), tid: foNu(), oid: foId() };
    let svar;
    try {
        const f = FO_OPS[typ];
        if (!f) throw new Error("Det gick inte att spara.");
        svar = f(P, a || {}, ctx);
    } catch (e) { status(e.message || "Det gick inte att spara.", true); return null; }
    if (svar !== null) { state.tidplaner = P.tidplaner; spara(); }
    foP = plBygg();
    if (!tyst) foRita();
    return svar === undefined ? true : svar;
}
function foRita() {
    if (!plTidplanOppen() || !state) return;
    foP = plBygg();
    const yta = plYta();
    const sx = window.scrollX, sy = window.scrollY;
    plTvCache = null;
    try { foVyTidplaner(yta); plEfterRita(yta); }
    catch (e) { console.error("Wimo tidplan:", e); yta.innerHTML = '<p class="notis rod">Tidplanen kunde inte visas. Ladda om sidan.</p>'; }
    window.scrollTo(sx, sy);
}

/*@@FORMA_TIDPLAN@@*/

// ======================================================================
//  Plan-tillägg: dela moment, bemanning och fyraveckorstavlan
// ======================================================================

// ---------- rader: extra fält som Formas rensning annars tar bort ----------
// r.uppehall = [{ efter, dagar }]: efter "efter" arbetsdagars arbete pausas momentet "dagar" arbetsdagar.
//   Räknas från starten, så uppehållet följer med när stapeln flyttas.
// r.bemanning = [{ typ, antal }]: yrkesgrupp i resursbanken och antal personer.
function plRensaExtra(r, ut) {
    if (ut.typ === "akt" && Array.isArray(r.uppehall)) {
        const u = r.uppehall.map(x => ({ efter: Math.round(+x.efter), dagar: Math.round(+x.dagar) })).filter(x => x.efter >= 1 && x.dagar >= 1 && x.efter < 2000 && x.dagar < 2000)
            .sort((a, b) => a.efter - b.efter).filter((x, i, l) => !i || x.efter > l[i - 1].efter).slice(0, 10);
        if (u.length) ut.uppehall = u;
    }
    if (Array.isArray(r.bemanning)) {
        const b = r.bemanning.filter(x => x && x.typ && +x.antal > 0).map(x => ({ typ: String(x.typ).slice(0, 60), antal: Math.min(999, Math.max(1, Math.round(+x.antal))) })).slice(0, 20);
        if (b.length) ut.bemanning = b;
    }
}
// Momentets delar: [{ start, slut }] med uppehållen borträknade (ett moment utan uppehåll = en del).
function plDelar(tp, r, start, slut) {
    start = start || r.start; slut = slut || r.slut;
    if (!start || !slut || r.typ === "mil") return start ? [{ start, slut: slut || start }] : [];
    const ut = []; let fran = plTpNasta(tp, start, 1), gjort = 0;
    (r.uppehall || []).forEach(u => {
        if (fran > slut) return;
        const n = u.efter - gjort; if (n < 1) return;
        const delSlut = plTpSlutAv(tp, fran, n);
        if (delSlut >= slut) return;
        ut.push({ start: fran, slut: delSlut });
        const pausFran = plTpArbPlus(tp, delSlut, 1), pausTill = plTpSlutAv(tp, pausFran, u.dagar);
        ut[ut.length - 1].paus = { fran: pausFran, till: pausTill };
        fran = plTpArbPlus(tp, pausTill, 1); gjort = u.efter;
    });
    if (fran <= slut) ut.push({ start: fran, slut });
    return ut;
}
function plArbDagar(tp, r) { return plDelar(tp, r).reduce((n, d) => n + plTpDagar(tp, d.start, d.slut), 0); }

// ---------- bemanning ----------
const plResTyper = () => ((state.resurser && state.resurser.kategorier) || []).filter(k => k && k.id && k.namn);
function plResNamn(id) { const t = plResTyper().find(x => x.id === id); return t ? t.namn : "Borttagen yrkesgrupp"; }
function plBemText(r) { return (r.bemanning || []).map(b => b.antal + " " + plResNamn(b.typ).toLowerCase()).join(", "); }

// ---------- stapeln: uppehåll och markering för tavlan ----------
function plStapelExtra(tp, x, kol, dw, bx, bw) {
    const r = x.r;
    if (x.grupp || r.typ === "mil" || !x.start || !x.slut) return "";
    let html = "";
    plDelar(tp, r, x.start, x.slut).forEach(d => {
        if (!d.paus) return;
        const i0 = kol(d.paus.fran), i1 = kol(d.paus.till, true);
        html += '<span class="pl-tp-paus" style="left:' + i0 * dw + 'px;width:' + Math.max(2, (i1 - i0 + 1) * dw) + 'px" title="Uppehåll ' + foDatumKort(d.paus.fran) + ' – ' + foDatumKort(d.paus.till) + '"></span>';
    });
    const tv = plTvLage(tp, r);
    if (tv.antal) html += '<span class="pl-tp-tvmark' + (tv.andrad ? " andrad" : "") + '" style="left:' + (bx + bw - 7) + 'px" title="' + esc(tv.text) + '"></span>';
    return html;
}

// ---------- detaljer: bemanning, dela och tavlan ----------
let plRadBem = [];
function plRadDel(tp, r) {
    plRadBem = (r.bemanning || []).map(b => Object.assign({}, b));
    const delar = r.typ === "akt" ? plDelar(tp, r) : [];
    const uppehall = r.uppehall || [];
    return '<div class="falt"><label>Bemanning</label><div id="plBem"></div>' +
        (plKanAndra() ? '<button type="button" class="p4d-lank" id="plBemNy">+ Lägg till yrkesgrupp</button>' : "") + '</div>' +
        (r.typ === "akt" && r.start && r.slut ? '<div class="falt"><label>Dela moment</label><div class="pl-tp-delar">' +
            (uppehall.length ? delar.map((d, i) => '<div>Del ' + (i + 1) + ': ' + foDatumKort(d.start) + ' – ' + foDatumKort(d.slut) + ' · ' + plTpDagar(tp, d.start, d.slut) + ' arbetsdagar' +
                (d.paus ? '<br><span class="hjalp">Uppehåll ' + foDatumKort(d.paus.fran) + ' – ' + foDatumKort(d.paus.till) + '</span>' : "") + '</div>').join("") : '<span class="hjalp">Momentet är inte delat.</span>') +
            '</div>' + (plKanAndra() ? '<button type="button" class="mknapp" id="plDela">Dela med uppehåll …</button>' + (uppehall.length ? ' <button type="button" class="p4d-lank" id="plDelaBort">Ta bort uppehållen</button>' : "") : "") + '</div>' : "") +
        (r.start ? '<div class="falt"><label>Fyraveckorstavlan</label><div id="plTvDel">' + plTvDelHtml(tp, r) + '</div></div>' : "");
}
function plBemRita() {
    const el = document.getElementById("plBem"); if (!el) return;
    const typer = plResTyper(), kan = plKanAndra();
    el.innerHTML = plRadBem.length ? plRadBem.map((b, i) => '<div class="pl-tp-bemrad"><select class="f" data-plbemtyp="' + i + '"' + (kan ? "" : " disabled") + '>' +
        (b.typ ? "" : '<option value="">Välj yrkesgrupp …</option>') + typer.map(t => '<option value="' + esc(t.id) + '"' + (t.id === b.typ ? " selected" : "") + '>' + esc(t.namn) + '</option>').join("") +
        (b.typ && !typer.some(t => t.id === b.typ) ? '<option value="' + esc(b.typ) + '" selected>Borttagen yrkesgrupp</option>' : "") + '</select>' +
        '<label class="pl-tp-antal"><input class="f" type="number" min="1" step="1" data-plbemantal="' + i + '" value="' + (b.antal || 1) + '"' + (kan ? "" : " disabled") + '> pers</label>' +
        (kan ? '<button type="button" class="tp-pd-x" data-plbembort="' + i + '" aria-label="Ta bort">×</button>' : "") + '</div>').join("")
        : '<p class="hjalp" style="margin:0">' + (typer.length ? "Ingen bemanning." : "Lägg upp yrkesgrupper under Resurser i Plan för att kunna bemanna.") + '</p>';
    el.querySelectorAll("[data-plbemtyp]").forEach(s => s.addEventListener("change", () => { plRadBem[+s.dataset.plbemtyp].typ = s.value; }));
    el.querySelectorAll("[data-plbemantal]").forEach(s => s.addEventListener("input", () => { plRadBem[+s.dataset.plbemantal].antal = +s.value || 1; }));
    el.querySelectorAll("[data-plbembort]").forEach(s => s.addEventListener("click", () => { plRadBem.splice(+s.dataset.plbembort, 1); plBemRita(); }));
}
function plRadLas() { return { bemanning: plRadBem.filter(b => b.typ && +b.antal > 0) }; }
function plRadKoppla(tp, r) {
    plBemRita();
    const ny = document.getElementById("plBemNy");
    if (ny) ny.addEventListener("click", () => { const t = plResTyper(); plRadBem.push({ typ: t.length ? t[0].id : "", antal: 1 }); plBemRita(); });
    const d = document.getElementById("plDela");
    if (d) d.addEventListener("click", () => { stangModal(); plDelaDialog(tp, r); });
    const db = document.getElementById("plDelaBort");
    if (db) db.addEventListener("click", () => { stangModal(); plTpGor(tp, "tpRad", { rad: { id: r.id, uppehall: [] } }); status("Uppehållen är borttagna · Ctrl+Z ångrar"); });
    const tv = document.getElementById("plTvDel");
    if (tv) plTvKoppla(tv, tp, r);
}
function plDelaDialog(tp, r) {
    const n = plArbDagar(tp, r);
    if (n < 2) return status("Momentet måste vara minst två arbetsdagar för att kunna delas.", true);
    const gjort = (r.uppehall || []).reduce((m, u) => Math.max(m, u.efter), 0);
    const forslag = Math.max(gjort + 1, Math.min(n - 1, gjort + Math.floor((n - gjort) / 2)));
    modal("Dela " + r.namn, n + " arbetsdagar",
        '<div class="tva"><div class="falt"><label for="plDeEfter">Uppehåll efter arbetsdag</label><input class="f" id="plDeEfter" type="number" min="1" max="' + (n - 1) + '" value="' + forslag + '"></div>' +
        '<div class="falt"><label for="plDeDagar">Uppehållets längd (arbetsdagar)</label><input class="f" id="plDeDagar" type="number" min="1" value="5"></div></div>' +
        '<label class="fo-kryss"><input type="checkbox" id="plDeForlang" checked> Flytta slutdatum så att momentet har lika många arbetsdagar som förut</label>' +
        '<p class="hjalp" id="plDeInfo" style="margin:6px 0 0"></p>', [
        { txt: "Avbryt", fn: stangModal },
        { txt: "Dela", primar: true, fn: () => {
            const efter = Math.round(+document.getElementById("plDeEfter").value), dagar = Math.round(+document.getElementById("plDeDagar").value);
            if (!(efter >= 1 && efter < n)) return status("Välj en arbetsdag mellan 1 och " + (n - 1) + ".", true);
            if (!(dagar >= 1)) return status("Uppehållet måste vara minst en arbetsdag.", true);
            const forlang = document.getElementById("plDeForlang").checked;
            const uppehall = (r.uppehall || []).filter(u => u.efter !== efter).concat([{ efter, dagar }]);
            const slut = forlang ? plTpArbPlus(tp, r.slut, dagar) : r.slut;
            stangModal();
            plTpGor(tp, "tpRad", { rad: { id: r.id, uppehall, slut } });
            status(r.namn + " är delad · Ctrl+Z ångrar");
        } }]);
    const info = () => {
        const efter = Math.round(+document.getElementById("plDeEfter").value), dagar = Math.round(+document.getElementById("plDeDagar").value);
        const forlang = document.getElementById("plDeForlang").checked;
        if (!(efter >= 1 && efter < n && dagar >= 1)) { document.getElementById("plDeInfo").textContent = ""; return; }
        const prov = Object.assign({}, r, { uppehall: (r.uppehall || []).filter(u => u.efter !== efter).concat([{ efter, dagar }]).sort((a, b) => a.efter - b.efter), slut: forlang ? plTpArbPlus(tp, r.slut, dagar) : r.slut });
        document.getElementById("plDeInfo").textContent = plDelar(tp, prov).map((d, i) => "Del " + (i + 1) + ": " + foDatumKort(d.start) + " – " + foDatumKort(d.slut)).join(" · ");
    };
    ["plDeEfter", "plDeDagar", "plDeForlang"].forEach(id => document.getElementById(id).addEventListener("input", info));
    document.getElementById("plDeForlang").addEventListener("change", info);
    info();
}

// ---------- fyraveckorstavlan ----------
// Poster som lagts ut från tidplanen har kort.tp = { tpl: tidplanens id, rid: radens id, del: delens nummer (0 …) }.
function plTvIndex() {
    const ut = new Map();
    (state.tavlor || []).forEach(t => (t.kort || []).forEach(k => {
        if (!k || !k.tp || !k.tp.tpl) return;
        const n = k.tp.tpl + "|" + k.tp.rid + "|" + (k.tp.del || 0);
        const x = ut.get(n) || { tavla: t, s: null, k: null, p: null };
        if (k.roll === "S") x.s = k; else if (k.roll === "K") x.k = k; else x.p = k;
        ut.set(n, x);
    }));
    return ut;
}
let plTvCache = null, plTvCacheTid = 0;
function plTvIdx() { if (!plTvCache || Date.now() - plTvCacheTid > 500) { plTvCache = plTvIndex(); plTvCacheTid = Date.now(); } return plTvCache; }
function plTvForvantat(tp, r, d, i, antal) {
    const ftg = r.ansv && r.ansv.disc ? (state.foretag || []).find(f => f.id === r.ansv.disc) : null;
    return { start: d.start, slut: d.slut, namn: r.namn + (antal > 1 ? " · del " + (i + 1) : ""), vem: ftg ? ftg.namn : "",
        behov: (r.bemanning || []).map(b => ({ kategoriId: b.typ, antal: b.antal })) };
}
// Läget för raden: hur många delar som finns på tavlan och om någon skiljer sig.
function plTvLage(tp, r) {
    if (r.typ === "mil" || !r.start) return { antal: 0, andrad: false, text: "" };
    const idx = plTvIdx(), delar = plDelar(tp, r);
    let antal = 0, andrad = false, tavla = null;
    delar.forEach((d, i) => {
        const x = idx.get(tp.id + "|" + r.id + "|" + i); if (!x || !(x.s || x.p)) return;
        antal++; tavla = x.tavla;
        const bar = x.s || x.p, s = bar.dag, e = x.k ? x.k.dag : bar.dag;
        if (s !== d.start || e !== d.slut) andrad = true;
    });
    return { antal, andrad, delar: delar.length, text: antal ? "På tavlan " + (tavla ? tavla.namn : "") + (antal < delar.length ? " (" + antal + " av " + delar.length + " delar)" : "") + (andrad ? " · datumen skiljer sig från tidplanen" : "") : "" };
}
function plTvDelHtml(tp, r) {
    const idx = plTvIndex(), delar = plDelar(tp, r), kan = plKanAndra();
    const tavlor = state.tavlor.filter(t => !Array.isArray(tp.tavlor) || !tp.tavlor.length || tp.tavlor.includes(t.id));
    const val = (tavlor.length ? tavlor : state.tavlor);
    const d = (s, e) => foDatumKort(s) + (e !== s ? " – " + foDatumKort(e) : "");
    let html = "", nya = 0, uppdKnapp = false;
    delar.forEach((del, i) => {
        const x = idx.get(tp.id + "|" + r.id + "|" + i), namn = delar.length > 1 ? "Del " + (i + 1) : "Momentet";
        if (!x || !(x.s || x.p)) { nya++; html += '<div class="pl-tp-tvrad"><span>' + namn + ' · ' + d(del.start, del.slut) + ' · <span class="hjalp">inte på tavlan</span></span></div>'; return; }
        const bar = x.s || x.p, s = bar.dag, e = x.k ? x.k.dag : bar.dag, ok = s === del.start && e === del.slut;
        html += '<div class="pl-tp-tvrad' + (ok ? "" : " andrad") + '"><span>' + namn + ' · <b>' + esc(x.tavla.namn) + '</b> ' + d(s, e) + (ok ? "" : '<br><span class="pl-tp-tvskiljer">Tidplanen: ' + d(del.start, del.slut) + '</span>') + '</span>' +
            '<span class="pl-tp-tvknappar">' + (!ok && kan && !uppdKnapp && (uppdKnapp = true) ? '<button type="button" class="mknapp" data-pltv="uppdatera" data-del="' + i + '">Uppdatera tavlan' + (delar.length > 1 ? " (alla delar)" : "") + '</button>' : "") +
            (!ok && kan && delar.length === 1 ? '<button type="button" class="p4d-lank" data-pltv="hamta" data-del="' + i + '">Hämta datum från tavlan</button>' : "") +
            '<button type="button" class="p4d-lank" data-pltv="visa" data-del="' + i + '">Visa på tavlan</button></span></div>';
    });
    if (nya && kan) html += '<div class="pl-tp-tvut">' + (val.length > 1 ? '<select class="f" id="plTvTavla" aria-label="Tavla">' + val.map(t => '<option value="' + esc(t.id) + '"' + (t.id === state.aktiv ? " selected" : "") + '>' + esc(t.namn) + '</option>').join("") + '</select>' : "") +
        '<button type="button" class="mknapp primar" data-pltv="laggut">Lägg ut på tavlan' + (nya > 1 ? " (" + nya + " delar)" : "") + '</button></div>' +
        '<p class="hjalp" style="margin:4px 0 0">Blir ett moment med Start- och Klart-post, ansvarigt företag och bemanning. Tavlan ändras inte automatiskt när tidplanen ändras – du väljer här.</p>';
    return html;
}
function plTvKoppla(rot, tp, r) {
    rot.addEventListener("click", (e) => {
        const b = e.target.closest("[data-pltv]"); if (!b) return;
        const typ = b.dataset.pltv, i = +b.dataset.del || 0;
        if (typ === "visa") { stangModal(); return plTvVisa(tp, r, i); }
        if (typ === "laggut") {
            const v = document.getElementById("plTvTavla"), t = state.tavlor.find(x => x.id === (v ? v.value : state.aktiv)) || state.tavlor[0];
            stangModal();
            const n = plTvLaggUt(tp, r, t);
            if (n) status(r.namn + " finns nu på " + t.namn + (n > 1 ? " (" + n + " delar)" : ""));
            return;
        }
        stangModal();
        if (typ === "uppdatera") { let n = 0; plDelar(tp, r).forEach((d, j) => { if (plTvUppdatera(tp, r, j)) n++; }); if (n) status("Tavlan har tidplanens datum."); }
        if (typ === "hamta" && plTvHamta(tp, r, i)) status("Raden har tavlans datum · Ctrl+Z ångrar");
    });
}
function plTvKor(patch) {
    if (!patch || !patch.ok) { if (patch && patch.fel && patch.fel !== "ingen ändring") status(patch.fel.charAt(0).toUpperCase() + patch.fel.slice(1), true); return false; }
    return !!appliceraPatch(patch, { tavla: T(), projekt: state });
}
function plTvLaggUt(tp, r, tavla) {
    if (!tavla || !plKanAndra()) return 0;
    const idx = plTvIndex(), delar = plDelar(tp, r);
    let n = 0;
    delar.forEach((d, i) => {
        if (idx.has(tp.id + "|" + r.id + "|" + i)) return;
        const v = plTvForvantat(tp, r, d, i, delar.length), kedja = "k" + uid();
        const kort = v.start === v.slut
            ? [{ dag: v.start, typ: "produktion", roll: "P", text: v.namn, vem: v.vem, kedja }]
            : [{ dag: v.start, typ: "produktion", roll: "S", text: "Start " + v.namn, vem: v.vem, kedja }, { dag: v.slut, typ: "produktion", roll: "K", text: v.namn + " klart", vem: v.vem, kedja }];
        const patch = opGuideLaggUpp({ kort, text: v.namn, start: v.start, plats: "", bemanning: { behov: v.behov, personer: [] }, grund: [], forval: [], mtrl: [], hinder: [] }, tavla.id);
        if (!patch.ok) return;
        patch.andringar.forEach(c => { if (c.objekt === "kort" && c.varde) c.varde.tp = { tpl: tp.id, rid: r.id, del: i }; });
        if (plTvKor(patch)) { n++; if (typeof logg2 === "function") logg2(tavla, "Lagt ut från tidplanen: " + v.namn + " " + kortDatum(v.start) + (v.slut !== v.start ? "–" + kortDatum(v.slut) : "")); }
    });
    if (n) { plTvCache = null; spara(); foRita(); }
    return n;
}
function plTvUppdatera(tp, r, i) {
    const x = plTvIndex().get(tp.id + "|" + r.id + "|" + i), d = plDelar(tp, r)[i];
    if (!x || !d) return false;
    const bar = x.s || x.p, orsak = "Ändrad i tidplanen";
    let gjort = false;
    if (bar.dag !== d.start) gjort = plTvKor(opFlyttaKort(bar, d.start, orsak)) || gjort;
    if (x.k && x.k.dag !== d.slut) gjort = plTvKor(opFlyttaKort(x.k, d.slut, orsak)) || gjort;
    if (!x.k && d.slut !== d.start) {
        const v = plTvForvantat(tp, r, d, i, plDelar(tp, r).length);
        const p = opNyttKort({ dag: d.slut, typ: "produktion", roll: "K", text: v.namn + " klart", vem: v.vem, kedja: bar.kedja }, x.tavla.id);
        if (p.ok) { p.andringar[0].varde.tp = { tpl: tp.id, rid: r.id, del: i }; gjort = plTvKor(p) || gjort; }
    }
    if (gjort) { plTvCache = null; spara(); foRita(); }
    return gjort;
}
function plTvHamta(tp, r, i) {
    const x = plTvIndex().get(tp.id + "|" + r.id + "|" + i);
    if (!x) return false;
    const bar = x.s || x.p, s = bar.dag, e = x.k ? x.k.dag : bar.dag;
    return !!plTpGor(tp, "tpRad", { rad: { id: r.id, start: s, slut: e } });
}
function plTvVisa(tp, r, i) {
    const x = plTvIndex().get(tp.id + "|" + r.id + "|" + i);
    if (!x) return;
    const k = x.s || x.p || x.k;
    stangTidplan();
    if (window.p4MarkeraNav) window.p4MarkeraNav();
    if (state.aktiv !== x.tavla.id) { state.aktiv = x.tavla.id; spara(); }
    const v = Math.floor((iso2d(k.dag) - iso2d(tavlaStart())) / 864e5 / 7);
    vyOffset = v >= 0 && v < 4 ? 0 : v;
    rita();
    if (typeof visaKort === "function") visaKort(k);
}

// ---------- verktygsraden: Dela, Till tavlan och Resursbehov ----------
function plVerktyg(tp) {
    return '<div class="tp-nav" role="group" aria-label="Plan"><button type="button" data-plverk="dela" title="Dela markerat moment med ett uppehåll">Dela</button>' +
        '<button type="button" data-plverk="tavla" title="Lägg ut markerat moment på fyraveckorstavlan">Till tavlan</button>' +
        '<button type="button" data-plverk="res" title="Bemanning per vecka och yrkesgrupp">Resursbehov</button></div>';
}
function plEfterRita(yta) {
    yta.querySelectorAll("[data-plverk]").forEach(b => b.addEventListener("click", () => {
        const p = foP, tp = plTpAktuell(p); if (!tp) return;
        if (b.dataset.plverk === "res") return plResDialog(tp);
        const r = tp.rader.find(x => x.id === plTpMark);
        if (!r) return status("Markera en rad först (klicka på radnumret).", true);
        if (b.dataset.plverk === "dela") { if (r.typ !== "akt" || !r.start || !r.slut) return status("Bara aktiviteter med start och slut kan delas.", true); return plDelaDialog(tp, r); }
        if (!r.start) return status("Raden behöver ett startdatum innan den kan läggas ut.", true);
        plTpRadDialog(tp, r);
        const tv = document.getElementById("plTvDel"); if (tv) tv.scrollIntoView({ block: "nearest" });
    }));
}
// Resursbehov: flest personer en arbetsdag i veckan, per yrkesgrupp (uppehåll räknas inte).
function plResDialog(tp) {
    const behov = new Map(), typer = new Set();
    tp.rader.forEach(r => {
        if (r.typ !== "akt" || !(r.bemanning || []).length) return;
        plDelar(tp, r).forEach(d => {
            for (let dag = d.start, s = 0; dag <= d.slut && s < 4000; dag = plTpPlus(dag, 1), s++) {
                if (!plTpArb(tp, dag)) continue;
                const m = behov.get(dag) || new Map();
                r.bemanning.forEach(b => { m.set(b.typ, (m.get(b.typ) || 0) + b.antal); typer.add(b.typ); });
                behov.set(dag, m);
            }
        });
    });
    if (!behov.size) return modal("Resursbehov", tp.namn, '<p class="hjalp">Ingen aktivitet har bemanning ännu. Öppna Detaljer på en rad och lägg till yrkesgrupper.</p>', [{ txt: "Stäng", primar: true, fn: stangModal }]);
    const veckor = new Map();
    [...behov.keys()].sort().forEach(dag => {
        const v = plTpvMandag(dag), m = veckor.get(v) || new Map();
        behov.get(dag).forEach((n, typ) => m.set(typ, Math.max(m.get(typ) || 0, n)));
        veckor.set(v, m);
    });
    const kol = [...typer].sort((a, b) => plResNamn(a).localeCompare(plResNamn(b), "sv"));
    const kap = (id) => ((state.resurser && state.resurser.personer) || []).filter(x => x.kategoriId === id && x.aktiv !== false).length;
    modal("Resursbehov", tp.namn + " · flest personer en arbetsdag i veckan",
        '<div class="pl-tp-restab"><table><thead><tr><th>Vecka</th>' + kol.map(id => '<th>' + esc(plResNamn(id)) + (kap(id) ? ' <small>(' + kap(id) + ')</small>' : "") + '</th>').join("") + '</tr></thead><tbody>' +
        [...veckor].map(([v, m]) => '<tr><td>v ' + foVecka(v) + ' <small>' + foDatumKort(v) + '</small></td>' + kol.map(id => { const n = m.get(id) || 0; return '<td' + (kap(id) && n > kap(id) ? ' class="over" title="Fler än de ' + kap(id) + ' i resursbanken"' : "") + '>' + (n || "") + '</td>'; }).join("") + '</tr>').join("") +
        '</tbody></table></div><p class="hjalp" style="margin:8px 0 0">Siffran inom parentes är antalet aktiva personer i yrkesgruppen i resursbanken. Fler än så markeras.</p>',
        [{ txt: "Stäng", primar: true, fn: stangModal }]);
}

// ---------- tavlor per tidplan ----------
function plTavlorFalt(tp) {
    const t = plTavla(), valda = tp ? (Array.isArray(tp.tavlor) ? tp.tavlor : []) : (t ? [t.id] : []);
    const alla = !valda.length;
    return '<div class="falt"><label>Syns på tavlor</label><div class="pl-tpt" id="plTpTavlor">' +
        state.tavlor.map(x => '<label class="fo-kryss"><input type="checkbox" data-pltavla="' + esc(x.id) + '"' + (alla || valda.includes(x.id) ? " checked" : "") + '> ' + esc(x.namn || "Tavla") + '</label>').join("") +
        '</div><small class="hjalp">Tidplanen visas under Tidplan på de tavlor som är ikryssade. Alla ikryssade = alla tavlor, även nya.</small></div>';
}
function plTavlorLas() {
    const rutor = [...document.querySelectorAll("#plTpTavlor [data-pltavla]")];
    if (!rutor.length) return undefined;
    const valda = rutor.filter(c => c.checked).map(c => c.dataset.pltavla);
    if (!valda.length) return null;                  // ingen vald: operationen säger till
    return valda.length === rutor.length ? [] : valda; // alla = tom lista = alla tavlor, även nya
}
(function () {
    const ny = FO_OPS.tpNy, inst = FO_OPS.tpInst;
    FO_OPS.tpNy = (p, a, ctx) => {
        foKrav(a.tavlor !== null, "Välj minst en tavla.");
        const tp = ny(p, a, ctx);
        if (tp) tp.tavlor = Array.isArray(a.tavlor) ? a.tavlor.filter(id => state.tavlor.some(t => t.id === id)) : (plTavla() ? [plTavla().id] : []);
        return tp;
    };
    FO_OPS.tpInst = (p, a, ctx) => {
        foKrav(a.tavlor !== null, "Välj minst en tavla.");
        const r = inst(p, a, ctx);
        if (Array.isArray(a.tavlor)) { const tp = plTp(p, a.id); if (tp) tp.tavlor = a.tavlor.filter(id => state.tavlor.some(t => t.id === id)); }
        return r;
    };
})();

// ---------- den gamla tidplanen (p.tidplan) blir nya tidplaner, en gång ----------
// Varje gammal tidplan får id "m_" + det gamla id:t, så två datorer kan inte skapa den två gånger.
// Den gamla datan ändras inte. Tavla: den vars namn innehåller tidplanens namn, annars den aktiva.
function plFlyttaGamla() {
    const gammal = state && state.tidplan;
    if (!gammal || !Array.isArray(gammal.aktiviteter) || !gammal.aktiviteter.length) return 0;
    if (!Array.isArray(state.tidplaner)) state.tidplaner = [];
    const planer = [{ id: "", namn: "Huvudtidplan" }].concat((gammal.planer || []).filter(x => x && x.id).map(x => ({ id: x.id, namn: x.namn || "Tidplan" })));
    const fr = (state.foretag || []).filter(f => f && f.namn);
    const kal = { fria: [] };
    let n = 0;
    planer.forEach(pl => {
        const nyId = "m_" + (pl.id || "huvud");
        if (state.tidplaner.some(t => t.id === nyId)) return;
        const akt = gammal.aktiviteter.filter(a => a && (a.tpid || "") === pl.id);
        if (!akt.length) return;
        // trädordning: föräldrar före barn, syskon i sin ordning
        const rader = [];
        const lagg = (foralder, niva) => akt.filter(a => (a.foralder || null) === foralder).sort((a, b) => (a.ordning || 0) - (b.ordning || 0)).forEach(a => {
            const per = (a.perioder || []).filter(q => q && q.start).slice().sort((x, y) => x.start < y.start ? -1 : 1);
            const start = per.length ? per[0].start : "";
            const sista = per[per.length - 1];
            const slut = sista ? plTpSlutAv(kal, sista.start, Math.max(1, +sista.arbDagar || 1)) : "";
            const ftg = a.ansvarig ? fr.find(f => f.namn.toLowerCase() === String(a.ansvarig).trim().toLowerCase()) : null;
            rader.push({ id: "m" + a.id, namn: String(a.namn || "Aktivitet").slice(0, 200), niva: Math.min(6, niva), typ: "akt", start, slut,
                ansv: ftg ? { disc: ftg.id } : null, aktiv: false, resultat: "", fore: [], farg: "", bank: "" });
            lagg(a.id, niva + 1);
        });
        lagg(null, 0);
        const tavla = state.tavlor.find(t => pl.namn && String(t.namn || "").toLowerCase().includes(pl.namn.toLowerCase())) || plTavla() || state.tavlor[0];
        state.tidplaner.push({ id: nyId, namn: pl.namn, typ: "klassisk", lage: "utkast", revPagar: false, rader, gallande: null, revisioner: [], uppf: {}, uhist: [], fria: [],
            omplanering: "forslag", skapad: foNu(), av: foJagId(), andrad: foNu(), fmt: {}, legend: [], perioder: [], vyer: [], tavlor: tavla ? [tavla.id] : [], flyttadFran: pl.id || "huvud" });
        n++;
    });
    if (n) spara();
    return n;
}

// ---------- öppna och stänga sidan ----------
function plOppna() {
    if (!state) return;
    ["stangStart", "stangDash", "stangGantt", "stangBackup", "stangHjalp", "stangDagbok", "stangForslag", "stangAnteckningar"].forEach(f => { try { if (typeof window[f] === "function") window[f](); } catch (e) { } });
    try { if (typeof plGammalStang === "function") plGammalStang(); } catch (e) { }
    document.body.classList.remove("p4-kontovy");
    document.body.classList.add("dashlage");
    const yta = plYta();
    if (!yta) return;
    yta.classList.remove("dold");
    if (plKanAndra()) { try { plFlyttaGamla(); } catch (e) { console.warn("Wimo: den gamla tidplanen kunde inte flyttas", e); } }
    foVy = "tidplaner";
    foRita();
    window.scrollTo({ top: 0 });
}
function plStang() {
    const yta = plYta();
    if (!yta || yta.classList.contains("dold")) return;
    yta.classList.add("dold");
    yta.innerHTML = "";          // inga dolda rader kvar som andra sidor kan hitta
    foVy = "";
    let annan = false;
    try { annan = dashOppen() || startOppen() || ganttOppen() || backupOppen() || hjalpOppen() || dagbokOppen() || forslagOppen() || (typeof anteckningarOppen === "function" && anteckningarOppen()) || tidplanOppen(); } catch (e) { }
    if (!annan) document.body.classList.remove("dashlage");
}

// Menyvalet Tidplan öppnar den nya tidplanen; den gamla sidan stängs också när andra sidor öppnas.
const plGammalOppna = typeof oppnaTidplan === "function" ? oppnaTidplan : null;
const plGammalStang = typeof stangTidplan === "function" ? stangTidplan : null;
window.oppnaTidplan = function () { plOppna(); };
window.stangTidplan = function () { try { if (plGammalStang) plGammalStang(); } catch (e) { } plStang(); };
// När projektet ändras (sparat från en annan dator, byte av projekt …) ritas tidplanen om, om man inte skriver i den.
if (typeof rita === "function") {
    const plGammalRita = rita;
    window.rita = function () {
        const r = plGammalRita.apply(this, arguments);
        if (plTidplanOppen()) {
            const ae = document.activeElement, yta = plYta();
            const skriver = ae && yta && yta.contains(ae) && ae.closest("input, textarea, select, [contenteditable]");
            if (!skriver && !document.querySelector("#overlay .modal")) foRita();
        }
        return r;
    };
}
// posten på tavlan visar att den kommer från tidplanen
const plGammalKortInfo = typeof window.tpTvKortInfo === "function" ? window.tpTvKortInfo : null;
window.tpTvKortInfo = function (k) {
    if (!k || !k.tp || !k.tp.tpl) return plGammalKortInfo ? plGammalKortInfo(k) : "";
    const tp = (state.tidplaner || []).find(t => t.id === k.tp.tpl && !t.borttagen), r = tp && tp.rader.find(x => x.id === k.tp.rid);
    if (!r) return '<div class="tp-tvfran"><span>Kom från tidplanen (raden finns inte längre)</span></div>';
    const d = plDelar(tp, r)[k.tp.del || 0];
    const x = plTvIndex().get(tp.id + "|" + r.id + "|" + (k.tp.del || 0)) || {}, bar = x.s || x.p, s0 = bar ? bar.dag : "", e0 = x.k ? x.k.dag : s0;
    const skiljer = d && (d.start !== s0 || d.slut !== e0);
    return '<div class="tp-tvfran"><span>Från tidplanen ' + esc(tp.namn) + ': <b>' + esc(r.namn) + '</b>' + (skiljer ? ' · <span class="tp-tvskiljer">tidplanen har ' + kortDatum(d.start) + (d.slut !== d.start ? "–" + kortDatum(d.slut) : "") + '</span>' : "") + '</span>' +
        '<button type="button" class="p4d-lank" data-pltvoppna="' + esc(tp.id + "|" + r.id) + '">Öppna i tidplanen</button></div>';
};
document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-pltvoppna]"); if (!b) return;
    const [tid, rid] = b.dataset.pltvoppna.split("|");
    stangModal();
    plTpVal = tid; plTpMark = rid;
    plOppna();
    setTimeout(() => { const el = document.querySelector('#pltidplan [data-tprad="' + rid + '"]'); if (el) el.scrollIntoView({ block: "center" }); }, 40);
});
window.plTidplanOppen = plTidplanOppen;
window.plOppnaTidplan = plOppna;
window.plStangTidplan = plStang;
window.plFlyttaGamlaTidplaner = plFlyttaGamla;
