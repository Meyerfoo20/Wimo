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
    try { foVyTidplaner(yta); }
    catch (e) { console.error("Wimo tidplan:", e); yta.innerHTML = '<p class="notis rod">Tidplanen kunde inte visas. Ladda om sidan.</p>'; }
    window.scrollTo(sx, sy);
}

/*@@FORMA_TIDPLAN@@*/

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
window.plTidplanOppen = plTidplanOppen;
window.plOppnaTidplan = plOppna;
window.plStangTidplan = plStang;
window.plFlyttaGamlaTidplaner = plFlyttaGamla;
