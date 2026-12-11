/* ======================================================================
   Wimo Plan · Tidplaner – BYGGS AUTOMATISKT, ÄNDRA INTE HÄR.
   Källa: js/forma/fo-tidplan.js (Formas tidplan) + js/app/pl-tidplan-plan.js (Plan-delen).
   Bygg om: python "Claude outputs/bygg-plan-tidplan.py"
   ====================================================================== */
(function () {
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


/* ======================================================================
   Wimo Plan · Tidplaner (steg 7)

   Samma arbetssätt som tidplanen i Wimo Plan: tabell till vänster som
   redigeras direkt i raderna (Enter sparar och går nedåt, Tab åt höger,
   Esc avbryter), Gantt-schema till höger med staplar som dras och
   förlängs, zoom dag/vecka/månad, grupper som fälls ihop, ångra/gör om.
   Formen (CSS-klasserna tp-*) är Plans, datamodellen är helt Formas egen:
   ingen koppling, synkning eller delad data med Wimo Plan.

   Datamodell (p.tidplaner[]):
     { id, namn, typ: "klassisk" | "aktiv", lage: "utkast" | "faststalld", revPagar,
       rader: [...]            arbetsversionen (utkast eller pågående revidering)
       gallande: { rev, tid, av, anledning, andringar, rader }   fastställd, gäller
       revisioner: [ samma form ]                                 alla publicerade
       uppf: { radId: { lage, prognos, utfall, konsekvens, kommentar, tid, av } }
       uhist: [ { rad, text, tid, av } ]  uppföljningens historik
       fria: [iso]  arbetsfria dagar utöver helger
       omplanering: "forslag" | "auto" }
   Rad: { id, namn, niva, typ: "akt" | "mil", start, slut, ansv, aktiv, resultat, fore: [id], farg }
   En rad med rader under sig (högre nivå direkt efter) är en grupp; gruppens datum räknas fram.

   Uppföljning (prognos, utfall, risk) ändrar aldrig fastställda datum.
   Bara projekteringsledare/administratör/superuser ändrar tidplanens innehåll.
   ====================================================================== */

const FO_TP_ANGRA_IK = '<svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7.5 4 3.5 8l4 4"/><path d="M3.5 8h8a5 5 0 0 1 0 10H9"/></svg>';
const FO_TP_GOROM_IK = '<svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m12.5 4 4 4-4 4"/><path d="M16.5 8h-8a5 5 0 0 0 0 10H11"/></svg>';
/* ---------- kalender: arbetsdagar ---------- */
function plTpArb(tp, iso) { const d = new Date(iso + "T12:00:00").getDay(); return d !== 0 && d !== 6 && !(tp.fria || []).includes(iso) && !(tp.perioder || []).some(x => x.fri && iso >= x.fran && iso <= x.till); }
function plTpPlus(iso, n) { const d = new Date(iso + "T12:00:00"); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); }
function plTpNasta(tp, iso, rikt) { let d = iso, n = 0; while (!plTpArb(tp, d) && n++ < 60) d = plTpPlus(d, rikt || 1); return d; }
// längd i arbetsdagar (start och slut räknas med)
function plTpDagar(tp, start, slut) {
    if (!start || !slut || slut < start) return 0;
    let n = 0, d = start, s = 0;
    while (d <= slut && s++ < 4000) { if (plTpArb(tp, d)) n++; d = plTpPlus(d, 1); }
    return n;
}
// slutdatum för en aktivitet som börjar start och tar n arbetsdagar
function plTpSlutAv(tp, start, n) {
    let d = plTpNasta(tp, start, 1), k = 1, s = 0;
    while (k < Math.max(1, n) && s++ < 4000) { d = plTpPlus(d, 1); if (plTpArb(tp, d)) k++; }
    return d;
}
function plTpArbPlus(tp, iso, n) {
    let d = iso, k = 0, s = 0, steg = n < 0 ? -1 : 1;
    while (k < Math.abs(n) && s++ < 4000) { d = plTpPlus(d, steg); if (plTpArb(tp, d)) k++; }
    return d;
}

/* ---------- uppslag ---------- */
function plTp(p, id) { return (p.tidplaner || []).find(t => t.id === id) || null; }
function plTpLedare(p, personId) { return !personId || foKanLeda(p, personId) || foSuper(p, personId); }
// raderna som visas: arbetsversionen under utkast/revidering, annars den fastställda
function plTpVisade(tp) { return tp.lage === "faststalld" && !tp.revPagar && tp.gallande ? tp.gallande.rader : tp.rader; }
function plTpRedigerbar(tp) { return tp.lage === "utkast" || tp.revPagar; }
// grupper och framräknade datum
function plTpStruktur(rader) {
    const ut = rader.map((r, i) => ({ r, i, grupp: !!(rader[i + 1] && (rader[i + 1].niva || 0) > (r.niva || 0)) }));
    for (let i = ut.length - 1; i >= 0; i--) {
        const x = ut[i];
        if (!x.grupp) { x.start = x.r.start; x.slut = x.r.typ === "mil" ? x.r.start : x.r.slut; continue; }
        let s = "", e = "";
        for (let j = i + 1; j < ut.length && (ut[j].r.niva || 0) > (x.r.niva || 0); j++) {
            if (ut[j].start && (!s || ut[j].start < s)) s = ut[j].start;
            if (ut[j].slut && (!e || ut[j].slut > e)) e = ut[j].slut;
        }
        x.start = s; x.slut = e;
    }
    return ut;
}

/* ---------- status för en rad i den fastställda tidplanen ----------
   Skiljer på verkliga förseningar och avsaknad av återrapportering. */
const FO_TP_LAGE = {
    klar: { namn: "Klar", kl: "klar" }, plan: { namn: "Enligt plan", kl: "besvarad" }, ej: { namn: "Ej bedömd", kl: "fo-tp-ej" },
    risk: { namn: "Risk för försening", kl: "ofullstandig" }, sen: { namn: "Konstaterad försening", kl: "obesvarad fo-tp-sen" },
    passerad: { namn: "Passerat – ej bekräftad", kl: "ofullstandig fo-tp-pass" }
};
const FO_TP_KONS = { "": "Konsekvens ej bedömd", ingen: "Ingen bedömd följdpåverkan", hanterbar: "Påverkan finns men hanterbar", risk: "Risk för påverkan på viktig leverans" };
function plTpStatus(tp, rad, idag) {
    const u = (tp.uppf || {})[rad.id] || {};
    if (u.utfall) return "klar";
    if (u.lage === "sen") return "sen";
    const slut = rad.typ === "mil" ? rad.start : rad.slut;
    if (slut && slut < (idag || foIdag())) return "passerad";
    if (u.lage === "risk" || (u.prognos && slut && u.prognos > slut)) return "risk";
    if (u.lage === "plan") return "plan";
    return "ej";
}
// Leveranser: aktiva rader i den fastställda tidplanen (eller alla rader i en aktiv tidplan som har ansvarig)
function plTpLeveranser(p, idag) {
    idag = idag || foIdag();
    const ut = [];
    (p.tidplaner || []).forEach(tp => {
        if (tp.borttagen || !tp.gallande) return;
        plTpStruktur(tp.gallande.rader).forEach(x => {
            if (x.grupp || !(x.r.aktiv || (tp.typ === "aktiv" && x.r.ansv))) return;
            const slut = x.r.typ === "mil" ? x.r.start : x.r.slut;
            ut.push({ tp, rad: x.r, slut, status: plTpStatus(tp, x.r, idag), u: (tp.uppf || {})[x.r.id] || {} });
        });
    });
    return ut;
}

/* ---------- operationer ---------- */
function plTpKravLeda(p, ctx) { foKrav(plTpLedare(p, ctx.av), "Du kan bara läsa i det här projektet. Den som får redigera projektet ändrar tidplanen."); }
function plTpKravRedig(tp) { foKrav(tp, "Tidplanen finns inte."); foKrav(plTpRedigerbar(tp), "Tidplanen är fastställd. Starta en revidering för att ändra den."); }
function plTpRensaRad(r) {
    const ut = { id: r.id, namn: String(r.namn || "").trim().slice(0, 200), niva: Math.max(0, Math.min(6, +r.niva || 0)), typ: r.typ === "mil" ? "mil" : "akt",
        start: r.start || "", slut: r.typ === "mil" ? "" : r.slut || "", ansv: r.ansv || null, aktiv: !!r.aktiv, resultat: String(r.resultat || "").slice(0, 300),
        fore: Array.isArray(r.fore) ? r.fore.filter(Boolean).slice(0, 20) : [], farg: r.farg || "", bank: r.bank || "" };
    if (ut.start && ut.slut && ut.slut < ut.start) ut.slut = ut.start;
    plRensaExtra(r, ut);
    return ut;
}
function plTpJamfor(fore, efter) {
    const a = new Map((fore || []).map(r => [r.id, r])), b = new Map((efter || []).map(r => [r.id, r])), ut = [];
    efter.forEach(r => { if (!a.has(r.id)) ut.push("Ny: " + r.namn); });
    (fore || []).forEach(r => { if (!b.has(r.id)) ut.push("Borttagen: " + r.namn); });
    efter.forEach(r => {
        const g = a.get(r.id);
        if (!g) return;
        if (g.start !== r.start || g.slut !== r.slut) ut.push(r.namn + ": " + (g.start || "–") + "–" + (g.slut || g.start || "–") + " → " + (r.start || "–") + "–" + (r.slut || r.start || "–"));
        else if (g.namn !== r.namn) ut.push("Nytt namn: " + g.namn + " → " + r.namn);
        else if (JSON.stringify(g.ansv) !== JSON.stringify(r.ansv)) ut.push(r.namn + ": ny ansvarig");
    });
    return ut;
}
/* ---------- formatering (Marcus 7b, steg B) ----------
   Gemensam för tidplanen: tp.fmt = { radId: { fyll, monster, mf, kc, kt } } och tp.legend = [ { id, fyll, monster, mf, text } ].
   Ligger bredvid raderna (inte på dem) så att äldre klienter aldrig rensar bort den när de ändrar en rad.
   Ändrar aldrig datum, varaktighet eller revisioner. */
const FO_TPF_MONSTER = [["solid", "Solid"], ["dh", "Diagonal höger"], ["dv", "Diagonal vänster"], ["kryss", "Kryss"], ["hor", "Horisontell"], ["ver", "Vertikal"], ["prick", "Prickar"], ["rut", "Rutnät"], ["ofylld", "Ofylld"]];
const FO_TPF_HEX = /^#[0-9a-f]{6}$/i;
function plTpFmtRensa(f) {
    if (!f || typeof f !== "object") return null;
    const ut = {};
    if (FO_TPF_HEX.test(f.fyll || "")) ut.fyll = f.fyll.toLowerCase();
    if (FO_TPF_MONSTER.some(m => m[0] === f.monster) && f.monster !== "solid") ut.monster = f.monster;
    if (FO_TPF_HEX.test(f.mf || "")) ut.mf = f.mf.toLowerCase();
    if (FO_TPF_HEX.test(f.kc || "")) ut.kc = f.kc.toLowerCase();
    if ([2, 3].includes(+f.kt)) ut.kt = +f.kt;
    return Object.keys(ut).length ? ut : null;
}
function plTpPerRensa(lista) {
    return (Array.isArray(lista) ? lista : []).slice(0, 60).map(x => {
        x = x || {}; const iso = /^\d{4}-\d{2}-\d{2}$/;
        if (!iso.test(x.fran || "") || !iso.test(x.till || "")) return null;
        const ut = { id: String(x.id || foId()).slice(0, 40), namn: String(x.namn || "").trim().slice(0, 60) || "Ledig period", fran: x.fran <= x.till ? x.fran : x.till, till: x.fran <= x.till ? x.till : x.fran, fri: !!x.fri };
        if (FO_TPF_HEX.test(x.fyll || "")) ut.fyll = x.fyll.toLowerCase();
        if (FO_TPF_MONSTER.some(m => m[0] === x.monster) && x.monster !== "solid" && x.monster !== "ofylld") ut.monster = x.monster;
        return ut;
    }).filter(Boolean).sort((a, b) => a.fran < b.fran ? -1 : 1);
}
function plTpRevBet(n) { return n < 26 ? String.fromCharCode(65 + n) : "R" + (n + 1); }
Object.assign(FO_OPS, {
    tpNy(p, a, ctx) {
        plTpKravLeda(p, ctx);
        const namn = String(a.namn || "").trim();
        foKrav(namn, "Ge tidplanen ett namn.");
        if (!Array.isArray(p.tidplaner)) p.tidplaner = [];
        if (p.tidplaner.some(t => t.id === a.id)) return null;
        const kalla = a.kopiaAv ? plTp(p, a.kopiaAv) : null;
        // kopia av en tidigare tidplan: nya id, inga uppföljningsuppgifter eller revisioner följer med
        const idKarta = {};
        const rader = kalla ? plTpVisade(kalla).map(r => { const n = Object.assign({}, r, { id: foId() }); idKarta[r.id] = n.id; return n; }) : [];
        rader.forEach(r => { r.fore = (r.fore || []).map(f => idKarta[f]).filter(Boolean); });
        const fmt = {}; if (kalla && kalla.fmt) Object.keys(kalla.fmt).forEach(id => { if (idKarta[id]) fmt[idKarta[id]] = Object.assign({}, kalla.fmt[id]); });
        const tp = { id: a.id, namn, typ: a.typ === "aktiv" ? "aktiv" : "klassisk", lage: "utkast", revPagar: false, rader, gallande: null, revisioner: [],
            uppf: {}, uhist: [], fria: kalla ? (kalla.fria || []).slice() : [], omplanering: "forslag", skapad: ctx.tid, av: ctx.av, andrad: ctx.tid,
            fmt, legend: kalla && kalla.legend ? JSON.parse(JSON.stringify(kalla.legend)) : [],
            perioder: kalla && kalla.perioder ? JSON.parse(JSON.stringify(kalla.perioder)) : [], vyer: kalla && kalla.vyer ? JSON.parse(JSON.stringify(kalla.vyer)) : [] };
        if (/^\d{4}-\d{2}-\d{2}$/.test(a.start || "")) tp.start = a.start;
        p.tidplaner.push(tp);
        foLogg(p, ctx, tp.id, "Tidplanen " + namn + " skapades" + (kalla ? " som kopia av " + kalla.namn : ""));
        return tp;
    },
    tpInst(p, a, ctx) {
        plTpKravLeda(p, ctx);
        const tp = plTp(p, a.id); foKrav(tp, "Tidplanen finns inte.");
        if (a.namn !== undefined) { foKrav(String(a.namn).trim(), "Ge tidplanen ett namn."); tp.namn = String(a.namn).trim(); }
        if (a.typ !== undefined) tp.typ = a.typ === "aktiv" ? "aktiv" : "klassisk";
        if (a.fria !== undefined) tp.fria = (a.fria || []).filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d)).sort();
        if (a.perioder !== undefined) tp.perioder = plTpPerRensa(a.perioder);
        if (a.start !== undefined) { if (/^\d{4}-\d{2}-\d{2}$/.test(a.start || "")) tp.start = a.start; else delete tp.start; }
        if (a.omplanering !== undefined) tp.omplanering = a.omplanering === "auto" ? "auto" : "forslag";
        if (a.borttagen !== undefined) { foKrav(!a.borttagen || String(a.orsak || "").trim(), "Ange varför."); tp.borttagen = a.borttagen ? { orsak: a.orsak, tid: ctx.tid, av: ctx.av } : null; }
        tp.andrad = ctx.tid;
        foLogg(p, ctx, tp.id, "Tidplanen " + tp.namn + " ändrades");
    },
    // en rad: ny eller ändrad (arbetsversionen)
    tpRad(p, a, ctx) {
        plTpKravLeda(p, ctx);
        const tp = plTp(p, a.tid); plTpKravRedig(tp);
        const i = tp.rader.findIndex(r => r.id === a.rad.id);
        if (i >= 0) {
            const ny = plTpRensaRad(Object.assign({}, tp.rader[i], a.rad));
            if (JSON.stringify(ny) === JSON.stringify(tp.rader[i])) return null;
            tp.rader[i] = ny;
        } else {
            const ny = plTpRensaRad(a.rad);
            foKrav(ny.namn, "Skriv vad aktiviteten heter.");
            const e = a.efter ? tp.rader.findIndex(r => r.id === a.efter) : -1;
            tp.rader.splice(e >= 0 ? e + 1 : tp.rader.length, 0, ny);
        }
        tp.andrad = ctx.tid;
        return tp.rader.find(r => r.id === a.rad.id);
    },
    tpRader(p, a, ctx) {
        // flera nya rader på en gång (aktivitetsbanken, inklistring)
        plTpKravLeda(p, ctx);
        const tp = plTp(p, a.tid); plTpKravRedig(tp);
        const nya = (a.rader || []).map(plTpRensaRad).filter(r => r.namn && !tp.rader.some(x => x.id === r.id));
        if (!nya.length) return null;
        const e = a.efter ? tp.rader.findIndex(r => r.id === a.efter) : -1;
        tp.rader.splice(e >= 0 ? e + 1 : tp.rader.length, 0, ...nya);
        tp.andrad = ctx.tid;
        return nya.length;
    },
    tpTaBort(p, a, ctx) {
        plTpKravLeda(p, ctx);
        const tp = plTp(p, a.tid); plTpKravRedig(tp);
        const ids = new Set(a.ids || []);
        const fore = tp.rader.length;
        tp.rader = tp.rader.filter(r => !ids.has(r.id));
        tp.rader.forEach(r => { r.fore = (r.fore || []).filter(f => !ids.has(f)); });
        if (tp.rader.length === fore) return null;
        tp.andrad = ctx.tid;
    },
    // ordning och nivåer (flytta upp/ned, dra in/ut). Alla rader måste vara med.
    tpOrdning(p, a, ctx) {
        plTpKravLeda(p, ctx);
        const tp = plTp(p, a.tid); plTpKravRedig(tp);
        const karta = new Map(tp.rader.map(r => [r.id, r]));
        foKrav((a.ordning || []).length === tp.rader.length && a.ordning.every(x => karta.has(x.id)), "Tidplanen har ändrats. Försök igen.");
        tp.rader = a.ordning.map(x => Object.assign(karta.get(x.id), { niva: Math.max(0, Math.min(6, +x.niva || 0)) }));
        tp.andrad = ctx.tid;
    },
    // ersätt hela arbetsversionen (ångra/gör om)
    // formatering av en eller flera rader (null = standard). Projekteringsledaren, även i en fastställd tidplan.
    tpFormat(p, a, ctx) {
        plTpKravLeda(p, ctx);
        const tp = plTp(p, a.tid); foKrav(tp, "Tidplanen finns inte.");
        const fore = JSON.stringify(tp.fmt || {}), finns = new Set(tp.rader.concat(tp.gallande ? tp.gallande.rader : []).map(r => r.id));
        const fmt = Object.assign({}, tp.fmt || {});
        if (a.alla && typeof a.alla === "object") { Object.keys(fmt).forEach(k => delete fmt[k]); Object.keys(a.alla).forEach(id => { const f = plTpFmtRensa(a.alla[id]); if (f && finns.has(id)) fmt[id] = f; }); }
        else if (a.per && typeof a.per === "object") Object.keys(a.per).filter(id => finns.has(id)).forEach(id => { const f = plTpFmtRensa(a.per[id]); if (f) fmt[id] = f; else delete fmt[id]; });
        else (a.ids || []).filter(id => finns.has(id)).forEach(id => { const f = plTpFmtRensa(a.fmt); if (f) fmt[id] = f; else delete fmt[id]; });
        if (JSON.stringify(fmt) === fore) return null;
        tp.fmt = fmt; tp.andrad = ctx.tid;
        return true;
    },
    // teckenförklaring: projektets egen betydelse av färger och mönster
    tpLegend(p, a, ctx) {
        plTpKravLeda(p, ctx);
        const tp = plTp(p, a.tid); foKrav(tp, "Tidplanen finns inte.");
        const poster = (Array.isArray(a.poster) ? a.poster : []).slice(0, 40).map(x => Object.assign({ id: String(x.id || foId()).slice(0, 40), text: String(x.text || "").trim().slice(0, 80) }, plTpFmtRensa(x) || {}))
            .filter(x => x.text || x.fyll || x.monster);
        if (JSON.stringify(poster) === JSON.stringify(tp.legend || [])) return null;
        tp.legend = poster; tp.andrad = ctx.tid;
        foLogg(p, ctx, tp.id, "Teckenförklaringen i " + tp.namn + " ändrades");
        return true;
    },
    // gemensamma vyer: projekteringsledaren delar visningar med projektgruppen. Ingen revision.
    tpVyer(p, a, ctx) {
        plTpKravLeda(p, ctx);
        const tp = plTp(p, a.tid); foKrav(tp, "Tidplanen finns inte.");
        let std = false;
        const vyer = (Array.isArray(a.vyer) ? a.vyer : []).slice(0, 30).map(x => {
            const namn = String((x || {}).namn || "").trim().slice(0, 60), d = x && x.d && typeof x.d === "object" ? JSON.parse(JSON.stringify(x.d)) : null;
            if (!namn || !d || JSON.stringify(d).length > 8000) return null;
            const ut = { id: String(x.id || foId()).slice(0, 40), namn, d };
            if (x.std && !std) { ut.std = true; std = true; }
            return ut;
        }).filter(Boolean);
        if (JSON.stringify(vyer) === JSON.stringify(tp.vyer || [])) return null;
        tp.vyer = vyer; tp.andrad = ctx.tid;
        foLogg(p, ctx, tp.id, "Gemensamma vyer i " + tp.namn + " ändrades");
        return true;
    },
    tpErsatt(p, a, ctx) {
        plTpKravLeda(p, ctx);
        const tp = plTp(p, a.tid); plTpKravRedig(tp);
        tp.rader = (a.rader || []).map(plTpRensaRad);
        tp.andrad = ctx.tid;
    },
    tpPublicera(p, a, ctx) {
        plTpKravLeda(p, ctx);
        const tp = plTp(p, a.tid); plTpKravRedig(tp);
        foKrav(tp.rader.length, "Tidplanen är tom.");
        foKrav(!tp.gallande || String(a.anledning || "").trim(), "Ange anledningen till revideringen.");
        const andringar = tp.gallande ? plTpJamfor(tp.gallande.rader, tp.rader) : [];
        const rev = { rev: plTpRevBet(tp.revisioner.length), tid: ctx.tid, av: ctx.av, anledning: String(a.anledning || "").trim() || "Första fastställda versionen",
            andringar, rader: JSON.parse(JSON.stringify(tp.rader)) };
        tp.revisioner.push(rev);
        tp.gallande = rev;
        tp.lage = "faststalld"; tp.revPagar = false; tp.andrad = ctx.tid;
        foLogg(p, ctx, tp.id, tp.namn + " fastställdes, revision " + rev.rev);
        return rev;
    },
    tpRevidera(p, a, ctx) {
        plTpKravLeda(p, ctx);
        const tp = plTp(p, a.tid); foKrav(tp && tp.lage === "faststalld" && !tp.revPagar, "Tidplanen kan inte revideras nu.");
        tp.revPagar = true;
        tp.rader = JSON.parse(JSON.stringify(tp.gallande.rader));
        tp.andrad = ctx.tid;
        foLogg(p, ctx, tp.id, "Revidering av " + tp.namn + " påbörjad");
    },
    tpAvbrytRev(p, a, ctx) {
        plTpKravLeda(p, ctx);
        const tp = plTp(p, a.tid); foKrav(tp && tp.revPagar, "Ingen revidering pågår.");
        tp.revPagar = false;
        tp.rader = JSON.parse(JSON.stringify(tp.gallande.rader));
        foLogg(p, ctx, tp.id, "Revideringen av " + tp.namn + " avbröts");
    },
    // Uppföljning: prognos, utfall, risk, konsekvens. Ändrar aldrig fastställda datum.
    tpUppf(p, a, ctx) {
        const tp = plTp(p, a.tid); foKrav(tp && tp.gallande, "Tidplanen är inte fastställd än.");
        const rad = tp.gallande.rader.find(r => r.id === a.rad); foKrav(rad, "Aktiviteten finns inte i den fastställda tidplanen.");
        if (a.konsekvens !== undefined) plTpKravLeda(p, ctx);
        if (!tp.uppf) tp.uppf = {};
        const u = Object.assign({}, tp.uppf[a.rad] || {}), andr = [];
        if (a.lage !== undefined && a.lage !== (u.lage || "")) { u.lage = ["plan", "risk", "sen"].includes(a.lage) ? a.lage : ""; andr.push(u.lage ? FO_TP_LAGE[u.lage].namn : "Bedömning borttagen"); }
        if (a.prognos !== undefined && a.prognos !== (u.prognos || "")) { u.prognos = a.prognos || ""; andr.push("Prognos " + (u.prognos || "borttagen")); }
        if (a.utfall !== undefined && a.utfall !== (u.utfall || "")) { u.utfall = a.utfall || ""; andr.push(u.utfall ? "Genomförd " + u.utfall : "Genomförd borttagen"); }
        if (a.konsekvens !== undefined && a.konsekvens !== (u.konsekvens || "")) { u.konsekvens = a.konsekvens || ""; andr.push(FO_TP_KONS[u.konsekvens]); }
        if (a.kommentar !== undefined && String(a.kommentar).trim() !== (u.kommentar || "")) { u.kommentar = String(a.kommentar).trim(); if (u.kommentar) andr.push("”" + u.kommentar + "”"); }
        if (!andr.length) return null;
        u.tid = ctx.tid; u.av = ctx.av;
        tp.uppf[a.rad] = u;
        if (!Array.isArray(tp.uhist)) tp.uhist = [];
        tp.uhist.push({ rad: a.rad, text: andr.join(", "), tid: ctx.tid, av: ctx.av });
        if (tp.uhist.length > 2000) tp.uhist = tp.uhist.slice(-2000);
        return u;
    },
    // projektets egna aktiviteter i banken (massimport eller "spara till banken")
    tpBank(p, a, ctx) {
        plTpKravLeda(p, ctx);
        if (!Array.isArray(p.tpBank)) p.tpBank = [];
        const nya = (a.rader || []).map(r => ({ id: r.id || foId(), kalla: "projekt", kat: String(r.kat || "Egna aktiviteter").trim().slice(0, 80), namn: String(r.namn || "").trim().slice(0, 200),
            disc: String(r.disc || "").trim().slice(0, 12), skede: String(r.skede || "").trim().toUpperCase().slice(0, 4), dagar: Math.max(0, Math.min(500, +r.dagar || 0)), resultat: String(r.resultat || "").trim().slice(0, 200) }))
            .filter(r => r.namn && !p.tpBank.some(x => x.namn.toLowerCase() === r.namn.toLowerCase() && x.kat === r.kat));
        if (a.taBort) p.tpBank = p.tpBank.filter(x => !a.taBort.includes(x.id));
        if (!nya.length && !a.taBort) return null;
        p.tpBank.push(...nya);
        if (nya.length) foLogg(p, ctx, "", nya.length + " aktiviteter sparades i projektets aktivitetsbank");
        return nya.length;
    }
});
// Läsare får bara läsa; uppföljning (tpUppf) får alla som kan skriva i projektet.
if (typeof FO_AVIS_HAKAR !== "undefined") Object.assign(FO_AVIS_HAKAR, {
    tpPublicera(p, a, ctx, rev) {
        const tp = plTp(p, a.tid);
        if (!rev || !tp) return;
        const till = p.personer.filter(x => x.aktiv !== false).map(x => x.id);
        foAvisera(p, ctx, "tidplan", { typ: "tidplan", id: tp.id }, till, (tp.revisioner.length > 1 ? "Reviderad tidplan: " : "Ny fastställd tidplan: ") + tp.namn + " rev " + rev.rev +
            (rev.andringar.length ? " – " + rev.andringar.length + " ändringar" : ""));
    },
    tpUppf(p, a, ctx, u) {
        const tp = plTp(p, a.tid);
        if (!u || !tp || !(a.lage === "risk" || a.lage === "sen")) return;
        const rad = tp.gallande.rader.find(r => r.id === a.rad);
        const leda = p.personer.filter(x => x.aktiv !== false && (foKanLeda(p, x.id) || foSuper(p, x.id))).map(x => x.id);
        foAvisera(p, ctx, "tidplan_risk", { typ: "tidplan", id: tp.id }, leda, (a.lage === "sen" ? "Försening rapporterad: " : "Risk rapporterad: ") + (rad ? rad.namn : "") + " (" + tp.namn + ")");
    }
});
if (typeof FO_AVIS_TYPER !== "undefined") Object.assign(FO_AVIS_TYPER, {
    tidplan: { namn: "Fastställd eller reviderad tidplan", mejl: "daglig" },
    tidplan_risk: { namn: "Rapporterad leveransrisk", mejl: "direkt" },
    leverans: { namn: "Kommande leveranser", mejl: "daglig", agera: true }
});

/* ======================= vyn ======================= */
const FO_TP_ZOOM = { dag: { dw: 34, namn: "Dag" }, vecka: { dw: 20, namn: "Vecka" }, manad: { dw: 7, namn: "Månad" } };
/* ---------- visning av tidplanen (Marcus 7b, steg A) ----------
   Allt här är personlig visning och sparas bara i webbläsaren (wimo_forma_tpvy).
   Ingenting ändrar tidplanens datum, varaktighet, arbetskalender eller revisioner. */
const FO_TPV_LS = "wimo_plan_tpvy";
const FO_TPV_SKALOR = {
    dag: { namn: "Dag", dw: 30, rub: { manad: 1, vecka: 1, datum: 1, veckodag: 1 } },
    vecka: { namn: "Vecka", dw: 9, rub: { ar: 1, manad: 1, vecka: 1 } },
    manad: { namn: "Månad", dw: 3.2, rub: { ar: 1, manad: 1 } },
    ar: { namn: "År", dw: 1.1, rub: { ar: 1, kvartal: 1, manad: 1 } }
};
const FO_TPV_NIVAER = [["ar", "År"], ["kvartal", "Kvartal"], ["manad", "Månad"], ["vecka", "Vecka"], ["datum", "Datum"], ["veckodag", "Veckodag"]];
const FO_TPV_TATHET = { kompakt: { namn: "Kompakt", rh: 28, sh: 16 }, normal: { namn: "Normal", rh: 34, sh: 20 }, luftig: { namn: "Luftig", rh: 42, sh: 24 } };
const FO_TPV_STD = { info: { fore: ["nr"], i: ["dgr"], efter: ["namn"] }, auto: "", legend: true, tabell: "full", skala: "", rub: {}, dw: {}, period: "alla", fran: "", till: "", helger: "dolj", roda: true, fria: true, rutnat: "diskret", idag: true, tathet: "kompakt", stapel: "normal", text: "normal", textfarg: "", mil: true, perioder: true, kolOrd: [], kolB: {}, tab: {}, vyId: "" };
const FO_TPV_STAPEL = { lag: { namn: "Låg", f: .7 }, normal: { namn: "Normal", f: 1 }, hog: { namn: "Hög", f: 1.3 } };
const FO_TPV_TEXT = { liten: { namn: "Liten", fs: 12, ifs: 10.5, sfs: 9.5 }, normal: { namn: "Normal", fs: 13, ifs: 11.5, sfs: 10.5 }, stor: { namn: "Stor", fs: 14.5, ifs: 13, sfs: 12 } };
const FO_TPV_TEXTFARG = ["", "#111111", "#55524c", "#2f6db5", "#c23b2b", "#2f7d47"];
const FO_TPV_MAN = ["januari", "februari", "mars", "april", "maj", "juni", "juli", "augusti", "september", "oktober", "november", "december"];
const FO_TPV_VD = ["sön", "mån", "tis", "ons", "tor", "fre", "lör"];
let plTpMeny = "";   // vilken utfällbar meny som är öppen (behålls vid omritning)
let plTpMenyScroll = 0; // menyns scrolläge (behålls vid omritning)
// Palett: neutrala plus tolv kulörer i ljus, mellan och mörk ton (Wimos egna, dämpade toner)
const FO_TPF_PALETT = [
    ["#ffffff", "#e7e5e0", "#b9b6ae", "#7d7a73", "#3f3d39", "#111111"],
    ["#cfeeee", "#7fd3d3", "#2a9d9f", "#d6e6f7", "#86b3e6", "#2f6db5"],
    ["#dcdcf5", "#9d9be0", "#4f4aa8", "#ead9f2", "#c29ad8", "#7d3f9e"],
    ["#f7dbe6", "#ec9dbb", "#c2457a", "#f8d6d0", "#ec8f80", "#c23b2b"],
    ["#fbe3c9", "#f5b26b", "#d9731c", "#fdf1bf", "#f4d457", "#c9a20f"],
    ["#e6f2cb", "#b5d77a", "#6f9a2a", "#d3ecd8", "#82c592", "#2f7d47"],
    ["#e8e2c8", "#b9ab78", "#77693a", "#ecdccd", "#c29b77", "#7a5233"]
];
const FO_TPF_AUTO = ["#7fd3d3", "#86b3e6", "#f5b26b", "#b5d77a", "#ec9dbb", "#c29ad8", "#f4d457", "#ec8f80", "#82c592", "#9d9be0", "#c29b77", "#b9b6ae"];
const FO_TPV_INFO = [["nr", "Nr"], ["namn", "Namn"], ["dgr", "Dagar"], ["start", "Start"], ["slut", "Slut"], ["ansv", "Ansvarig"], ["bem", "Bemanning"], ["status", "Status"]];
const FO_TPV_AUTO = [["", "Av – egen formatering"], ["disc", "Företag"], ["grupp", "Aktivitetsgrupp"], ["status", "Status"]];
let plTpMarkade = new Set(), plTpPensel = null;
const FO_TPF_SENAST = "wimo_plan_tpf_senast", FO_TPF_SPARADE = "wimo_plan_tpf_sparade";
// stil för en stapel: CSS-variabler och mönsterklass
function plTpfStil(f) {
    if (!f) return { kl: "", st: "" };
    return { kl: " fmt" + (f.monster ? " m-" + f.monster : ""), st: (f.fyll ? "--fyll:" + f.fyll + ";" : "") + (f.mf ? "--mf:" + f.mf + ";" : "") + (f.kc ? "--kc:" + f.kc + ";" : "") + (f.kt ? "--kt:" + f.kt + "px;" : "") };
}
function plTpv() { return plTpvNorm(foLasLs(FO_TPV_LS, {})); }
// en visning (sparad eller aktuell) läses alltid genom samma kontroll, så att gamla eller felaktiga värden aldrig ger en trasig vy
function plTpvNorm(l) {
    const v = {}; l = l && typeof l === "object" ? l : {};
    Object.keys(FO_TPV_STD).forEach(k => { v[k] = l[k] !== undefined ? JSON.parse(JSON.stringify(l[k])) : JSON.parse(JSON.stringify(FO_TPV_STD[k])); });
    if (!FO_TPV_STAPEL[v.stapel]) v.stapel = "normal";
    if (!FO_TPV_TEXT[v.text]) v.text = "normal";
    if (!FO_TPV_TEXTFARG.includes(v.textfarg)) v.textfarg = "";
    if (!Array.isArray(v.kolOrd)) v.kolOrd = [];
    ["kolB", "tab", "rub", "dw", "info"].forEach(k => { if (!v[k] || typeof v[k] !== "object" || Array.isArray(v[k])) v[k] = JSON.parse(JSON.stringify(FO_TPV_STD[k])); });
    if (!FO_TPV_SKALOR[v.skala]) v.skala = FO_TPV_SKALOR[plTpZoom] ? plTpZoom : "vecka";
    if (!FO_TPV_TATHET[v.tathet]) v.tathet = "kompakt";
    if (!["dolj", "tona", "visa"].includes(v.helger)) v.helger = "dolj";
    if (!["av", "diskret", "tydligt"].includes(v.rutnat)) v.rutnat = "diskret";
    return v;
}
function plTpvSpara(nyc) { const v = Object.assign(plTpv(), nyc); foSkrivLs(FO_TPV_LS, v); plTpZoom = v.skala; return v; }
// Sparade vyer. Mina vyer sparas i webbläsaren, gemensamma vyer i tidplanen (bara projekteringsledaren ändrar dem).
const FO_TPV_VYER_LS = "wimo_plan_tpvyer", plTpvStartad = {};
function plTpvVyLas() {
    const l = foLasLs(FO_TPV_VYER_LS, {}) || {};
    return { vyer: Array.isArray(l.vyer) ? l.vyer.filter(x => x && x.id && x.namn && x.d && typeof x.d === "object") : [], start: typeof l.start === "string" ? l.start : "" };
}
function plTpvVySpara(s) { foSkrivLs(FO_TPV_VYER_LS, s); }
function plTpvRen(d) {
    const v = plTpvNorm(d && d.v); delete v.vyId;
    const f = (d && d.filter) || {};
    return { v, kol: (d && Array.isArray(d.kol) ? d.kol.filter(x => typeof x === "string") : []).sort(), filter: { disc: f.disc || "", min: !!f.min } };
}
function plTpvOgonblick() { return plTpvRen({ v: plTpv(), kol: plTpDoldaKol(), filter: plTpFilter }); }
function plTpvAlla(tp) {
    return ((tp && tp.vyer) || []).map(x => ({ id: "g:" + x.id, rid: x.id, namn: x.namn, d: x.d, gem: true, std: !!x.std }))
        .concat(plTpvVyLas().vyer.map(x => ({ id: "m:" + x.id, rid: x.id, namn: x.namn, d: x.d, gem: false })));
}
function plTpvTillampa(d, id) {
    const r = plTpvRen(d); r.v.vyId = id || "";
    foSkrivLs(FO_TPV_LS, r.v); plTpZoom = r.v.skala;
    foSkrivLs(FO_TP_KOL_LS, r.kol);
    plTpFilter.disc = foP ? plTpDiscLista(r.filter.disc).filter(d => foP.discipliner.some(x => x.id === d)).join(",") : ""; plTpFilter.min = r.filter.min;
    plTpKoppla.scroll = undefined;
}
// effektiv formatering för en rad: automatisk färg (bara visning) eller tidplanens egen formatering
function plTpFmtKalla(p, tp, auto, struktur, idag) {
    const autoKat = {}, autoLista = [], gruppAv = {};
    { let g = []; struktur.forEach(x => { g = g.slice(0, x.r.niva || 0); if (x.grupp) g[x.r.niva || 0] = x.r.id; gruppAv[x.r.id] = g[0] && g[0] !== x.r.id ? g[0] : (x.grupp ? x.r.id : ""); }); }
    const katAv = (x) => {
        const r = x.r, a = r.ansv || {}, per = a.person ? foPerson(p, a.person) : null;
        if (auto === "disc") { const d = a.disc || (per && (per.disc || [])[0]); if (!d) return { k: "", n: "Inget företag" }; const dd = foDisc(p, d); return { k: d, n: dd ? (dd.namn || dd.kod) : "" }; }
        if (auto === "foretag") { const f = per && foForetag(p, per.foretagId); return f ? { k: f.id, n: f.namn } : { k: "", n: "Inget företag" }; }
        if (auto === "grupp") { const g = gruppAv[r.id], gr = g && tp.rader.find(y => y.id === g); return gr ? { k: g, n: gr.namn } : { k: "", n: "Utan grupp" }; }
        if (auto === "status") { const st = plTpStatus(tp, r, idag); return { k: st, n: FO_TP_LAGE[st].namn }; }
        return null;
    };
    const fmtAv = (x) => {
        const egen = (tp.fmt || {})[x.r.id] || null;
        if (!auto || x.grupp || x.r.typ === "mil") return egen;
        const kat = katAv(x); if (!kat) return egen;
        if (!(kat.k in autoKat)) { autoKat[kat.k] = kat.k ? FO_TPF_AUTO[autoLista.length % FO_TPF_AUTO.length] : "#e7e5e0"; autoLista.push({ fyll: autoKat[kat.k], text: kat.n }); }
        return Object.assign({}, egen || {}, { fyll: autoKat[kat.k] });
    };
    return { fmtAv, autoLista };
}
// text före, i och efter stapeln
function plTpInfoText(p, tp, x, falt, nrAv, idag) {
    return falt.map(f => {
        const r = x.r;
        if (f === "nr") return nrAv[r.id];
        if (f === "namn") return r.namn;
        if (f === "dgr") return r.typ === "mil" ? "" : x.start && x.slut ? plTpDagar(tp, x.start, x.slut) : "";
        if (f === "start") return x.start ? foDatumKort(x.start) : "";
        if (f === "slut") return r.typ === "mil" ? "" : x.slut ? foDatumKort(x.slut) : "";
        if (f === "ansv") return r.ansv ? plTpAnsvText(p, r.ansv) : "";
        if (f === "foretag") { const per = r.ansv && r.ansv.person ? foPerson(p, r.ansv.person) : null, ft = per && foForetag(p, per.foretagId); return ft ? ft.namn : ""; }
        if (f === "bem") return plBemText(r);
        if (f === "status") return tp.gallande ? FO_TP_LAGE[plTpStatus(tp, r, idag)].namn : "";
        return "";
    }).filter(t => t !== "" && t !== undefined && t !== null).join(" · ");
}
function plTpvRub(v) { const r = Object.assign({}, FO_TPV_SKALOR[v.skala].rub, (v.rub || {})[v.skala] || {}); Object.keys(r).forEach(k => { if (!r[k]) delete r[k]; }); return r; }
function plTpvDw(v) { return Math.max(0.5, Math.min(60, +((v.dw || {})[v.skala]) || FO_TPV_SKALOR[v.skala].dw)); }
function plTpvMandag(iso) { const d = new Date(iso + "T12:00:00"); d.setDate(d.getDate() - (d.getDay() + 6) % 7); return d.toISOString().slice(0, 10); }
// Röda dagar visas bara (de ändrar inte arbetskalendern). Kräver kalender.js från Plan.
function plTpvRod(iso) { try { return typeof svenskaHelgdagar === "function" ? svenskaHelgdagar(+iso.slice(0, 4)).get(iso) || "" : ""; } catch (e) { return ""; } }
// Antal arbetsdagar från a till b (b räknas, a inte). Negativt om b ligger före a.
function plTpArbMellan(tp, a, b) {
    if (a === b) return 0;
    const steg = b > a ? 1 : -1; let n = 0, d = a;
    for (let s = 0; d !== b && s < 4000; s++) { d = plTpPlus(d, steg); if (plTpArb(tp, d)) n += steg; }
    return n;
}
const FO_TP_FARGER = ["", "bla", "orange", "lila", "rod", "brun"];
let plTpVal = "", plTpZoom = "vecka", plTpIhop = new Set(), plTpMark = "", plTpFilter = { disc: "", min: false, rev: "" }, plTpBankOppen = false;
const plTpAngra = {}, plTpGorOm = {};
function plTpAktuell(p) {
    const l = (p.tidplaner || []).filter(t => !t.borttagen && plSynlig(t));
    if (!l.some(t => t.id === plTpVal)) plTpVal = (l[0] || {}).id || "";
    return plTp(p, plTpVal);
}
function plTpAnsvText(p, ansv) { return ansv ? foPartText(p, ansv) : ""; }
function plTpAnsvDisc(p, ansv) { return !ansv ? "" : ansv.disc ? ansv.disc : ansv.person ? (foPersonDisc(p, ansv.person)[0] || "") : ""; }
// ångra: ögonblicksbild av arbetsversionen före varje ändring
function plTpGor(tp, typ, a, tyst) {
    const fore = typ === "tpFormat" ? { fmt: JSON.stringify(tp.fmt || {}) } : { rader: JSON.stringify(tp.rader) };
    const r = foGor(typ, Object.assign({ tid: tp.id }, a), tyst);
    if (r !== null && r !== undefined && r !== false) {
        (plTpAngra[tp.id] = plTpAngra[tp.id] || []).push(fore);
        if (plTpAngra[tp.id].length > 60) plTpAngra[tp.id].shift();
        plTpGorOm[tp.id] = [];
    }
    return r;
}
function plTpAngraSteg(tp, igen) {
    const fran = igen ? plTpGorOm : plTpAngra, till = igen ? plTpAngra : plTpGorOm;
    const s = (fran[tp.id] || []).pop();
    if (!s) return status(igen ? "Inget att göra om." : "Inget att ångra.");
    if (s.fmt !== undefined) {
        (till[tp.id] = till[tp.id] || []).push({ fmt: JSON.stringify(tp.fmt || {}) });
        foGor("tpFormat", { tid: tp.id, alla: JSON.parse(s.fmt) }, true);
    } else {
        (till[tp.id] = till[tp.id] || []).push({ rader: JSON.stringify(tp.rader) });
        foGor("tpErsatt", { tid: tp.id, rader: JSON.parse(typeof s === "string" ? s : s.rader) }, true);
    }
    status(igen ? "Gjort om." : "Ångrat.");
}

function foVyTidplaner(yta) {
    const p = foP, jag = foJagId(), leda = plTpLedare(p, jag), idag = foIdag();
    const lista = (p.tidplaner || []).filter(t => !t.borttagen && plSynlig(t));
    const tp = plTpAktuell(p);
    if (!tp) {
        yta.innerHTML = foTopp("Tidplaner", "", "forma-tidplaner") + foTomt("Ingen tidplan ännu",
            "Gör tavlans tidplan här: skriv aktiviteter, sätt datum och ansvarigt företag och fastställ när den är klar. En tidplan kan visas på flera tavlor – välj vilka under Inställningar.",
            leda ? '<button type="button" class="p4-btn p4-btn-primar" id="plTpNy">Ny tidplan</button>' : "");
        const b = document.getElementById("plTpNy"); if (b) b.addEventListener("click", plTpNyDialog);
        return;
    }
    if (!plTpvStartad[tp.id]) {
        plTpvStartad[tp.id] = true;
        const sv = plTpvVyLas(), alla = plTpvAlla(tp);
        let vy = sv.start ? alla.find(x => x.id === sv.start) : null;
        if (!vy && !sv.start && foLasLs(FO_TPV_LS, null) === null) vy = alla.find(x => x.std);
        if (vy) plTpvTillampa(vy.d, vy.id);
    }
    const redig = plTpRedigerbar(tp) && leda;
    const visaRev = plTpFilter.rev ? tp.revisioner.find(r => r.rev === plTpFilter.rev) : null;
    const rader = visaRev ? visaRev.rader : plTpVisade(tp);
    const struktur = plTpStruktur(rader);
    const uppfLage = tp.lage === "faststalld" && !tp.revPagar && !visaRev;
    // filter: min disciplin / mina leveranser
    const minaDisc = foPersonDisc(p, jag);
    const synlig = (x) => {
        if (plTpFilter.disc && !x.grupp && !plTpDiscMed(plTpFilter.disc, plTpAnsvDisc(p, x.r.ansv))) return false;
        if (plTpFilter.min && !x.grupp && !(x.r.ansv && (foArPart(p, jag, x.r.ansv) || minaDisc.includes(plTpAnsvDisc(p, x.r.ansv))))) return false;
        return true;
    };
    // hopfällda grupper döljer sina rader
    const dold = new Set();
    struktur.forEach((x, i) => {
        if (x.grupp && plTpIhop.has(x.r.id)) for (let j = i + 1; j < struktur.length && (struktur[j].r.niva || 0) > (x.r.niva || 0); j++) dold.add(j);
    });
    const vis = struktur.filter((x, i) => !dold.has(i) && synlig(x));
    // axel: personliga visningsinställningar (tidsskala, period, helger, zoom)
    const v = plTpv(), rub = plTpvRub(v), visaHelg = v.helger !== "dolj";
    plTpZoom = v.skala;
    const dat = struktur.flatMap(x => [x.start, x.slut]).filter(Boolean).sort();
    let ax0, ax1;
    if (/^v\d+$/.test(v.period)) { ax0 = plTpvMandag(idag); ax1 = plTpPlus(ax0, 7 * +v.period.slice(1) - 1); }
    else if (v.period === "egen" && v.fran && v.till && v.fran <= v.till) { ax0 = v.fran; ax1 = v.till; }
    else {
        ax0 = dat[0] || idag; if (idag < ax0) ax0 = idag;
        ax1 = dat[dat.length - 1] || plTpPlus(idag, 90); if (ax1 < idag) ax1 = idag;
        const marg = { dag: 7, vecka: 14, manad: 28, ar: 60 }[v.skala];
        ax0 = plTpvMandag(plTpPlus(ax0, -marg)); ax1 = plTpPlus(plTpvMandag(plTpPlus(ax1, marg)), 6);
        if (v.skala === "ar") { ax0 = ax0.slice(0, 8) + "01"; }
    }
    const dagar = [], index = {};
    for (let d = ax0, s = 0; d <= ax1 && s < 4000; d = plTpPlus(d, 1), s++) { const w = new Date(d + "T12:00:00").getDay(); if (visaHelg || (w !== 0 && w !== 6)) { index[d] = dagar.length; dagar.push(d); } }
    const dw = plTpvDw(v);
    // hela tidplanen: fyll åtminstone den synliga bredden, så att det inte blir en tom yta till höger
    if (v.period === "alla") {
        const minB = Math.max(600, (window.innerWidth || 1400) - 260) * 0.62;
        for (let d = plTpPlus(dagar[dagar.length - 1], 1), s = 0; dagar.length * dw < minB && s < 4000; d = plTpPlus(d, 1), s++) { const w = new Date(d + "T12:00:00").getDay(); if (visaHelg || (w !== 0 && w !== 6)) { index[d] = dagar.length; dagar.push(d); } }
        ax1 = dagar[dagar.length - 1];
    }
    const bredd = Math.round(dagar.length * dw);
    const kol = (iso, slut) => { let d = iso; for (let s = 0; index[d] === undefined && s < 7; s++) d = plTpPlus(d, slut ? -1 : 1); return index[d] === undefined ? (iso < ax0 ? 0 : dagar.length - 1) : index[d]; };
    const utanfor = (a, b) => (b || a) < dagar[0] || a > dagar[dagar.length - 1];
    // kolumner
    const kolumner = plTpKolumner(v, uppfLage).filter(k => v.tabell === "namn" ? k.id === "nr" || k.id === "namn" : !plTpDoldaKol().includes(k.id));
    const kolMall = kolumner.map(k => v.kolB[k.id] ? v.kolB[k.id] + "px" : k.b).join(" ");
    const kolMin = kolumner.reduce((n, k) => n + (v.kolB[k.id] || k.min), 0);
    const tabB = v.tab[v.tabell === "namn" ? "namn" : "full"];
    const nrAv = {}; struktur.forEach((x, i) => { nrAv[x.r.id] = i + 1; });
    const cell = (x, k) => {
        const r = x.r, e = redig && !(x.grupp && ["start", "slut", "dgr"].includes(k.id)) ? ' tp-e" tabindex="-1' : "";
        if (k.id === "nr") { const ef = (tp.fmt || {})[r.id]; return '<div class="tp-c tp-nr" data-tpnr="' + r.id + '" title="Klicka för att markera. Ctrl/Cmd: flera, Shift: ett intervall.">' + (ef && ef.fyll ? '<span class="tp-farg fo-tpf-prick" style="--fyll:' + ef.fyll + '"></span>' : r.farg ? '<span class="tp-farg tpc-' + r.farg + '"></span>' : "") + nrAv[r.id] + '</div>'; }
        if (k.id === "namn") return '<div class="tp-c' + e + '" data-tpfalt="namn">' + (x.grupp ? '<button type="button" class="tp-ihop" data-tpihop="' + r.id + '" aria-expanded="' + !plTpIhop.has(r.id) + '" aria-label="Fäll ihop eller visa">' + (plTpIhop.has(r.id) ? "▸" : "▾") + '</button>' : "") +
            (r.typ === "mil" ? '<span class="fo-tp-mil" aria-hidden="true">◆</span>' : "") + '<span class="tp-namntext">' + esc(r.namn) + '</span>' + (r.aktiv ? ' <span class="fo-tp-akt" title="Aktiv leverans – bevakas">●</span>' : "") + '</div>';
        if (k.id === "ansv") return '<div class="tp-c' + e + '" data-tpfalt="ansv">' + (r.ansv && r.ansv.disc ? foDiscChip(p, r.ansv.disc) : esc(plTpAnsvText(p, r.ansv))) + '</div>';
        if (k.id === "start") return '<div class="tp-c tp-per' + e + '" data-tpfalt="start">' + (x.start ? foDatumKort(x.start) : "") + '</div>';
        if (k.id === "slut") return '<div class="tp-c tp-per' + e + '" data-tpfalt="slut">' + (r.typ === "mil" ? "" : x.slut ? foDatumKort(x.slut) : "") + '</div>';
        if (k.id === "dgr") return '<div class="tp-c tp-per' + e + '" data-tpfalt="dgr" style="justify-content:flex-end">' + (r.typ === "mil" ? "0" : x.start && x.slut ? plTpDagar(tp, x.start, x.slut) : "") + '</div>';
        if (k.id === "fore") return '<div class="tp-c tp-per' + e + '" data-tpfalt="fore">' + (r.fore || []).map(f => nrAv[f]).filter(Boolean).join(", ") + '</div>';
        if (k.id === "status") {
            if (x.grupp) return '<div class="tp-c"></div>';
            const st = plTpStatus(tp, r, idag), u = (tp.uppf || {})[r.id] || {};
            const visas = r.aktiv || tp.typ === "aktiv" || u.tid;
            return '<div class="tp-c fo-tp-statuscell"><button type="button" class="fo-tp-stat" data-tpuppf="' + r.id + '" title="Rapportera prognos, risk eller genomförd">' +
                (visas || st === "klar" ? '<span class="fo-lage ' + FO_TP_LAGE[st].kl + '"><i aria-hidden="true"></i>' + FO_TP_LAGE[st].namn + '</span>' : '<span class="tp-tom">–</span>') + (u.prognos && st !== "klar" ? ' <small>prog. ' + foDatumKort(u.prognos) + '</small>' : "") + '</button></div>';
        }
        return '<div class="tp-c"></div>';
    };
    const iFokus = (x) => plTpMark === x.r.id || plTpMarkade.has(x.r.id);
    // Minst tio rader att skriva i. De tomma är bara platshållare och sparas inte förrän man skriver något.
    const antalNya = redig ? Math.max(1, 10 - vis.length) : 0;
    const radHtml = vis.map(x => '<div class="tp-rad' + (x.r.farg ? " tpc-" + x.r.farg : "") + (x.r.niva ? " tp-under" : "") + (x.grupp ? " tp-grupp" : "") + (iFokus(x) ? " markerad" : "") +
        '" data-tprad="' + x.r.id + '" style="--niva:' + (x.r.niva || 0) + '">' + kolumner.map(k => cell(x, k)).join("") + '</div>').join("") +
        (redig ? Array.from({ length: antalNya }, (_, k) => '<div class="tp-rad tp-nyrad' + (k ? " tp-platshallare" : "") + '" data-tprad="ny"><div class="tp-c tp-nr">' + (struktur.length + 1 + k) + '</div><div class="tp-c tp-e" tabindex="-1" data-tpfalt="namn"><span class="tp-tom">' + (k ? "" : "Ny aktivitet") + '</span></div>' +
            kolumner.slice(2).map(() => '<div class="tp-c"></div>').join("") + '</div>').join("") : "");
    // kalender: rubriker i valda nivåer (år, kvartal, månad, vecka, datum, veckodag)
    const nivaer = FO_TPV_NIVAER.map(n => n[0]).filter(n => rub[n]);
    if (!nivaer.length) nivaer.push(v.skala === "dag" ? "datum" : v.skala === "vecka" ? "vecka" : "manad");
    const segment = (nyckel) => { const ut = []; dagar.forEach((d, i) => { const k = nyckel(d); if (!ut.length || ut[ut.length - 1].k !== k) ut.push({ k, i0: i, i1: i, d }); else ut[ut.length - 1].i1 = i; }); return ut; };
    const veckoNyckel = d => plTpvMandag(d);
    const etikett = {
        ar: (x, w) => w >= 30 ? x.d.slice(0, 4) : "",
        kvartal: (x, w) => { const q = Math.floor((+x.d.slice(5, 7) - 1) / 3) + 1; return w >= 46 ? "Kv " + q + (rub.ar ? "" : " " + x.d.slice(0, 4)) : w >= 18 ? "K" + q : ""; },
        manad: (x, w) => { const m = FO_TPV_MAN[+x.d.slice(5, 7) - 1]; return w >= 92 && !rub.ar ? m + " " + x.d.slice(0, 4) : w >= 70 ? m : w >= 46 && !rub.ar ? m.slice(0, 3) + " " + x.d.slice(2, 4) : w >= 28 ? m.slice(0, 3) : w >= 10 ? m[0].toUpperCase() : ""; },
        vecka: (x, w) => w >= 34 ? "v " + foVecka(x.d) : w >= 16 ? String(foVecka(x.d)) : "",
        datum: (x, w) => w >= 13 ? String(+x.d.slice(8)) : "",
        veckodag: (x, w) => { const n = FO_TPV_VD[new Date(x.d + "T12:00:00").getDay()]; return w >= 24 ? n : w >= 11 ? n[0].toUpperCase() : ""; }
    };
    const nyckelAv = { ar: d => d.slice(0, 4), kvartal: d => d.slice(0, 4) + "K" + Math.floor((+d.slice(5, 7) - 1) / 3), manad: d => d.slice(0, 7), vecka: veckoNyckel, datum: d => d, veckodag: d => d };
    const RH = 20;
    let huvud = "";
    nivaer.forEach((n, ni) => {
        huvud += '<div class="fo-tpv-hrad n-' + n + '" style="top:' + ni * RH + 'px">' + segment(nyckelAv[n]).map(x => {
            const w = (x.i1 - x.i0 + 1) * dw, wd = new Date(x.d + "T12:00:00").getDay(), dagniva = n === "datum" || n === "veckodag";
            const kl = dagniva ? (x.d === idag ? " idag" : "") + (wd === 0 || wd === 6 ? " helg" : "") + (plTpvRod(x.d) ? " rod" : "") : "";
            const t = etikett[n](x, w);
            return '<span class="fo-tpv-h' + kl + '" style="left:' + Math.round(x.i0 * dw) + 'px;width:' + Math.round(w) + 'px"' + (dagniva && plTpvRod(x.d) ? ' title="' + esc(plTpvRod(x.d)) + '"' : "") + '>' + (t ? '<b>' + t + '</b>' : "") + '</span>';
        }).join("") + '</div>';
    });
    const huvudHojd = Math.max(28, nivaer.length * RH + 2);
    // bakgrund: helger, röda dagar och arbetsfria dagar som ytor; linjer för vecka, månad och år
    let bak = "";
    const ytaBak = (i0, i1, kl, titel) => '<i class="fo-tpv-yta ' + kl + '" style="left:' + Math.round(i0 * dw) + 'px;width:' + Math.max(1, Math.round((i1 - i0 + 1) * dw)) + 'px"' + (titel ? ' title="' + esc(titel) + '"' : "") + '></i>';
    const omraden = (test) => { const ut = []; dagar.forEach((d, i) => { if (test(d)) { if (ut.length && ut[ut.length - 1][1] === i - 1) ut[ut.length - 1][1] = i; else ut.push([i, i]); } }); return ut; };
    if (v.helger === "tona" || v.helger === "visa") omraden(d => { const w = new Date(d + "T12:00:00").getDay(); return w === 0 || w === 6; }).forEach(([a, b]) => { bak += ytaBak(a, b, "helg" + (v.helger === "visa" ? " tydlig" : "")); });
    if (v.roda) omraden(d => !!plTpvRod(d)).forEach(([a, b]) => { bak += ytaBak(a, b, "rod", plTpvRod(dagar[a])); });
    if (v.fria) omraden(d => (tp.fria || []).includes(d)).forEach(([a, b]) => { bak += ytaBak(a, b, "fri", "Arbetsfri dag i tidplanen"); });
    if (v.perioder) (tp.perioder || []).forEach(pr => omraden(d => d >= pr.fran && d <= pr.till).forEach(([a, b]) => {
        bak += '<i class="fo-tpv-yta per' + (pr.monster ? " m-" + pr.monster : "") + '" style="left:' + Math.round(a * dw) + 'px;width:' + Math.max(1, Math.round((b - a + 1) * dw)) + 'px;' + (pr.fyll ? "--fyll:" + pr.fyll : "") + '" title="' + esc(pr.namn + " " + foDatumKort(pr.fran) + " – " + foDatumKort(pr.till) + (pr.fri ? " · arbetsfri" : "")) + '"></i>';
    }));
    if (v.rutnat !== "av") {
        let fore = "";
        dagar.forEach((d, i) => {
            if (!i) { fore = d; return; }
            const ar = d.slice(0, 4) !== fore.slice(0, 4), man = d.slice(0, 7) !== fore.slice(0, 7), vk = plTpvMandag(d) !== plTpvMandag(fore);
            const kl = ar ? "ar" : man ? "man" : vk && dw * 5 >= 14 ? "vk" : "";
            if (kl) bak += '<i class="fo-tpv-linje ' + kl + '" style="left:' + Math.round(i * dw) + 'px"></i>';
            fore = d;
        });
    }
    const bas = tp.revPagar && tp.gallande ? new Map(plTpStruktur(tp.gallande.rader).map(x => [x.r.id, x])) : null;
    // effektiv formatering: automatisk färg (bara visning) eller tidplanens egen formatering
    const auto = v.auto, { fmtAv, autoLista } = plTpFmtKalla(p, tp, auto, struktur, idag);
    const info = Object.assign({ fore: [], i: [], efter: [] }, v.info || {});
    const infoText = (x, falt) => plTpInfoText(p, tp, x, falt, nrAv, idag);
    const stapel = (x) => {
        if (!x.start) return "";
        const r = x.r, u = (tp.uppf || {})[r.id] || {};
        const titel = esc(r.namn) + "\n" + (r.typ === "mil" ? "Milstolpe " + foDatumKort(x.start) : foDatumKort(x.start) + " – " + foDatumKort(x.slut) + " · " + plTpDagar(tp, x.start, x.slut) + " arbetsdagar") + (r.ansv ? "\n" + plTpAnsvText(p, r.ansv) : "");
        let html = "";
        if (bas && bas.has(r.id)) { const b = bas.get(r.id); if (b.start && (b.start !== x.start || b.slut !== x.slut)) { const i0 = kol(b.start), i1 = r.typ === "mil" ? i0 : kol(b.slut, true); html += '<div class="tp-stapel tp-ghost fo-tp-bas" style="left:' + i0 * dw + 'px;width:' + Math.max(dw, (i1 - i0 + 1) * dw) + 'px" title="Fastställd: ' + b.start + "–" + (b.slut || b.start) + '"></div>'; } }
        if (utanfor(x.start, r.typ === "mil" ? x.start : x.slut)) return html;
        const fore = infoText(x, info.fore), efter = infoText(x, info.efter);
        const etik = (txt, kl, xpx) => txt ? '<span class="fo-tpv-info ' + kl + (x.grupp ? " grupp" : "") + '" style="left:' + Math.round(xpx) + 'px">' + esc(txt) + '</span>' : "";
        if (r.typ === "mil" && !v.mil) return html;
        if (r.typ === "mil") { const i0 = kol(x.start), mx = i0 * dw + dw / 2; return html + etik(fore, "fore", mx - 9) + '<div class="fo-tp-milstolpe" style="left:' + mx + 'px" data-tpstapel="' + r.id + '" title="' + titel + '"></div>' + etik(efter, "efter", mx + 10); }
        const i0 = kol(x.start), i1 = kol(x.slut, true), bx = i0 * dw, bw = Math.max(dw, (i1 - i0 + 1) * dw);
        const st = uppfLage ? plTpStatus(tp, r, idag) : "";
        const f = x.grupp ? null : plTpfStil(fmtAv(x)), inne = x.grupp ? "" : infoText(x, info.i);
        const ryms = inne && inne.length * FO_TPV_TEXT[v.text].sfs * .62 + 10 < bw;
        html += etik(fore, "fore", bx - 6) +
            '<div class="tp-stapel' + (x.grupp ? " fo-tp-gstapel" : "") + (f ? f.kl : "") + (st === "sen" || st === "passerad" ? " fo-tp-varn" : "") + '" style="left:' + bx + 'px;width:' + bw + 'px;' + (f ? f.st : "") + '"' +
            (redig && !x.grupp ? ' data-tpstapel="' + r.id + '" tabindex="0"' : "") + ' title="' + titel + '">' + (ryms ? '<span class="tp-dgr">' + esc(inne) + '</span>' : "") +
            (redig && !x.grupp ? '<span class="tp-hand v" data-tphand="v"></span><span class="tp-hand h" data-tphand="h"></span>' : "") + '</div>' +
            etik(inne && !ryms ? (efter ? inne + " · " + efter : inne) : efter, "efter", bx + bw + 6);
        html += plStapelExtra(tp, x, kol, dw, bx, bw);
        if (uppfLage && u.prognos && x.slut && u.prognos !== x.slut) html += '<div class="fo-tp-prog" style="left:' + (kol(u.prognos, true) * dw + dw / 2) + 'px" title="Prognos ' + u.prognos + '"></div>';
        return html;
    };
    const kalRader = vis.map(x => '<div class="tp-kalrad' + (x.r.farg ? " tpc-" + x.r.farg : "") + '" data-tpkal="' + x.r.id + '">' + stapel(x) + '</div>').join("") + Array.from({ length: antalNya }, () => '<div class="tp-kalrad" data-tpspar="ny"></div>').join("");
    const idagX = index[idag] !== undefined ? index[idag] * dw + dw / 2 : (kol(idag)) * dw;
    const visaIdag = v.idag && idag >= dagar[0] && idag <= dagar[dagar.length - 1];
    // topp, val av tidplan och läge
    const lagetext = tp.lage === "utkast" ? '<span class="fo-chip">Utkast</span>' : tp.revPagar ? '<span class="fo-chip fo-tp-revchip">Revidering pågår</span>' :
        '<span class="fo-chip fo-tp-faststalld">Fastställd rev ' + esc(tp.gallande.rev) + '</span>';
    let html = foTopp("Tidplaner", (leda ? '<button class="navknapp" type="button" id="plTpNy">Ny tidplan</button>' : "") +
        '<button class="navknapp" type="button" id="plTpSkriv">PDF</button><button class="navknapp" type="button" id="plTpExport">Excel</button>', "forma-tidplaner");
    html += '<div class="fo-tp-topp"><div class="fo-tp-val">' + (lista.length > 1 ? '<select class="f" id="plTpVal" aria-label="Tidplan">' + lista.map(t => '<option value="' + t.id + '"' + (t.id === tp.id ? " selected" : "") + '>' + esc(t.namn) + '</option>').join("") + '</select>' : '<b class="fo-tp-namn">' + esc(tp.namn) + '</b>') +
        lagetext + '<span class="fo-chip">' + (tp.typ === "aktiv" ? "Aktiv tidplan" : "Klassisk tidplan") + '</span>' + (leda ? '<button type="button" class="p4d-lank" id="plTpInst">Inställningar</button>' : "") + '</div>' +
        '<div class="fo-tp-lagesknappar">' + (leda && tp.lage === "utkast" ? '<button type="button" class="p4-btn p4-btn-primar" id="plTpPubl">Fastställ</button>' : "") +
        (leda && tp.lage === "faststalld" && !tp.revPagar ? '<button type="button" class="p4-btn p4-btn-ljus" id="plTpRev">Revidera</button>' : "") +
        (leda && tp.revPagar ? '<button type="button" class="p4-btn p4-btn-ljus" id="plTpAvbryt">Avbryt revidering</button><button type="button" class="p4-btn p4-btn-primar" id="plTpPubl">Publicera revision</button>' : "") + '</div></div>';
    if (tp.revPagar) html += '<p class="notis fo-tp-notis">Du arbetar i en arbetsversion. Den fastställda tidplanen (rev ' + esc(tp.gallande.rev) + ') gäller tills du publicerar revisionen. Streckade staplar visar de fastställda tiderna.</p>';
    if (!leda && tp.lage === "utkast") html += '<p class="notis fo-tp-notis">Tidplanen är ett utkast och är inte fastställd än.</p>';
    if (visaRev) html += '<p class="notis fo-tp-notis">Du tittar på revision ' + esc(visaRev.rev) + ' från ' + foDatumKort(visaRev.tid) + ' (' + esc(visaRev.anledning) + '). <button type="button" class="p4d-lank" id="plTpRevTill">Visa gällande</button></p>';
    // verktygsrad
    html += '<div class="fo-tp-verktyg">' + plTpVyMeny(tp, leda, v) +
        '<div class="tp-nav" role="group" aria-label="Tidsskala">' + Object.keys(FO_TPV_SKALOR).map(z => '<button type="button" data-tpskala="' + z + '" aria-pressed="' + (v.skala === z) + '" class="' + (v.skala === z ? "vald" : "") + '">' + FO_TPV_SKALOR[z].namn + '</button>').join("") + '</div>' +
        '<div class="tp-nav" role="group" aria-label="Zoom"><button type="button" data-tpzoomsteg="-1" title="Zooma ut" aria-label="Zooma ut">−</button><button type="button" data-tpzoomsteg="1" title="Zooma in" aria-label="Zooma in">+</button>' +
            '<button type="button" id="plTpAnpassa" title="Anpassa perioden till skärmens bredd">Anpassa</button><button type="button" id="plTpIdag">Idag</button></div>' +
        plTpPeriodMeny(v, vis) + plTpVisningMeny(v, rub) + (leda ? plTpFormatMeny(tp) : "") +
        (redig ? '<span class="tp-markdel"></span><div class="tp-nav">' +
            '<button type="button" data-tpverk="akt" title="Ny aktivitet under markerad rad">+ Aktivitet</button><button type="button" data-tpverk="mil" title="Ny milstolpe under markerad rad">+ Milstolpe</button></div>' +
            '<div class="tp-nav" role="group" aria-label="Markerad rad"><button type="button" data-tpverk="ut" title="Dra ut (Alt+←)" aria-label="Dra ut">⇤</button><button type="button" data-tpverk="in" title="Dra in under raden ovanför (Alt+→)" aria-label="Dra in">⇥</button>' +
            '<button type="button" data-tpverk="upp" title="Flytta upp (Alt+↑)" aria-label="Flytta upp">↑</button><button type="button" data-tpverk="ned" title="Flytta ned (Alt+↓)" aria-label="Flytta ned">↓</button>' +
            '<button type="button" data-tpverk="mer" title="Ansvar, färg och leverans">Detaljer</button><button type="button" data-tpverk="bort" title="Ta bort markerad rad med underrader (Delete). Ctrl+Z ångrar.">Ta bort rad</button></div>' + plVerktyg(tp) +
            '<div class="tp-nav" role="group" aria-label="Ångra"><button type="button" id="plTpAngra" title="Ångra (Ctrl+Z)" aria-label="Ångra">' + FO_TP_ANGRA_IK + '</button><button type="button" id="plTpGorOm" title="Gör om (Ctrl+Y)" aria-label="Gör om">' + FO_TP_GOROM_IK + '</button></div>' : "") +
        '<span class="fo-tp-hoger"><div class="tp-nav" role="group" aria-label="Tabell"><button type="button" data-tptabell="full" aria-pressed="' + (v.tabell !== "namn") + '" class="' + (v.tabell !== "namn" ? "vald" : "") + '" title="Visa alla kolumner">Hela tabellen</button>' +
            '<button type="button" data-tptabell="namn" aria-pressed="' + (v.tabell === "namn") + '" class="' + (v.tabell === "namn" ? "vald" : "") + '" title="Visa bara aktiviteten – tidplanen får resten av bredden">Bara aktivitet</button></div>' +
        (v.tabell === "namn" ? "" : plTpKolValHtml(uppfLage, v)) + plTpDiscMeny(p) +
        
        (tp.revisioner.length ? '<select class="f" id="plTpRevVal" aria-label="Revision"><option value="">Gällande</option>' + tp.revisioner.slice().reverse().map(r => '<option value="' + r.rev + '"' + (plTpFilter.rev === r.rev ? " selected" : "") + '>Rev ' + esc(r.rev) + ' · ' + foDatumKort(r.tid) + '</option>').join("") + '</select>' : "") + '</span></div>';
    // konsekvensanalys: efterföljande aktiviteter som börjar innan föregående är klar
    const konflikter = redig ? plTpKonflikter(tp) : [];
    if (konflikter.length) html += '<div class="notis fo-tp-kons"><b>' + konflikter.length + (konflikter.length === 1 ? " aktivitet börjar" : " aktiviteter börjar") + ' innan det de beror på är klart.</b> ' +
        konflikter.slice(0, 4).map(k => esc(k.rad.namn) + " (efter " + esc(k.fore.namn) + ")").join(", ") + (konflikter.length > 4 ? " …" : "") +
        ' <button type="button" class="mknapp" id="plTpFlytta">Flytta dem till efter föregående</button></div>';
    const tat = FO_TPV_TATHET[v.tathet];
    html += '<div class="fo-tp-yta"><div class="tp-yta fo-tpv z-' + v.skala + ' rut-' + v.rutnat + (dw >= 10 ? " daglinjer" : "") + (redig ? "" : " tp-las") + (v.textfarg ? " egen-text" : "") + '" style="--tp-kol:' + kolMall + ';--tp-kolmin:' + kolMin + 'px;--tp-tab:' + (tabB ? tabB + "px" : kolumner.length <= 2 ? "min(360px, 32%)" : kolumner.length <= 4 ? "40%" : "50%") +
        ';--tp-rh:' + tat.rh + 'px;--tp-sh:' + Math.min(tat.rh - 6, Math.round(tat.sh * FO_TPV_STAPEL[v.stapel].f)) + 'px;--tp-hh:' + huvudHojd + 'px;--tpv-fs:' + FO_TPV_TEXT[v.text].fs + 'px;--tpv-ifs:' + FO_TPV_TEXT[v.text].ifs + 'px;--tpv-sfs:' + FO_TPV_TEXT[v.text].sfs + 'px' + (v.textfarg ? ";--tpv-txt:" + v.textfarg : "") + '">' +
        '<div class="tp-tabell" id="plTpTab"><div class="tp-rad tp-huvud">' + kolumner.map(k => '<div class="tp-c" data-tpkol="' + k.id + '">' + k.namn + '<span class="fo-tpk-dra" data-tpkdra="' + k.id + '" title="Dra för att ändra bredd. Dubbelklicka för standard." aria-hidden="true"></span></div>').join("") + '</div>' + radHtml + '</div>' +
        '<div class="tp-kalender" id="plTpKal"><div class="tp-kalinre" style="width:' + bredd + 'px;--dw:' + dw + 'px"><div class="tp-kalhuvud fo-tpv-huvud">' + huvud + '</div>' +
        '<div class="fo-tpv-bak" aria-hidden="true">' + bak + '</div>' +
        kalRader + (visaIdag ? '<div class="tp-idag fo-tpv-idag" style="left:' + idagX + 'px"></div>' : "") + '</div></div>' +
        '<div class="fo-tpk-delare" id="plTpDelare" role="separator" aria-orientation="vertical" aria-label="Tabellens bredd" tabindex="0" title="Dra för att ändra tabellens bredd. Dubbelklicka för standard."></div></div>' + plTpLegendHtml(tp, v, autoLista, leda) +
        '</div>' + "";
    if (!struktur.length && redig) html += '<p class="hjalp">Skriv i raden <b>Ny aktivitet</b>. Enter sparar och går till nästa rad, Tab går åt höger.</p>';
    html += '<p class="hjalp fo-tp-hjalp">' + (redig ? "Klicka i en cell för att skriva. Dra en stapel för att flytta, dra i kanten för att ändra längd. " : "") +
        (uppfLage ? "Klicka på statusen för att rapportera prognos, risk eller genomförd leverans – det ändrar aldrig de fastställda tiderna." : "") + '</p>';
    if (tp.revisioner.length) html += '<details class="fo-histdet"><summary>Revisioner (' + tp.revisioner.length + ')</summary><ul class="fo-hist">' + tp.revisioner.slice().reverse().map(r =>
        '<li><span>' + foDatumKort(r.tid) + '</span><b>Rev ' + esc(r.rev) + '</b> ' + esc(r.anledning) + ' <small>' + esc(foPersonNamn(p, r.av)) + (r.andringar.length ? " · " + r.andringar.length + " ändringar" : "") + '</small>' +
        (r.andringar.length ? '<ul class="fo-tp-andr">' + r.andringar.slice(0, 30).map(a => '<li>' + esc(a) + '</li>').join("") + '</ul>' : "") + '</li>').join("") + '</ul></details>';
    yta.innerHTML = html;
    plTpKoppla(yta, tp, { redig, leda, struktur, vis, dagar, index, dw, ax0, nrAv, uppfLage });
    const kal = document.getElementById("plTpKal"), tab = document.getElementById("plTpTab");
    if (kal && plTpKoppla.gaTill) {
        const mal = kal.querySelector('[data-tpkal="' + plTpKoppla.gaTill + '"] .tp-stapel:not(.tp-ghost), [data-tpkal="' + plTpKoppla.gaTill + '"] .fo-tp-milstolpe');
        if (mal) kal.scrollLeft = Math.max(0, mal.offsetLeft - 80);
        plTpKoppla.gaTill = "";
    } else if (kal && plTpKoppla.scroll !== undefined && plTpKoppla.scrollTp === tp.id) kal.scrollLeft = plTpKoppla.scroll;
    else if (kal) kal.scrollLeft = Math.max(0, idagX - 120);
    if (kal && tab && plTpKoppla.scrollY && plTpKoppla.scrollTp === tp.id) { kal.scrollTop = plTpKoppla.scrollY; tab.scrollTop = plTpKoppla.scrollY; }
}
// Vilka rader formateringen gäller: markerade rader, och för en grupp även raderna i gruppen.
function plTpFormatRader(tp) {
    const ids = new Set([...plTpMarkade].concat(plTpMark ? [plTpMark] : []).filter(id => tp.rader.some(r => r.id === id)));
    const str = plTpStruktur(tp.rader);
    str.forEach((x, i) => { if (x.grupp && ids.has(x.r.id)) for (let j = i + 1; j < str.length && (str[j].r.niva || 0) > (x.r.niva || 0); j++) ids.add(str[j].r.id); });
    return [...ids];
}
function plTpfProv(f, kl) {
    const s = plTpfStil(Object.assign({ fyll: "#7fd3d3" }, f || {}));
    return '<i class="fo-tpf-prov tp-stapel' + s.kl + (kl ? " " + kl : "") + '" style="' + s.st + '"></i>';
}
function plTpFormatMeny(tp) {
    const ids = plTpFormatRader(tp), forsta = ids.length ? (tp.fmt || {})[ids[0]] || {} : {};
    const fyll = forsta.fyll || "", senast = foLasLs(FO_TPF_SENAST, []) || [], sparade = foLasLs(FO_TPF_SPARADE, []) || [];
    const ruta = (c, attr, vald) => '<button type="button" class="fo-tpf-ruta' + (vald ? " vald" : "") + '" ' + attr + '="' + c + '" style="--c:' + c + '" title="' + c + '" aria-label="Färg ' + c + '"></button>';
    const inre = '<div class="fo-tpf-mal">' + (plTpPensel ? '<b>Kopierar format</b> – klicka på radnummer för att klistra in. <button type="button" class="p4d-lank" id="plTpfPenselAv">Sluta</button>' :
            ids.length ? '<b>' + ids.length + (ids.length === 1 ? " rad" : " rader") + '</b> markerade. Ändringen syns direkt.' : 'Markera rader genom att klicka på radnumret. <small>Ctrl/Cmd för flera, Shift för ett intervall. En grupp formaterar alla sina rader.</small>') + '</div>' +
        '<div class="fo-tpv-grupp' + (ids.length ? "" : " fo-tpf-av") + '"><b>Fyllnadsfärg</b><div class="fo-tpf-palett">' + FO_TPF_PALETT.map(rad => rad.map(c => ruta(c, "data-tpffyll", c === fyll)).join("")).join("") + '</div>' +
            '<div class="fo-tpf-egen"><input type="color" id="plTpfFargval" value="' + (fyll || "#7fd3d3") + '" aria-label="Välj egen färg"><input class="f" id="plTpfHex" value="' + esc(fyll) + '" placeholder="#80deea" maxlength="7" aria-label="Egen färgkod"></div>' +
            (senast.length ? '<div class="fo-tpf-senast"><small>Senast använda</small>' + senast.map(c => ruta(c, "data-tpffyll", c === fyll)).join("") + '</div>' : "") + '</div>' +
        '<div class="fo-tpv-grupp' + (ids.length ? "" : " fo-tpf-av") + '"><b>Mönster</b><div class="fo-tpf-monster">' + FO_TPF_MONSTER.map(([k, n]) => '<button type="button" class="fo-tpf-mknapp' + ((forsta.monster || "solid") === k ? " vald" : "") + '" data-tpfmonster="' + k + '" title="' + n + '">' + plTpfProv(Object.assign({}, forsta, { monster: k === "solid" ? "" : k })) + '<span>' + n + '</span></button>').join("") + '</div>' +
            '<div class="fo-tpf-rad"><label>Mönsterfärg <input type="color" id="plTpfMf" value="' + (forsta.mf || "#111111") + '"></label><label>Kontur <input type="color" id="plTpfKc" value="' + (forsta.kc || "#111111") + '"></label>' +
            '<div class="tp-nav fo-tpv-seg" role="group" aria-label="Konturens tjocklek">' + [[1, "Tunn"], [2, "Mellan"], [3, "Tjock"]].map(([t, n]) => '<button type="button" data-tpfkt="' + t + '" class="' + ((forsta.kt || 1) === t ? "vald" : "") + '">' + n + '</button>').join("") + '</div></div></div>' +
        '<div class="fo-tpv-grupp"><b>Sparade kombinationer</b><div class="fo-tpf-sparade">' + (sparade.length ? sparade.map((x, i) => '<span class="fo-tpf-kombo"><button type="button" data-tpfkombo="' + i + '" title="Använd">' + plTpfProv(x.f) + esc(x.namn) + '</button><button type="button" class="fo-tpf-kbort" data-tpfkombobort="' + i + '" aria-label="Ta bort ' + esc(x.namn) + '">×</button></span>').join("") : '<small>Inga än.</small>') + '</div>' +
            '<div class="fo-tpf-egen"><input class="f" id="plTpfKomboNamn" placeholder="Namn, t.ex. Granskning" maxlength="30"><button type="button" class="mknapp" id="plTpfKomboSpara"' + (ids.length ? "" : " disabled") + '>Spara markerad</button></div></div>' +
        '<div class="fo-tpv-fot fo-tpf-fot"><button type="button" class="mknapp" id="plTpfPensel"' + (ids.length === 1 || plTpPensel ? "" : " disabled") + ' title="Hämta formatet från den markerade raden och klistra in på andra">Kopiera format</button>' +
            '<button type="button" class="mknapp" id="plTpfStd"' + (ids.length ? "" : " disabled") + '>Återställ standard</button><button type="button" class="p4d-lank" id="plTpfLegend">Teckenförklaring …</button></div>';
    return plTpMenyHtml("format", "Format", inre, !!plTpPensel);
}
function plTpLegendHtml(tp, v, autoLista, leda) {
    if (!v.legend) return "";
    const poster = v.auto ? autoLista : (tp.legend || []);
    const harMil = (tp.rader || []).some(r => r.typ === "mil");
    if (!poster.length && !harMil) return leda && !v.auto ? '<div class="fo-tpv-legend tom"><button type="button" class="p4d-lank" id="plTpLegendRed">+ Lägg till teckenförklaring</button></div>' : "";
    return '<div class="fo-tpv-legend"><b>Teckenförklaring' + (v.auto ? " <small>(automatisk: " + esc((FO_TPV_AUTO.find(a => a[0] === v.auto) || ["", ""])[1].toLowerCase()) + ")</small>" : "") + '</b>' +
        poster.map(x => '<span>' + plTpfProv(x) + esc(x.text || "–") + '</span>').join("") + (harMil ? '<span><i class="fo-tpf-mil"></i>Milstolpe</span>' : "") +
        (leda && !v.auto ? '<button type="button" class="p4d-lank" id="plTpLegendRed">Ändra</button>' : "") + '</div>';
}
// Dialog för teckenförklaringen (gemensam för tidplanen)
function plTpLegendDialog(tp) {
    let poster = JSON.parse(JSON.stringify(tp.legend || []));
    const rita = () => {
        const el = document.getElementById("plTpLgLista"); if (!el) return;
        el.innerHTML = poster.length ? poster.map((x, i) => '<div class="fo-tplg-rad">' + plTpfProv(x) +
            '<input type="color" data-lgfyll="' + i + '" value="' + (x.fyll || "#7fd3d3") + '" aria-label="Färg">' +
            '<select class="f" data-lgmonster="' + i + '" aria-label="Mönster">' + FO_TPF_MONSTER.map(([k, n]) => '<option value="' + k + '"' + ((x.monster || "solid") === k ? " selected" : "") + '>' + n + '</option>').join("") + '</select>' +
            '<input class="f" data-lgtext="' + i + '" value="' + esc(x.text || "") + '" placeholder="Betydelse, t.ex. Arkitekt" maxlength="80">' +
            '<button type="button" class="fo-tpf-kbort" data-lgbort="' + i + '" aria-label="Ta bort">×</button></div>').join("") : '<p class="hjalp">Inga rader än.</p>';
        el.querySelectorAll("[data-lgfyll]").forEach(x => x.addEventListener("input", () => { poster[+x.dataset.lgfyll].fyll = x.value; rita(); }));
        el.querySelectorAll("[data-lgmonster]").forEach(x => x.addEventListener("change", () => { poster[+x.dataset.lgmonster].monster = x.value === "solid" ? "" : x.value; rita(); }));
        el.querySelectorAll("[data-lgtext]").forEach(x => x.addEventListener("input", () => { poster[+x.dataset.lgtext].text = x.value; }));
        el.querySelectorAll("[data-lgbort]").forEach(x => x.addEventListener("click", () => { poster.splice(+x.dataset.lgbort, 1); rita(); }));
    };
    modal("Teckenförklaring", "Bestäm själva vad färger och mönster betyder i " + tp.namn + ". Den syns för alla i projektet.",
        '<div id="plTpLgLista" class="fo-tplg"></div><div class="fo-knapprad" style="margin-top:10px"><button type="button" class="mknapp" id="plTpLgNy">+ Ny rad</button>' +
        '<button type="button" class="mknapp" id="plTpLgHamta" title="Lägg till de färger och mönster som används i tidplanen">Hämta från tidplanen</button></div>', [
        { txt: "Avbryt", fn: stangModal },
        { txt: "Spara", primar: true, fn: () => { if (plTpGor(tp, "tpLegend", { poster }, true) !== false) { stangModal(); foRita(); status("Teckenförklaringen är sparad."); } } }]);
    rita();
    document.getElementById("plTpLgNy").addEventListener("click", () => { poster.push({ id: foId(), fyll: "#7fd3d3", text: "" }); rita(); });
    document.getElementById("plTpLgHamta").addEventListener("click", () => {
        const finns = new Set(poster.map(x => (x.fyll || "") + "|" + (x.monster || ""))); let n = 0;
        Object.values(tp.fmt || {}).forEach(f => { const k = (f.fyll || "") + "|" + (f.monster || ""); if (!finns.has(k)) { finns.add(k); poster.push({ id: foId(), fyll: f.fyll || "", monster: f.monster || "", mf: f.mf || "", text: "" }); n++; } });
        rita(); status(n ? n + " färger och mönster hämtades. Skriv vad de betyder." : "Inga nya färger eller mönster att hämta.");
    });
}
// Utfällbara menyer i verktygsfältet. De ritas om med tidplanen och står kvar öppna.
// en utfällbar meny får aldrig hamna utanför skärmen
function plTpMenyPlacera(m) {
    if (!m) return;
    m.style.left = ""; m.style.right = "";
    const r = m.getBoundingClientRect(), b = document.documentElement.clientWidth;
    if (r.right > b - 8) { m.style.left = "auto"; m.style.right = "0"; }
    else if (r.left < 8) { m.style.left = "0"; m.style.right = "auto"; }
}
function plTpMenyHtml(id, rubrik, inre, aktiv) {
    return '<details class="fo-tp-kolval fo-tp-meny" data-tpmeny="' + id + '"' + (plTpMeny === id ? " open" : "") + '><summary class="navknapp p4-tonknapp">' + rubrik + (aktiv ? ' <span class="fo-tpv-prick" aria-hidden="true"></span>' : "") + '</summary><div class="fo-tp-kolmeny">' + inre + '</div></details>';
}
function plTpPeriodMeny(v, vis) {
    const val = [["alla", "Hela tidplanen"], ["v4", "Kommande 4 veckor"], ["v8", "Kommande 8 veckor"], ["v12", "Kommande 12 veckor"], ["egen", "Egen period"]];
    const gaTill = vis.filter(x => x.start && !x.grupp);
    return plTpMenyHtml("period", "Period", '<div class="fo-tpv-grupp"><b>Visa</b>' + val.map(([k, n]) => '<label class="fo-kryss"><input type="radio" name="plTpvPer" data-tpvper="' + k + '"' + (v.period === k ? " checked" : "") + '> ' + n + '</label>').join("") +
        '<div class="fo-tpv-datum' + (v.period === "egen" ? "" : " dold") + '"><input class="f" type="date" id="plTpvFran" value="' + esc(v.fran || "") + '" aria-label="Från"><span>–</span><input class="f" type="date" id="plTpvTill" value="' + esc(v.till || "") + '" aria-label="Till"></div></div>' +
        '<div class="fo-tpv-grupp"><b>Gå till</b><select class="f" id="plTpvGa"><option value="">Välj aktivitet eller milstolpe …</option>' +
        gaTill.map(x => '<option value="' + x.r.id + '">' + (x.r.typ === "mil" ? "◆ " : "") + esc(x.r.namn) + '</option>').join("") + '</select></div>' +
        '<p class="hjalp">Perioden ändrar bara vad du ser. Datumen i tidplanen påverkas inte.</p>', v.period !== "alla");
}
function plTpVisningMeny(v, rub) {
    const radio = (namn, attr, lista, varde) => '<div class="tp-nav fo-tpv-seg" role="group" aria-label="' + namn + '">' + lista.map(([k, n]) => '<button type="button" ' + attr + '="' + k + '" aria-pressed="' + (varde === k) + '" class="' + (varde === k ? "vald" : "") + '">' + n + '</button>').join("") + '</div>';
    const kryss = (id, text, pa, prov) => '<label class="fo-kryss"><input type="checkbox" data-tpvkryss="' + id + '"' + (pa ? " checked" : "") + '>' + (prov ? '<i class="fo-tpv-prov ' + prov + '"></i>' : "") + ' ' + text + '</label>';
    return plTpMenyHtml("visning", "Visning",
        '<div class="fo-tpv-grupp"><b>Rubriker i ' + FO_TPV_SKALOR[v.skala].namn.toLowerCase() + 'svyn</b><div class="fo-tpv-rub">' + FO_TPV_NIVAER.map(([k, n]) => '<label class="fo-kryss"><input type="checkbox" data-tpvrub="' + k + '"' + (rub[k] ? " checked" : "") + '> ' + n + '</label>').join("") + '</div></div>' +
        '<div class="fo-tpv-grupp"><b>Text vid staplarna</b><div class="fo-tpv-info-val">' + [["fore", "Före"], ["i", "I stapeln"], ["efter", "Efter"]].map(([pos, n]) => '<div><small>' + n + '</small>' +
            FO_TPV_INFO.map(([k, t]) => '<label class="fo-tpv-chip"><input type="checkbox" data-tpvinfo="' + pos + ':' + k + '"' + (((v.info || {})[pos] || []).includes(k) ? " checked" : "") + '>' + t + '</label>').join("") + '</div>').join("") + '</div></div>' +
        '<div class="fo-tpv-grupp"><b>Automatisk färg</b><select class="f" id="plTpvAuto">' + FO_TPV_AUTO.map(([k, n]) => '<option value="' + k + '"' + (v.auto === k ? " selected" : "") + '>' + n + '</option>').join("") + '</select>' +
            '<small class="hjalp">Bara din visning. Den egna formateringen finns kvar och kommer tillbaka när du stänger av.</small>' + kryss("legend", "Visa teckenförklaring", v.legend) + '</div>' +
        '<div class="fo-tpv-grupp"><b>Radhöjd</b>' + radio("Radhöjd", "data-tpvtat", Object.keys(FO_TPV_TATHET).map(k => [k, FO_TPV_TATHET[k].namn]), v.tathet) + '</div>' +
        '<div class="fo-tpv-grupp"><b>Stapelhöjd</b>' + radio("Stapelhöjd", "data-tpvstap", Object.keys(FO_TPV_STAPEL).map(k => [k, FO_TPV_STAPEL[k].namn]), v.stapel) + '</div>' +
        '<div class="fo-tpv-grupp"><b>Textstorlek</b>' + radio("Textstorlek", "data-tpvtext", Object.keys(FO_TPV_TEXT).map(k => [k, FO_TPV_TEXT[k].namn]), v.text) + '</div>' +
        '<div class="fo-tpv-grupp"><b>Textfärg vid staplarna</b><div class="fo-tpv-tf" role="group" aria-label="Textfärg">' + FO_TPV_TEXTFARG.map(f => '<button type="button" data-tpvtf="' + f + '" aria-pressed="' + (v.textfarg === f) + '" class="' + (v.textfarg === f ? "vald" : "") + (f ? "" : " auto") + '" title="' + (f ? f : "Standard") + '"' + (f ? ' style="--f:' + f + '"' : "") + '>' + (f ? "" : "Aa") + '</button>').join("") + '</div></div>' +
        '<div class="fo-tpv-grupp"><b>Helger</b>' + radio("Helger", "data-tpvhelg", [["dolj", "Dölj"], ["tona", "Tona ned"], ["visa", "Visa"]], v.helger) + '</div>' +
        '<div class="fo-tpv-grupp"><b>Markera</b>' + kryss("roda", "Röda dagar", v.roda, "rod") + kryss("fria", "Arbetsfria dagar i tidplanen", v.fria, "fri") + kryss("perioder", "Semester och lediga perioder", v.perioder, "per") + kryss("idag", "Dagens datum", v.idag, "idag") + kryss("mil", "Milstolpar", v.mil) + '</div>' +
        '<div class="fo-tpv-grupp"><b>Rutnät</b>' + radio("Rutnät", "data-tpvrut", [["av", "Av"], ["diskret", "Diskret"], ["tydligt", "Tydligt"]], v.rutnat) + '</div>' +
        '<div class="fo-tpv-fot"><button type="button" class="p4d-lank" id="plTpvStd">Återställ standard</button></div>' +
        '<p class="hjalp">Gäller bara din visning. Röda dagar och helger visas, men ändrar inte hur arbetsdagar räknas.</p>');
}
function plTpKonflikter(tp) {
    const k = new Map(tp.rader.map(r => [r.id, r])), ut = [];
    tp.rader.forEach(r => (r.fore || []).forEach(f => {
        const g = k.get(f); if (!g || !r.start) return;
        const gs = g.typ === "mil" ? g.start : g.slut;
        if (gs && r.start <= gs) ut.push({ rad: r, fore: g, slut: gs });
    }));
    return ut;
}
// flytta efterföljande aktiviteter så att de börjar dagen efter föregående (behåller längden)
function plTpLosKonflikter(tp, tyst) {
    for (let varv = 0; varv < 20; varv++) {
        // varje ändring ger en ny kopia av projektet – hämta tidplanen på nytt så att nästa varv ser flyttningen
        tp = plTp(foP, tp.id) || tp;
        const k = plTpKonflikter(tp);
        if (!k.length) break;
        const per = {};
        k.forEach(x => { if (!per[x.rad.id] || x.slut > per[x.rad.id]) per[x.rad.id] = x.slut; });
        Object.keys(per).forEach(id => {
            const r = tp.rader.find(x => x.id === id), n = r.typ === "mil" ? 0 : plTpDagar(tp, r.start, r.slut);
            const ny = plTpArbPlus(tp, per[id], 1);
            plTpGor(tp, "tpRad", { rad: r.typ === "mil" ? { id, start: ny } : { id, start: ny, slut: plTpSlutAv(tp, ny, n) } }, true);
        });
    }
    if (!tyst) {
        if (typeof foRita === "function") foRita();
        status("Efterföljande aktiviteter är flyttade i arbetsversionen.");
    }
}

/* ---------- interaktion ---------- */
function plTpKoppla(yta, tp, c) {
    const p = foP;
    const kal = document.getElementById("plTpKal"), tab = document.getElementById("plTpTab");
    // tabellen och kalendern scrollar lodrätt tillsammans; rubrikerna står kvar överst
    let synkar = false;
    if (kal) kal.addEventListener("scroll", () => {
        plTpKoppla.scroll = kal.scrollLeft; plTpKoppla.scrollY = kal.scrollTop; plTpKoppla.scrollTp = tp.id;
        if (tab && !synkar && tab.scrollTop !== kal.scrollTop) { synkar = true; tab.scrollTop = kal.scrollTop; requestAnimationFrame(() => { synkar = false; }); }
    });
    if (tab && kal) tab.addEventListener("scroll", () => {
        if (!synkar && tab.scrollTop !== kal.scrollTop) { synkar = true; kal.scrollTop = tab.scrollTop; plTpKoppla.scrollY = tab.scrollTop; requestAnimationFrame(() => { synkar = false; }); }
    });
    const g = (id, fn) => { const el = document.getElementById(id); if (el) el.addEventListener("click", fn); };
    g("plTpNy", plTpNyDialog);
    g("plTpInst", () => plTpInstDialog(tp));
    g("plTpPubl", () => plTpPublDialog(tp));
    g("plTpRev", () => { if (foGor("tpRevidera", { tid: tp.id })) status("Revidering påbörjad. Den fastställda tidplanen gäller tills du publicerar."); });
    g("plTpAvbryt", () => foFragaOrsak ? modal("Avbryt revidering", tp.namn, "<p>Ändringarna i arbetsversionen tas bort. Den fastställda tidplanen påverkas inte.</p>",
        [{ txt: "Fortsätt revidera", fn: stangModal }, { txt: "Avbryt revidering", primar: true, fara: true, fn: () => { stangModal(); foGor("tpAvbrytRev", { tid: tp.id }); } }]) : null);
    g("plTpRevTill", () => { plTpFilter.rev = ""; foRita(); });
    g("plTpIdag", () => { const v = plTpv(), i = foIdag(); if (v.period === "egen" && (i < v.fran || i > v.till)) plTpvSpara({ period: "alla" }); plTpKoppla.scroll = undefined; foRita(); });
    // aktivitetsbanken glider ut från höger utan att tidplanen ritas om
    const lada = (pa) => {
        plTpBankOppen = pa;
        const l = document.getElementById("plTpBankLada"), f = document.getElementById("plTpBankFlik"), k = document.getElementById("plTpBank");
        if (l) { l.classList.toggle("oppen", pa); pa ? l.removeAttribute("inert") : l.setAttribute("inert", ""); }
        if (f) { f.classList.toggle("oppen", pa); f.setAttribute("aria-expanded", pa); }
        if (k) { k.classList.toggle("vald", pa); k.setAttribute("aria-pressed", pa); }
        if (pa) setTimeout(() => { const s = document.getElementById("plTpBankSok"); if (s) s.focus({ preventScroll: true }); }, 260);
    };
    g("plTpBank", () => lada(!plTpBankOppen));
    g("plTpBankFlik", () => lada(!plTpBankOppen));
    g("plTpBankStang", () => lada(false));
    g("plTpAngra", () => plTpAngraSteg(tp, false));
    g("plTpGorOm", () => plTpAngraSteg(tp, true));
    g("plTpSkriv", () => plTpSkrivDialog(tp));
    g("plTpExport", () => plTpExportera(tp));
    g("plTpFlytta", () => plTpLosKonflikter(tp));
    const sel = (id, fn) => { const el = document.getElementById(id); if (el) el.addEventListener("change", () => fn(el)); };
    // visning: tidsskala, zoom, period och visningsmenyn (bara personligt, sparas i webbläsaren)
    const omrita = (nyc, behallScroll) => { plTpvSpara(nyc); if (!behallScroll) plTpKoppla.scroll = undefined; foRita(); };
    yta.querySelectorAll("[data-tpmeny]").forEach(d => {
        const m = d.querySelector(".fo-tp-kolmeny");
        if (m && d.open) { plTpMenyPlacera(m); m.scrollTop = plTpMenyScroll; }
        if (m) m.addEventListener("scroll", () => { if (d.open) plTpMenyScroll = m.scrollTop; });
    });
    yta.querySelectorAll("[data-tpmeny]").forEach(d => d.addEventListener("toggle", () => { if (!d.isConnected) return; if (d.open) plTpMenyPlacera(d.querySelector(".fo-tp-kolmeny")); if (d.open && plTpMeny !== d.dataset.tpmeny) plTpMenyScroll = 0; if (d.open) { plTpMeny = d.dataset.tpmeny; yta.querySelectorAll("[data-tpmeny]").forEach(o => { if (o !== d) o.open = false; }); } else if (plTpMeny === d.dataset.tpmeny) plTpMeny = ""; }));
    yta.querySelectorAll("[data-tpskala]").forEach(b => b.addEventListener("click", () => { plTpMeny = ""; omrita({ skala: b.dataset.tpskala }); }));
    yta.querySelectorAll("[data-tpzoomsteg]").forEach(b => b.addEventListener("click", () => {
        const v = plTpv(), dw = plTpvDw(v), ny = Math.max(0.5, Math.min(60, +(dw * (b.dataset.tpzoomsteg === "1" ? 1.25 : 0.8)).toFixed(2)));
        // håll mitten av det som syns på samma datum
        if (kal) { const mitt = (kal.scrollLeft + kal.clientWidth / 2) / dw; plTpKoppla.scroll = Math.max(0, mitt * ny - kal.clientWidth / 2); plTpKoppla.scrollTp = tp.id; }
        plTpvSpara({ dw: Object.assign({}, v.dw, { [v.skala]: ny }) }); foRita();
    }));
    g("plTpAnpassa", () => {
        const v = plTpv(); if (!kal || !c.dagar.length) return;
        const ny = Math.max(0.5, Math.min(60, +((kal.clientWidth - 2) / c.dagar.length).toFixed(2)));
        plTpKoppla.scroll = 0; plTpKoppla.scrollTp = tp.id; plTpvSpara({ dw: Object.assign({}, v.dw, { [v.skala]: ny }) }); foRita();
        status("Perioden är anpassad till skärmens bredd.");
    });
    yta.querySelectorAll("[data-tpvper]").forEach(r => r.addEventListener("change", () => {
        const nyc = { period: r.dataset.tpvper };
        if (nyc.period === "egen" && !plTpv().fran) { nyc.fran = plTpvMandag(foIdag()); nyc.till = plTpPlus(nyc.fran, 7 * 8 - 1); }
        omrita(nyc);
    }));
    ["plTpvFran", "plTpvTill"].forEach(id => { const el = document.getElementById(id); if (el) el.addEventListener("change", () => { const f = document.getElementById("plTpvFran").value, t = document.getElementById("plTpvTill").value; if (f && t && f <= t) omrita({ period: "egen", fran: f, till: t }); }); });
    sel("plTpvGa", el => { if (!el.value) return; plTpMark = el.value; plTpKoppla.gaTill = el.value; plTpMeny = ""; const v = plTpv(); if (v.period !== "alla") plTpvSpara({ period: "alla" }); foRita(); });
    yta.querySelectorAll("[data-tpvrub]").forEach(el => el.addEventListener("change", () => {
        const v = plTpv(), r = Object.assign({}, plTpvRub(v), { [el.dataset.tpvrub]: el.checked ? 1 : 0 });
        omrita({ rub: Object.assign({}, v.rub, { [v.skala]: r }) }, true);
    }));
    yta.querySelectorAll("[data-tptabell]").forEach(b => b.addEventListener("click", () => omrita({ tabell: b.dataset.tptabell }, true)));
    yta.querySelectorAll("[data-tpvtat]").forEach(b => b.addEventListener("click", () => omrita({ tathet: b.dataset.tpvtat }, true)));
    yta.querySelectorAll("[data-tpvstap]").forEach(b => b.addEventListener("click", () => omrita({ stapel: b.dataset.tpvstap }, true)));
    yta.querySelectorAll("[data-tpvtext]").forEach(b => b.addEventListener("click", () => omrita({ text: b.dataset.tpvtext }, true)));
    yta.querySelectorAll("[data-tpvtf]").forEach(b => b.addEventListener("click", () => omrita({ textfarg: b.dataset.tpvtf }, true)));
    yta.querySelectorAll("[data-tpvhelg]").forEach(b => b.addEventListener("click", () => omrita({ helger: b.dataset.tpvhelg })));
    yta.querySelectorAll("[data-tpvrut]").forEach(b => b.addEventListener("click", () => omrita({ rutnat: b.dataset.tpvrut }, true)));
    yta.querySelectorAll("[data-tpvkryss]").forEach(el => el.addEventListener("change", () => omrita({ [el.dataset.tpvkryss]: el.checked }, true)));
    // text vid staplarna och automatisk färg (personligt)
    yta.querySelectorAll("[data-tpvinfo]").forEach(el => el.addEventListener("change", () => {
        const [pos, k] = el.dataset.tpvinfo.split(":"), v = plTpv(), inf = JSON.parse(JSON.stringify(Object.assign({ fore: [], i: [], efter: [] }, v.info || {})));
        inf[pos] = el.checked ? FO_TPV_INFO.map(x => x[0]).filter(x => x === k || inf[pos].includes(x)) : inf[pos].filter(x => x !== k);
        omrita({ info: inf }, true);
    }));
    sel("plTpvAuto", el => omrita({ auto: el.value }, true));
    // formatering (gemensam för tidplanen, bara projekteringsledaren)
    const formatera = (del, ersatt) => {
        const ids = plTpFormatRader(tp); if (!ids.length) return status("Markera en eller flera rader först.", true);
        const per = {}; ids.forEach(id => { per[id] = ersatt ? del : Object.assign({}, (tp.fmt || {})[id] || {}, del); });
        plTpGor(tp, "tpFormat", { per }, true);
        if (del && del.fyll) foSkrivLs(FO_TPF_SENAST, [del.fyll].concat((foLasLs(FO_TPF_SENAST, []) || []).filter(x => x !== del.fyll)).slice(0, 8));
        foRita();
    };
    yta.querySelectorAll("[data-tpffyll]").forEach(b => b.addEventListener("click", () => formatera({ fyll: b.dataset.tpffyll })));
    const fv = document.getElementById("plTpfFargval"); if (fv) fv.addEventListener("change", () => formatera({ fyll: fv.value }));
    const hx = document.getElementById("plTpfHex"); if (hx) hx.addEventListener("change", () => { const h = hx.value.trim().replace(/^([0-9a-f]{6})$/i, "#$1"); if (FO_TPF_HEX.test(h)) formatera({ fyll: h }); else status("Skriv färgkoden som #80deea.", true); });
    yta.querySelectorAll("[data-tpfmonster]").forEach(b => b.addEventListener("click", () => formatera({ monster: b.dataset.tpfmonster === "solid" ? "" : b.dataset.tpfmonster })));
    ["plTpfMf", "plTpfKc"].forEach(id => { const el = document.getElementById(id); if (el) el.addEventListener("change", () => formatera(id === "plTpfMf" ? { mf: el.value } : { kc: el.value })); });
    yta.querySelectorAll("[data-tpfkt]").forEach(b => b.addEventListener("click", () => formatera({ kt: +b.dataset.tpfkt === 1 ? "" : +b.dataset.tpfkt })));
    g("plTpfStd", () => { formatera(null, true); status("Standardformatering återställd."); });
    g("plTpfPensel", () => { if (plTpPensel) { plTpPensel = null; return foRita(); } const ids = plTpFormatRader(tp); plTpPensel = { f: (tp.fmt || {})[ids[0]] || null }; status("Klicka på radnummer för att klistra in formatet. Esc avslutar."); foRita(); });
    g("plTpfPenselAv", () => { plTpPensel = null; foRita(); });
    yta.querySelectorAll("[data-tpfkombo]").forEach(b => b.addEventListener("click", () => { const k = (foLasLs(FO_TPF_SPARADE, []) || [])[+b.dataset.tpfkombo]; if (k) formatera(k.f || null, true); }));
    yta.querySelectorAll("[data-tpfkombobort]").forEach(b => b.addEventListener("click", () => { const l = foLasLs(FO_TPF_SPARADE, []) || []; l.splice(+b.dataset.tpfkombobort, 1); foSkrivLs(FO_TPF_SPARADE, l); foRita(); }));
    g("plTpfKomboSpara", () => {
        const ids = plTpFormatRader(tp), f = (tp.fmt || {})[ids[0]], namn = (document.getElementById("plTpfKomboNamn").value || "").trim();
        if (!f) return status("Den markerade raden har standardformat. Välj färg eller mönster först.", true);
        if (!namn) return document.getElementById("plTpfKomboNamn").focus();
        foSkrivLs(FO_TPF_SPARADE, (foLasLs(FO_TPF_SPARADE, []) || []).concat({ namn, f }).slice(-12)); foRita(); status("Kombinationen " + namn + " är sparad.");
    });
    g("plTpfLegend", () => { plTpMeny = ""; plTpLegendDialog(tp); });
    g("plTpLegendRed", () => plTpLegendDialog(tp));
    g("plTpvStd", () => { const v = plTpv(); foSkrivLs(FO_TPV_LS, Object.assign({}, FO_TPV_STD, { skala: v.skala, kolOrd: v.kolOrd, kolB: v.kolB, tab: v.tab, vyId: v.vyId })); plTpKoppla.scroll = undefined; foRita(); status("Visningen är återställd till standard."); });
    sel("plTpVal", el => { plTpVal = el.value; plTpFilter.rev = ""; plTpMark = ""; plTpKoppla.scroll = undefined; foRita(); });
    yta.querySelectorAll("[data-tpdisc]").forEach(el => el.addEventListener("change", () => {
        plTpFilter.disc = [...yta.querySelectorAll("[data-tpdisc]:checked")].map(x => x.dataset.tpdisc).join(","); plTpDiscOppen = true; foRita();
    }));
    yta.querySelectorAll("[data-tpdiscalla]").forEach(el => el.addEventListener("click", () => { plTpFilter.disc = ""; plTpDiscOppen = false; foRita(); }));
    if (plTpDiscOppen) { const m = yta.querySelector(".fo-tp-discmeny"); if (m) m.open = true; plTpDiscOppen = false; }
    sel("plTpMin", el => { plTpFilter.min = el.checked; foRita(); });
    yta.querySelectorAll("[data-tpkolval]").forEach(el => el.addEventListener("change", () => {
        const d = plTpDoldaKol().filter(x => x !== el.dataset.tpkolval);
        if (!el.checked) d.push(el.dataset.tpkolval);
        foSkrivLs(FO_TP_KOL_LS, d);
        foRita();
    }));
    // kolumner: ordning, bredd och tabellens bredd (personligt)
    yta.querySelectorAll("[data-tpkolflytt]").forEach(b => b.addEventListener("click", () => {
        const [id, st] = b.dataset.tpkolflytt.split(":"), ord = plTpKolumner(plTpv(), c.uppfLage).slice(1).map(k => k.id), i = ord.indexOf(id), j = i + +st;
        if (i < 0 || j < 0 || j >= ord.length) return;
        [ord[i], ord[j]] = [ord[j], ord[i]];
        const v = plTpv(), hela = ord.concat((v.kolOrd || []).filter(x => !ord.includes(x)));
        omrita({ kolOrd: hela }, true);
    }));
    g("plTpKolStd", () => { foSkrivLs(FO_TP_KOL_LS, []); omrita({ kolOrd: [], kolB: {}, tab: {} }, true); status("Kolumnerna är återställda."); });
    const tpYta = yta.querySelector(".tp-yta");
    yta.querySelectorAll("[data-tpkdra]").forEach(h => {
        h.addEventListener("click", e => e.stopPropagation());
        h.addEventListener("dblclick", () => { const v = plTpv(), kb = Object.assign({}, v.kolB); delete kb[h.dataset.tpkdra]; omrita({ kolB: kb }, true); });
        h.addEventListener("pointerdown", (e) => {
            if (e.button !== 0) return; e.preventDefault(); e.stopPropagation();
            const celler = [...yta.querySelectorAll(".tp-huvud .tp-c")], bred = celler.map(x => x.getBoundingClientRect().width), i = celler.indexOf(h.parentElement), x0 = e.clientX, b0 = bred[i];
            let ny = b0; h.setPointerCapture(e.pointerId); document.body.classList.add("tp-drar");
            const flytta = ev => { ny = Math.max(30, Math.min(600, Math.round(b0 + ev.clientX - x0))); bred[i] = ny; const m = bred.map(b => Math.round(b) + "px").join(" "); tpYta.style.setProperty("--tp-kol", m); tpYta.style.setProperty("--tp-kolmin", bred.reduce((a, b) => a + b, 0) + "px"); };
            const slapp = () => {
                h.removeEventListener("pointermove", flytta); h.removeEventListener("pointerup", slapp); h.removeEventListener("pointercancel", slapp); document.body.classList.remove("tp-drar");
                if (Math.abs(ny - b0) < 2) return foRita();
                omrita({ kolB: Object.assign({}, plTpv().kolB, { [h.dataset.tpkdra]: ny }) }, true);
            };
            h.addEventListener("pointermove", flytta); h.addEventListener("pointerup", slapp); h.addEventListener("pointercancel", slapp);
        });
    });
    const del = document.getElementById("plTpDelare");
    if (del && tpYta) {
        const lage = () => plTpv().tabell === "namn" ? "namn" : "full";
        const satt = (px) => omrita({ tab: Object.assign({}, plTpv().tab, { [lage()]: px }) }, true);
        del.addEventListener("dblclick", () => { const t = Object.assign({}, plTpv().tab); delete t[lage()]; omrita({ tab: t }, true); });
        del.addEventListener("keydown", (e) => {
            if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return; e.preventDefault();
            const b = document.getElementById("plTpTab").getBoundingClientRect().width;
            satt(Math.max(120, Math.min(tpYta.clientWidth - 160, Math.round(b + (e.key === "ArrowRight" ? 40 : -40)))));
        });
        del.addEventListener("pointerdown", (e) => {
            if (e.button !== 0) return; e.preventDefault();
            const b0 = document.getElementById("plTpTab").getBoundingClientRect().width, x0 = e.clientX; let ny = b0;
            del.setPointerCapture(e.pointerId); del.classList.add("drar"); document.body.classList.add("tp-drar");
            const flytta = ev => { ny = Math.max(120, Math.min(tpYta.clientWidth - 160, Math.round(b0 + ev.clientX - x0))); tpYta.style.setProperty("--tp-tab", ny + "px"); };
            const slapp = () => {
                del.removeEventListener("pointermove", flytta); del.removeEventListener("pointerup", slapp); del.removeEventListener("pointercancel", slapp);
                del.classList.remove("drar"); document.body.classList.remove("tp-drar");
                if (Math.abs(ny - b0) >= 2) satt(ny);
            };
            del.addEventListener("pointermove", flytta); del.addEventListener("pointerup", slapp); del.addEventListener("pointercancel", slapp);
        });
    }
    // sparade vyer
    const gemLista = () => JSON.parse(JSON.stringify(tp.vyer || [])), vyOp = (lista) => foGor("tpVyer", { tid: tp.id, vyer: lista }, true);
    yta.querySelectorAll("[data-tpvy]").forEach(b => b.addEventListener("click", () => {
        const x = plTpvAlla(tp).find(y => y.id === b.dataset.tpvy); if (!x) return;
        plTpvTillampa(x.d, x.id); foRita(); status("Vyn " + x.namn + " visas.");
    }));
    g("plTpvySpara", () => {
        const f = document.getElementById("plTpvyNamn"), namn = f.value.trim(); if (!namn) return f.focus();
        const d = plTpvOgonblick(), id = foId(), dela = document.getElementById("plTpvyDela");
        if (dela && dela.checked) { if (!vyOp(gemLista().concat({ id, namn, d }))) return; plTpvSpara({ vyId: "g:" + id }); status("Vyn " + namn + " är delad med projektgruppen."); }
        else { const sv = plTpvVyLas(); sv.vyer.push({ id, namn, d }); plTpvVySpara(sv); plTpvSpara({ vyId: "m:" + id }); status("Vyn " + namn + " är sparad."); }
        foRita();
    });
    const fvy = document.getElementById("plTpvyNamn"); if (fvy) fvy.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); const b = document.getElementById("plTpvySpara"); if (b) b.click(); } });
    sel("plTpvyStart", el => { const sv = plTpvVyLas(); sv.start = el.value; plTpvVySpara(sv); foRita(); status(el.value ? "Vyn visas när du öppnar tidplanen." : "Tidplanen visas som du senast lämnade den."); });
    yta.querySelectorAll("[data-tpvyakt]").forEach(b => b.addEventListener("click", () => {
        const v = plTpv(), akt = plTpvAlla(tp).find(y => y.id === v.vyId); if (!akt) return;
        const vad = b.dataset.tpvyakt, sv = plTpvVyLas(), mi = sv.vyer.findIndex(y => y.id === akt.rid);
        const gem = (fn) => { const l = gemLista(), i = l.findIndex(y => y.id === akt.rid); if (i < 0) return; fn(l, i); vyOp(l); foRita(); };
        if (vad === "uppdatera") { if (akt.gem) gem((l, i) => { l[i].d = plTpvOgonblick(); }); else { sv.vyer[mi].d = plTpvOgonblick(); plTpvVySpara(sv); foRita(); } status("Vyn " + akt.namn + " är uppdaterad."); }
        else if (vad === "namn") plTpvyNamnDialog("Byt namn på vyn", akt.namn, n => { if (akt.gem) gem((l, i) => { l[i].namn = n; }); else { sv.vyer[mi].namn = n; plTpvVySpara(sv); foRita(); } });
        else if (vad === "kopiera") { const id = foId(); sv.vyer.push({ id, namn: (akt.namn + (akt.gem ? "" : " (kopia)")).slice(0, 60), d: JSON.parse(JSON.stringify(akt.d)) }); plTpvVySpara(sv); plTpvSpara({ vyId: "m:" + id }); foRita(); status("Vyn är kopierad till dina vyer."); }
        else if (vad === "dela") { const id = foId(); if (vyOp(gemLista().concat({ id, namn: akt.namn, d: JSON.parse(JSON.stringify(akt.d)) }))) { plTpvSpara({ vyId: "g:" + id }); foRita(); status("Vyn " + akt.namn + " är delad med projektgruppen."); } }
        else if (vad === "std") gem((l, i) => { const pa = !l[i].std; l.forEach(y => { delete y.std; }); if (pa) l[i].std = true; status(pa ? "Vyn " + akt.namn + " är gemensam standard. Den visas för den som inte har gjort en egen visning." : "Ingen gemensam standardvy."); });
        else if (vad === "bort") {
            const ta = () => {
                if (akt.gem) gem((l, i) => { l.splice(i, 1); }); else { sv.vyer.splice(mi, 1); plTpvVySpara(sv); }
                const s2 = plTpvVyLas(); if (s2.start === akt.id) { s2.start = ""; plTpvVySpara(s2); }
                plTpvSpara({ vyId: "" }); foRita(); status("Vyn " + akt.namn + " är borttagen. Din visning är kvar.");
            };
            if (akt.gem) modal("Ta bort gemensam vy", akt.namn, '<p>Vyn försvinner för hela projektgruppen. Tidplanen och allas egna vyer påverkas inte.</p>', [{ txt: "Avbryt", fn: stangModal }, { txt: "Ta bort", fara: true, primar: true, fn: () => { stangModal(); ta(); } }]);
            else ta();
        }
    }));
    sel("plTpRevVal", el => { plTpFilter.rev = el.value; foRita(); });
    yta.querySelectorAll("[data-tpzoom]").forEach(b => b.addEventListener("click", () => { plTpZoom = b.dataset.tpzoom; plTpKoppla.scroll = undefined; foRita(); }));
    yta.querySelectorAll("[data-tpihop]").forEach(b => b.addEventListener("click", (e) => { e.stopPropagation(); const id = b.dataset.tpihop; plTpIhop.has(id) ? plTpIhop.delete(id) : plTpIhop.add(id); foRita(); }));
    yta.querySelectorAll("[data-tpuppf]").forEach(b => b.addEventListener("click", () => plTpUppfDialog(tp, b.dataset.tpuppf)));
    yta.querySelectorAll("[data-tpverk]").forEach(b => b.addEventListener("click", () => plTpVerktyg(tp, b.dataset.tpverk)));
    // markera rad (nummer)
    // markera: klick = en rad, Ctrl/Cmd = flera, Shift = intervall. Med "Kopiera format" aktivt klistras formatet in.
    yta.querySelectorAll("[data-tpnr]").forEach(el => el.addEventListener("click", (e) => {
        const id = el.dataset.tpnr;
        if (plTpPensel && c.leda) {
            const str = plTpStruktur(tp.rader), i = str.findIndex(x => x.r.id === id), per = {};
            per[id] = plTpPensel.f;
            if (i >= 0 && str[i].grupp) for (let j = i + 1; j < str.length && (str[j].r.niva || 0) > (str[i].r.niva || 0); j++) per[str[j].r.id] = plTpPensel.f;
            plTpGor(tp, "tpFormat", { per }, true); foRita(); return;
        }
        if (e.ctrlKey || e.metaKey) {
            if (plTpMark && !plTpMarkade.size) plTpMarkade.add(plTpMark);
            plTpMarkade.has(id) ? plTpMarkade.delete(id) : plTpMarkade.add(id);
            plTpMark = plTpMarkade.has(id) ? id : [...plTpMarkade].pop() || "";
        } else if (e.shiftKey && plTpMark) {
            const ord = c.struktur.map(x => x.r.id), a0 = ord.indexOf(plTpMark), a1 = ord.indexOf(id);
            plTpMarkade = new Set(ord.slice(Math.min(a0, a1), Math.max(a0, a1) + 1)); plTpMark = id;
        } else { plTpMarkade = new Set(); plTpMark = plTpMark === id ? "" : id; if (plTpMark) plTpKoppla.gaTill = plTpMark; }
        foRita();
    }));
    if (c.redig) plTpDraRader(tp, yta);
    if (!c.redig) return;
    // direktredigering
    yta.querySelectorAll(".tp-tabell .tp-e").forEach(el => el.addEventListener("click", () => plTpBorja(tp, el, c)));
    // dra staplar
    yta.querySelectorAll("[data-tpstapel]").forEach(el => el.addEventListener("pointerdown", (e) => plTpDra(tp, el, e, c)));
    // bankpanelen
    plTpKopplaBank(yta, tp);
    // kortkommandon (en lyssnare för hela sidan, gäller bara i tidplanen)
    if (plTpKoppla.tangent) return;
    plTpKoppla.tangent = true;
    document.addEventListener("keydown", (e) => {
        if (e.key === "Escape" && plTpPensel && foVy === "tidplaner") { plTpPensel = null; foRita(); return; }
        if (foVy !== "tidplaner" || !foModulAktiv() || document.querySelector(".modal")) return;
        const tp = plTp(foP, plTpVal);
        if (!tp || !plTpRedigerbar(tp) || !plTpLedare(foP, foJagId())) return;
        if (e.target.closest && e.target.closest("input, textarea, select")) return;
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") { e.preventDefault(); plTpAngraSteg(tp, e.shiftKey); }
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y") { e.preventDefault(); plTpAngraSteg(tp, true); }
        if (!plTpMark) return;
        if (e.altKey && e.key === "ArrowRight") { e.preventDefault(); plTpVerktyg(tp, "in"); }
        if (e.altKey && e.key === "ArrowLeft") { e.preventDefault(); plTpVerktyg(tp, "ut"); }
        if (e.altKey && e.key === "ArrowUp") { e.preventDefault(); plTpVerktyg(tp, "upp"); }
        if (e.altKey && e.key === "ArrowDown") { e.preventDefault(); plTpVerktyg(tp, "ned"); }
        if (e.key === "Delete") { e.preventDefault(); plTpVerktyg(tp, "bort"); }
    });
}
const FO_TP_FALT = ["namn", "ansv", "start", "slut", "dgr", "fore"];
// Dolda kolumner i tidplanens tabell. Gäller bara visningen på den här datorn, aldrig projektets data.
const FO_TP_KOL_LS = "wimo_plan_tpkol", FO_TP_KOL_VAL = [["ansv", "Ansvarig"], ["start", "Start"], ["slut", "Slut"], ["dgr", "Dgr"], ["fore", "Efter"], ["status", "Status"]];
const FO_TP_KOL_STD = [
    { id: "nr", namn: "#", b: "44px", min: 44 }, { id: "namn", namn: "Aktivitet", b: "minmax(60px, 1fr)", min: 60 }, { id: "ansv", namn: "Ansvarig", b: "84px", min: 84 },
    { id: "start", namn: "Start", b: "88px", min: 88 }, { id: "slut", namn: "Slut", b: "88px", min: 88 }, { id: "dgr", namn: "Dgr", b: "44px", min: 44 }];
// tabellens kolumner i vald ordning (radnumret står alltid först)
function plTpKolumner(v, uppfLage) {
    const l = FO_TP_KOL_STD.concat(uppfLage ? [{ id: "status", namn: "Status", b: "168px", min: 168 }] : [{ id: "fore", namn: "Efter", b: "60px", min: 60 }]);
    const ord = (v && v.kolOrd) || [], plats = (k, i) => ord.includes(k.id) ? ord.indexOf(k.id) : 100 + i;
    return [l[0]].concat(l.slice(1).map((k, i) => ({ k, o: plats(k, i) })).sort((a, b) => a.o - b.o).map(x => x.k));
}
function plTpDoldaKol() { const l = foLasLs(FO_TP_KOL_LS, []); return Array.isArray(l) ? l : []; }
function plTpKolValHtml(uppfLage, v) {
    const d = plTpDoldaKol(), val = plTpKolumner(v, uppfLage).slice(1);
    const n = val.filter(k => d.includes(k.id)).length;
    return plTpMenyHtml("kolumner", "Kolumner" + (n ? " (" + n + " dolda)" : ""), val.map((k, i) => '<div class="fo-tpk-rad">' +
        (k.id === "namn" ? '<span class="fo-tpk-fast">Aktivitet</span>' : '<label class="fo-kryss"><input type="checkbox" data-tpkolval="' + k.id + '"' + (d.includes(k.id) ? "" : " checked") + '> ' + (k.id === "dgr" ? "Dagar" : k.namn) + '</label>') +
        '<span class="fo-tpk-flytt"><button type="button" data-tpkolflytt="' + k.id + ':-1"' + (i ? "" : " disabled") + ' aria-label="Flytta ' + k.namn + ' åt vänster" title="Flytta åt vänster">↑</button>' +
        '<button type="button" data-tpkolflytt="' + k.id + ':1"' + (i < val.length - 1 ? "" : " disabled") + ' aria-label="Flytta ' + k.namn + ' åt höger" title="Flytta åt höger">↓</button></span></div>').join("") +
        '<p class="hjalp">Dra i kanten på en rubrik för att ändra bredd, och i gränsen mot tidplanen för att ändra tabellens bredd. Gäller bara din visning.</p>' +
        '<div class="fo-tpv-fot"><button type="button" class="p4d-lank" id="plTpKolStd">Återställ kolumner</button></div>', n > 0 || (v.kolOrd || []).length > 0 || Object.keys(v.kolB || {}).length > 0);
}
// Vy-menyn: gemensamma vyer (projekteringsledaren delar) och mina vyer
function plTpVyMeny(tp, leda, v) {
    const alla = plTpvAlla(tp), sv = plTpvVyLas(), akt = alla.find(x => x.id === v.vyId);
    const andrad = !!akt && JSON.stringify(plTpvRen(akt.d)) !== JSON.stringify(plTpvOgonblick());
    const knapp = x => '<button type="button" class="fo-tpvy-val' + (x.id === v.vyId ? " vald" : "") + '" data-tpvy="' + x.id + '" aria-pressed="' + (x.id === v.vyId) + '"><span>' + esc(x.namn) + '</span>' +
        (x.std ? '<span class="fo-chip">Standard</span>' : "") + (sv.start === x.id ? '<span class="fo-chip">Startvy</span>' : "") + '</button>';
    const gem = alla.filter(x => x.gem), mina = alla.filter(x => !x.gem);
    const lank = (k, t) => '<button type="button" class="p4d-lank" data-tpvyakt="' + k + '">' + t + '</button>';
    let akter = "";
    if (akt && !akt.gem) akter = (andrad ? lank("uppdatera", "Spara ändringarna i vyn") : "") + lank("namn", "Byt namn") + lank("kopiera", "Kopiera") + lank("bort", "Ta bort") + (leda ? lank("dela", "Dela med projektgruppen") : "");
    if (akt && akt.gem) akter = lank("kopiera", "Kopiera till mina vyer") + (leda ? (andrad ? lank("uppdatera", "Spara ändringarna i vyn") : "") + lank("namn", "Byt namn") + lank("std", akt.std ? "Ta bort som standard" : "Gör till gemensam standard") + lank("bort", "Ta bort") : "");
    const inre = ((gem.length || leda) ? '<div class="fo-tpv-grupp"><b>Gemensamma vyer</b>' + (gem.length ? '<div class="fo-tpvy-lista">' + gem.map(knapp).join("") + '</div>' :
            '<small class="hjalp">Inga gemensamma vyer än. Spara en vy och dela den med projektgruppen.</small>') + '</div>' : "") +
        '<div class="fo-tpv-grupp"><b>Mina vyer</b>' + (mina.length ? '<div class="fo-tpvy-lista">' + mina.map(knapp).join("") + '</div>' : '<small class="hjalp">Spara din visning som en vy och växla tillbaka med ett klick.</small>') + '</div>' +
        (akt ? '<div class="fo-tpvy-akt"><small>' + esc(akt.namn) + (andrad ? " · ändrad sedan du valde den" : "") + '</small><div>' + akter + '</div></div>' : "") +
        '<div class="fo-tpv-grupp"><b>Spara visningen som ny vy</b><div class="fo-tpvy-ny"><input class="f" id="plTpvyNamn" maxlength="60" placeholder="Till exempel Byggmöte" aria-label="Namn på vyn"><button type="button" class="p4-btn p4-btn-ljus" id="plTpvySpara">Spara</button></div>' +
            (leda ? '<label class="fo-kryss"><input type="checkbox" id="plTpvyDela"> Dela med projektgruppen</label>' : "") +
            '<small class="hjalp">En vy sparar tidsskala, rubriker, zoom, period, kolumner, filter, text vid staplarna, layout och automatisk färg. Tidplanen ändras aldrig.</small></div>' +
        (alla.length ? '<div class="fo-tpv-grupp"><b>När jag öppnar tidplanen</b><select class="f" id="plTpvyStart"><option value="">Visa som jag senast lämnade den</option>' +
            alla.map(x => '<option value="' + x.id + '"' + (sv.start === x.id ? " selected" : "") + '>' + esc(x.namn) + (x.gem ? " (gemensam)" : "") + '</option>').join("") + '</select></div>' : "");
    return plTpMenyHtml("vyer", akt ? '<span class="fo-tpvy-namn">' + esc(akt.namn) + '</span>' + (andrad ? " *" : "") : "Vyer", inre, false);
}
function plTpvyNamnDialog(titel, namn, fn) {
    modal(titel, "", '<div class="falt"><label for="plTpvyNy">Namn</label><input class="f" id="plTpvyNy" maxlength="60" value="' + esc(namn || "") + '"></div>', [
        { txt: "Avbryt", fn: stangModal },
        { txt: "Spara", primar: true, fn: () => { const n = document.getElementById("plTpvyNy").value.trim(); if (!n) return document.getElementById("plTpvyNy").focus(); stangModal(); fn(n); } }]);
    setTimeout(() => { const el = document.getElementById("plTpvyNy"); if (el) { el.focus(); el.select(); } }, 30);
}
function plTpBorja(tp, el, c) {
    // alla tomma rader skriver i första lediga raden (där den nya aktiviteten hamnar)
    if (el.closest(".tp-platshallare")) { const f = document.querySelector('.tp-tabell [data-tprad="ny"]:not(.tp-platshallare) [data-tpfalt="namn"]'); if (f) el = f; }
    if (el.classList.contains("redigerar")) return;
    const radEl = el.closest("[data-tprad]"), id = radEl.dataset.tprad, falt = el.dataset.tpfalt;
    const p = foP, r = id === "ny" ? null : tp.rader.find(x => x.id === id);
    if (id === "ny" && falt !== "namn") return;
    const sx = c.struktur.find(x => x.r.id === id);
    let inp;
    if (falt === "ansv") {
        el.innerHTML = foPartSelect("plTpCell", r ? r.ansv : null, "Ingen", 'class="tp-in"', true);
        inp = el.querySelector("select"); inp.classList.add("tp-in");
    } else {
        // datum skrivs som text (som i ett kalkylark): 2026-12-10, 10/12 eller +5 (arbetsdagar framåt)
        const typ = falt === "dgr" ? "number" : "text";
        const v = !r ? "" : falt === "namn" ? r.namn : falt === "start" ? r.start : falt === "slut" ? r.slut : falt === "dgr" ? (r.start && r.slut ? plTpDagar(tp, r.start, r.slut) : "") :
            (r.fore || []).map(f => c.nrAv[f]).filter(Boolean).join(", ");
        el.innerHTML = '<input class="tp-in" type="' + typ + '"' + (typ === "number" ? ' min="0"' : "") + ' value="' + esc(v) + '"' + (falt === "fore" ? ' placeholder="t.ex. 3, 5"' : falt === "start" || falt === "slut" ? ' placeholder="ÅÅÅÅ-MM-DD" inputmode="numeric"' : "") + '>';
        inp = el.querySelector("input");
    }
    el.classList.add("redigerar");
    inp.focus(); if (inp.select) try { inp.select(); } catch (e) { }
    let klar = false;
    const spara = (steg) => {
        if (klar) return; klar = true;
        let v = inp.value;
        if ((falt === "start" || falt === "slut") && v.trim()) {
            v = plTpTolkaDatum(tp, v, (r && (falt === "start" ? r.start : r.slut)) || foIdag());
            if (!v) { status("Skriv datum som 2026-12-10, 10/12 eller +5.", true); klar = false; inp.focus(); return; }
        }
        let rad = null;
        if (!r) {
            if (v.trim()) {
                const sista = tp.rader[tp.rader.length - 1];
                const start = plTpNasta(tp, sista && sista.slut ? plTpArbPlus(tp, sista.slut, 1) : plTpStartDag(tp), 1);
                const nyId = foId();
                const ny = plTpGor(tp, "tpRad", { rad: { id: nyId, namn: v.trim(), niva: sista ? sista.niva || 0 : 0, start, slut: plTpSlutAv(tp, start, 5) } }, true);
                if (ny) { plTpMark = nyId; foRita(); if (steg) setTimeout(() => { const n = document.querySelector('[data-tprad="ny"] [data-tpfalt="namn"]'); if (n) plTpBorja(plTp(foP, tp.id), n, plTpCtx()); }, 20); return; }
            }
            foRita(); return;
        }
        if (falt === "namn") rad = { id, namn: v };
        if (falt === "ansv") rad = { id, ansv: foPartFran(v) };
        if (falt === "start" && v) { const n = r.typ === "mil" ? 0 : plTpDagar(tp, r.start || v, r.slut || v); rad = r.typ === "mil" ? { id, start: v } : { id, start: v, slut: r.start && r.slut ? plTpSlutAv(tp, v, n) : v }; }
        if (falt === "slut" && v) rad = { id, slut: v < (r.start || v) ? r.start : v, start: r.start || v };
        if (falt === "dgr" && v !== "") { const n = Math.max(0, Math.round(+v)); rad = n === 0 ? { id, typ: "mil", start: r.start || foIdag() } : { id, typ: "akt", start: r.start || foIdag(), slut: plTpSlutAv(tp, r.start || foIdag(), n) }; }
        if (falt === "fore") {
            const nrTill = {}; Object.keys(c.nrAv).forEach(k => { nrTill[c.nrAv[k]] = k; });
            rad = { id, fore: v.split(/[,; ]+/).map(x => nrTill[+x]).filter(x => x && x !== id) };
        }
        if (rad) plTpGor(tp, "tpRad", { rad }, true);
        foRita();
        if (steg) setTimeout(() => {
            const rader = [...(plYta() || document).querySelectorAll(".tp-tabell [data-tprad]")];
            const i = rader.findIndex(x => x.dataset.tprad === id);
            let mal = null;
            if (steg === "ned") { const n = rader[i + 1]; mal = n && n.querySelector('[data-tpfalt="' + (n.dataset.tprad === "ny" ? "namn" : falt) + '"]'); }
            if (steg === "hoger" || steg === "vanster") {
                // hoppa över dolda kolumner
                for (let j = FO_TP_FALT.indexOf(falt) + (steg === "hoger" ? 1 : -1); !mal && rader[i] && j >= 0 && j < FO_TP_FALT.length; j += steg === "hoger" ? 1 : -1)
                    mal = rader[i].querySelector('[data-tpfalt="' + FO_TP_FALT[j] + '"].tp-e');
            }
            if (mal) plTpBorja(plTp(foP, tp.id), mal, plTpCtx());
        }, 20);
    };
    inp.addEventListener("keydown", (e) => {
        if (e.key === "Enter") { e.preventDefault(); spara("ned"); }
        if (e.key === "Tab") { e.preventDefault(); spara(e.shiftKey ? "vanster" : "hoger"); }
        if (e.key === "Escape") { e.preventDefault(); klar = true; foRita(); }
    });
    inp.addEventListener("blur", () => setTimeout(() => spara(null), 0));
    if (inp.tagName === "SELECT") inp.addEventListener("change", () => spara(null));
}
function plTpTolkaDatum(tp, text, bas) {
    const t = String(text).trim();
    let m;
    if ((m = t.match(/^([+-])\s*(\d+)$/))) return plTpArbPlus(tp, bas, (m[1] === "-" ? -1 : 1) * +m[2]);
    if ((m = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/))) return m[1] + "-" + m[2].padStart(2, "0") + "-" + m[3].padStart(2, "0");
    if ((m = t.match(/^(\d{1,2})[/.](\d{1,2})(?:[/.](\d{2,4}))?$/))) {
        let ar = m[3] ? (m[3].length === 2 ? "20" + m[3] : m[3]) : bas.slice(0, 4);
        const iso = ar + "-" + m[2].padStart(2, "0") + "-" + m[1].padStart(2, "0");
        if (!m[3] && iso < plTpPlus(bas, -180)) return (+ar + 1) + iso.slice(4);
        return isNaN(new Date(iso)) ? "" : iso;
    }
    return "";
}
// kontext för fortsatt redigering efter omritning
function plTpCtx() {
    const tp = plTp(foP, plTpVal), s = plTpStruktur(tp.rader), nrAv = {};
    s.forEach((x, i) => { nrAv[x.r.id] = i + 1; });
    return { struktur: s, nrAv, redig: true };
}
let plTpSistaKlick = { id: null, t: 0 };
function plTpDra(tp, el, e, c) {
    if (e.button !== 0) return;
    e.preventDefault();
    const id = el.dataset.tpstapel, r = tp.rader.find(x => x.id === id);
    if (!r) return;
    const hand = e.target.dataset.tphand || "";
    const x0 = e.clientX, left0 = el.offsetLeft, w0 = el.offsetWidth, dw = c.dw;
    let dx = 0;
    el.classList.add("drar"); document.body.classList.add("tp-drar");
    el.setPointerCapture(e.pointerId);
    const flytta = (ev) => {
        dx = Math.round((ev.clientX - x0) / dw);
        if (hand === "h") el.style.width = Math.max(dw, w0 + dx * dw) + "px";
        else if (hand === "v") { el.style.left = Math.min(left0 + w0 - dw, left0 + dx * dw) + "px"; el.style.width = Math.max(dw, w0 - dx * dw) + "px"; }
        else el.style.left = (left0 + dx * dw) + (el.classList.contains("fo-tp-milstolpe") ? 0 : 0) + "px";
    };
    const slapp = () => {
        el.removeEventListener("pointermove", flytta); el.removeEventListener("pointerup", slapp); el.removeEventListener("pointercancel", slapp);
        document.body.classList.remove("tp-drar");
        if (!dx) {
            el.classList.remove("drar");
            // dubbelklick (två klick utan drag på samma stapel) öppnar Detaljer
            const nu = Date.now(), dubbel = plTpSistaKlick.id === id && nu - plTpSistaKlick.t < 450;
            plTpSistaKlick = dubbel ? { id: null, t: 0 } : { id, t: nu };
            plTpMark = id; foRita();
            if (dubbel) { const rr = plTp(foP, tp.id); const rad = rr && rr.rader.find(x => x.id === id); if (rad) plTpRadDialog(rr, rad); }
            return;
        }
        plTpSistaKlick = { id: null, t: 0 };
        // dx är kolumner i visningen (med eller utan helger). Räkna om till arbetsdagar från referensdatumet.
        const arbDx = (ref) => {
            const i0 = c.index[ref] !== undefined ? c.index[ref] : null;
            if (i0 === null) return dx;
            const mal = c.dagar[Math.max(0, Math.min(c.dagar.length - 1, i0 + dx))];
            return plTpArbMellan(tp, ref, plTpNasta(tp, mal, dx > 0 ? 1 : -1));
        };
        const ref = hand === "h" ? plTpNasta(tp, r.slut, -1) : plTpNasta(tp, r.start, 1), n = arbDx(ref);
        if (!n) { el.classList.remove("drar"); plTpMark = id; foRita(); return; }
        const ny = (iso) => plTpArbPlus(tp, plTpNasta(tp, iso, 1), n);
        let rad;
        if (r.typ === "mil") rad = { id, start: ny(r.start) };
        else if (hand === "h") { const s = plTpArbPlus(tp, plTpNasta(tp, r.slut, -1), n); rad = { id, slut: s < r.start ? r.start : s }; }
        else if (hand === "v") { const s = plTpArbPlus(tp, plTpNasta(tp, r.start, 1), n); rad = { id, start: s > r.slut ? r.slut : s }; }
        else rad = { id, start: ny(r.start), slut: plTpArbPlus(tp, plTpNasta(tp, r.slut, -1), n) };
        plTpMark = id;
        plTpGor(tp, "tpRad", { rad }, true);
        if (tp.omplanering === "auto") plTpLosKonflikter(plTp(foP, tp.id), true);
        foRita();
    };
    el.addEventListener("pointermove", flytta); el.addEventListener("pointerup", slapp); el.addEventListener("pointercancel", slapp);
}
function plTpVerktyg(tp, vad) {
    const i = tp.rader.findIndex(r => r.id === plTpMark), r = tp.rader[i];
    if (vad === "akt") {
        // ny rad direkt under den markerade (efter dess underrader), på samma nivå
        let e = i; if (r) while (e + 1 < tp.rader.length && (tp.rader[e + 1].niva || 0) > (r.niva || 0)) e++;
        const efter = r ? tp.rader[e].id : (tp.rader[tp.rader.length - 1] || {}).id;
        const start = r ? (r.typ === "mil" ? r.start : r.slut) || foIdag() : plTpStartDag(tp);
        const nyId = foId();
        if (plTpGor(tp, "tpRad", { rad: { id: nyId, namn: "Ny aktivitet", typ: "akt", niva: r ? r.niva || 0 : 0, start, slut: plTpSlutAv(tp, start, 5) }, efter })) {
            plTpMark = nyId; foRita();
            setTimeout(() => { const n = document.querySelector('[data-tprad="' + nyId + '"] [data-tpfalt="namn"]'); if (n) plTpBorja(plTp(foP, tp.id), n, plTpCtx()); }, 20);
        }
        return;
    }
    if (vad === "mil") {
        const efter = r ? r.id : (tp.rader[tp.rader.length - 1] || {}).id;
        const start = r ? (r.typ === "mil" ? r.start : r.slut) || foIdag() : plTpStartDag(tp);
        const nyId = foId();
        if (plTpGor(tp, "tpRad", { rad: { id: nyId, namn: "Ny milstolpe", typ: "mil", niva: r ? r.niva || 0 : 0, start }, efter })) {
            plTpMark = nyId; foRita();
            setTimeout(() => { const n = document.querySelector('[data-tprad="' + nyId + '"] [data-tpfalt="namn"]'); if (n) plTpBorja(plTp(foP, tp.id), n, plTpCtx()); }, 20);
        }
        return;
    }
    if (!r) return status("Markera en rad först genom att klicka på dess nummer.", true);
    // ett block = raden och dess underrader
    let slut = i + 1; while (slut < tp.rader.length && (tp.rader[slut].niva || 0) > (r.niva || 0)) slut++;
    const ordning = tp.rader.map(x => ({ id: x.id, niva: x.niva || 0 }));
    if (vad === "in" || vad === "ut") {
        if (vad === "in" && (i === 0 || (r.niva || 0) > (tp.rader[i - 1].niva || 0))) return status("Raden ligger redan så långt in det går.", true);
        if (vad === "ut" && !(r.niva || 0)) return;
        for (let j = i; j < slut; j++) ordning[j].niva += vad === "in" ? 1 : -1;
        plTpGor(tp, "tpOrdning", { ordning }, true); return foRita();
    }
    if (vad === "upp" || vad === "ned") {
        const block = ordning.slice(i, slut);
        if (vad === "upp") {
            let j = i - 1; while (j > 0 && (ordning[j].niva || 0) > (r.niva || 0)) j--;
            if (j < 0) return;
            ordning.splice(i, block.length); ordning.splice(j, 0, ...block);
        } else {
            if (slut >= ordning.length) return;
            let k = slut + 1; while (k < ordning.length && (ordning[k].niva || 0) > (ordning[slut].niva || 0)) k++;
            ordning.splice(i, block.length); ordning.splice(k - block.length, 0, ...block);
        }
        plTpGor(tp, "tpOrdning", { ordning }, true); return foRita();
    }
    if (vad === "bort") {
        const ids = tp.rader.slice(i, slut).map(x => x.id);
        if (plTpGor(tp, "tpTaBort", { ids }, true)) { plTpMark = ""; foRita(); status(ids.length === 1 ? "Raden är borttagen. Ctrl+Z ångrar." : ids.length + " rader borttagna. Ctrl+Z ångrar."); }
        return;
    }
    if (vad === "mer") return plTpRadDialog(tp, r);
}
// detaljer för en rad: ansvar, medverkande, leverans, resultat, färg
function plTpRadDialog(tp, r) {
    const p = foP;
    modal(r.namn, "Detaljer",
        '<div class="tva"><div class="falt"><label for="plTdAnsv">Ansvarig</label>' + foPartSelect("plTdAnsv", r.ansv, "Ingen", "", true) + '</div>' +
        '<div class="falt"><label for="plTdTyp">Typ</label><select class="f" id="plTdTyp"><option value="akt">Aktivitet</option><option value="mil"' + (r.typ === "mil" ? " selected" : "") + '>Milstolpe</option></select></div></div>' +
        '<label class="fo-kryss"><input type="checkbox" id="plTdAktiv"' + (r.aktiv ? " checked" : "") + '> Aktiv leverans – bevakas, syns i ansvarigs översikt och i uppföljningen</label>' +
        '<div class="falt"><label for="plTdRes">Förväntat resultat eller leverans</label><input class="f" id="plTdRes" value="' + esc(r.resultat || "") + '" placeholder="Till exempel Planritningar BH"></div>' +
        '<div class="falt"><label>Färg</label><div class="fo-tp-fargval">' + FO_TP_FARGER.map(f => '<label class="fo-tp-farg tpc-' + (f || "gron") + '"><input type="radio" name="plTdFarg" value="' + f + '"' + ((r.farg || "") === f ? " checked" : "") + '><span></span></label>').join("") + '</div></div>' + plRadDel(tp, r), [
        { txt: "Ta bort raden", vanster: true, fara: true, fn: () => { stangModal(); plTpMark = r.id; plTpVerktyg(tp, "bort"); } },
        { txt: "Avbryt", fn: stangModal },
        { txt: "Spara", primar: true, fn: () => {
            const typ = document.getElementById("plTdTyp").value;
            const rad = { id: r.id, ansv: foPartFran(document.getElementById("plTdAnsv").value), aktiv: document.getElementById("plTdAktiv").checked, typ,
                resultat: document.getElementById("plTdRes").value, farg: (document.querySelector('input[name="plTdFarg"]:checked') || {}).value || "" };
            Object.assign(rad, plRadLas(tp, r));
            if (typ === "akt" && !r.slut) rad.slut = plTpSlutAv(tp, r.start || foIdag(), 5);
            plTpGor(tp, "tpRad", { rad }); stangModal();
        } }]);
    plRadKoppla(tp, r);
}
// uppföljning av en rad i den fastställda tidplanen
function plTpUppfDialog(tp, radId) {
    const p = foP, r = tp.gallande.rader.find(x => x.id === radId), u = (tp.uppf || {})[radId] || {}, jag = foJagId();
    if (!r || !foKanSkriva(p, jag)) return;
    const leda = plTpLedare(p, jag), slut = r.typ === "mil" ? r.start : r.slut, st = plTpStatus(tp, r, foIdag());
    const hist = (tp.uhist || []).filter(h => h.rad === radId).slice(-8).reverse();
    modal(r.namn, "Fastställt " + (r.typ === "mil" ? r.start : r.start + " – " + r.slut) + (r.ansv ? " · " + plTpAnsvText(p, r.ansv) : ""),
        '<p class="hjalp" style="margin-top:0">Status nu: <b>' + FO_TP_LAGE[st].namn + '</b>. Det du rapporterar här ändrar aldrig den fastställda tidplanen.</p>' +
        '<div class="falt"><label>Bedömning</label><div class="fo-tp-lageval">' + [["", "Ej bedömd"], ["plan", "Enligt plan"], ["risk", "Risk för försening"], ["sen", "Konstaterad försening"]].map(([k, t]) =>
            '<label class="fo-kryss"><input type="radio" name="plTuLage" value="' + k + '"' + ((u.lage || "") === k ? " checked" : "") + '> ' + t + '</label>').join("") + '</div></div>' +
        '<div class="tva"><div class="falt"><label for="plTuProg">Prognos</label><input class="f" type="date" id="plTuProg" value="' + esc(u.prognos || "") + '"></div>' +
        '<div class="falt"><label for="plTuUtf">Genomförd</label><input class="f" type="date" id="plTuUtf" value="' + esc(u.utfall || "") + '"></div></div>' +
        (leda ? '<div class="falt"><label for="plTuKons">Konsekvens</label><select class="f" id="plTuKons">' + Object.keys(FO_TP_KONS).map(k => '<option value="' + k + '"' + ((u.konsekvens || "") === k ? " selected" : "") + '>' + FO_TP_KONS[k] + '</option>').join("") + '</select></div>' : "") +
        '<div class="falt"><label for="plTuKom">Kommentar</label><input class="f" id="plTuKom" value="' + esc(u.kommentar || "") + '"></div>' +
        (hist.length ? '<details class="fo-histdet"><summary>Historik (' + hist.length + ')</summary><ul class="fo-hist">' + hist.map(h => '<li><span>' + foNarText(h.tid) + '</span>' + esc(h.text) + ' <small>' + esc(foPersonNamn(p, h.av)) + '</small></li>').join("") + '</ul></details>' : ""), [
        { txt: "Genomförd idag", vanster: true, fn: () => { foGor("tpUppf", { tid: tp.id, rad: radId, utfall: foIdag() }); stangModal(); } },
        { txt: "Avbryt", fn: stangModal },
        { txt: "Spara", primar: true, fn: () => {
            const a = { tid: tp.id, rad: radId, lage: (document.querySelector('input[name="plTuLage"]:checked') || {}).value || "", prognos: document.getElementById("plTuProg").value,
                utfall: document.getElementById("plTuUtf").value, kommentar: document.getElementById("plTuKom").value };
            const k = document.getElementById("plTuKons"); if (k) a.konsekvens = k.value;
            foGor("tpUppf", a); stangModal();
        } }]);
}
function plTpNyDialog() {
    const p = foP, lista = (p.tidplaner || []).filter(t => !t.borttagen && plSynlig(t));
    modal("Ny tidplan", "Välj namn och arbetssätt – allt kan ändras senare",
        '<div class="falt"><label for="plTnNamn">Namn</label><input class="f" id="plTnNamn" placeholder="Produktionstidplan"></div>' +
        '<div class="falt"><label for="plTnStart">Startdatum <span class="hjalp">(nya aktiviteter börjar här)</span></label><input class="f" id="plTnStart" type="date" value="' + foIdag() + '"></div>' +
        '<div class="falt"><label>Arbetssätt</label><label class="fo-kryss"><input type="radio" name="plTnTyp" value="klassisk" checked> Klassisk – aktiviteter, datum, milstolpar och manuell uppföljning</label>' +
        '<label class="fo-kryss"><input type="radio" name="plTnTyp" value="aktiv"> Aktiv – med ansvariga, leveransbevakning och påminnelser</label></div>' +
        plTavlorFalt(null) + (lista.length ? '<div class="falt"><label for="plTnKopia">Utgå från</label><select class="f" id="plTnKopia"><option value="">Tom tidplan</option>' + lista.map(t => '<option value="' + t.id + '">Kopia av ' + esc(t.namn) + '</option>').join("") + '</select></div>' : ""), [
        { txt: "Avbryt", fn: stangModal },
        { txt: "Skapa", primar: true, fn: () => {
            const k = document.getElementById("plTnKopia");
            const tp = foGor("tpNy", { id: foId(), namn: document.getElementById("plTnNamn").value, typ: (document.querySelector('input[name="plTnTyp"]:checked') || {}).value, kopiaAv: k ? k.value : "", start: document.getElementById("plTnStart").value, tavlor: plTavlorLas() });
            if (tp) { stangModal(); plTpVal = tp.id; plTpBankOppen = false; if (foVy !== "tidplaner") foGaTill("tidplaner"); else foRita(); }
        } }]);
    setTimeout(() => document.getElementById("plTnNamn").focus(), 30);
}
function plTpInstDialog(tp) {
    modal("Inställningar", tp.namn,
        '<div class="falt"><label for="plTiNamn">Namn</label><input class="f" id="plTiNamn" value="' + esc(tp.namn) + '"></div>' +
        '<div class="falt"><label for="plTiStart">Startdatum</label><input class="f" id="plTiStart" type="date" value="' + esc(tp.start || "") + '"></div>' +
        plTavlorFalt(tp) +
        '<div class="falt"><label>Arbetssätt</label><label class="fo-kryss"><input type="radio" name="plTiTyp" value="klassisk"' + (tp.typ !== "aktiv" ? " checked" : "") + '> Klassisk</label>' +
        '<label class="fo-kryss"><input type="radio" name="plTiTyp" value="aktiv"' + (tp.typ === "aktiv" ? " checked" : "") + '> Aktiv – rader med ansvarig bevakas som leveranser</label></div>' +
        '<div class="falt"><label>Beroenden</label><label class="fo-kryss"><input type="radio" name="plTiOmpl" value="forslag"' + (tp.omplanering !== "auto" ? " checked" : "") + '> Visa konsekvenser och föreslå flytt (standard)</label>' +
        '<label class="fo-kryss"><input type="radio" name="plTiOmpl" value="auto"' + (tp.omplanering === "auto" ? " checked" : "") + '> Flytta efterföljande aktiviteter automatiskt i arbetsversionen</label></div>' +
        '<div class="falt"><label for="plTiFria">Arbetsfria dagar utöver helger <span class="hjalp">(ett datum per rad, t.ex. 2026-12-24)</span></label><textarea class="f" id="plTiFria" rows="4">' + esc((tp.fria || []).join("\n")) + '</textarea></div>' +
        '<div class="falt"><label>Semester och lediga perioder</label><div class="fo-tpp-lista" id="plTiPer">' + (tp.perioder || []).map(plTpPerRadHtml).join("") + '</div>' +
        '<button type="button" class="p4d-lank" id="plTiPerNy">+ Lägg till period</button>' +
        '<small class="hjalp">Perioder som är arbetsfria räknas inte som arbetsdagar. Färg och mönster syns i tidplanen och vid utskrift.</small></div>', [
        { txt: "Ta bort tidplanen", vanster: true, fara: true, fn: () => { stangModal(); foFragaOrsak("Ta bort tidplanen", "Tidplanen döljs men finns kvar i historiken och projektexporten.", "Ta bort", o => foGor("tpInst", { id: tp.id, borttagen: true, orsak: o })); } },
        { txt: "Avbryt", fn: stangModal },
        { txt: "Spara", primar: true, fn: () => {
            if (foGor("tpInst", { id: tp.id, tavlor: plTavlorLas(), namn: document.getElementById("plTiNamn").value, start: document.getElementById("plTiStart").value, typ: (document.querySelector('input[name="plTiTyp"]:checked') || {}).value,
                omplanering: (document.querySelector('input[name="plTiOmpl"]:checked') || {}).value, fria: document.getElementById("plTiFria").value.split(/\s+/).filter(Boolean), perioder: plTpPerLas() })) stangModal();
        } }]);
    const lista = document.getElementById("plTiPer");
    const koppla = (rad) => { rad.querySelector("[data-tpptabort]").addEventListener("click", () => rad.remove()); };
    lista.querySelectorAll(".fo-tpp-rad").forEach(koppla);
    document.getElementById("plTiPerNy").addEventListener("click", () => {
        const ar = foIdag().slice(0, 4), d = document.createElement("div");
        d.innerHTML = plTpPerRadHtml({ id: foId(), namn: "Semester", fran: ar + "-07-06", till: ar + "-08-02", fyll: "#fdf1bf", fri: true });
        const rad = d.firstChild; lista.appendChild(rad); koppla(rad); rad.querySelector("input").focus();
    });
}
function plTpPerRadHtml(x) {
    return '<div class="fo-tpp-rad" data-tppid="' + esc(x.id) + '"><input class="f" data-tpp="namn" maxlength="60" value="' + esc(x.namn || "") + '" aria-label="Namn" placeholder="Namn">' +
        '<input class="f" type="date" data-tpp="fran" value="' + esc(x.fran || "") + '" aria-label="Från"><input class="f" type="date" data-tpp="till" value="' + esc(x.till || "") + '" aria-label="Till">' +
        '<input type="color" data-tpp="fyll" value="' + esc(x.fyll || "#fdf1bf") + '" aria-label="Färg" title="Färg">' +
        '<select class="f" data-tpp="monster" aria-label="Mönster">' + FO_TPF_MONSTER.filter(m => m[0] !== "ofylld").map(([k, n]) => '<option value="' + k + '"' + ((x.monster || "solid") === k ? " selected" : "") + '>' + n + '</option>').join("") + '</select>' +
        '<label class="fo-kryss" title="Räknas inte som arbetsdagar"><input type="checkbox" data-tpp="fri"' + (x.fri ? " checked" : "") + '> Arbetsfri</label>' +
        '<button type="button" class="fo-tpp-bort" data-tpptabort aria-label="Ta bort perioden" title="Ta bort">×</button></div>';
}
function plTpPerLas() {
    return [...document.querySelectorAll("#plTiPer .fo-tpp-rad")].map(r => {
        const f = k => r.querySelector('[data-tpp="' + k + '"]');
        return { id: r.dataset.tppid, namn: f("namn").value, fran: f("fran").value, till: f("till").value || f("fran").value, fyll: f("fyll").value, monster: f("monster").value, fri: f("fri").checked };
    }).filter(x => x.fran);
}
function plTpPublDialog(tp) {
    const forsta = !tp.gallande, andr = forsta ? [] : plTpJamfor(tp.gallande.rader, tp.rader);
    const kons = plTpKonflikter(tp);
    modal(forsta ? "Fastställ tidplanen" : "Publicera revision " + plTpRevBet(tp.revisioner.length), tp.namn,
        (forsta ? '<p>Tidplanen blir projektets gällande styrdokument. Därefter ändrar uppföljning och prognoser aldrig de fastställda tiderna. Ändringar görs genom en revidering.</p>' :
            '<div class="falt"><label for="plTpAnl">Anledning till revideringen</label><input class="f" id="plTpAnl" placeholder="Till exempel Ändrad bygglovsprocess"></div>' +
            '<p class="hjalp">' + andr.length + ' ändringar mot rev ' + esc(tp.gallande.rev) + ':</p><ul class="fo-tp-andr">' + andr.slice(0, 20).map(a => '<li>' + esc(a) + '</li>').join("") + (andr.length > 20 ? '<li>…</li>' : "") + '</ul>') +
        (kons.length ? '<p class="notis">' + kons.length + ' aktiviteter börjar innan det de beror på är klart. Du kan publicera ändå – det är din bedömning som gäller.</p>' : "") +
        '<p class="hjalp">Projektgruppen aviseras' + (forsta ? "" : " med en sammanfattning av ändringarna") + '.</p>', [
        { txt: "Avbryt", fn: stangModal },
        { txt: forsta ? "Fastställ" : "Publicera", primar: true, fn: () => {
            const anl = document.getElementById("plTpAnl");
            const r = foGor("tpPublicera", { tid: tp.id, anledning: anl ? anl.value : "" });
            if (r) { stangModal(); plTpAngra[tp.id] = []; status(forsta ? "Tidplanen är fastställd som rev " + r.rev + "." : "Revision " + r.rev + " är publicerad och gäller nu."); }
        } }]);
}

/* ---------- aktivitetsbanken (inspirationspanel) ---------- */
let plTpBankSok = "", plTpBankKat = "", plTpBankDisc = "", plTpBankSkede = "", plTpBankVal = new Set();
function plTpBankAlla(p) { return FO_TP_BANK.concat(p.tpBank || []); }
function plTpBankPanel(p) {
    const alla = plTpBankAlla(p);
    const kat = [...new Set(alla.map(x => x.kat))];
    const q = plTpBankSok.trim().toLowerCase();
    const l = alla.filter(x => (!plTpBankKat || x.kat === plTpBankKat) && (!plTpBankDisc || x.disc === plTpBankDisc) && (!plTpBankSkede || x.skede === plTpBankSkede) &&
        (!q || (x.namn + " " + x.kat + " " + x.resultat + " " + x.disc).toLowerCase().includes(q)));
    const disc = [...new Set(alla.map(x => x.disc).filter(Boolean))].sort();
    const grupper = {};
    l.slice(0, 400).forEach(x => { (grupper[x.kat] = grupper[x.kat] || []).push(x); });
    return '<aside class="fo-tp-bank fo-tp-lada' + (plTpBankOppen ? " oppen" : "") + '" id="plTpBankLada" aria-label="Aktivitetsbank"' + (plTpBankOppen ? "" : " inert") + '><div class="fo-tp-bankhuvud"><b>Aktivitetsbank</b><span><button type="button" class="p4d-lank" id="plTpBankImp">Importera …</button>' +
        '<button type="button" class="fo-tp-ladstang" id="plTpBankStang" aria-label="Stäng aktivitetsbanken">×</button></span></div>' +
        '<input class="f" id="plTpBankSok" placeholder="Sök aktivitet …" value="' + esc(plTpBankSok) + '">' +
        '<div class="fo-tp-bankfilter"><select class="f" id="plTpBankKat"><option value="">Alla kategorier</option>' + kat.map(k => '<option' + (k === plTpBankKat ? " selected" : "") + '>' + esc(k) + '</option>').join("") + '</select>' +
        '<select class="f" id="plTpBankDisc"><option value="">Företag</option>' + disc.map(k => '<option' + (k === plTpBankDisc ? " selected" : "") + '>' + esc(k) + '</option>').join("") + '</select>' +
        '<select class="f" id="plTpBankSkede"><option value="">Skede</option>' + Object.keys(FO_TP_SKEDEN).map(k => '<option value="' + k + '"' + (k === plTpBankSkede ? " selected" : "") + '>' + FO_TP_SKEDEN[k] + '</option>').join("") + '</select></div>' +
        '<div class="fo-tp-banklista">' + (Object.keys(grupper).length ? Object.keys(grupper).map(k => '<div class="fo-tp-bankgrupp"><div class="fo-tp-bankkat"><span>' + esc(k) + '</span><button type="button" class="p4d-lank" data-bankpaket="' + esc(k) + '" title="Lägg till hela kategorin som en grupp">+ alla ' + grupper[k].length + '</button></div>' +
            grupper[k].map(x => '<label class="fo-tp-bankrad" title="' + esc(x.resultat || "") + '"><input type="checkbox" data-bankval="' + x.id + '"' + (plTpBankVal.has(x.id) ? " checked" : "") + '><span>' + esc(x.namn) + '<small>' + [x.disc, FO_TP_SKEDEN[x.skede] || "", x.dagar ? x.dagar + " dgr" : "milstolpe", x.kalla === "projekt" ? "projektets" : ""].filter(Boolean).join(" · ") + '</small></span>' +
                '<button type="button" class="fo-tp-banklagg" data-banklagg="' + x.id + '" aria-label="Lägg till ' + esc(x.namn) + '">+</button></label>').join("") + '</div>').join("") : '<p class="hjalp">Inga träffar.</p>') + '</div>' +
        '<div class="fo-tp-bankfot"><button type="button" class="p4-btn p4-btn-primar" id="plTpBankLaggValda"' + (plTpBankVal.size ? "" : " disabled") + '>Lägg till valda (' + plTpBankVal.size + ')</button></div>' +
        '<p class="hjalp fo-tp-bankinfo">Raderna kopieras in och blir vanliga, redigerbara rader. Ändringar i banken ändrar aldrig befintliga tidplaner. Banken är ett stöd – den säger inte att en tidplan är komplett.</p></aside>';
}
function plTpBankTillRader(tp, poster, somGrupp) {
    const p = foP, efter = plTpMark || (tp.rader[tp.rader.length - 1] || {}).id;
    const ref = tp.rader.find(r => r.id === efter);
    const niva = ref ? (ref.niva || 0) : 0;
    let start = plTpNasta(tp, ref && (ref.slut || ref.start) ? plTpArbPlus(tp, ref.slut || ref.start, 1) : plTpStartDag(tp), 1);
    const rader = [];
    if (somGrupp) rader.push({ id: foId(), namn: somGrupp, niva, typ: "akt", start, slut: start });
    poster.forEach(x => {
        const discObj = p.discipliner.find(d => d.kod.toUpperCase() === String(x.disc || "").toUpperCase());
        const r = { id: foId(), namn: x.namn, niva: niva + (somGrupp ? 1 : 0), typ: x.dagar ? "akt" : "mil", start, slut: x.dagar ? plTpSlutAv(tp, start, x.dagar) : "",
            ansv: discObj ? { disc: discObj.id } : null, resultat: x.resultat || "", bank: x.id, aktiv: false };
        rader.push(r);
        if (!somGrupp) start = plTpArbPlus(tp, r.slut || r.start, 1);
    });
    const n = plTpGor(tp, "tpRader", { rader, efter }, true);
    if (n) { plTpMark = rader[rader.length - 1].id; plTpBankVal.clear(); foRita(); status(n + (n === 1 ? " aktivitet tillagd." : " aktiviteter tillagda.") + " Justera datum direkt i raderna."); }
}
function plTpKopplaBank(yta, tp) {
    const p = foP, alla = () => plTpBankAlla(p);
    const sok = document.getElementById("plTpBankSok");
    if (!sok) return;
    let t = null;
    sok.addEventListener("input", () => { clearTimeout(t); t = setTimeout(() => { plTpBankSok = sok.value; foRita(); setTimeout(() => { const s = document.getElementById("plTpBankSok"); if (s) { s.focus(); s.setSelectionRange(s.value.length, s.value.length); } }, 0); }, 200); });
    [["plTpBankKat", v => plTpBankKat = v], ["plTpBankDisc", v => plTpBankDisc = v], ["plTpBankSkede", v => plTpBankSkede = v]].forEach(([id, fn]) => {
        document.getElementById(id).addEventListener("change", (e) => { fn(e.target.value); foRita(); });
    });
    yta.querySelectorAll("[data-bankval]").forEach(k => k.addEventListener("change", () => { k.checked ? plTpBankVal.add(k.dataset.bankval) : plTpBankVal.delete(k.dataset.bankval); foRita(); }));
    yta.querySelectorAll("[data-banklagg]").forEach(b => b.addEventListener("click", (e) => { e.preventDefault(); const x = alla().find(y => y.id === b.dataset.banklagg); if (x) plTpBankTillRader(tp, [x]); }));
    yta.querySelectorAll("[data-bankpaket]").forEach(b => b.addEventListener("click", () => plTpBankTillRader(tp, alla().filter(x => x.kat === b.dataset.bankpaket), b.dataset.bankpaket)));
    document.getElementById("plTpBankLaggValda").addEventListener("click", () => plTpBankTillRader(tp, alla().filter(x => plTpBankVal.has(x.id))));
    document.getElementById("plTpBankImp").addEventListener("click", plTpBankImport);
}
// Massimport: klistra in från Excel (kolumner: Kategori, Aktivitet, Disciplin, Skede, Dagar, Resultat)
function plTpBankImport() {
    modal("Importera aktiviteter", "Till projektets aktivitetsbank",
        '<p class="hjalp" style="margin-top:0">Kopiera rader från Excel och klistra in här. Kolumner i ordning: <b>Kategori, Aktivitet, Företag, Skede, Dagar, Resultat</b>. Bara Aktivitet krävs. Skede: PS, SH, BH, FU, PR eller AV. Dubbletter hoppas över.</p>' +
        '<textarea class="f" id="plTbImp" rows="10" placeholder="Arkitektur&#9;Planritningar BH&#9;A&#9;BH&#9;20&#9;Planer"></textarea><p class="hjalp" id="plTbAntal"></p>', [
        { txt: "Avbryt", fn: stangModal },
        { txt: "Importera", primar: true, fn: () => {
            const rader = plTpTolkaImport(document.getElementById("plTbImp").value);
            if (!rader.length) return status("Hittade inga rader att importera.", true);
            const n = foGor("tpBank", { rader });
            stangModal(); status((n || 0) + " aktiviteter importerades till projektets bank.");
        } }]);
    const ta = document.getElementById("plTbImp");
    ta.addEventListener("input", () => { document.getElementById("plTbAntal").textContent = plTpTolkaImport(ta.value).length + " rader hittade."; });
}
function plTpTolkaImport(text) {
    return String(text || "").split(/\r?\n/).map(r => r.split(r.includes("\t") ? "\t" : /;|\|/)).filter(c => c.length && c.join("").trim())
        .map(c => c.length === 1 ? { namn: c[0] } : { kat: c[0], namn: c[1], disc: c[2], skede: c[3], dagar: String(c[4] || "").replace(",", "."), resultat: c[5] })
        .filter(r => r.namn && r.namn.trim() && !/^aktivitet$/i.test(r.namn.trim()));
}

/* ---------- export och utskrift ---------- */
function plTpExportera(tp) {
    const p = foP, rader = plTpStruktur(plTpVisade(tp)), idag = foIdag();
    const rad = v => '"' + String(v == null ? "" : v).replace(/"/g, '""') + '"';
    const csv = "﻿" + ["Nr", "Nivå", "Aktivitet", "Typ", "Ansvarig", "Start", "Slut", "Arbetsdagar", "Efter", "Status", "Prognos", "Genomförd", "Resultat"].map(rad).join(";") + "\r\n" +
        rader.map((x, i) => { const u = (tp.uppf || {})[x.r.id] || {}; return [i + 1, x.r.niva || 0, x.r.namn, x.grupp ? "Grupp" : x.r.typ === "mil" ? "Milstolpe" : "Aktivitet", plTpAnsvText(p, x.r.ansv), x.start, x.r.typ === "mil" ? "" : x.slut,
            x.r.typ === "mil" ? 0 : plTpDagar(tp, x.start, x.slut), (x.r.fore || []).map(f => rader.findIndex(y => y.r.id === f) + 1).filter(n => n > 0).join(","),
            tp.gallande && !x.grupp ? FO_TP_LAGE[plTpStatus(tp, x.r, idag)].namn : "", u.prognos || "", u.utfall || "", x.r.resultat || ""].map(rad).join(";"); }).join("\r\n");
    foLaddaNer(foFilnamn(p.namn + "-" + tp.namn) + ".csv", csv, "text/csv;charset=utf-8");
}
/* ---------- utskrift och PDF: samma vy som på skärmen, med förhandsgranskning ---------- */
const FO_TPS_PAPPER = { A4: [210, 297], A3: [297, 420], A2: [420, 594], A1: [594, 841] };
const FO_TPS_KOLMM = { nr: 7, namn: 56, ansv: 26, start: 16, slut: 16, dgr: 9, fore: 12, status: 24 };
const FO_TPS_TEXT = { liten: 6.5, normal: 8, stor: 9.5 };
const FO_TPS_SVM = ["", "dh", "kryss", "prick", "hor", "dv", "rut", "ver"];
let plTpsVal = null;   // senaste valen i utskriftsdialogen (under sessionen)
function plTpsHexA(hex, a) { const n = parseInt(hex.slice(1), 16); return "rgba(" + (n >> 16 & 255) + "," + (n >> 8 & 255) + "," + (n & 255) + "," + a + ")"; }
function plTpsGra(hex) { const n = parseInt(hex.slice(1), 16), l = Math.round(.299 * (n >> 16 & 255) + .587 * (n >> 8 & 255) + .114 * (n & 255)), h = l.toString(16).padStart(2, "0"); return "#" + h + h + h; }
// valen i dialogen + vald vy ger de faktiska inställningarna för utskriften
function plTpsEffekt(tp, o) {
    const alla = plTpvAlla(tp), kalla = alla.find(x => x.id === o.kalla), d = kalla ? plTpvRen(kalla.d) : plTpvOgonblick();
    const v = d.v, skala = FO_TPV_SKALOR[o.skala] ? o.skala : v.skala;
    const uppf = tp.lage === "faststalld" && !tp.revPagar;
    const kolVy = plTpKolumner(v, uppf).filter(k => v.tabell === "namn" ? k.id === "nr" || k.id === "namn" : !d.kol.includes(k.id)).map(k => k.id);
    const rub = o.rub || plTpvRub(Object.assign({}, v, { skala }));
    return { v, skala, rub, kolAlla: plTpKolumner(v, uppf), kol: o.kol || kolVy, disc: o.disc === undefined ? d.filter.disc : o.disc, vyNamn: kalla ? kalla.namn : "" };
}
function plTpSkrivDialog(tp) {
    const p = foP, alla = plTpvAlla(tp), v0 = plTpv();
    const o = Object.assign({ kalla: alla.some(x => x.id === v0.vyId) ? v0.vyId : "", format: "A3", rikt: "landscape", skala: "", rub: null, period: "vy", fran: "", till: "", kol: null, oversikt: false, text: "normal", farg: "farg", legend: true, sidor: "flera" }, plTpsVal || {});
    if (o.kalla && !alla.some(x => x.id === o.kalla)) o.kalla = "";
    const sel = (id, lista, varde) => '<select class="f" id="' + id + '">' + lista.map(([k, n]) => '<option value="' + esc(k) + '"' + (k === varde ? " selected" : "") + '>' + esc(n) + '</option>').join("") + '</select>';
    const falt = (rubrik, inre, id) => '<div class="falt">' + (id ? '<label for="' + id + '">' + rubrik + '</label>' : '<label>' + rubrik + '</label>') + inre + '</div>';
    modal("Skriv ut eller spara som PDF", tp.namn,
        '<div class="fo-tps"><div class="fo-tps-val">' +
        falt("Utgå från", sel("plTpsKalla", [["", "Min nuvarande visning"]].concat(alla.map(x => [x.id, x.namn + (x.gem ? " (gemensam)" : "")])), o.kalla), "plTpsKalla") +
        '<div class="tva">' + falt("Papper", sel("plTpsFormat", Object.keys(FO_TPS_PAPPER).map(k => [k, k]), o.format), "plTpsFormat") + falt("Riktning", sel("plTpsRikt", [["landscape", "Liggande"], ["portrait", "Stående"]], o.rikt), "plTpsRikt") + '</div>' +
        '<div class="tva">' + falt("Tidsskala", sel("plTpsSkala", [["", "Som i vyn"]].concat(Object.keys(FO_TPV_SKALOR).map(k => [k, FO_TPV_SKALOR[k].namn])), o.skala), "plTpsSkala") +
            falt("Period", sel("plTpsPer", [["vy", "Som i vyn"], ["alla", "Hela tidplanen"], ["egen", "Egen period"]], o.period), "plTpsPer") + '</div>' +
        '<div class="tva fo-tps-egen' + (o.period === "egen" ? "" : " dold") + '">' + falt("Från", '<input class="f" type="date" id="plTpsFran" value="' + esc(o.fran) + '">', "plTpsFran") + falt("Till", '<input class="f" type="date" id="plTpsTill" value="' + esc(o.till) + '">', "plTpsTill") + '</div>' +
        falt("Kalenderrubriker", '<div class="fo-tps-kryss" id="plTpsRub"></div>') +
        falt("Kolumner", '<div class="fo-tps-kryss" id="plTpsKol"></div>') +
        '<div class="tva">' + falt("Företag", sel("plTpsDisc", (() => { const vd = o.disc === undefined ? plTpsEffekt(tp, o).disc : o.disc, l = plTpDiscLista(vd);
            return [["", "Alla"]].concat(l.length > 1 ? [[vd, l.map(d => foDiscText(p, d)).filter(Boolean).join(", ")]] : []).concat(p.discipliner.filter(d => d.aktiv).map(d => [d.id, d.kod + " " + d.namn])); })(), o.disc === undefined ? plTpsEffekt(tp, o).disc : o.disc), "plTpsDisc") +
            falt("Textstorlek", sel("plTpsText", Object.keys(FO_TPV_TEXT).map(k => [k, FO_TPV_TEXT[k].namn]), o.text), "plTpsText") + '</div>' +
        '<div class="tva">' + falt("Färg", sel("plTpsFarg", [["farg", "Färg"], ["sv", "Svartvitt"]], o.farg), "plTpsFarg") +
            falt("Sidor", sel("plTpsSidor", [["flera", "Sidbredd, fortsätter på flera sidor"], ["en", "Allt på en sida"]], o.sidor), "plTpsSidor") + '</div>' +
        '<label class="fo-kryss"><input type="checkbox" id="plTpsOversikt"' + (o.oversikt ? " checked" : "") + '> Bara aktivitetsgrupper och milstolpar</label>' +
        '<label class="fo-kryss"><input type="checkbox" id="plTpsLegend"' + (o.legend ? " checked" : "") + '> Teckenförklaring</label>' +
        '<small class="hjalp">Färger, mönster, text vid staplarna, helger och lediga perioder följer vyn. Svartvitt ger färgerna olika mönster så att de går att skilja åt.</small>' +
        '</div><div class="fo-tps-prov"><div class="fo-tps-ark" id="plTpsArk"><iframe id="plTpsRam" title="Förhandsgranskning" tabindex="-1"></iframe></div><small class="hjalp" id="plTpsInfo"></small></div></div>', [
        { txt: "Avbryt", fn: stangModal },
        { txt: "Skriv ut / spara PDF", primar: true, fn: () => { const html = plTpUtskrift(tp, o); plTpsVal = o; stangModal(); foRapOppnaFonster(html, true); } }]);
    const m = document.querySelector("#overlay .modal"); if (m) m.classList.add("fo-tps-modal");
    const $ = id => document.getElementById(id);
    const kryssa = () => {
        const e = plTpsEffekt(tp, o);
        $("plTpsRub").innerHTML = FO_TPV_NIVAER.map(([k, n]) => '<label class="fo-tpv-chip"><input type="checkbox" data-tpsrub="' + k + '"' + (e.rub[k] ? " checked" : "") + '>' + n + '</label>').join("");
        $("plTpsKol").innerHTML = e.kolAlla.filter(k => k.id !== "nr" && k.id !== "namn").map(k => '<label class="fo-tpv-chip"><input type="checkbox" data-tpskol="' + k.id + '"' + (e.kol.includes(k.id) ? " checked" : "") + '>' + (k.id === "dgr" ? "Dagar" : k.namn) + '</label>').join("");
        $("plTpsRub").querySelectorAll("input").forEach(el => el.addEventListener("change", () => { o.rub = {}; $("plTpsRub").querySelectorAll("input").forEach(x => { if (x.checked) o.rub[x.dataset.tpsrub] = 1; }); rita(); }));
        $("plTpsKol").querySelectorAll("input").forEach(el => el.addEventListener("change", () => { o.kol = ["nr", "namn"].concat([...$("plTpsKol").querySelectorAll("input")].filter(x => x.checked).map(x => x.dataset.tpskol)); rita(); }));
    };
    let tid = 0;
    const rita = () => {
        clearTimeout(tid);
        tid = setTimeout(() => {
            const ram = $("plTpsRam"); if (!ram) return;
            const [pw, ph] = FO_TPS_PAPPER[o.format], W = o.rikt === "landscape" ? ph : pw, H = o.rikt === "landscape" ? pw : ph;
            const px = 96 / 25.4, bredd = W * px, ark = $("plTpsArk"), skala = Math.min(1, (ark.clientWidth - 2) / bredd);
            ram.style.width = bredd + "px"; ram.style.transform = "scale(" + skala + ")";
            ram.onload = () => {
                try {
                    const h = Math.max(H * px, ram.contentDocument.documentElement.scrollHeight);
                    ram.style.height = h + "px"; ram.style.marginBottom = -(h * (1 - skala)) + "px"; ram.style.marginRight = -(bredd * (1 - skala)) + "px"; ark.style.height = Math.min(h * skala, 640) + "px"; ark.classList.toggle("rullar", h * skala > 640);
                    const sidor = o.sidor === "en" ? 1 : Math.max(1, Math.ceil((h / px - 20) / (H - 20) - .03));
                    $("plTpsInfo").textContent = o.format + " " + (o.rikt === "landscape" ? "liggande" : "stående") + " · " + (sidor === 1 ? "1 sida" : "cirka " + sidor + " sidor") + (o.sidor === "flera" && sidor > 1 ? " · rubrikerna upprepas på varje sida" : "");
                } catch (e) { }
            };
            ram.srcdoc = plTpUtskrift(tp, o);
        }, 60);
    };
    const las = () => {
        const v = id => $(id).value;
        const nyKalla = v("plTpsKalla") !== o.kalla, nySkala = v("plTpsSkala") !== o.skala;
        Object.assign(o, { kalla: v("plTpsKalla"), format: v("plTpsFormat"), rikt: v("plTpsRikt"), skala: v("plTpsSkala"), period: v("plTpsPer"), fran: v("plTpsFran"), till: v("plTpsTill"),
            disc: v("plTpsDisc"), text: v("plTpsText"), farg: v("plTpsFarg"), sidor: v("plTpsSidor"), oversikt: $("plTpsOversikt").checked, legend: $("plTpsLegend").checked });
        if (nyKalla) { o.kol = null; o.rub = null; o.disc = undefined; const e = plTpsEffekt(tp, o); $("plTpsDisc").value = e.disc; o.disc = e.disc; }
        if (nySkala) o.rub = null;
        $("plTpsFran").closest(".fo-tps-egen").classList.toggle("dold", o.period !== "egen");
        if (o.period === "egen" && !o.fran) { o.fran = plTpvMandag(foIdag()); o.till = plTpPlus(o.fran, 7 * 8 - 1); $("plTpsFran").value = o.fran; $("plTpsTill").value = o.till; }
        if (nyKalla || nySkala) kryssa();
        rita();
    };
    document.querySelectorAll(".fo-tps-val select, .fo-tps-val input[type=date], #plTpsOversikt, #plTpsLegend").forEach(el => el.addEventListener("change", las));
    kryssa(); rita();
}
function plTpUtskrift(tp, o) {
    const p = foP, idag = foIdag(), rev = tp.lage === "faststalld" && tp.gallande ? tp.gallande : null;
    const e = plTpsEffekt(tp, o), v = e.v, sv = o.farg === "sv";
    const alla = plTpStruktur(plTpVisade(tp)), nrAv = {}; alla.forEach((x, i) => { nrAv[x.r.id] = i + 1; });
    let s = alla;
    if (e.disc) s = s.filter(x => x.grupp || plTpDiscMed(e.disc, plTpAnsvDisc(p, x.r.ansv)));
    if (o.oversikt) s = s.filter(x => x.grupp || x.r.typ === "mil");
    // tidsaxel
    const dat = s.flatMap(x => [x.start, x.slut]).filter(Boolean).sort(), per = o.period === "vy" ? v.period : o.period;
    const fran = o.period === "vy" ? v.fran : o.fran, till = o.period === "vy" ? v.till : o.till;
    let a0, a1;
    if (/^v\d+$/.test(per)) { a0 = plTpvMandag(idag); a1 = plTpPlus(a0, 7 * +per.slice(1) - 1); }
    else if (per === "egen" && fran && till) { a0 = fran < till ? fran : till; a1 = fran < till ? till : fran; }
    else {
        a0 = plTpvMandag(dat[0] || idag); a1 = plTpPlus(plTpvMandag(dat[dat.length - 1] || plTpPlus(idag, 30)), 6);
        if (e.skala === "manad" || e.skala === "ar") { a0 = a0.slice(0, 8) + "01"; const m = new Date(a1.slice(0, 8) + "01T12:00:00"); m.setMonth(m.getMonth() + 1); m.setDate(0); a1 = m.toISOString().slice(0, 10); }
    }
    const visaHelg = v.helger !== "dolj", dagar = [], index = {};
    for (let d = a0, n = 0; d <= a1 && n < 4000; d = plTpPlus(d, 1), n++) { const w = new Date(d + "T12:00:00").getDay(); if (visaHelg || (w !== 0 && w !== 6)) { index[d] = dagar.length; dagar.push(d); } }
    if (!dagar.length) { index[a0] = 0; dagar.push(a0); }
    const N = dagar.length, pc = i => +(i / N * 100).toFixed(4);
    const kol = (iso, slut) => { let d = iso; for (let k = 0; index[d] === undefined && k < 7; k++) d = plTpPlus(d, slut ? -1 : 1); return index[d] === undefined ? (iso < dagar[0] ? 0 : N - 1) : index[d]; };
    // papper och mått (mm)
    const [pw, ph] = FO_TPS_PAPPER[o.format] || FO_TPS_PAPPER.A3, W = (o.rikt === "landscape" ? ph : pw) - 20, H = (o.rikt === "landscape" ? pw : ph) - 20;
    const koler = e.kol.filter(id => FO_TPS_KOLMM[id]), kolmm = koler.reduce((a, id) => a + FO_TPS_KOLMM[id], 0), tlmm = Math.max(60, W - kolmm);
    const fs = FO_TPS_TEXT[o.text] || 8, rh = +(fs * 2).toFixed(1), hh = +(fs * 1.75).toFixed(1), mmPerDag = tlmm / N;
    // kalenderrubriker
    const nivaer = FO_TPV_NIVAER.map(n => n[0]).filter(n => e.rub[n]);
    if (!nivaer.length) nivaer.push(e.skala === "dag" ? "datum" : e.skala === "vecka" ? "vecka" : "manad");
    const seg = (nyckel) => { const ut = []; dagar.forEach((d, i) => { const k = nyckel(d); if (!ut.length || ut[ut.length - 1].k !== k) ut.push({ k, i0: i, i1: i, d }); else ut[ut.length - 1].i1 = i; }); return ut; };
    const nyckelAv = { ar: d => d.slice(0, 4), kvartal: d => d.slice(0, 4) + "K" + Math.floor((+d.slice(5, 7) - 1) / 3), manad: d => d.slice(0, 7), vecka: d => plTpvMandag(d), datum: d => d, veckodag: d => d };
    const tecken = fs * .55 * .3528;   // ungefärlig teckenbredd i mm
    const ryms = (t, mm) => String(t).length * tecken + 1.2 <= mm;
    const etikett = (n, x, mm) => {
        const d = x.d, mn = FO_TPV_MAN[+d.slice(5, 7) - 1], q = Math.floor((+d.slice(5, 7) - 1) / 3) + 1, vd = FO_TPV_VD[new Date(d + "T12:00:00").getDay()];
        const val = {
            ar: [d.slice(0, 4)], kvartal: ["Kv " + q + (e.rub.ar ? "" : " " + d.slice(0, 4)), "K" + q], manad: [e.rub.ar ? mn : mn + " " + d.slice(0, 4), mn, mn.slice(0, 3), mn[0].toUpperCase()],
            vecka: ["v " + foVecka(d), String(foVecka(d))], datum: [String(+d.slice(8))], veckodag: [vd, vd[0].toUpperCase()]
        }[n];
        return val.find(t => ryms(t, mm)) || "";
    };
    const huvud = nivaer.map((n, ni) => '<div class="hr" style="top:' + (ni * hh) + 'pt">' + seg(nyckelAv[n]).map(x => {
        const mm = (x.i1 - x.i0 + 1) * mmPerDag, dag = n === "datum" || n === "veckodag", w = new Date(x.d + "T12:00:00").getDay();
        return '<span class="hs' + (dag ? " c" : "") + (dag && (w === 0 || w === 6 || plTpvRod(x.d)) ? " helg" : "") + '" style="left:' + pc(x.i0) + '%;width:' + (pc(x.i1 + 1) - pc(x.i0)).toFixed(4) + '%">' + esc(etikett(n, x, mm)) + '</span>';
    }).join("") + '</div>').join("");
    // bakgrund: helger, röda dagar, arbetsfria dagar och lediga perioder som en färgad remsa, linjer för vecka, månad och år
    const ytFarg = (d) => {
        const pr = v.perioder && (tp.perioder || []).find(x => d >= x.fran && d <= x.till);
        if (pr) return plTpsHexA(sv ? plTpsGra(pr.fyll || "#fdf1bf") : (pr.fyll || "#fdf1bf"), .55);
        if (v.fria && (tp.fria || []).includes(d)) return "rgba(90,110,170,.16)";
        if (v.roda && plTpvRod(d)) return sv ? "rgba(0,0,0,.08)" : "rgba(194,59,43,.11)";
        const w = new Date(d + "T12:00:00").getDay();
        if (w === 0 || w === 6) return v.helger === "visa" ? "rgba(0,0,0,.08)" : v.helger === "tona" ? "rgba(0,0,0,.04)" : "";
        return "";
    };
    const stopp = []; let fore = null;
    dagar.forEach((d, i) => { const f = ytFarg(d); if (fore && fore.f === f) fore.i1 = i; else { fore = { f, i0: i, i1: i }; stopp.push(fore); } });
    // vektorer (inte gradienter) så att PDF:en blir liten och skarp
    let bakHtml = stopp.filter(x => x.f).map(x => '<i class="y" style="left:' + pc(x.i0) + '%;width:' + (pc(x.i1 + 1) - pc(x.i0)).toFixed(4) + '%;background:' + x.f + '"></i>').join("");
    const linjer = [];
    if (v.rutnat !== "av") {
        const t = v.rutnat === "tydligt", fa = { dag: t ? "#e2dfd8" : "#efede8", vk: t ? "#bdb9b0" : "#d9d6cf", man: t ? "#7d7a73" : "#a9a59c", ar: "#3f3d39" };
        dagar.forEach((d, i) => {
            if (!i) return; const f = dagar[i - 1];
            const k = d.slice(0, 4) !== f.slice(0, 4) ? "ar" : d.slice(0, 7) !== f.slice(0, 7) ? "man" : plTpvMandag(d) !== plTpvMandag(f) && mmPerDag * 5 >= 3 ? "vk" : mmPerDag >= 3.5 ? "dag" : "";
            if (k) linjer.push([pc(i), fa[k], k === "ar" ? .45 : .25]);
        });
    }
    if (v.idag && index[idag] !== undefined) linjer.push([+(pc(index[idag]) + 50 / N).toFixed(4), sv ? "#000000" : "#38bdf8", .45]);
    linjer.sort((a, b) => a[0] - b[0]);
    bakHtml += linjer.map(([x, f, b]) => '<i class="l" style="left:' + x + '%;border-left:' + (b * 2) + 'pt solid ' + f + ';margin-left:-' + b + 'pt"></i>').join("");
    // mönster som SVG, en definition per mönster och färg
    const defs = {}, monsterSvg = { dh: '<path d="M0 6L6 0M-1 1L1 -1M5 7L7 5"/>', dv: '<path d="M0 0L6 6M-1 5L1 7M5 -1L7 1"/>', kryss: '<path d="M0 6L6 0M-1 1L1 -1M5 7L7 5M0 0L6 6M-1 5L1 7M5 -1L7 1"/>',
        hor: '<path d="M0 3H6"/>', ver: '<path d="M3 0V6"/>', rut: '<path d="M0 3H6M3 0V6"/>', prick: '<circle cx="3" cy="3" r="0.9" stroke="none"/>' };
    const monster = (f) => {
        if (!f || !f.monster || !monsterSvg[f.monster]) return "";
        const mf = f.mf || "#111111", id = "p" + f.monster + mf.slice(1);
        if (!defs[id]) defs[id] = '<pattern id="' + id + '" width="6" height="6" patternUnits="userSpaceOnUse"><g stroke="' + mf + '" fill="' + mf + '" stroke-width="0.8">' + monsterSvg[f.monster] + '</g></pattern>';
        return '<svg class="mo" aria-hidden="true"><rect width="100%" height="100%" fill="url(#' + id + ')"/></svg>';
    };
    // staplar
    const { fmtAv, autoLista } = plTpFmtKalla(p, tp, v.auto, alla, idag);
    const svKarta = {}; let svI = 0;
    const svf = (f) => {
        if (!sv || !f) return f;
        const g = Object.assign({}, f);
        if (!g.monster && g.fyll) { if (!(g.fyll in svKarta)) svKarta[g.fyll] = FO_TPS_SVM[svI++ % FO_TPS_SVM.length]; if (svKarta[g.fyll]) g.monster = svKarta[g.fyll]; }
        if (g.fyll) g.fyll = plTpsGra(g.fyll); g.mf = "#111111"; if (g.kc) g.kc = plTpsGra(g.kc);
        return g;
    };
    const info = Object.assign({ fore: [], i: [], efter: [] }, v.info || {}), txt = (x, f) => plTpInfoText(p, tp, x, f, nrAv, idag);
    const tlCell = (x) => {
        const r = x.r; let h = "";
        if (!x.start || (r.typ === "mil" ? x.start : x.slut) < dagar[0] || x.start > dagar[N - 1]) return h;
        const fo = txt(x, info.fore), ef = txt(x, info.efter);
        if (r.typ === "mil") {
            if (!v.mil) return h;
            const mx = pc(kol(x.start)) + 50 / N;
            return (fo ? '<span class="inf fore" style="right:calc(' + (100 - mx).toFixed(4) + '% + 2mm)">' + esc(fo) + '</span>' : "") + '<span class="mil" style="left:' + mx.toFixed(4) + '%"></span>' + (ef ? '<span class="inf" style="left:calc(' + mx.toFixed(4) + '% + 2mm)">' + esc(ef) + '</span>' : "");
        }
        const i0 = kol(x.start), i1 = Math.max(i0, kol(x.slut, true)), L = pc(i0), R = pc(i1 + 1), mm = (R - L) / 100 * tlmm;
        const inne = x.grupp ? "" : txt(x, info.i), inneRyms = inne && ryms(inne, mm - 1);
        if (fo) h += '<span class="inf fore" style="right:calc(' + (100 - L).toFixed(4) + '% + 1mm)">' + esc(fo) + '</span>';
        if (x.grupp) h += '<span class="gbar" style="left:' + L + '%;width:' + (R - L).toFixed(4) + '%"></span>';
        else {
            const f = svf(fmtAv(x)) || (sv ? { fyll: "#e6e6e6" } : null), st = plTpfStil(f);
            h += '<span class="bar' + st.kl + '" style="left:' + L + '%;width:' + (R - L).toFixed(4) + '%;' + st.st + '">' + monster(f) + (inneRyms ? '<b>' + esc(inne) + '</b>' : "") + '</span>';
        }
        const efter = inne && !inneRyms ? (ef ? inne + " · " + ef : inne) : ef;
        if (efter) h += '<span class="inf" style="left:calc(' + R + '% + 1mm)">' + esc(efter) + '</span>';
        return h;
    };
    const cell = (x, id) => {
        const r = x.r;
        if (id === "nr") return '<td class="r nr">' + nrAv[r.id] + '</td>';
        if (id === "namn") return '<td style="padding-left:' + (1.2 + (r.niva || 0) * 3).toFixed(1) + 'mm">' + (r.typ === "mil" ? "◆ " : "") + esc(r.namn) + '</td>';
        if (id === "ansv") return '<td>' + esc(plTpAnsvText(p, r.ansv)) + '</td>';
        if (id === "start") return '<td>' + (x.start ? foDatumKort(x.start) : "") + '</td>';
        if (id === "slut") return '<td>' + (r.typ === "mil" || !x.slut ? "" : foDatumKort(x.slut)) + '</td>';
        if (id === "dgr") return '<td class="r">' + (r.typ === "mil" ? "0" : x.start && x.slut ? plTpDagar(tp, x.start, x.slut) : "") + '</td>';
        if (id === "fore") return '<td>' + (r.fore || []).map(f => nrAv[f]).filter(Boolean).join(", ") + '</td>';
        if (id === "status") return '<td>' + (!x.grupp && rev ? FO_TP_LAGE[plTpStatus(tp, r, idag)].namn : "") + '</td>';
        return '<td></td>';
    };
    const kolNamn = { nr: "#", namn: "Aktivitet", ansv: "Ansvarig", start: "Start", slut: "Slut", dgr: "Dgr", fore: "Efter", status: "Status" };
    // teckenförklaring
    let lg = "";
    if (o.legend && v.legend !== false) {
        const poster = (v.auto ? autoLista : (tp.legend || [])).map(x => Object.assign({}, x, svf(x)));
        const prov = (f) => { const st = plTpfStil(Object.assign({ fyll: "#cfe4dc" }, f)); return '<i class="bar' + st.kl + '" style="position:relative;' + st.st + '">' + monster(f) + '</i>'; };
        const delar = poster.filter(x => x.text).map(x => '<span>' + prov(x) + esc(x.text) + '</span>');
        if (v.perioder) (tp.perioder || []).filter(x => x.till >= dagar[0] && x.fran <= dagar[N - 1]).forEach(x => delar.push('<span><i style="background:' + plTpsHexA(sv ? plTpsGra(x.fyll || "#fdf1bf") : (x.fyll || "#fdf1bf"), .55) + '"></i>' + esc(x.namn) + (x.fri ? " (arbetsfri)" : "") + '</span>'));
        if (v.mil && s.some(x => x.r.typ === "mil")) delar.push('<span><b class="mil lg"></b>Milstolpe</span>');
        if (delar.length) lg = '<div class="legend"><b>Teckenförklaring</b>' + delar.join("") + '</div>';
    }
    const jag = p.personer.find(x => x.id === foJagId()), txtFarg = v.textfarg || "#1d1d1b";
    const css = '@page{size:' + (o.format || "A3") + ' ' + (o.rikt || "landscape") + ';margin:10mm}*{box-sizing:border-box}html{-webkit-print-color-adjust:exact;print-color-adjust:exact}' +
        'body{margin:0;font-family:Inter,"Segoe UI",Arial,sans-serif;color:#1d1d1b;font-size:' + fs + 'pt}.ark{width:' + W + 'mm}' +
        '@media screen{html{background:#e9e7e1}body{padding:0}.ark{background:#fff;padding:10mm;width:' + (W + 20) + 'mm;min-height:' + (H + 20) + 'mm}}' +
        'header{display:flex;justify-content:space-between;align-items:flex-end;gap:8mm;border-bottom:1.2pt solid #1d1d1b;padding-bottom:2mm;margin-bottom:3mm}h1{font-size:' + (fs * 1.8).toFixed(1) + 'pt;margin:0;font-weight:800}' +
        'header .meta{font-size:' + (fs * .9).toFixed(1) + 'pt;color:#55524c;text-align:right;line-height:1.45}' +
        'table{width:100%;border-collapse:collapse;table-layout:fixed}thead{display:table-header-group}tr{break-inside:avoid;page-break-inside:avoid}' +
        'th,td{border-bottom:.4pt solid #e2dfd8;padding:0 1.2mm;height:' + rh + 'pt;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;text-align:left;vertical-align:middle}' +
        'td{border-right:.4pt solid #efede8}td.tl{border-right:0}th{font-size:' + (fs * .82).toFixed(1) + 'pt;font-weight:700;text-transform:uppercase;letter-spacing:.03em;color:#55524c;vertical-align:bottom;padding-bottom:1mm;border-bottom:.9pt solid #1d1d1b;height:' + (nivaer.length * hh) + 'pt}' +
        'td.r{text-align:right}td.nr{color:#7d7a73}.g td{font-weight:700}' +
        'th.tl{padding:0;position:relative;border-left:.6pt solid #1d1d1b}td.tl{position:relative;padding:0;overflow:hidden;border-left:.6pt solid #1d1d1b}.y{position:absolute;top:0;bottom:0}.l{position:absolute;top:0;bottom:0;width:0}' +
        '.hr{position:absolute;left:0;right:0;height:' + hh + 'pt;border-bottom:.4pt solid #e2dfd8}.hr:last-child{border-bottom:0}.hs{position:absolute;top:0;bottom:0;border-left:.4pt solid #cfcbc2;padding-left:.8mm;line-height:' + hh + 'pt;overflow:hidden;white-space:nowrap;text-transform:none;letter-spacing:0;color:#1d1d1b;font-size:' + (fs * .85).toFixed(1) + 'pt}' +
        '.hs.c{text-align:center;padding:0}.hs.helg{color:#9a968d}' +
        '.bar{position:absolute;top:22%;bottom:22%;background-color:var(--fyll,#cfe4dc);border:var(--kt,.6pt) solid var(--kc,#222);display:flex;align-items:center;justify-content:center;overflow:hidden;font-size:' + (fs * .85).toFixed(1) + 'pt;font-weight:700;color:' + txtFarg + ';--mf:#111}' +
        '.bar .mo{position:absolute;inset:0;width:100%;height:100%}.bar b{position:relative}' +
        '.bar.m-ofylld{background:transparent!important}.bar b{padding:0 .6mm;background:rgba(255,255,255,.82);line-height:1.15;font-weight:700}' +
        '.gbar{position:absolute;top:38%;height:24%;background:#1d1d1b}.mil{position:absolute;top:50%;width:' + (rh * .42).toFixed(1) + 'pt;height:' + (rh * .42).toFixed(1) + 'pt;margin:-' + (rh * .21).toFixed(1) + 'pt 0 0 -' + (rh * .21).toFixed(1) + 'pt;background:#1d1d1b;transform:rotate(45deg)}' +
        '.inf{position:absolute;top:0;bottom:0;display:flex;align-items:center;white-space:nowrap;font-size:' + (fs * .9).toFixed(1) + 'pt;color:' + txtFarg + '}.inf.fore{justify-content:flex-end;color:' + (v.textfarg || "#55524c") + '}.g .inf{font-weight:700}' +
        '.legend{margin-top:4mm;display:flex;flex-wrap:wrap;align-items:center;gap:1.5mm 6mm;font-size:' + (fs * .9).toFixed(1) + 'pt;break-inside:avoid}.legend>b{font-size:' + (fs * .8).toFixed(1) + 'pt;text-transform:uppercase;letter-spacing:.04em;color:#55524c}' +
        '.legend span{display:inline-flex;align-items:center;gap:1.5mm}.legend i{display:inline-block;width:8mm;height:3mm;border:.6pt solid #222}.legend i.bar{width:8mm;height:3mm}.legend .mil.lg{position:static;display:inline-block;margin:0 1mm;width:2.6mm;height:2.6mm}' +
        'footer{margin-top:3mm;font-size:' + (fs * .8).toFixed(1) + 'pt;color:#7d7a73}';
    const meta = [rev ? "Fastställd revision " + esc(rev.rev) + " · " + foDatumKort(rev.tid) : tp.revPagar ? "Arbetsversion – ej publicerad revision" : "Utkast – ej fastställd",
        foDatumKort(dagar[0]) + " – " + foDatumKort(dagar[N - 1]) + " · " + FO_TPV_SKALOR[e.skala].namn.toLowerCase() + "svy" + (e.vyNamn ? " · " + esc(e.vyNamn) : ""),
        (e.disc ? (plTpDiscLista(e.disc).length > 1 ? "Företag " : "Företag ") + esc(plTpDiscLista(e.disc).map(d => foDiscText(p, d)).filter(Boolean).join(", ")) + " · " : "") + "Utskriven " + foDatumKort(idag) + (jag ? " av " + esc(foPersonNamn(p, jag.id)) : "")];
    const enSida = o.sidor === "en" ? '<script>(function(){var px=96/25.4,i=document.querySelector(".inre");function fit(){i.style.zoom=1;i.style.width="";var h=i.scrollHeight,z=Math.min(1,' + H + '*px/h);if(z<1){i.style.width=(' + W + '/z)+"mm";h=i.scrollHeight;z=Math.min(1,' + H + '*px/h);i.style.width=(' + W + '/z)+"mm";}i.style.zoom=z;}fit();addEventListener("beforeprint",fit);})();<\/script>' : "";
    return '<!doctype html><html lang="sv"><head><meta charset="utf-8"><title>' + esc(tp.namn) + '</title><style>' + css + '</style></head><body><div class="ark"><div class="inre">' +
        '<header><div><h1>' + esc(tp.namn) + '</h1>' + esc(p.namn) + '</div><div class="meta">' + foLoggaImg(p, "display:block;margin:0 0 4px auto;max-height:36px;max-width:160px") + meta.join("<br>") + '</div></header>' +
        '<table><colgroup>' + koler.map(id => '<col style="width:' + FO_TPS_KOLMM[id] + 'mm">').join("") + '<col></colgroup>' +
        '<thead><tr>' + koler.map(id => '<th>' + kolNamn[id] + '</th>').join("") + '<th class="tl">' + huvud + '</th></tr></thead><tbody>' +
        s.map(x => '<tr' + (x.grupp ? ' class="g"' : "") + '>' + koler.map(id => cell(x, id)).join("") + '<td class="tl">' + bakHtml + tlCell(x) + '</td></tr>').join("") +
        '</tbody></table>' + lg + '<svg width="0" height="0" style="position:absolute"><defs>' + Object.values(defs).join("") + '</defs></svg><footer>Wimo Plan · ' + esc(p.namn) + ' · ' + esc(tp.namn) + '</footer></div></div>' + enSida + '</body></html>';
}

// Dra och släpp: håll i radnumret och dra raden (med underrader) till en ny plats. Raden får nivån där den släpps.
function plTpDraRader(tp, yta) {
    yta.querySelectorAll("[data-tpnr]").forEach(el => el.addEventListener("pointerdown", (e) => {
        if (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || plTpPensel) return;
        const id = el.dataset.tpnr, y0 = e.clientY;
        let drar = false, linje = null, mal = null;
        const hitta = (ev) => {
            const r = document.elementFromPoint(ev.clientX, ev.clientY), rad = r && r.closest("[data-tprad]");
            if (!rad || rad.dataset.tprad === "ny" || rad.dataset.tprad === id) return null;
            const b = rad.getBoundingClientRect();
            return { id: rad.dataset.tprad, fore: ev.clientY < b.top + b.height / 2, b };
        };
        const flytta = (ev) => {
            if (!drar && Math.abs(ev.clientY - y0) < 6) return;
            if (!drar) { drar = true; linje = document.createElement("div"); linje.className = "fo-tp-dralinje"; document.body.appendChild(linje); document.body.classList.add("fo-tp-drar"); }
            mal = hitta(ev);
            if (mal) { linje.style.display = ""; linje.style.left = mal.b.left + "px"; linje.style.width = mal.b.width + "px"; linje.style.top = (mal.fore ? mal.b.top : mal.b.bottom) - 1 + "px"; }
            else linje.style.display = "none";
        };
        const slapp = () => {
            document.removeEventListener("pointermove", flytta); document.removeEventListener("pointerup", slapp); document.removeEventListener("pointercancel", slapp);
            if (!drar) return;
            linje.remove(); document.body.classList.remove("fo-tp-drar");
            // klicket som följer på släppet ska inte markera om raden
            const stopp = (k) => { k.stopPropagation(); k.preventDefault(); }; el.addEventListener("click", stopp, { capture: true, once: true }); setTimeout(() => el.removeEventListener("click", stopp, true), 50);
            if (mal) plTpFlyttaBlock(tp, id, mal.id, mal.fore);
        };
        document.addEventListener("pointermove", flytta); document.addEventListener("pointerup", slapp); document.addEventListener("pointercancel", slapp);
    }));
}
function plTpFlyttaBlock(tp, id, malId, fore) {
    const ord = tp.rader.map(x => ({ id: x.id, niva: x.niva || 0 }));
    const i = ord.findIndex(x => x.id === id); if (i < 0) return;
    let slut = i + 1; while (slut < ord.length && ord[slut].niva > ord[i].niva) slut++;
    if (ord.slice(i, slut).some(x => x.id === malId)) return; // inte in i sig själv
    const block = ord.splice(i, slut - i);
    let j = ord.findIndex(x => x.id === malId); if (j < 0) return;
    const malNiva = ord[j].niva;
    if (!fore) { j++; while (j < ord.length && ord[j].niva > malNiva) j++; }
    const skillnad = malNiva - block[0].niva;
    block.forEach(x => { x.niva = Math.max(0, Math.min(6, x.niva + skillnad)); });
    ord.splice(j, 0, ...block);
    if (ord.every((x, k) => x.id === tp.rader[k].id && x.niva === (tp.rader[k].niva || 0))) return;
    plTpGor(tp, "tpOrdning", { ordning: ord }, true); plTpMark = id; foRita();
}
function plTpDiscLista(v) { return String(v || "").split(",").filter(Boolean); }
function plTpDiscMed(v, d) { const l = plTpDiscLista(v); return !l.length || l.includes(d); }
// disciplinfilter med flera val
function plTpDiscMeny(p) {
    const valda = plTpDiscLista(plTpFilter.disc), akt = p.discipliner.filter(d => d.aktiv);
    const etikett = !valda.length ? "Alla företag" : valda.length === 1 ? (foDisc(p, valda[0]) ? foDisc(p, valda[0]).kod + " " + foDisc(p, valda[0]).namn : "1 företag") : valda.length + " företag";
    return '<details class="fo-tp-discmeny"><summary class="f">' + esc(etikett) + '</summary><div class="fo-tp-discpanel">' +
        akt.map(d => '<label class="fo-kryss"><input type="checkbox" data-tpdisc="' + d.id + '"' + (valda.includes(d.id) ? " checked" : "") + '> ' + foDiscChip(p, d.id) + " " + esc(d.namn) + '</label>').join("") +
        (valda.length ? '<button type="button" class="p4d-lank" data-tpdiscalla="1">Visa alla</button>' : "") + '</div></details>';
}
let plTpDiscOppen = false;
function plTpStartDag(tp) { return (tp && tp.start) || foIdag(); }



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

})();
