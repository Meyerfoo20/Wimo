/* ======================================================================
   Wimo Forma · Tidplaner (steg 7)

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
function foTpArb(tp, iso) { const d = new Date(iso + "T12:00:00").getDay(); return d !== 0 && d !== 6 && !(tp.fria || []).includes(iso); }
function foTpPlus(iso, n) { const d = new Date(iso + "T12:00:00"); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); }
function foTpNasta(tp, iso, rikt) { let d = iso, n = 0; while (!foTpArb(tp, d) && n++ < 60) d = foTpPlus(d, rikt || 1); return d; }
// längd i arbetsdagar (start och slut räknas med)
function foTpDagar(tp, start, slut) {
    if (!start || !slut || slut < start) return 0;
    let n = 0, d = start, s = 0;
    while (d <= slut && s++ < 4000) { if (foTpArb(tp, d)) n++; d = foTpPlus(d, 1); }
    return n;
}
// slutdatum för en aktivitet som börjar start och tar n arbetsdagar
function foTpSlutAv(tp, start, n) {
    let d = foTpNasta(tp, start, 1), k = 1, s = 0;
    while (k < Math.max(1, n) && s++ < 4000) { d = foTpPlus(d, 1); if (foTpArb(tp, d)) k++; }
    return d;
}
function foTpArbPlus(tp, iso, n) {
    let d = iso, k = 0, s = 0, steg = n < 0 ? -1 : 1;
    while (k < Math.abs(n) && s++ < 4000) { d = foTpPlus(d, steg); if (foTpArb(tp, d)) k++; }
    return d;
}

/* ---------- uppslag ---------- */
function foTp(p, id) { return (p.tidplaner || []).find(t => t.id === id) || null; }
function foTpLedare(p, personId) { return !personId || foKanLeda(p, personId) || foSuper(p, personId); }
// raderna som visas: arbetsversionen under utkast/revidering, annars den fastställda
function foTpVisade(tp) { return tp.lage === "faststalld" && !tp.revPagar && tp.gallande ? tp.gallande.rader : tp.rader; }
function foTpRedigerbar(tp) { return tp.lage === "utkast" || tp.revPagar; }
// grupper och framräknade datum
function foTpStruktur(rader) {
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
function foTpStatus(tp, rad, idag) {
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
function foTpLeveranser(p, idag) {
    idag = idag || foIdag();
    const ut = [];
    (p.tidplaner || []).forEach(tp => {
        if (tp.borttagen || !tp.gallande) return;
        foTpStruktur(tp.gallande.rader).forEach(x => {
            if (x.grupp || !(x.r.aktiv || (tp.typ === "aktiv" && x.r.ansv))) return;
            const slut = x.r.typ === "mil" ? x.r.start : x.r.slut;
            ut.push({ tp, rad: x.r, slut, status: foTpStatus(tp, x.r, idag), u: (tp.uppf || {})[x.r.id] || {} });
        });
    });
    return ut;
}

/* ---------- operationer ---------- */
function foTpKravLeda(p, ctx) { foKrav(foTpLedare(p, ctx.av), "Det är projekteringsledaren som äger tidplanen. Du kan rapportera prognos, risk och genomförd leverans."); }
function foTpKravRedig(tp) { foKrav(tp, "Tidplanen finns inte."); foKrav(foTpRedigerbar(tp), "Tidplanen är fastställd. Starta en revidering för att ändra den."); }
function foTpRensaRad(r) {
    const ut = { id: r.id, namn: String(r.namn || "").trim().slice(0, 200), niva: Math.max(0, Math.min(6, +r.niva || 0)), typ: r.typ === "mil" ? "mil" : "akt",
        start: r.start || "", slut: r.typ === "mil" ? "" : r.slut || "", ansv: r.ansv || null, aktiv: !!r.aktiv, resultat: String(r.resultat || "").slice(0, 300),
        fore: Array.isArray(r.fore) ? r.fore.filter(Boolean).slice(0, 20) : [], farg: r.farg || "", bank: r.bank || "" };
    if (ut.start && ut.slut && ut.slut < ut.start) ut.slut = ut.start;
    return ut;
}
function foTpJamfor(fore, efter) {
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
function foTpFmtRensa(f) {
    if (!f || typeof f !== "object") return null;
    const ut = {};
    if (FO_TPF_HEX.test(f.fyll || "")) ut.fyll = f.fyll.toLowerCase();
    if (FO_TPF_MONSTER.some(m => m[0] === f.monster) && f.monster !== "solid") ut.monster = f.monster;
    if (FO_TPF_HEX.test(f.mf || "")) ut.mf = f.mf.toLowerCase();
    if (FO_TPF_HEX.test(f.kc || "")) ut.kc = f.kc.toLowerCase();
    if ([2, 3].includes(+f.kt)) ut.kt = +f.kt;
    return Object.keys(ut).length ? ut : null;
}
function foTpRevBet(n) { return n < 26 ? String.fromCharCode(65 + n) : "R" + (n + 1); }
Object.assign(FO_OPS, {
    tpNy(p, a, ctx) {
        foTpKravLeda(p, ctx);
        const namn = String(a.namn || "").trim();
        foKrav(namn, "Ge tidplanen ett namn.");
        if (!Array.isArray(p.tidplaner)) p.tidplaner = [];
        if (p.tidplaner.some(t => t.id === a.id)) return null;
        const kalla = a.kopiaAv ? foTp(p, a.kopiaAv) : null;
        // kopia av en tidigare tidplan: nya id, inga uppföljningsuppgifter eller revisioner följer med
        const idKarta = {};
        const rader = kalla ? foTpVisade(kalla).map(r => { const n = Object.assign({}, r, { id: foId() }); idKarta[r.id] = n.id; return n; }) : [];
        rader.forEach(r => { r.fore = (r.fore || []).map(f => idKarta[f]).filter(Boolean); });
        const fmt = {}; if (kalla && kalla.fmt) Object.keys(kalla.fmt).forEach(id => { if (idKarta[id]) fmt[idKarta[id]] = Object.assign({}, kalla.fmt[id]); });
        const tp = { id: a.id, namn, typ: a.typ === "aktiv" ? "aktiv" : "klassisk", lage: "utkast", revPagar: false, rader, gallande: null, revisioner: [],
            uppf: {}, uhist: [], fria: kalla ? (kalla.fria || []).slice() : [], omplanering: "forslag", skapad: ctx.tid, av: ctx.av, andrad: ctx.tid,
            fmt, legend: kalla && kalla.legend ? JSON.parse(JSON.stringify(kalla.legend)) : [] };
        p.tidplaner.push(tp);
        foLogg(p, ctx, tp.id, "Tidplanen " + namn + " skapades" + (kalla ? " som kopia av " + kalla.namn : ""));
        return tp;
    },
    tpInst(p, a, ctx) {
        foTpKravLeda(p, ctx);
        const tp = foTp(p, a.id); foKrav(tp, "Tidplanen finns inte.");
        if (a.namn !== undefined) { foKrav(String(a.namn).trim(), "Ge tidplanen ett namn."); tp.namn = String(a.namn).trim(); }
        if (a.typ !== undefined) tp.typ = a.typ === "aktiv" ? "aktiv" : "klassisk";
        if (a.fria !== undefined) tp.fria = (a.fria || []).filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d)).sort();
        if (a.omplanering !== undefined) tp.omplanering = a.omplanering === "auto" ? "auto" : "forslag";
        if (a.borttagen !== undefined) { foKrav(!a.borttagen || String(a.orsak || "").trim(), "Ange varför."); tp.borttagen = a.borttagen ? { orsak: a.orsak, tid: ctx.tid, av: ctx.av } : null; }
        tp.andrad = ctx.tid;
        foLogg(p, ctx, tp.id, "Tidplanen " + tp.namn + " ändrades");
    },
    // en rad: ny eller ändrad (arbetsversionen)
    tpRad(p, a, ctx) {
        foTpKravLeda(p, ctx);
        const tp = foTp(p, a.tid); foTpKravRedig(tp);
        const i = tp.rader.findIndex(r => r.id === a.rad.id);
        if (i >= 0) {
            const ny = foTpRensaRad(Object.assign({}, tp.rader[i], a.rad));
            if (JSON.stringify(ny) === JSON.stringify(tp.rader[i])) return null;
            tp.rader[i] = ny;
        } else {
            const ny = foTpRensaRad(a.rad);
            foKrav(ny.namn, "Skriv vad aktiviteten heter.");
            const e = a.efter ? tp.rader.findIndex(r => r.id === a.efter) : -1;
            tp.rader.splice(e >= 0 ? e + 1 : tp.rader.length, 0, ny);
        }
        tp.andrad = ctx.tid;
        return tp.rader.find(r => r.id === a.rad.id);
    },
    tpRader(p, a, ctx) {
        // flera nya rader på en gång (aktivitetsbanken, inklistring)
        foTpKravLeda(p, ctx);
        const tp = foTp(p, a.tid); foTpKravRedig(tp);
        const nya = (a.rader || []).map(foTpRensaRad).filter(r => r.namn && !tp.rader.some(x => x.id === r.id));
        if (!nya.length) return null;
        const e = a.efter ? tp.rader.findIndex(r => r.id === a.efter) : -1;
        tp.rader.splice(e >= 0 ? e + 1 : tp.rader.length, 0, ...nya);
        tp.andrad = ctx.tid;
        return nya.length;
    },
    tpTaBort(p, a, ctx) {
        foTpKravLeda(p, ctx);
        const tp = foTp(p, a.tid); foTpKravRedig(tp);
        const ids = new Set(a.ids || []);
        const fore = tp.rader.length;
        tp.rader = tp.rader.filter(r => !ids.has(r.id));
        tp.rader.forEach(r => { r.fore = (r.fore || []).filter(f => !ids.has(f)); });
        if (tp.rader.length === fore) return null;
        tp.andrad = ctx.tid;
    },
    // ordning och nivåer (flytta upp/ned, dra in/ut). Alla rader måste vara med.
    tpOrdning(p, a, ctx) {
        foTpKravLeda(p, ctx);
        const tp = foTp(p, a.tid); foTpKravRedig(tp);
        const karta = new Map(tp.rader.map(r => [r.id, r]));
        foKrav((a.ordning || []).length === tp.rader.length && a.ordning.every(x => karta.has(x.id)), "Tidplanen har ändrats. Försök igen.");
        tp.rader = a.ordning.map(x => Object.assign(karta.get(x.id), { niva: Math.max(0, Math.min(6, +x.niva || 0)) }));
        tp.andrad = ctx.tid;
    },
    // ersätt hela arbetsversionen (ångra/gör om)
    // formatering av en eller flera rader (null = standard). Projekteringsledaren, även i en fastställd tidplan.
    tpFormat(p, a, ctx) {
        foTpKravLeda(p, ctx);
        const tp = foTp(p, a.tid); foKrav(tp, "Tidplanen finns inte.");
        const fore = JSON.stringify(tp.fmt || {}), finns = new Set(tp.rader.concat(tp.gallande ? tp.gallande.rader : []).map(r => r.id));
        const fmt = Object.assign({}, tp.fmt || {});
        if (a.alla && typeof a.alla === "object") { Object.keys(fmt).forEach(k => delete fmt[k]); Object.keys(a.alla).forEach(id => { const f = foTpFmtRensa(a.alla[id]); if (f && finns.has(id)) fmt[id] = f; }); }
        else if (a.per && typeof a.per === "object") Object.keys(a.per).filter(id => finns.has(id)).forEach(id => { const f = foTpFmtRensa(a.per[id]); if (f) fmt[id] = f; else delete fmt[id]; });
        else (a.ids || []).filter(id => finns.has(id)).forEach(id => { const f = foTpFmtRensa(a.fmt); if (f) fmt[id] = f; else delete fmt[id]; });
        if (JSON.stringify(fmt) === fore) return null;
        tp.fmt = fmt; tp.andrad = ctx.tid;
        return true;
    },
    // teckenförklaring: projektets egen betydelse av färger och mönster
    tpLegend(p, a, ctx) {
        foTpKravLeda(p, ctx);
        const tp = foTp(p, a.tid); foKrav(tp, "Tidplanen finns inte.");
        const poster = (Array.isArray(a.poster) ? a.poster : []).slice(0, 40).map(x => Object.assign({ id: String(x.id || foId()).slice(0, 40), text: String(x.text || "").trim().slice(0, 80) }, foTpFmtRensa(x) || {}))
            .filter(x => x.text || x.fyll || x.monster);
        if (JSON.stringify(poster) === JSON.stringify(tp.legend || [])) return null;
        tp.legend = poster; tp.andrad = ctx.tid;
        foLogg(p, ctx, tp.id, "Teckenförklaringen i " + tp.namn + " ändrades");
        return true;
    },
    tpErsatt(p, a, ctx) {
        foTpKravLeda(p, ctx);
        const tp = foTp(p, a.tid); foTpKravRedig(tp);
        tp.rader = (a.rader || []).map(foTpRensaRad);
        tp.andrad = ctx.tid;
    },
    tpPublicera(p, a, ctx) {
        foTpKravLeda(p, ctx);
        const tp = foTp(p, a.tid); foTpKravRedig(tp);
        foKrav(tp.rader.length, "Tidplanen är tom.");
        foKrav(!tp.gallande || String(a.anledning || "").trim(), "Ange anledningen till revideringen.");
        const andringar = tp.gallande ? foTpJamfor(tp.gallande.rader, tp.rader) : [];
        const rev = { rev: foTpRevBet(tp.revisioner.length), tid: ctx.tid, av: ctx.av, anledning: String(a.anledning || "").trim() || "Första fastställda versionen",
            andringar, rader: JSON.parse(JSON.stringify(tp.rader)) };
        tp.revisioner.push(rev);
        tp.gallande = rev;
        tp.lage = "faststalld"; tp.revPagar = false; tp.andrad = ctx.tid;
        foLogg(p, ctx, tp.id, tp.namn + " fastställdes, revision " + rev.rev);
        return rev;
    },
    tpRevidera(p, a, ctx) {
        foTpKravLeda(p, ctx);
        const tp = foTp(p, a.tid); foKrav(tp && tp.lage === "faststalld" && !tp.revPagar, "Tidplanen kan inte revideras nu.");
        tp.revPagar = true;
        tp.rader = JSON.parse(JSON.stringify(tp.gallande.rader));
        tp.andrad = ctx.tid;
        foLogg(p, ctx, tp.id, "Revidering av " + tp.namn + " påbörjad");
    },
    tpAvbrytRev(p, a, ctx) {
        foTpKravLeda(p, ctx);
        const tp = foTp(p, a.tid); foKrav(tp && tp.revPagar, "Ingen revidering pågår.");
        tp.revPagar = false;
        tp.rader = JSON.parse(JSON.stringify(tp.gallande.rader));
        foLogg(p, ctx, tp.id, "Revideringen av " + tp.namn + " avbröts");
    },
    // Uppföljning: prognos, utfall, risk, konsekvens. Ändrar aldrig fastställda datum.
    tpUppf(p, a, ctx) {
        const tp = foTp(p, a.tid); foKrav(tp && tp.gallande, "Tidplanen är inte fastställd än.");
        const rad = tp.gallande.rader.find(r => r.id === a.rad); foKrav(rad, "Aktiviteten finns inte i den fastställda tidplanen.");
        if (a.konsekvens !== undefined) foTpKravLeda(p, ctx);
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
        foTpKravLeda(p, ctx);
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
        const tp = foTp(p, a.tid);
        if (!rev || !tp) return;
        const till = p.personer.filter(x => x.aktiv !== false).map(x => x.id);
        foAvisera(p, ctx, "tidplan", { typ: "tidplan", id: tp.id }, till, (tp.revisioner.length > 1 ? "Reviderad tidplan: " : "Ny fastställd tidplan: ") + tp.namn + " rev " + rev.rev +
            (rev.andringar.length ? " – " + rev.andringar.length + " ändringar" : ""));
    },
    tpUppf(p, a, ctx, u) {
        const tp = foTp(p, a.tid);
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
const FO_TPV_LS = "wimo_forma_tpvy";
const FO_TPV_SKALOR = {
    dag: { namn: "Dag", dw: 30, rub: { manad: 1, vecka: 1, datum: 1, veckodag: 1 } },
    vecka: { namn: "Vecka", dw: 9, rub: { ar: 1, manad: 1, vecka: 1 } },
    manad: { namn: "Månad", dw: 3.2, rub: { ar: 1, manad: 1 } },
    ar: { namn: "År", dw: 1.1, rub: { ar: 1, kvartal: 1, manad: 1 } }
};
const FO_TPV_NIVAER = [["ar", "År"], ["kvartal", "Kvartal"], ["manad", "Månad"], ["vecka", "Vecka"], ["datum", "Datum"], ["veckodag", "Veckodag"]];
const FO_TPV_TATHET = { kompakt: { namn: "Kompakt", rh: 28, sh: 16 }, normal: { namn: "Normal", rh: 34, sh: 20 }, luftig: { namn: "Luftig", rh: 42, sh: 24 } };
const FO_TPV_STD = { info: { fore: ["nr"], i: ["dgr"], efter: ["namn"] }, auto: "", legend: true, tabell: "full", skala: "", rub: {}, dw: {}, period: "alla", fran: "", till: "", helger: "dolj", roda: true, fria: true, rutnat: "diskret", idag: true, tathet: "kompakt" };
const FO_TPV_MAN = ["januari", "februari", "mars", "april", "maj", "juni", "juli", "augusti", "september", "oktober", "november", "december"];
const FO_TPV_VD = ["sön", "mån", "tis", "ons", "tor", "fre", "lör"];
let foTpMeny = "";   // vilken utfällbar meny som är öppen (behålls vid omritning)
let foTpMenyScroll = 0; // menyns scrolläge (behålls vid omritning)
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
const FO_TPV_INFO = [["nr", "Nr"], ["namn", "Namn"], ["dgr", "Dagar"], ["start", "Start"], ["slut", "Slut"], ["ansv", "Ansvarig"], ["foretag", "Företag"], ["status", "Status"]];
const FO_TPV_AUTO = [["", "Av – egen formatering"], ["disc", "Disciplin"], ["foretag", "Företag"], ["grupp", "Aktivitetsgrupp"], ["status", "Status"]];
let foTpMarkade = new Set(), foTpPensel = null;
const FO_TPF_SENAST = "wimo_forma_tpf_senast", FO_TPF_SPARADE = "wimo_forma_tpf_sparade";
// stil för en stapel: CSS-variabler och mönsterklass
function foTpfStil(f) {
    if (!f) return { kl: "", st: "" };
    return { kl: " fmt" + (f.monster ? " m-" + f.monster : ""), st: (f.fyll ? "--fyll:" + f.fyll + ";" : "") + (f.mf ? "--mf:" + f.mf + ";" : "") + (f.kc ? "--kc:" + f.kc + ";" : "") + (f.kt ? "--kt:" + f.kt + "px;" : "") };
}
function foTpv() {
    const l = foLasLs(FO_TPV_LS, {}), v = Object.assign({}, FO_TPV_STD, l && typeof l === "object" ? l : {});
    if (!FO_TPV_SKALOR[v.skala]) v.skala = FO_TPV_SKALOR[foTpZoom] ? foTpZoom : "vecka";
    if (!FO_TPV_TATHET[v.tathet]) v.tathet = "kompakt";
    if (!["dolj", "tona", "visa"].includes(v.helger)) v.helger = "dolj";
    if (!["av", "diskret", "tydligt"].includes(v.rutnat)) v.rutnat = "diskret";
    return v;
}
function foTpvSpara(nyc) { const v = Object.assign(foTpv(), nyc); foSkrivLs(FO_TPV_LS, v); foTpZoom = v.skala; return v; }
function foTpvRub(v) { const r = Object.assign({}, FO_TPV_SKALOR[v.skala].rub, (v.rub || {})[v.skala] || {}); Object.keys(r).forEach(k => { if (!r[k]) delete r[k]; }); return r; }
function foTpvDw(v) { return Math.max(0.5, Math.min(60, +((v.dw || {})[v.skala]) || FO_TPV_SKALOR[v.skala].dw)); }
function foTpvMandag(iso) { const d = new Date(iso + "T12:00:00"); d.setDate(d.getDate() - (d.getDay() + 6) % 7); return d.toISOString().slice(0, 10); }
// Röda dagar visas bara (de ändrar inte arbetskalendern). Kräver kalender.js från Plan.
function foTpvRod(iso) { try { return typeof svenskaHelgdagar === "function" ? svenskaHelgdagar(+iso.slice(0, 4)).get(iso) || "" : ""; } catch (e) { return ""; } }
// Antal arbetsdagar från a till b (b räknas, a inte). Negativt om b ligger före a.
function foTpArbMellan(tp, a, b) {
    if (a === b) return 0;
    const steg = b > a ? 1 : -1; let n = 0, d = a;
    for (let s = 0; d !== b && s < 4000; s++) { d = foTpPlus(d, steg); if (foTpArb(tp, d)) n += steg; }
    return n;
}
const FO_TP_FARGER = ["", "bla", "orange", "lila", "rod", "brun"];
let foTpVal = "", foTpZoom = "vecka", foTpIhop = new Set(), foTpMark = "", foTpFilter = { disc: "", min: false, rev: "" }, foTpBankOppen = false;
const foTpAngra = {}, foTpGorOm = {};
function foTpAktuell(p) {
    const l = (p.tidplaner || []).filter(t => !t.borttagen);
    if (!l.some(t => t.id === foTpVal)) foTpVal = (l[0] || {}).id || "";
    return foTp(p, foTpVal);
}
function foTpAnsvText(p, ansv) { return ansv ? foPartText(p, ansv) : ""; }
function foTpAnsvDisc(p, ansv) { return !ansv ? "" : ansv.disc ? ansv.disc : ansv.person ? (foPersonDisc(p, ansv.person)[0] || "") : ""; }
// ångra: ögonblicksbild av arbetsversionen före varje ändring
function foTpGor(tp, typ, a, tyst) {
    const fore = typ === "tpFormat" ? { fmt: JSON.stringify(tp.fmt || {}) } : { rader: JSON.stringify(tp.rader) };
    const r = foGor(typ, Object.assign({ tid: tp.id }, a), tyst);
    if (r !== null && r !== undefined && r !== false) {
        (foTpAngra[tp.id] = foTpAngra[tp.id] || []).push(fore);
        if (foTpAngra[tp.id].length > 60) foTpAngra[tp.id].shift();
        foTpGorOm[tp.id] = [];
    }
    return r;
}
function foTpAngraSteg(tp, igen) {
    const fran = igen ? foTpGorOm : foTpAngra, till = igen ? foTpAngra : foTpGorOm;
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
    const p = foP, jag = foJagId(), leda = foTpLedare(p, jag), idag = foIdag();
    const lista = (p.tidplaner || []).filter(t => !t.borttagen);
    const tp = foTpAktuell(p);
    if (!tp) {
        yta.innerHTML = foTopp("Tidplaner") + foTomt("Ingen tidplan ännu",
            "Upprätta projekteringstidplanen direkt i Forma. Hämta aktiviteter från aktivitetsbanken, sätt datum och fastställ när den är klar. Tidplanen i Forma är helt fristående från Wimo Plan.",
            leda ? '<button type="button" class="p4-btn p4-btn-primar" id="foTpNy">Ny tidplan</button>' : "");
        const b = document.getElementById("foTpNy"); if (b) b.addEventListener("click", foTpNyDialog);
        return;
    }
    const redig = foTpRedigerbar(tp) && leda;
    const visaRev = foTpFilter.rev ? tp.revisioner.find(r => r.rev === foTpFilter.rev) : null;
    const rader = visaRev ? visaRev.rader : foTpVisade(tp);
    const struktur = foTpStruktur(rader);
    const uppfLage = tp.lage === "faststalld" && !tp.revPagar && !visaRev;
    // filter: min disciplin / mina leveranser
    const minaDisc = foPersonDisc(p, jag);
    const synlig = (x) => {
        if (foTpFilter.disc && foTpAnsvDisc(p, x.r.ansv) !== foTpFilter.disc && !x.grupp) return false;
        if (foTpFilter.min && !x.grupp && !(x.r.ansv && (foArPart(p, jag, x.r.ansv) || minaDisc.includes(foTpAnsvDisc(p, x.r.ansv))))) return false;
        return true;
    };
    // hopfällda grupper döljer sina rader
    const dold = new Set();
    struktur.forEach((x, i) => {
        if (x.grupp && foTpIhop.has(x.r.id)) for (let j = i + 1; j < struktur.length && (struktur[j].r.niva || 0) > (x.r.niva || 0); j++) dold.add(j);
    });
    const vis = struktur.filter((x, i) => !dold.has(i) && synlig(x));
    // axel: personliga visningsinställningar (tidsskala, period, helger, zoom)
    const v = foTpv(), rub = foTpvRub(v), visaHelg = v.helger !== "dolj";
    foTpZoom = v.skala;
    const dat = struktur.flatMap(x => [x.start, x.slut]).filter(Boolean).sort();
    let ax0, ax1;
    if (/^v\d+$/.test(v.period)) { ax0 = foTpvMandag(idag); ax1 = foTpPlus(ax0, 7 * +v.period.slice(1) - 1); }
    else if (v.period === "egen" && v.fran && v.till && v.fran <= v.till) { ax0 = v.fran; ax1 = v.till; }
    else {
        ax0 = dat[0] || idag; if (idag < ax0) ax0 = idag;
        ax1 = dat[dat.length - 1] || foTpPlus(idag, 90); if (ax1 < idag) ax1 = idag;
        const marg = { dag: 7, vecka: 14, manad: 28, ar: 60 }[v.skala];
        ax0 = foTpvMandag(foTpPlus(ax0, -marg)); ax1 = foTpPlus(foTpvMandag(foTpPlus(ax1, marg)), 6);
        if (v.skala === "ar") { ax0 = ax0.slice(0, 8) + "01"; }
    }
    const dagar = [], index = {};
    for (let d = ax0, s = 0; d <= ax1 && s < 4000; d = foTpPlus(d, 1), s++) { const w = new Date(d + "T12:00:00").getDay(); if (visaHelg || (w !== 0 && w !== 6)) { index[d] = dagar.length; dagar.push(d); } }
    const dw = foTpvDw(v);
    // hela tidplanen: fyll åtminstone den synliga bredden, så att det inte blir en tom yta till höger
    if (v.period === "alla") {
        const minB = Math.max(600, (window.innerWidth || 1400) - 260) * 0.62;
        for (let d = foTpPlus(dagar[dagar.length - 1], 1), s = 0; dagar.length * dw < minB && s < 4000; d = foTpPlus(d, 1), s++) { const w = new Date(d + "T12:00:00").getDay(); if (visaHelg || (w !== 0 && w !== 6)) { index[d] = dagar.length; dagar.push(d); } }
        ax1 = dagar[dagar.length - 1];
    }
    const bredd = Math.round(dagar.length * dw);
    const kol = (iso, slut) => { let d = iso; for (let s = 0; index[d] === undefined && s < 7; s++) d = foTpPlus(d, slut ? -1 : 1); return index[d] === undefined ? (iso < ax0 ? 0 : dagar.length - 1) : index[d]; };
    const utanfor = (a, b) => (b || a) < dagar[0] || a > dagar[dagar.length - 1];
    // kolumner
    const kolumner = [
        { id: "nr", namn: "#", b: "44px" }, { id: "namn", namn: "Aktivitet", b: "minmax(60px, 1fr)" }, { id: "ansv", namn: "Ansvarig", b: "84px" },
        { id: "start", namn: "Start", b: "88px" }, { id: "slut", namn: "Slut", b: "88px" }, { id: "dgr", namn: "Dgr", b: "44px" }
    ].concat(uppfLage ? [{ id: "status", namn: "Status", b: "168px" }] : [{ id: "fore", namn: "Efter", b: "60px" }])
        .filter(k => v.tabell === "namn" ? k.id === "nr" || k.id === "namn" : !foTpDoldaKol().includes(k.id));
    const kolMall = kolumner.map(k => k.b).join(" ");
    const nrAv = {}; struktur.forEach((x, i) => { nrAv[x.r.id] = i + 1; });
    const cell = (x, k) => {
        const r = x.r, e = redig && !(x.grupp && ["start", "slut", "dgr"].includes(k.id)) ? ' tp-e" tabindex="-1' : "";
        if (k.id === "nr") { const ef = (tp.fmt || {})[r.id]; return '<div class="tp-c tp-nr" data-tpnr="' + r.id + '" title="Klicka för att markera. Ctrl/Cmd: flera, Shift: ett intervall.">' + (ef && ef.fyll ? '<span class="tp-farg fo-tpf-prick" style="--fyll:' + ef.fyll + '"></span>' : r.farg ? '<span class="tp-farg tpc-' + r.farg + '"></span>' : "") + nrAv[r.id] + '</div>'; }
        if (k.id === "namn") return '<div class="tp-c' + e + '" data-tpfalt="namn">' + (x.grupp ? '<button type="button" class="tp-ihop" data-tpihop="' + r.id + '" aria-expanded="' + !foTpIhop.has(r.id) + '" aria-label="Fäll ihop eller visa">' + (foTpIhop.has(r.id) ? "▸" : "▾") + '</button>' : "") +
            (r.typ === "mil" ? '<span class="fo-tp-mil" aria-hidden="true">◆</span>' : "") + '<span class="tp-namntext">' + esc(r.namn) + '</span>' + (r.aktiv ? ' <span class="fo-tp-akt" title="Aktiv leverans – bevakas">●</span>' : "") + '</div>';
        if (k.id === "ansv") return '<div class="tp-c' + e + '" data-tpfalt="ansv">' + (r.ansv && r.ansv.disc ? foDiscChip(p, r.ansv.disc) : esc(foTpAnsvText(p, r.ansv))) + '</div>';
        if (k.id === "start") return '<div class="tp-c tp-per' + e + '" data-tpfalt="start">' + (x.start ? foDatumKort(x.start) : "") + '</div>';
        if (k.id === "slut") return '<div class="tp-c tp-per' + e + '" data-tpfalt="slut">' + (r.typ === "mil" ? "" : x.slut ? foDatumKort(x.slut) : "") + '</div>';
        if (k.id === "dgr") return '<div class="tp-c tp-per' + e + '" data-tpfalt="dgr" style="justify-content:flex-end">' + (r.typ === "mil" ? "0" : x.start && x.slut ? foTpDagar(tp, x.start, x.slut) : "") + '</div>';
        if (k.id === "fore") return '<div class="tp-c tp-per' + e + '" data-tpfalt="fore">' + (r.fore || []).map(f => nrAv[f]).filter(Boolean).join(", ") + '</div>';
        if (k.id === "status") {
            if (x.grupp) return '<div class="tp-c"></div>';
            const st = foTpStatus(tp, r, idag), u = (tp.uppf || {})[r.id] || {};
            const visas = r.aktiv || tp.typ === "aktiv" || u.tid;
            return '<div class="tp-c fo-tp-statuscell"><button type="button" class="fo-tp-stat" data-tpuppf="' + r.id + '" title="Rapportera prognos, risk eller genomförd">' +
                (visas || st === "klar" ? '<span class="fo-lage ' + FO_TP_LAGE[st].kl + '"><i aria-hidden="true"></i>' + FO_TP_LAGE[st].namn + '</span>' : '<span class="tp-tom">–</span>') + (u.prognos && st !== "klar" ? ' <small>prog. ' + foDatumKort(u.prognos) + '</small>' : "") + '</button></div>';
        }
        return '<div class="tp-c"></div>';
    };
    const iFokus = (x) => foTpMark === x.r.id || foTpMarkade.has(x.r.id);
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
    const veckoNyckel = d => foTpvMandag(d);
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
            const kl = dagniva ? (x.d === idag ? " idag" : "") + (wd === 0 || wd === 6 ? " helg" : "") + (foTpvRod(x.d) ? " rod" : "") : "";
            const t = etikett[n](x, w);
            return '<span class="fo-tpv-h' + kl + '" style="left:' + Math.round(x.i0 * dw) + 'px;width:' + Math.round(w) + 'px"' + (dagniva && foTpvRod(x.d) ? ' title="' + esc(foTpvRod(x.d)) + '"' : "") + '>' + (t ? '<b>' + t + '</b>' : "") + '</span>';
        }).join("") + '</div>';
    });
    const huvudHojd = Math.max(28, nivaer.length * RH + 2);
    // bakgrund: helger, röda dagar och arbetsfria dagar som ytor; linjer för vecka, månad och år
    let bak = "";
    const ytaBak = (i0, i1, kl, titel) => '<i class="fo-tpv-yta ' + kl + '" style="left:' + Math.round(i0 * dw) + 'px;width:' + Math.max(1, Math.round((i1 - i0 + 1) * dw)) + 'px"' + (titel ? ' title="' + esc(titel) + '"' : "") + '></i>';
    const omraden = (test) => { const ut = []; dagar.forEach((d, i) => { if (test(d)) { if (ut.length && ut[ut.length - 1][1] === i - 1) ut[ut.length - 1][1] = i; else ut.push([i, i]); } }); return ut; };
    if (v.helger === "tona" || v.helger === "visa") omraden(d => { const w = new Date(d + "T12:00:00").getDay(); return w === 0 || w === 6; }).forEach(([a, b]) => { bak += ytaBak(a, b, "helg" + (v.helger === "visa" ? " tydlig" : "")); });
    if (v.roda) omraden(d => !!foTpvRod(d)).forEach(([a, b]) => { bak += ytaBak(a, b, "rod", foTpvRod(dagar[a])); });
    if (v.fria) omraden(d => (tp.fria || []).includes(d)).forEach(([a, b]) => { bak += ytaBak(a, b, "fri", "Arbetsfri dag i tidplanen"); });
    if (v.rutnat !== "av") {
        let fore = "";
        dagar.forEach((d, i) => {
            if (!i) { fore = d; return; }
            const ar = d.slice(0, 4) !== fore.slice(0, 4), man = d.slice(0, 7) !== fore.slice(0, 7), vk = foTpvMandag(d) !== foTpvMandag(fore);
            const kl = ar ? "ar" : man ? "man" : vk && dw * 5 >= 14 ? "vk" : "";
            if (kl) bak += '<i class="fo-tpv-linje ' + kl + '" style="left:' + Math.round(i * dw) + 'px"></i>';
            fore = d;
        });
    }
    const bas = tp.revPagar && tp.gallande ? new Map(foTpStruktur(tp.gallande.rader).map(x => [x.r.id, x])) : null;
    // effektiv formatering: automatisk färg (bara visning) eller tidplanens egen formatering
    const auto = v.auto, autoKat = {}, autoLista = [];
    const gruppAv = {}; { let g = []; struktur.forEach(x => { g = g.slice(0, x.r.niva || 0); if (x.grupp) g[x.r.niva || 0] = x.r.id; gruppAv[x.r.id] = g[0] && g[0] !== x.r.id ? g[0] : (x.grupp ? x.r.id : ""); }); }
    const katAv = (x) => {
        const r = x.r, a = r.ansv || {}, per = a.person ? foPerson(p, a.person) : null;
        if (auto === "disc") { const d = a.disc || (per && (per.disc || [])[0]); return d ? { k: d, n: foDiscText(p, d) } : { k: "", n: "Ingen disciplin" }; }
        if (auto === "foretag") { const f = per && foForetag(p, per.foretagId); return f ? { k: f.id, n: f.namn } : { k: "", n: "Inget företag" }; }
        if (auto === "grupp") { const g = gruppAv[r.id], gr = g && tp.rader.find(y => y.id === g); return gr ? { k: g, n: gr.namn } : { k: "", n: "Utan grupp" }; }
        if (auto === "status") { const st = foTpStatus(tp, r, idag); return { k: st, n: FO_TP_LAGE[st].namn }; }
        return null;
    };
    const fmtAv = (x) => {
        const egen = (tp.fmt || {})[x.r.id] || null;
        if (!auto || x.grupp || x.r.typ === "mil") return egen;
        const kat = katAv(x); if (!kat) return egen;
        if (!(kat.k in autoKat)) { autoKat[kat.k] = kat.k ? FO_TPF_AUTO[autoLista.length % FO_TPF_AUTO.length] : "#e7e5e0"; autoLista.push({ fyll: autoKat[kat.k], text: kat.n }); }
        return Object.assign({}, egen || {}, { fyll: autoKat[kat.k] });
    };
    // text före, i och efter stapeln (personligt val)
    const info = Object.assign({ fore: [], i: [], efter: [] }, v.info || {});
    const infoText = (x, falt) => falt.map(f => {
        const r = x.r;
        if (f === "nr") return nrAv[r.id];
        if (f === "namn") return r.namn;
        if (f === "dgr") return r.typ === "mil" ? "" : x.start && x.slut ? foTpDagar(tp, x.start, x.slut) : "";
        if (f === "start") return x.start ? foDatumKort(x.start) : "";
        if (f === "slut") return r.typ === "mil" ? "" : x.slut ? foDatumKort(x.slut) : "";
        if (f === "ansv") return r.ansv ? foTpAnsvText(p, r.ansv) : "";
        if (f === "foretag") { const per = r.ansv && r.ansv.person ? foPerson(p, r.ansv.person) : null, ft = per && foForetag(p, per.foretagId); return ft ? ft.namn : ""; }
        if (f === "status") return tp.gallande ? FO_TP_LAGE[foTpStatus(tp, r, idag)].namn : "";
        return "";
    }).filter(t => t !== "" && t !== undefined && t !== null).join(" · ");
    const stapel = (x) => {
        if (!x.start) return "";
        const r = x.r, u = (tp.uppf || {})[r.id] || {};
        const titel = esc(r.namn) + "\n" + (r.typ === "mil" ? "Milstolpe " + foDatumKort(x.start) : foDatumKort(x.start) + " – " + foDatumKort(x.slut) + " · " + foTpDagar(tp, x.start, x.slut) + " arbetsdagar") + (r.ansv ? "\n" + foTpAnsvText(p, r.ansv) : "");
        let html = "";
        if (bas && bas.has(r.id)) { const b = bas.get(r.id); if (b.start && (b.start !== x.start || b.slut !== x.slut)) { const i0 = kol(b.start), i1 = r.typ === "mil" ? i0 : kol(b.slut, true); html += '<div class="tp-stapel tp-ghost fo-tp-bas" style="left:' + i0 * dw + 'px;width:' + Math.max(dw, (i1 - i0 + 1) * dw) + 'px" title="Fastställd: ' + b.start + "–" + (b.slut || b.start) + '"></div>'; } }
        if (utanfor(x.start, r.typ === "mil" ? x.start : x.slut)) return html;
        const fore = infoText(x, info.fore), efter = infoText(x, info.efter);
        const etik = (txt, kl, xpx) => txt ? '<span class="fo-tpv-info ' + kl + (x.grupp ? " grupp" : "") + '" style="left:' + Math.round(xpx) + 'px">' + esc(txt) + '</span>' : "";
        if (r.typ === "mil") { const i0 = kol(x.start), mx = i0 * dw + dw / 2; return html + etik(fore, "fore", mx - 9) + '<div class="fo-tp-milstolpe" style="left:' + mx + 'px" data-tpstapel="' + r.id + '" title="' + titel + '"></div>' + etik(efter, "efter", mx + 10); }
        const i0 = kol(x.start), i1 = kol(x.slut, true), bx = i0 * dw, bw = Math.max(dw, (i1 - i0 + 1) * dw);
        const st = uppfLage ? foTpStatus(tp, r, idag) : "";
        const f = x.grupp ? null : foTpfStil(fmtAv(x)), inne = x.grupp ? "" : infoText(x, info.i);
        const ryms = inne && inne.length * 6.4 + 10 < bw;
        html += etik(fore, "fore", bx - 6) +
            '<div class="tp-stapel' + (x.grupp ? " fo-tp-gstapel" : "") + (f ? f.kl : "") + (st === "sen" || st === "passerad" ? " fo-tp-varn" : "") + '" style="left:' + bx + 'px;width:' + bw + 'px;' + (f ? f.st : "") + '"' +
            (redig && !x.grupp ? ' data-tpstapel="' + r.id + '" tabindex="0"' : "") + ' title="' + titel + '">' + (ryms ? '<span class="tp-dgr">' + esc(inne) + '</span>' : "") +
            (redig && !x.grupp ? '<span class="tp-hand v" data-tphand="v"></span><span class="tp-hand h" data-tphand="h"></span>' : "") + '</div>' +
            etik(inne && !ryms ? (efter ? inne + " · " + efter : inne) : efter, "efter", bx + bw + 6);
        if (uppfLage && u.prognos && x.slut && u.prognos !== x.slut) html += '<div class="fo-tp-prog" style="left:' + (kol(u.prognos, true) * dw + dw / 2) + 'px" title="Prognos ' + u.prognos + '"></div>';
        return html;
    };
    const kalRader = vis.map(x => '<div class="tp-kalrad' + (x.r.farg ? " tpc-" + x.r.farg : "") + '" data-tpkal="' + x.r.id + '">' + stapel(x) + '</div>').join("") + Array.from({ length: antalNya }, () => '<div class="tp-kalrad" data-tpspar="ny"></div>').join("");
    const idagX = index[idag] !== undefined ? index[idag] * dw + dw / 2 : (kol(idag)) * dw;
    const visaIdag = v.idag && idag >= dagar[0] && idag <= dagar[dagar.length - 1];
    // topp, val av tidplan och läge
    const lagetext = tp.lage === "utkast" ? '<span class="fo-chip">Utkast</span>' : tp.revPagar ? '<span class="fo-chip fo-tp-revchip">Revidering pågår</span>' :
        '<span class="fo-chip fo-tp-faststalld">Fastställd rev ' + esc(tp.gallande.rev) + '</span>';
    let html = foTopp("Tidplaner", (leda ? '<button class="navknapp" type="button" id="foTpNy">Ny tidplan</button>' : "") +
        '<button class="navknapp" type="button" id="foTpSkriv">PDF</button><button class="navknapp" type="button" id="foTpExport">Excel</button>');
    html += '<div class="fo-tp-topp"><div class="fo-tp-val">' + (lista.length > 1 ? '<select class="f" id="foTpVal" aria-label="Tidplan">' + lista.map(t => '<option value="' + t.id + '"' + (t.id === tp.id ? " selected" : "") + '>' + esc(t.namn) + '</option>').join("") + '</select>' : '<b class="fo-tp-namn">' + esc(tp.namn) + '</b>') +
        lagetext + '<span class="fo-chip">' + (tp.typ === "aktiv" ? "Aktiv tidplan" : "Klassisk tidplan") + '</span>' + (leda ? '<button type="button" class="p4d-lank" id="foTpInst">Inställningar</button>' : "") + '</div>' +
        '<div class="fo-tp-lagesknappar">' + (leda && tp.lage === "utkast" ? '<button type="button" class="p4-btn p4-btn-primar" id="foTpPubl">Fastställ</button>' : "") +
        (leda && tp.lage === "faststalld" && !tp.revPagar ? '<button type="button" class="p4-btn p4-btn-ljus" id="foTpRev">Revidera</button>' : "") +
        (leda && tp.revPagar ? '<button type="button" class="p4-btn p4-btn-ljus" id="foTpAvbryt">Avbryt revidering</button><button type="button" class="p4-btn p4-btn-primar" id="foTpPubl">Publicera revision</button>' : "") + '</div></div>';
    if (tp.revPagar) html += '<p class="notis fo-tp-notis">Du arbetar i en arbetsversion. Den fastställda tidplanen (rev ' + esc(tp.gallande.rev) + ') gäller tills du publicerar revisionen. Streckade staplar visar de fastställda tiderna.</p>';
    if (!leda && tp.lage === "utkast") html += '<p class="notis fo-tp-notis">Tidplanen är ett utkast och är inte fastställd än.</p>';
    if (visaRev) html += '<p class="notis fo-tp-notis">Du tittar på revision ' + esc(visaRev.rev) + ' från ' + foDatumKort(visaRev.tid) + ' (' + esc(visaRev.anledning) + '). <button type="button" class="p4d-lank" id="foTpRevTill">Visa gällande</button></p>';
    // verktygsrad
    html += '<div class="fo-tp-verktyg">' +
        '<div class="tp-nav" role="group" aria-label="Tidsskala">' + Object.keys(FO_TPV_SKALOR).map(z => '<button type="button" data-tpskala="' + z + '" aria-pressed="' + (v.skala === z) + '" class="' + (v.skala === z ? "vald" : "") + '">' + FO_TPV_SKALOR[z].namn + '</button>').join("") + '</div>' +
        '<div class="tp-nav" role="group" aria-label="Zoom"><button type="button" data-tpzoomsteg="-1" title="Zooma ut" aria-label="Zooma ut">−</button><button type="button" data-tpzoomsteg="1" title="Zooma in" aria-label="Zooma in">+</button>' +
            '<button type="button" id="foTpAnpassa" title="Anpassa perioden till skärmens bredd">Anpassa</button><button type="button" id="foTpIdag">Idag</button></div>' +
        foTpPeriodMeny(v, vis) + foTpVisningMeny(v, rub) + (leda ? foTpFormatMeny(tp) : "") +
        (redig ? '<span class="tp-markdel"></span><div class="tp-nav"><button type="button" id="foTpBank" aria-pressed="' + foTpBankOppen + '" class="' + (foTpBankOppen ? "vald" : "") + '">Aktivitetsbank</button>' +
            '<button type="button" data-tpverk="mil" title="Ny milstolpe under markerad rad">+ Milstolpe</button></div>' +
            '<div class="tp-nav" role="group" aria-label="Markerad rad"><button type="button" data-tpverk="ut" title="Dra ut (Alt+←)" aria-label="Dra ut">⇤</button><button type="button" data-tpverk="in" title="Dra in under raden ovanför (Alt+→)" aria-label="Dra in">⇥</button>' +
            '<button type="button" data-tpverk="upp" title="Flytta upp (Alt+↑)" aria-label="Flytta upp">↑</button><button type="button" data-tpverk="ned" title="Flytta ned (Alt+↓)" aria-label="Flytta ned">↓</button>' +
            '<button type="button" data-tpverk="mer" title="Ansvar, färg och leverans">Detaljer</button><button type="button" data-tpverk="bort" title="Ta bort markerad rad (Delete)">Ta bort</button></div>' +
            '<div class="tp-nav" role="group" aria-label="Ångra"><button type="button" id="foTpAngra" title="Ångra (Ctrl+Z)" aria-label="Ångra">' + FO_TP_ANGRA_IK + '</button><button type="button" id="foTpGorOm" title="Gör om (Ctrl+Y)" aria-label="Gör om">' + FO_TP_GOROM_IK + '</button></div>' : "") +
        '<span class="fo-tp-hoger"><div class="tp-nav" role="group" aria-label="Tabell"><button type="button" data-tptabell="full" aria-pressed="' + (v.tabell !== "namn") + '" class="' + (v.tabell !== "namn" ? "vald" : "") + '" title="Visa alla kolumner">Hela tabellen</button>' +
            '<button type="button" data-tptabell="namn" aria-pressed="' + (v.tabell === "namn") + '" class="' + (v.tabell === "namn" ? "vald" : "") + '" title="Visa bara aktiviteten – tidplanen får resten av bredden">Bara aktivitet</button></div>' +
        (v.tabell === "namn" ? "" : foTpKolValHtml(uppfLage)) + '<label class="fo-litefalt"><span class="sr">Disciplin</span><select class="f" id="foTpDisc"><option value="">Alla discipliner</option>' +
        p.discipliner.filter(d => d.aktiv).map(d => '<option value="' + d.id + '"' + (foTpFilter.disc === d.id ? " selected" : "") + '>' + esc(d.kod + " " + d.namn) + '</option>').join("") + '</select></label>' +
        '<label class="fo-kryss"><input type="checkbox" id="foTpMin"' + (foTpFilter.min ? " checked" : "") + '> Mina leveranser</label>' +
        (tp.revisioner.length ? '<select class="f" id="foTpRevVal" aria-label="Revision"><option value="">Gällande</option>' + tp.revisioner.slice().reverse().map(r => '<option value="' + r.rev + '"' + (foTpFilter.rev === r.rev ? " selected" : "") + '>Rev ' + esc(r.rev) + ' · ' + foDatumKort(r.tid) + '</option>').join("") + '</select>' : "") + '</span></div>';
    // konsekvensanalys: efterföljande aktiviteter som börjar innan föregående är klar
    const konflikter = redig ? foTpKonflikter(tp) : [];
    if (konflikter.length) html += '<div class="notis fo-tp-kons"><b>' + konflikter.length + (konflikter.length === 1 ? " aktivitet börjar" : " aktiviteter börjar") + ' innan det de beror på är klart.</b> ' +
        konflikter.slice(0, 4).map(k => esc(k.rad.namn) + " (efter " + esc(k.fore.namn) + ")").join(", ") + (konflikter.length > 4 ? " …" : "") +
        ' <button type="button" class="mknapp" id="foTpFlytta">Flytta dem till efter föregående</button></div>';
    const tat = FO_TPV_TATHET[v.tathet];
    html += '<div class="fo-tp-yta"><div class="tp-yta fo-tpv z-' + v.skala + ' rut-' + v.rutnat + (dw >= 10 ? " daglinjer" : "") + (redig ? "" : " tp-las") + '" style="--tp-kol:' + kolMall + ';--tp-tab:' + (kolumner.length <= 2 ? "min(360px, 32%)" : kolumner.length <= 4 ? "40%" : "50%") + ';--tp-rh:' + tat.rh + 'px;--tp-sh:' + tat.sh + 'px;--tp-hh:' + huvudHojd + 'px">' +
        '<div class="tp-tabell" id="foTpTab"><div class="tp-rad tp-huvud">' + kolumner.map(k => '<div class="tp-c">' + k.namn + '</div>').join("") + '</div>' + radHtml + '</div>' +
        '<div class="tp-kalender" id="foTpKal"><div class="tp-kalinre" style="width:' + bredd + 'px;--dw:' + dw + 'px"><div class="tp-kalhuvud fo-tpv-huvud">' + huvud + '</div>' +
        '<div class="fo-tpv-bak" aria-hidden="true">' + bak + '</div>' +
        kalRader + (visaIdag ? '<div class="tp-idag fo-tpv-idag" style="left:' + idagX + 'px"></div>' : "") + '</div></div></div>' + foTpLegendHtml(tp, v, autoLista, leda) +
        '</div>' + (redig ? foTpBankPanel(p) + '<button type="button" class="fo-tp-ladflik' + (foTpBankOppen ? " oppen" : "") + '" id="foTpBankFlik" aria-expanded="' + foTpBankOppen + '" aria-controls="foTpBankLada">' +
            '<span>Aktivitetsbank</span></button>' : "");
    if (!struktur.length && redig) html += '<p class="hjalp">Skriv i raden <b>Ny aktivitet</b> eller öppna <b>Aktivitetsbanken</b> och lägg till aktiviteter med ett klick. Enter sparar och går till nästa rad, Tab går åt höger.</p>';
    html += '<p class="hjalp fo-tp-hjalp">' + (redig ? "Klicka i en cell för att skriva. Dra en stapel för att flytta, dra i kanten för att ändra längd. " : "") +
        (uppfLage ? "Klicka på statusen för att rapportera prognos, risk eller genomförd leverans – det ändrar aldrig de fastställda tiderna." : "") + '</p>';
    if (tp.revisioner.length) html += '<details class="fo-histdet"><summary>Revisioner (' + tp.revisioner.length + ')</summary><ul class="fo-hist">' + tp.revisioner.slice().reverse().map(r =>
        '<li><span>' + foDatumKort(r.tid) + '</span><b>Rev ' + esc(r.rev) + '</b> ' + esc(r.anledning) + ' <small>' + esc(foPersonNamn(p, r.av)) + (r.andringar.length ? " · " + r.andringar.length + " ändringar" : "") + '</small>' +
        (r.andringar.length ? '<ul class="fo-tp-andr">' + r.andringar.slice(0, 30).map(a => '<li>' + esc(a) + '</li>').join("") + '</ul>' : "") + '</li>').join("") + '</ul></details>';
    yta.innerHTML = html;
    foTpKoppla(yta, tp, { redig, leda, struktur, vis, dagar, index, dw, ax0, nrAv, uppfLage });
    const kal = document.getElementById("foTpKal"), tab = document.getElementById("foTpTab");
    if (kal && foTpKoppla.gaTill) {
        const mal = kal.querySelector('[data-tpkal="' + foTpKoppla.gaTill + '"] .tp-stapel:not(.tp-ghost), [data-tpkal="' + foTpKoppla.gaTill + '"] .fo-tp-milstolpe');
        if (mal) kal.scrollLeft = Math.max(0, mal.offsetLeft - 80);
        foTpKoppla.gaTill = "";
    } else if (kal && foTpKoppla.scroll !== undefined && foTpKoppla.scrollTp === tp.id) kal.scrollLeft = foTpKoppla.scroll;
    else if (kal) kal.scrollLeft = Math.max(0, idagX - 120);
    if (kal && tab && foTpKoppla.scrollY && foTpKoppla.scrollTp === tp.id) { kal.scrollTop = foTpKoppla.scrollY; tab.scrollTop = foTpKoppla.scrollY; }
}
// Vilka rader formateringen gäller: markerade rader, och för en grupp även raderna i gruppen.
function foTpFormatRader(tp) {
    const ids = new Set([...foTpMarkade].concat(foTpMark ? [foTpMark] : []).filter(id => tp.rader.some(r => r.id === id)));
    const str = foTpStruktur(tp.rader);
    str.forEach((x, i) => { if (x.grupp && ids.has(x.r.id)) for (let j = i + 1; j < str.length && (str[j].r.niva || 0) > (x.r.niva || 0); j++) ids.add(str[j].r.id); });
    return [...ids];
}
function foTpfProv(f, kl) {
    const s = foTpfStil(Object.assign({ fyll: "#7fd3d3" }, f || {}));
    return '<i class="fo-tpf-prov tp-stapel' + s.kl + (kl ? " " + kl : "") + '" style="' + s.st + '"></i>';
}
function foTpFormatMeny(tp) {
    const ids = foTpFormatRader(tp), forsta = ids.length ? (tp.fmt || {})[ids[0]] || {} : {};
    const fyll = forsta.fyll || "", senast = foLasLs(FO_TPF_SENAST, []) || [], sparade = foLasLs(FO_TPF_SPARADE, []) || [];
    const ruta = (c, attr, vald) => '<button type="button" class="fo-tpf-ruta' + (vald ? " vald" : "") + '" ' + attr + '="' + c + '" style="--c:' + c + '" title="' + c + '" aria-label="Färg ' + c + '"></button>';
    const inre = '<div class="fo-tpf-mal">' + (foTpPensel ? '<b>Kopierar format</b> – klicka på radnummer för att klistra in. <button type="button" class="p4d-lank" id="foTpfPenselAv">Sluta</button>' :
            ids.length ? '<b>' + ids.length + (ids.length === 1 ? " rad" : " rader") + '</b> markerade. Ändringen syns direkt.' : 'Markera rader genom att klicka på radnumret. <small>Ctrl/Cmd för flera, Shift för ett intervall. En grupp formaterar alla sina rader.</small>') + '</div>' +
        '<div class="fo-tpv-grupp' + (ids.length ? "" : " fo-tpf-av") + '"><b>Fyllnadsfärg</b><div class="fo-tpf-palett">' + FO_TPF_PALETT.map(rad => rad.map(c => ruta(c, "data-tpffyll", c === fyll)).join("")).join("") + '</div>' +
            '<div class="fo-tpf-egen"><input type="color" id="foTpfFargval" value="' + (fyll || "#7fd3d3") + '" aria-label="Välj egen färg"><input class="f" id="foTpfHex" value="' + esc(fyll) + '" placeholder="#80deea" maxlength="7" aria-label="Egen färgkod"></div>' +
            (senast.length ? '<div class="fo-tpf-senast"><small>Senast använda</small>' + senast.map(c => ruta(c, "data-tpffyll", c === fyll)).join("") + '</div>' : "") + '</div>' +
        '<div class="fo-tpv-grupp' + (ids.length ? "" : " fo-tpf-av") + '"><b>Mönster</b><div class="fo-tpf-monster">' + FO_TPF_MONSTER.map(([k, n]) => '<button type="button" class="fo-tpf-mknapp' + ((forsta.monster || "solid") === k ? " vald" : "") + '" data-tpfmonster="' + k + '" title="' + n + '">' + foTpfProv(Object.assign({}, forsta, { monster: k === "solid" ? "" : k })) + '<span>' + n + '</span></button>').join("") + '</div>' +
            '<div class="fo-tpf-rad"><label>Mönsterfärg <input type="color" id="foTpfMf" value="' + (forsta.mf || "#111111") + '"></label><label>Kontur <input type="color" id="foTpfKc" value="' + (forsta.kc || "#111111") + '"></label>' +
            '<div class="tp-nav fo-tpv-seg" role="group" aria-label="Konturens tjocklek">' + [[1, "Tunn"], [2, "Mellan"], [3, "Tjock"]].map(([t, n]) => '<button type="button" data-tpfkt="' + t + '" class="' + ((forsta.kt || 1) === t ? "vald" : "") + '">' + n + '</button>').join("") + '</div></div></div>' +
        '<div class="fo-tpv-grupp"><b>Sparade kombinationer</b><div class="fo-tpf-sparade">' + (sparade.length ? sparade.map((x, i) => '<span class="fo-tpf-kombo"><button type="button" data-tpfkombo="' + i + '" title="Använd">' + foTpfProv(x.f) + esc(x.namn) + '</button><button type="button" class="fo-tpf-kbort" data-tpfkombobort="' + i + '" aria-label="Ta bort ' + esc(x.namn) + '">×</button></span>').join("") : '<small>Inga än.</small>') + '</div>' +
            '<div class="fo-tpf-egen"><input class="f" id="foTpfKomboNamn" placeholder="Namn, t.ex. Granskning" maxlength="30"><button type="button" class="mknapp" id="foTpfKomboSpara"' + (ids.length ? "" : " disabled") + '>Spara markerad</button></div></div>' +
        '<div class="fo-tpv-fot fo-tpf-fot"><button type="button" class="mknapp" id="foTpfPensel"' + (ids.length === 1 || foTpPensel ? "" : " disabled") + ' title="Hämta formatet från den markerade raden och klistra in på andra">Kopiera format</button>' +
            '<button type="button" class="mknapp" id="foTpfStd"' + (ids.length ? "" : " disabled") + '>Återställ standard</button><button type="button" class="p4d-lank" id="foTpfLegend">Teckenförklaring …</button></div>';
    return foTpMenyHtml("format", "Format", inre, !!foTpPensel);
}
function foTpLegendHtml(tp, v, autoLista, leda) {
    if (!v.legend) return "";
    const poster = v.auto ? autoLista : (tp.legend || []);
    const harMil = (tp.rader || []).some(r => r.typ === "mil");
    if (!poster.length && !harMil) return leda && !v.auto ? '<div class="fo-tpv-legend tom"><button type="button" class="p4d-lank" id="foTpLegendRed">+ Lägg till teckenförklaring</button></div>' : "";
    return '<div class="fo-tpv-legend"><b>Teckenförklaring' + (v.auto ? " <small>(automatisk: " + esc((FO_TPV_AUTO.find(a => a[0] === v.auto) || ["", ""])[1].toLowerCase()) + ")</small>" : "") + '</b>' +
        poster.map(x => '<span>' + foTpfProv(x) + esc(x.text || "–") + '</span>').join("") + (harMil ? '<span><i class="fo-tpf-mil"></i>Milstolpe</span>' : "") +
        (leda && !v.auto ? '<button type="button" class="p4d-lank" id="foTpLegendRed">Ändra</button>' : "") + '</div>';
}
// Dialog för teckenförklaringen (gemensam för tidplanen)
function foTpLegendDialog(tp) {
    let poster = JSON.parse(JSON.stringify(tp.legend || []));
    const rita = () => {
        const el = document.getElementById("foTpLgLista"); if (!el) return;
        el.innerHTML = poster.length ? poster.map((x, i) => '<div class="fo-tplg-rad">' + foTpfProv(x) +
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
        '<div id="foTpLgLista" class="fo-tplg"></div><div class="fo-knapprad" style="margin-top:10px"><button type="button" class="mknapp" id="foTpLgNy">+ Ny rad</button>' +
        '<button type="button" class="mknapp" id="foTpLgHamta" title="Lägg till de färger och mönster som används i tidplanen">Hämta från tidplanen</button></div>', [
        { txt: "Avbryt", fn: stangModal },
        { txt: "Spara", primar: true, fn: () => { if (foTpGor(tp, "tpLegend", { poster }, true) !== false) { stangModal(); foRita(); status("Teckenförklaringen är sparad."); } } }]);
    rita();
    document.getElementById("foTpLgNy").addEventListener("click", () => { poster.push({ id: foId(), fyll: "#7fd3d3", text: "" }); rita(); });
    document.getElementById("foTpLgHamta").addEventListener("click", () => {
        const finns = new Set(poster.map(x => (x.fyll || "") + "|" + (x.monster || ""))); let n = 0;
        Object.values(tp.fmt || {}).forEach(f => { const k = (f.fyll || "") + "|" + (f.monster || ""); if (!finns.has(k)) { finns.add(k); poster.push({ id: foId(), fyll: f.fyll || "", monster: f.monster || "", mf: f.mf || "", text: "" }); n++; } });
        rita(); status(n ? n + " färger och mönster hämtades. Skriv vad de betyder." : "Inga nya färger eller mönster att hämta.");
    });
}
// Utfällbara menyer i verktygsfältet. De ritas om med tidplanen och står kvar öppna.
function foTpMenyHtml(id, rubrik, inre, aktiv) {
    return '<details class="fo-tp-kolval fo-tp-meny" data-tpmeny="' + id + '"' + (foTpMeny === id ? " open" : "") + '><summary class="navknapp p4-tonknapp">' + rubrik + (aktiv ? ' <span class="fo-tpv-prick" aria-hidden="true"></span>' : "") + '</summary><div class="fo-tp-kolmeny">' + inre + '</div></details>';
}
function foTpPeriodMeny(v, vis) {
    const val = [["alla", "Hela tidplanen"], ["v4", "Kommande 4 veckor"], ["v8", "Kommande 8 veckor"], ["v12", "Kommande 12 veckor"], ["egen", "Egen period"]];
    const gaTill = vis.filter(x => x.start && !x.grupp);
    return foTpMenyHtml("period", "Period", '<div class="fo-tpv-grupp"><b>Visa</b>' + val.map(([k, n]) => '<label class="fo-kryss"><input type="radio" name="foTpvPer" data-tpvper="' + k + '"' + (v.period === k ? " checked" : "") + '> ' + n + '</label>').join("") +
        '<div class="fo-tpv-datum' + (v.period === "egen" ? "" : " dold") + '"><input class="f" type="date" id="foTpvFran" value="' + esc(v.fran || "") + '" aria-label="Från"><span>–</span><input class="f" type="date" id="foTpvTill" value="' + esc(v.till || "") + '" aria-label="Till"></div></div>' +
        '<div class="fo-tpv-grupp"><b>Gå till</b><select class="f" id="foTpvGa"><option value="">Välj aktivitet eller milstolpe …</option>' +
        gaTill.map(x => '<option value="' + x.r.id + '">' + (x.r.typ === "mil" ? "◆ " : "") + esc(x.r.namn) + '</option>').join("") + '</select></div>' +
        '<p class="hjalp">Perioden ändrar bara vad du ser. Datumen i tidplanen påverkas inte.</p>', v.period !== "alla");
}
function foTpVisningMeny(v, rub) {
    const radio = (namn, attr, lista, varde) => '<div class="tp-nav fo-tpv-seg" role="group" aria-label="' + namn + '">' + lista.map(([k, n]) => '<button type="button" ' + attr + '="' + k + '" aria-pressed="' + (varde === k) + '" class="' + (varde === k ? "vald" : "") + '">' + n + '</button>').join("") + '</div>';
    const kryss = (id, text, pa, prov) => '<label class="fo-kryss"><input type="checkbox" data-tpvkryss="' + id + '"' + (pa ? " checked" : "") + '>' + (prov ? '<i class="fo-tpv-prov ' + prov + '"></i>' : "") + ' ' + text + '</label>';
    return foTpMenyHtml("visning", "Visning",
        '<div class="fo-tpv-grupp"><b>Rubriker i ' + FO_TPV_SKALOR[v.skala].namn.toLowerCase() + 'svyn</b><div class="fo-tpv-rub">' + FO_TPV_NIVAER.map(([k, n]) => '<label class="fo-kryss"><input type="checkbox" data-tpvrub="' + k + '"' + (rub[k] ? " checked" : "") + '> ' + n + '</label>').join("") + '</div></div>' +
        '<div class="fo-tpv-grupp"><b>Text vid staplarna</b><div class="fo-tpv-info-val">' + [["fore", "Före"], ["i", "I stapeln"], ["efter", "Efter"]].map(([pos, n]) => '<div><small>' + n + '</small>' +
            FO_TPV_INFO.map(([k, t]) => '<label class="fo-tpv-chip"><input type="checkbox" data-tpvinfo="' + pos + ':' + k + '"' + (((v.info || {})[pos] || []).includes(k) ? " checked" : "") + '>' + t + '</label>').join("") + '</div>').join("") + '</div></div>' +
        '<div class="fo-tpv-grupp"><b>Automatisk färg</b><select class="f" id="foTpvAuto">' + FO_TPV_AUTO.map(([k, n]) => '<option value="' + k + '"' + (v.auto === k ? " selected" : "") + '>' + n + '</option>').join("") + '</select>' +
            '<small class="hjalp">Bara din visning. Den egna formateringen finns kvar och kommer tillbaka när du stänger av.</small>' + kryss("legend", "Visa teckenförklaring", v.legend) + '</div>' +
        '<div class="fo-tpv-grupp"><b>Radhöjd</b>' + radio("Radhöjd", "data-tpvtat", Object.keys(FO_TPV_TATHET).map(k => [k, FO_TPV_TATHET[k].namn]), v.tathet) + '</div>' +
        '<div class="fo-tpv-grupp"><b>Helger</b>' + radio("Helger", "data-tpvhelg", [["dolj", "Dölj"], ["tona", "Tona ned"], ["visa", "Visa"]], v.helger) + '</div>' +
        '<div class="fo-tpv-grupp"><b>Markera</b>' + kryss("roda", "Röda dagar", v.roda, "rod") + kryss("fria", "Arbetsfria dagar i tidplanen", v.fria, "fri") + kryss("idag", "Dagens datum", v.idag, "idag") + '</div>' +
        '<div class="fo-tpv-grupp"><b>Rutnät</b>' + radio("Rutnät", "data-tpvrut", [["av", "Av"], ["diskret", "Diskret"], ["tydligt", "Tydligt"]], v.rutnat) + '</div>' +
        '<div class="fo-tpv-fot"><button type="button" class="p4d-lank" id="foTpvStd">Återställ standard</button></div>' +
        '<p class="hjalp">Gäller bara din visning. Röda dagar och helger visas, men ändrar inte hur arbetsdagar räknas.</p>');
}
function foTpKonflikter(tp) {
    const k = new Map(tp.rader.map(r => [r.id, r])), ut = [];
    tp.rader.forEach(r => (r.fore || []).forEach(f => {
        const g = k.get(f); if (!g || !r.start) return;
        const gs = g.typ === "mil" ? g.start : g.slut;
        if (gs && r.start <= gs) ut.push({ rad: r, fore: g, slut: gs });
    }));
    return ut;
}
// flytta efterföljande aktiviteter så att de börjar dagen efter föregående (behåller längden)
function foTpLosKonflikter(tp, tyst) {
    for (let varv = 0; varv < 20; varv++) {
        const k = foTpKonflikter(tp);
        if (!k.length) break;
        const per = {};
        k.forEach(x => { if (!per[x.rad.id] || x.slut > per[x.rad.id]) per[x.rad.id] = x.slut; });
        Object.keys(per).forEach(id => {
            const r = tp.rader.find(x => x.id === id), n = r.typ === "mil" ? 0 : foTpDagar(tp, r.start, r.slut);
            const ny = foTpArbPlus(tp, per[id], 1);
            foTpGor(tp, "tpRad", { rad: r.typ === "mil" ? { id, start: ny } : { id, start: ny, slut: foTpSlutAv(tp, ny, n) } }, true);
        });
    }
    if (!tyst) status("Efterföljande aktiviteter är flyttade i arbetsversionen.");
}

/* ---------- interaktion ---------- */
function foTpKoppla(yta, tp, c) {
    const p = foP;
    const kal = document.getElementById("foTpKal"), tab = document.getElementById("foTpTab");
    // tabellen och kalendern scrollar lodrätt tillsammans; rubrikerna står kvar överst
    let synkar = false;
    if (kal) kal.addEventListener("scroll", () => {
        foTpKoppla.scroll = kal.scrollLeft; foTpKoppla.scrollY = kal.scrollTop; foTpKoppla.scrollTp = tp.id;
        if (tab && !synkar && tab.scrollTop !== kal.scrollTop) { synkar = true; tab.scrollTop = kal.scrollTop; requestAnimationFrame(() => { synkar = false; }); }
    });
    if (tab && kal) tab.addEventListener("scroll", () => {
        if (!synkar && tab.scrollTop !== kal.scrollTop) { synkar = true; kal.scrollTop = tab.scrollTop; foTpKoppla.scrollY = tab.scrollTop; requestAnimationFrame(() => { synkar = false; }); }
    });
    const g = (id, fn) => { const el = document.getElementById(id); if (el) el.addEventListener("click", fn); };
    g("foTpNy", foTpNyDialog);
    g("foTpInst", () => foTpInstDialog(tp));
    g("foTpPubl", () => foTpPublDialog(tp));
    g("foTpRev", () => { if (foGor("tpRevidera", { tid: tp.id })) status("Revidering påbörjad. Den fastställda tidplanen gäller tills du publicerar."); });
    g("foTpAvbryt", () => foFragaOrsak ? modal("Avbryt revidering", tp.namn, "<p>Ändringarna i arbetsversionen tas bort. Den fastställda tidplanen påverkas inte.</p>",
        [{ txt: "Fortsätt revidera", fn: stangModal }, { txt: "Avbryt revidering", primar: true, fara: true, fn: () => { stangModal(); foGor("tpAvbrytRev", { tid: tp.id }); } }]) : null);
    g("foTpRevTill", () => { foTpFilter.rev = ""; foRita(); });
    g("foTpIdag", () => { const v = foTpv(), i = foIdag(); if (v.period === "egen" && (i < v.fran || i > v.till)) foTpvSpara({ period: "alla" }); foTpKoppla.scroll = undefined; foRita(); });
    // aktivitetsbanken glider ut från höger utan att tidplanen ritas om
    const lada = (pa) => {
        foTpBankOppen = pa;
        const l = document.getElementById("foTpBankLada"), f = document.getElementById("foTpBankFlik"), k = document.getElementById("foTpBank");
        if (l) { l.classList.toggle("oppen", pa); pa ? l.removeAttribute("inert") : l.setAttribute("inert", ""); }
        if (f) { f.classList.toggle("oppen", pa); f.setAttribute("aria-expanded", pa); }
        if (k) { k.classList.toggle("vald", pa); k.setAttribute("aria-pressed", pa); }
        if (pa) setTimeout(() => { const s = document.getElementById("foTpBankSok"); if (s) s.focus({ preventScroll: true }); }, 260);
    };
    g("foTpBank", () => lada(!foTpBankOppen));
    g("foTpBankFlik", () => lada(!foTpBankOppen));
    g("foTpBankStang", () => lada(false));
    g("foTpAngra", () => foTpAngraSteg(tp, false));
    g("foTpGorOm", () => foTpAngraSteg(tp, true));
    g("foTpSkriv", () => foTpSkrivDialog(tp));
    g("foTpExport", () => foTpExportera(tp));
    g("foTpFlytta", () => foTpLosKonflikter(tp));
    const sel = (id, fn) => { const el = document.getElementById(id); if (el) el.addEventListener("change", () => fn(el)); };
    // visning: tidsskala, zoom, period och visningsmenyn (bara personligt, sparas i webbläsaren)
    const omrita = (nyc, behallScroll) => { foTpvSpara(nyc); if (!behallScroll) foTpKoppla.scroll = undefined; foRita(); };
    yta.querySelectorAll("[data-tpmeny]").forEach(d => {
        const m = d.querySelector(".fo-tp-kolmeny");
        if (m && d.open) m.scrollTop = foTpMenyScroll;
        if (m) m.addEventListener("scroll", () => { if (d.open) foTpMenyScroll = m.scrollTop; });
    });
    yta.querySelectorAll("[data-tpmeny]").forEach(d => d.addEventListener("toggle", () => { if (!d.isConnected) return; if (d.open && foTpMeny !== d.dataset.tpmeny) foTpMenyScroll = 0; if (d.open) { foTpMeny = d.dataset.tpmeny; yta.querySelectorAll("[data-tpmeny]").forEach(o => { if (o !== d) o.open = false; }); } else if (foTpMeny === d.dataset.tpmeny) foTpMeny = ""; }));
    yta.querySelectorAll("[data-tpskala]").forEach(b => b.addEventListener("click", () => { foTpMeny = ""; omrita({ skala: b.dataset.tpskala }); }));
    yta.querySelectorAll("[data-tpzoomsteg]").forEach(b => b.addEventListener("click", () => {
        const v = foTpv(), dw = foTpvDw(v), ny = Math.max(0.5, Math.min(60, +(dw * (b.dataset.tpzoomsteg === "1" ? 1.25 : 0.8)).toFixed(2)));
        // håll mitten av det som syns på samma datum
        if (kal) { const mitt = (kal.scrollLeft + kal.clientWidth / 2) / dw; foTpKoppla.scroll = Math.max(0, mitt * ny - kal.clientWidth / 2); foTpKoppla.scrollTp = tp.id; }
        foTpvSpara({ dw: Object.assign({}, v.dw, { [v.skala]: ny }) }); foRita();
    }));
    g("foTpAnpassa", () => {
        const v = foTpv(); if (!kal || !c.dagar.length) return;
        const ny = Math.max(0.5, Math.min(60, +((kal.clientWidth - 2) / c.dagar.length).toFixed(2)));
        foTpKoppla.scroll = 0; foTpKoppla.scrollTp = tp.id; foTpvSpara({ dw: Object.assign({}, v.dw, { [v.skala]: ny }) }); foRita();
        status("Perioden är anpassad till skärmens bredd.");
    });
    yta.querySelectorAll("[data-tpvper]").forEach(r => r.addEventListener("change", () => {
        const nyc = { period: r.dataset.tpvper };
        if (nyc.period === "egen" && !foTpv().fran) { nyc.fran = foTpvMandag(foIdag()); nyc.till = foTpPlus(nyc.fran, 7 * 8 - 1); }
        omrita(nyc);
    }));
    ["foTpvFran", "foTpvTill"].forEach(id => { const el = document.getElementById(id); if (el) el.addEventListener("change", () => { const f = document.getElementById("foTpvFran").value, t = document.getElementById("foTpvTill").value; if (f && t && f <= t) omrita({ period: "egen", fran: f, till: t }); }); });
    sel("foTpvGa", el => { if (!el.value) return; foTpMark = el.value; foTpKoppla.gaTill = el.value; foTpMeny = ""; const v = foTpv(); if (v.period !== "alla") foTpvSpara({ period: "alla" }); foRita(); });
    yta.querySelectorAll("[data-tpvrub]").forEach(el => el.addEventListener("change", () => {
        const v = foTpv(), r = Object.assign({}, foTpvRub(v), { [el.dataset.tpvrub]: el.checked ? 1 : 0 });
        omrita({ rub: Object.assign({}, v.rub, { [v.skala]: r }) }, true);
    }));
    yta.querySelectorAll("[data-tptabell]").forEach(b => b.addEventListener("click", () => omrita({ tabell: b.dataset.tptabell }, true)));
    yta.querySelectorAll("[data-tpvtat]").forEach(b => b.addEventListener("click", () => omrita({ tathet: b.dataset.tpvtat }, true)));
    yta.querySelectorAll("[data-tpvhelg]").forEach(b => b.addEventListener("click", () => omrita({ helger: b.dataset.tpvhelg })));
    yta.querySelectorAll("[data-tpvrut]").forEach(b => b.addEventListener("click", () => omrita({ rutnat: b.dataset.tpvrut }, true)));
    yta.querySelectorAll("[data-tpvkryss]").forEach(el => el.addEventListener("change", () => omrita({ [el.dataset.tpvkryss]: el.checked }, true)));
    // text vid staplarna och automatisk färg (personligt)
    yta.querySelectorAll("[data-tpvinfo]").forEach(el => el.addEventListener("change", () => {
        const [pos, k] = el.dataset.tpvinfo.split(":"), v = foTpv(), inf = JSON.parse(JSON.stringify(Object.assign({ fore: [], i: [], efter: [] }, v.info || {})));
        inf[pos] = el.checked ? FO_TPV_INFO.map(x => x[0]).filter(x => x === k || inf[pos].includes(x)) : inf[pos].filter(x => x !== k);
        omrita({ info: inf }, true);
    }));
    sel("foTpvAuto", el => omrita({ auto: el.value }, true));
    // formatering (gemensam för tidplanen, bara projekteringsledaren)
    const formatera = (del, ersatt) => {
        const ids = foTpFormatRader(tp); if (!ids.length) return status("Markera en eller flera rader först.", true);
        const per = {}; ids.forEach(id => { per[id] = ersatt ? del : Object.assign({}, (tp.fmt || {})[id] || {}, del); });
        foTpGor(tp, "tpFormat", { per }, true);
        if (del && del.fyll) foSkrivLs(FO_TPF_SENAST, [del.fyll].concat((foLasLs(FO_TPF_SENAST, []) || []).filter(x => x !== del.fyll)).slice(0, 8));
        foRita();
    };
    yta.querySelectorAll("[data-tpffyll]").forEach(b => b.addEventListener("click", () => formatera({ fyll: b.dataset.tpffyll })));
    const fv = document.getElementById("foTpfFargval"); if (fv) fv.addEventListener("change", () => formatera({ fyll: fv.value }));
    const hx = document.getElementById("foTpfHex"); if (hx) hx.addEventListener("change", () => { const h = hx.value.trim().replace(/^([0-9a-f]{6})$/i, "#$1"); if (FO_TPF_HEX.test(h)) formatera({ fyll: h }); else status("Skriv färgkoden som #80deea.", true); });
    yta.querySelectorAll("[data-tpfmonster]").forEach(b => b.addEventListener("click", () => formatera({ monster: b.dataset.tpfmonster === "solid" ? "" : b.dataset.tpfmonster })));
    ["foTpfMf", "foTpfKc"].forEach(id => { const el = document.getElementById(id); if (el) el.addEventListener("change", () => formatera(id === "foTpfMf" ? { mf: el.value } : { kc: el.value })); });
    yta.querySelectorAll("[data-tpfkt]").forEach(b => b.addEventListener("click", () => formatera({ kt: +b.dataset.tpfkt === 1 ? "" : +b.dataset.tpfkt })));
    g("foTpfStd", () => { formatera(null, true); status("Standardformatering återställd."); });
    g("foTpfPensel", () => { if (foTpPensel) { foTpPensel = null; return foRita(); } const ids = foTpFormatRader(tp); foTpPensel = { f: (tp.fmt || {})[ids[0]] || null }; status("Klicka på radnummer för att klistra in formatet. Esc avslutar."); foRita(); });
    g("foTpfPenselAv", () => { foTpPensel = null; foRita(); });
    yta.querySelectorAll("[data-tpfkombo]").forEach(b => b.addEventListener("click", () => { const k = (foLasLs(FO_TPF_SPARADE, []) || [])[+b.dataset.tpfkombo]; if (k) formatera(k.f || null, true); }));
    yta.querySelectorAll("[data-tpfkombobort]").forEach(b => b.addEventListener("click", () => { const l = foLasLs(FO_TPF_SPARADE, []) || []; l.splice(+b.dataset.tpfkombobort, 1); foSkrivLs(FO_TPF_SPARADE, l); foRita(); }));
    g("foTpfKomboSpara", () => {
        const ids = foTpFormatRader(tp), f = (tp.fmt || {})[ids[0]], namn = (document.getElementById("foTpfKomboNamn").value || "").trim();
        if (!f) return status("Den markerade raden har standardformat. Välj färg eller mönster först.", true);
        if (!namn) return document.getElementById("foTpfKomboNamn").focus();
        foSkrivLs(FO_TPF_SPARADE, (foLasLs(FO_TPF_SPARADE, []) || []).concat({ namn, f }).slice(-12)); foRita(); status("Kombinationen " + namn + " är sparad.");
    });
    g("foTpfLegend", () => { foTpMeny = ""; foTpLegendDialog(tp); });
    g("foTpLegendRed", () => foTpLegendDialog(tp));
    g("foTpvStd", () => { const v = foTpv(); foSkrivLs(FO_TPV_LS, Object.assign({}, FO_TPV_STD, { skala: v.skala })); foTpKoppla.scroll = undefined; foRita(); status("Visningen är återställd till standard."); });
    sel("foTpVal", el => { foTpVal = el.value; foTpFilter.rev = ""; foTpMark = ""; foTpKoppla.scroll = undefined; foRita(); });
    sel("foTpDisc", el => { foTpFilter.disc = el.value; foRita(); });
    sel("foTpMin", el => { foTpFilter.min = el.checked; foRita(); });
    yta.querySelectorAll("[data-tpkolval]").forEach(el => el.addEventListener("change", () => {
        const d = foTpDoldaKol().filter(x => x !== el.dataset.tpkolval);
        if (!el.checked) d.push(el.dataset.tpkolval);
        foSkrivLs(FO_TP_KOL_LS, d);
        foTpKolOppen = true; foRita();
    }));
    const kd = yta.querySelector(".fo-tp-kolval");
    if (kd) kd.addEventListener("toggle", () => { foTpKolOppen = kd.open; });
    sel("foTpRevVal", el => { foTpFilter.rev = el.value; foRita(); });
    yta.querySelectorAll("[data-tpzoom]").forEach(b => b.addEventListener("click", () => { foTpZoom = b.dataset.tpzoom; foTpKoppla.scroll = undefined; foRita(); }));
    yta.querySelectorAll("[data-tpihop]").forEach(b => b.addEventListener("click", (e) => { e.stopPropagation(); const id = b.dataset.tpihop; foTpIhop.has(id) ? foTpIhop.delete(id) : foTpIhop.add(id); foRita(); }));
    yta.querySelectorAll("[data-tpuppf]").forEach(b => b.addEventListener("click", () => foTpUppfDialog(tp, b.dataset.tpuppf)));
    yta.querySelectorAll("[data-tpverk]").forEach(b => b.addEventListener("click", () => foTpVerktyg(tp, b.dataset.tpverk)));
    // markera rad (nummer)
    // markera: klick = en rad, Ctrl/Cmd = flera, Shift = intervall. Med "Kopiera format" aktivt klistras formatet in.
    yta.querySelectorAll("[data-tpnr]").forEach(el => el.addEventListener("click", (e) => {
        const id = el.dataset.tpnr;
        if (foTpPensel && c.leda) {
            const str = foTpStruktur(tp.rader), i = str.findIndex(x => x.r.id === id), per = {};
            per[id] = foTpPensel.f;
            if (i >= 0 && str[i].grupp) for (let j = i + 1; j < str.length && (str[j].r.niva || 0) > (str[i].r.niva || 0); j++) per[str[j].r.id] = foTpPensel.f;
            foTpGor(tp, "tpFormat", { per }, true); foRita(); return;
        }
        if (e.ctrlKey || e.metaKey) {
            if (foTpMark && !foTpMarkade.size) foTpMarkade.add(foTpMark);
            foTpMarkade.has(id) ? foTpMarkade.delete(id) : foTpMarkade.add(id);
            foTpMark = foTpMarkade.has(id) ? id : [...foTpMarkade].pop() || "";
        } else if (e.shiftKey && foTpMark) {
            const ord = c.struktur.map(x => x.r.id), a0 = ord.indexOf(foTpMark), a1 = ord.indexOf(id);
            foTpMarkade = new Set(ord.slice(Math.min(a0, a1), Math.max(a0, a1) + 1)); foTpMark = id;
        } else { foTpMarkade = new Set(); foTpMark = foTpMark === id ? "" : id; if (foTpMark) foTpKoppla.gaTill = foTpMark; }
        foRita();
    }));
    if (!c.redig) return;
    // direktredigering
    yta.querySelectorAll(".tp-tabell .tp-e").forEach(el => el.addEventListener("click", () => foTpBorja(tp, el, c)));
    // dra staplar
    yta.querySelectorAll("[data-tpstapel]").forEach(el => el.addEventListener("pointerdown", (e) => foTpDra(tp, el, e, c)));
    // bankpanelen
    foTpKopplaBank(yta, tp);
    // kortkommandon (en lyssnare för hela sidan, gäller bara i tidplanen)
    if (foTpKoppla.tangent) return;
    foTpKoppla.tangent = true;
    document.addEventListener("keydown", (e) => {
        if (e.key === "Escape" && foTpPensel && foVy === "tidplaner") { foTpPensel = null; foRita(); return; }
        if (foVy !== "tidplaner" || !foModulAktiv() || document.querySelector(".modal")) return;
        const tp = foTp(foP, foTpVal);
        if (!tp || !foTpRedigerbar(tp) || !foTpLedare(foP, foJagId())) return;
        if (e.target.closest && e.target.closest("input, textarea, select")) return;
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") { e.preventDefault(); foTpAngraSteg(tp, e.shiftKey); }
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y") { e.preventDefault(); foTpAngraSteg(tp, true); }
        if (!foTpMark) return;
        if (e.altKey && e.key === "ArrowRight") { e.preventDefault(); foTpVerktyg(tp, "in"); }
        if (e.altKey && e.key === "ArrowLeft") { e.preventDefault(); foTpVerktyg(tp, "ut"); }
        if (e.altKey && e.key === "ArrowUp") { e.preventDefault(); foTpVerktyg(tp, "upp"); }
        if (e.altKey && e.key === "ArrowDown") { e.preventDefault(); foTpVerktyg(tp, "ned"); }
        if (e.key === "Delete") { e.preventDefault(); foTpVerktyg(tp, "bort"); }
    });
}
const FO_TP_FALT = ["namn", "ansv", "start", "slut", "dgr", "fore"];
// Dolda kolumner i tidplanens tabell. Gäller bara visningen på den här datorn, aldrig projektets data.
const FO_TP_KOL_LS = "wimo_forma_tpkol", FO_TP_KOL_VAL = [["ansv", "Ansvarig"], ["start", "Start"], ["slut", "Slut"], ["dgr", "Dgr"], ["fore", "Efter"], ["status", "Status"]];
let foTpKolOppen = false;
function foTpDoldaKol() { const l = foLasLs(FO_TP_KOL_LS, []); return Array.isArray(l) ? l : []; }
function foTpKolValHtml(uppfLage) {
    const d = foTpDoldaKol(), val = FO_TP_KOL_VAL.filter(([id]) => uppfLage ? id !== "fore" : id !== "status");
    const n = val.filter(([id]) => d.includes(id)).length;
    return '<details class="fo-tp-kolval"' + (foTpKolOppen ? " open" : "") + '><summary class="navknapp p4-tonknapp" title="Välj vilka kolumner som visas">Kolumner' + (n ? " (" + n + " dolda)" : "") + '</summary>' +
        '<div class="fo-tp-kolmeny">' + val.map(([id, namn]) => '<label class="fo-kryss"><input type="checkbox" data-tpkolval="' + id + '"' + (d.includes(id) ? "" : " checked") + '> ' + namn + '</label>').join("") +
        '<p class="hjalp">Gäller bara din visning. Inget i tidplanen ändras.</p></div></details>';
}
function foTpBorja(tp, el, c) {
    // alla tomma rader skriver i första lediga raden (där den nya aktiviteten hamnar)
    if (el.closest(".tp-platshallare")) { const f = document.querySelector('.tp-tabell [data-tprad="ny"]:not(.tp-platshallare) [data-tpfalt="namn"]'); if (f) el = f; }
    if (el.classList.contains("redigerar")) return;
    const radEl = el.closest("[data-tprad]"), id = radEl.dataset.tprad, falt = el.dataset.tpfalt;
    const p = foP, r = id === "ny" ? null : tp.rader.find(x => x.id === id);
    if (id === "ny" && falt !== "namn") return;
    const sx = c.struktur.find(x => x.r.id === id);
    let inp;
    if (falt === "ansv") {
        el.innerHTML = foPartSelect("foTpCell", r ? r.ansv : null, "Ingen", 'class="tp-in"');
        inp = el.querySelector("select"); inp.classList.add("tp-in");
    } else {
        // datum skrivs som text (som i ett kalkylark): 2026-12-10, 10/12 eller +5 (arbetsdagar framåt)
        const typ = falt === "dgr" ? "number" : "text";
        const v = !r ? "" : falt === "namn" ? r.namn : falt === "start" ? r.start : falt === "slut" ? r.slut : falt === "dgr" ? (r.start && r.slut ? foTpDagar(tp, r.start, r.slut) : "") :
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
            v = foTpTolkaDatum(tp, v, (r && (falt === "start" ? r.start : r.slut)) || foIdag());
            if (!v) { status("Skriv datum som 2026-12-10, 10/12 eller +5.", true); klar = false; inp.focus(); return; }
        }
        let rad = null;
        if (!r) {
            if (v.trim()) {
                const sista = tp.rader[tp.rader.length - 1];
                const start = foTpNasta(tp, sista && sista.slut ? foTpArbPlus(tp, sista.slut, 1) : foIdag(), 1);
                const nyId = foId();
                const ny = foTpGor(tp, "tpRad", { rad: { id: nyId, namn: v.trim(), niva: sista ? sista.niva || 0 : 0, start, slut: foTpSlutAv(tp, start, 5) } }, true);
                if (ny) { foTpMark = nyId; foRita(); if (steg) setTimeout(() => { const n = document.querySelector('[data-tprad="ny"] [data-tpfalt="namn"]'); if (n) foTpBorja(foTp(foP, tp.id), n, foTpCtx()); }, 20); return; }
            }
            foRita(); return;
        }
        if (falt === "namn") rad = { id, namn: v };
        if (falt === "ansv") rad = { id, ansv: foPartFran(v) };
        if (falt === "start" && v) { const n = r.typ === "mil" ? 0 : foTpDagar(tp, r.start || v, r.slut || v); rad = r.typ === "mil" ? { id, start: v } : { id, start: v, slut: r.start && r.slut ? foTpSlutAv(tp, v, n) : v }; }
        if (falt === "slut" && v) rad = { id, slut: v < (r.start || v) ? r.start : v, start: r.start || v };
        if (falt === "dgr" && v !== "") { const n = Math.max(0, Math.round(+v)); rad = n === 0 ? { id, typ: "mil", start: r.start || foIdag() } : { id, typ: "akt", start: r.start || foIdag(), slut: foTpSlutAv(tp, r.start || foIdag(), n) }; }
        if (falt === "fore") {
            const nrTill = {}; Object.keys(c.nrAv).forEach(k => { nrTill[c.nrAv[k]] = k; });
            rad = { id, fore: v.split(/[,; ]+/).map(x => nrTill[+x]).filter(x => x && x !== id) };
        }
        if (rad) foTpGor(tp, "tpRad", { rad }, true);
        foRita();
        if (steg) setTimeout(() => {
            const rader = [...document.querySelectorAll(".tp-tabell [data-tprad]")];
            const i = rader.findIndex(x => x.dataset.tprad === id);
            let mal = null;
            if (steg === "ned") { const n = rader[i + 1]; mal = n && n.querySelector('[data-tpfalt="' + (n.dataset.tprad === "ny" ? "namn" : falt) + '"]'); }
            if (steg === "hoger" || steg === "vanster") {
                // hoppa över dolda kolumner
                for (let j = FO_TP_FALT.indexOf(falt) + (steg === "hoger" ? 1 : -1); !mal && rader[i] && j >= 0 && j < FO_TP_FALT.length; j += steg === "hoger" ? 1 : -1)
                    mal = rader[i].querySelector('[data-tpfalt="' + FO_TP_FALT[j] + '"].tp-e');
            }
            if (mal) foTpBorja(foTp(foP, tp.id), mal, foTpCtx());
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
function foTpTolkaDatum(tp, text, bas) {
    const t = String(text).trim();
    let m;
    if ((m = t.match(/^([+-])\s*(\d+)$/))) return foTpArbPlus(tp, bas, (m[1] === "-" ? -1 : 1) * +m[2]);
    if ((m = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/))) return m[1] + "-" + m[2].padStart(2, "0") + "-" + m[3].padStart(2, "0");
    if ((m = t.match(/^(\d{1,2})[/.](\d{1,2})(?:[/.](\d{2,4}))?$/))) {
        let ar = m[3] ? (m[3].length === 2 ? "20" + m[3] : m[3]) : bas.slice(0, 4);
        const iso = ar + "-" + m[2].padStart(2, "0") + "-" + m[1].padStart(2, "0");
        if (!m[3] && iso < foTpPlus(bas, -180)) return (+ar + 1) + iso.slice(4);
        return isNaN(new Date(iso)) ? "" : iso;
    }
    return "";
}
// kontext för fortsatt redigering efter omritning
function foTpCtx() {
    const tp = foTp(foP, foTpVal), s = foTpStruktur(tp.rader), nrAv = {};
    s.forEach((x, i) => { nrAv[x.r.id] = i + 1; });
    return { struktur: s, nrAv, redig: true };
}
function foTpDra(tp, el, e, c) {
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
        if (!dx) { el.classList.remove("drar"); foTpMark = id; foRita(); return; }
        // dx är kolumner i visningen (med eller utan helger). Räkna om till arbetsdagar från referensdatumet.
        const arbDx = (ref) => {
            const i0 = c.index[ref] !== undefined ? c.index[ref] : null;
            if (i0 === null) return dx;
            const mal = c.dagar[Math.max(0, Math.min(c.dagar.length - 1, i0 + dx))];
            return foTpArbMellan(tp, ref, foTpNasta(tp, mal, dx > 0 ? 1 : -1));
        };
        const ref = hand === "h" ? foTpNasta(tp, r.slut, -1) : foTpNasta(tp, r.start, 1), n = arbDx(ref);
        if (!n) { el.classList.remove("drar"); foTpMark = id; foRita(); return; }
        const ny = (iso) => foTpArbPlus(tp, foTpNasta(tp, iso, 1), n);
        let rad;
        if (r.typ === "mil") rad = { id, start: ny(r.start) };
        else if (hand === "h") { const s = foTpArbPlus(tp, foTpNasta(tp, r.slut, -1), n); rad = { id, slut: s < r.start ? r.start : s }; }
        else if (hand === "v") { const s = foTpArbPlus(tp, foTpNasta(tp, r.start, 1), n); rad = { id, start: s > r.slut ? r.slut : s }; }
        else rad = { id, start: ny(r.start), slut: foTpArbPlus(tp, foTpNasta(tp, r.slut, -1), n) };
        foTpMark = id;
        foTpGor(tp, "tpRad", { rad }, true);
        if (tp.omplanering === "auto") foTpLosKonflikter(foTp(foP, tp.id), true);
        foRita();
    };
    el.addEventListener("pointermove", flytta); el.addEventListener("pointerup", slapp); el.addEventListener("pointercancel", slapp);
}
function foTpVerktyg(tp, vad) {
    const i = tp.rader.findIndex(r => r.id === foTpMark), r = tp.rader[i];
    if (vad === "mil") {
        const efter = r ? r.id : (tp.rader[tp.rader.length - 1] || {}).id;
        const start = r ? (r.typ === "mil" ? r.start : r.slut) || foIdag() : foIdag();
        const nyId = foId();
        if (foTpGor(tp, "tpRad", { rad: { id: nyId, namn: "Ny milstolpe", typ: "mil", niva: r ? r.niva || 0 : 0, start }, efter })) {
            foTpMark = nyId; foRita();
            setTimeout(() => { const n = document.querySelector('[data-tprad="' + nyId + '"] [data-tpfalt="namn"]'); if (n) foTpBorja(foTp(foP, tp.id), n, foTpCtx()); }, 20);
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
        foTpGor(tp, "tpOrdning", { ordning }, true); return foRita();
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
        foTpGor(tp, "tpOrdning", { ordning }, true); return foRita();
    }
    if (vad === "bort") {
        const ids = tp.rader.slice(i, slut).map(x => x.id);
        if (foTpGor(tp, "tpTaBort", { ids }, true)) { foTpMark = ""; foRita(); status(ids.length === 1 ? "Raden är borttagen. Ctrl+Z ångrar." : ids.length + " rader borttagna. Ctrl+Z ångrar."); }
        return;
    }
    if (vad === "mer") return foTpRadDialog(tp, r);
}
// detaljer för en rad: ansvar, medverkande, leverans, resultat, färg
function foTpRadDialog(tp, r) {
    const p = foP;
    modal(r.namn, "Detaljer",
        '<div class="tva"><div class="falt"><label for="foTdAnsv">Ansvarig</label>' + foPartSelect("foTdAnsv", r.ansv, "Ingen") + '</div>' +
        '<div class="falt"><label for="foTdTyp">Typ</label><select class="f" id="foTdTyp"><option value="akt">Aktivitet</option><option value="mil"' + (r.typ === "mil" ? " selected" : "") + '>Milstolpe</option></select></div></div>' +
        '<label class="fo-kryss"><input type="checkbox" id="foTdAktiv"' + (r.aktiv ? " checked" : "") + '> Aktiv leverans – bevakas, syns i ansvarigs översikt och i uppföljningen</label>' +
        '<div class="falt"><label for="foTdRes">Förväntat resultat eller leverans</label><input class="f" id="foTdRes" value="' + esc(r.resultat || "") + '" placeholder="Till exempel Planritningar BH"></div>' +
        '<div class="falt"><label>Färg</label><div class="fo-tp-fargval">' + FO_TP_FARGER.map(f => '<label class="fo-tp-farg tpc-' + (f || "gron") + '"><input type="radio" name="foTdFarg" value="' + f + '"' + ((r.farg || "") === f ? " checked" : "") + '><span></span></label>').join("") + '</div></div>', [
        { txt: "Avbryt", fn: stangModal },
        { txt: "Spara", primar: true, fn: () => {
            const typ = document.getElementById("foTdTyp").value;
            const rad = { id: r.id, ansv: foPartFran(document.getElementById("foTdAnsv").value), aktiv: document.getElementById("foTdAktiv").checked, typ,
                resultat: document.getElementById("foTdRes").value, farg: (document.querySelector('input[name="foTdFarg"]:checked') || {}).value || "" };
            if (typ === "akt" && !r.slut) rad.slut = foTpSlutAv(tp, r.start || foIdag(), 5);
            foTpGor(tp, "tpRad", { rad }); stangModal();
        } }]);
}
// uppföljning av en rad i den fastställda tidplanen
function foTpUppfDialog(tp, radId) {
    const p = foP, r = tp.gallande.rader.find(x => x.id === radId), u = (tp.uppf || {})[radId] || {}, jag = foJagId();
    if (!r || !foKanSkriva(p, jag)) return;
    const leda = foTpLedare(p, jag), slut = r.typ === "mil" ? r.start : r.slut, st = foTpStatus(tp, r, foIdag());
    const hist = (tp.uhist || []).filter(h => h.rad === radId).slice(-8).reverse();
    modal(r.namn, "Fastställt " + (r.typ === "mil" ? r.start : r.start + " – " + r.slut) + (r.ansv ? " · " + foTpAnsvText(p, r.ansv) : ""),
        '<p class="hjalp" style="margin-top:0">Status nu: <b>' + FO_TP_LAGE[st].namn + '</b>. Det du rapporterar här ändrar aldrig den fastställda tidplanen.</p>' +
        '<div class="falt"><label>Bedömning</label><div class="fo-tp-lageval">' + [["", "Ej bedömd"], ["plan", "Enligt plan"], ["risk", "Risk för försening"], ["sen", "Konstaterad försening"]].map(([k, t]) =>
            '<label class="fo-kryss"><input type="radio" name="foTuLage" value="' + k + '"' + ((u.lage || "") === k ? " checked" : "") + '> ' + t + '</label>').join("") + '</div></div>' +
        '<div class="tva"><div class="falt"><label for="foTuProg">Prognos</label><input class="f" type="date" id="foTuProg" value="' + esc(u.prognos || "") + '"></div>' +
        '<div class="falt"><label for="foTuUtf">Genomförd</label><input class="f" type="date" id="foTuUtf" value="' + esc(u.utfall || "") + '"></div></div>' +
        (leda ? '<div class="falt"><label for="foTuKons">Konsekvens</label><select class="f" id="foTuKons">' + Object.keys(FO_TP_KONS).map(k => '<option value="' + k + '"' + ((u.konsekvens || "") === k ? " selected" : "") + '>' + FO_TP_KONS[k] + '</option>').join("") + '</select></div>' : "") +
        '<div class="falt"><label for="foTuKom">Kommentar</label><input class="f" id="foTuKom" value="' + esc(u.kommentar || "") + '"></div>' +
        (hist.length ? '<details class="fo-histdet"><summary>Historik (' + hist.length + ')</summary><ul class="fo-hist">' + hist.map(h => '<li><span>' + foNarText(h.tid) + '</span>' + esc(h.text) + ' <small>' + esc(foPersonNamn(p, h.av)) + '</small></li>').join("") + '</ul></details>' : ""), [
        { txt: "Genomförd idag", vanster: true, fn: () => { foGor("tpUppf", { tid: tp.id, rad: radId, utfall: foIdag() }); stangModal(); } },
        { txt: "Avbryt", fn: stangModal },
        { txt: "Spara", primar: true, fn: () => {
            const a = { tid: tp.id, rad: radId, lage: (document.querySelector('input[name="foTuLage"]:checked') || {}).value || "", prognos: document.getElementById("foTuProg").value,
                utfall: document.getElementById("foTuUtf").value, kommentar: document.getElementById("foTuKom").value };
            const k = document.getElementById("foTuKons"); if (k) a.konsekvens = k.value;
            foGor("tpUppf", a); stangModal();
        } }]);
}
function foTpNyDialog() {
    const p = foP, lista = (p.tidplaner || []).filter(t => !t.borttagen);
    modal("Ny tidplan", "Välj namn och arbetssätt – allt kan ändras senare",
        '<div class="falt"><label for="foTnNamn">Namn</label><input class="f" id="foTnNamn" placeholder="Projekteringstidplan"></div>' +
        '<div class="falt"><label>Arbetssätt</label><label class="fo-kryss"><input type="radio" name="foTnTyp" value="klassisk" checked> Klassisk – aktiviteter, datum, milstolpar och manuell uppföljning</label>' +
        '<label class="fo-kryss"><input type="radio" name="foTnTyp" value="aktiv"> Aktiv – med ansvariga, leveransbevakning och påminnelser</label></div>' +
        (lista.length ? '<div class="falt"><label for="foTnKopia">Utgå från</label><select class="f" id="foTnKopia"><option value="">Tom tidplan</option>' + lista.map(t => '<option value="' + t.id + '">Kopia av ' + esc(t.namn) + '</option>').join("") + '</select></div>' : ""), [
        { txt: "Avbryt", fn: stangModal },
        { txt: "Skapa", primar: true, fn: () => {
            const k = document.getElementById("foTnKopia");
            const tp = foGor("tpNy", { id: foId(), namn: document.getElementById("foTnNamn").value, typ: (document.querySelector('input[name="foTnTyp"]:checked') || {}).value, kopiaAv: k ? k.value : "" });
            if (tp) { stangModal(); foTpVal = tp.id; foTpBankOppen = !tp.rader.length; if (foVy !== "tidplaner") foGaTill("tidplaner"); else foRita(); }
        } }]);
    setTimeout(() => document.getElementById("foTnNamn").focus(), 30);
}
function foTpInstDialog(tp) {
    modal("Inställningar", tp.namn,
        '<div class="falt"><label for="foTiNamn">Namn</label><input class="f" id="foTiNamn" value="' + esc(tp.namn) + '"></div>' +
        '<div class="falt"><label>Arbetssätt</label><label class="fo-kryss"><input type="radio" name="foTiTyp" value="klassisk"' + (tp.typ !== "aktiv" ? " checked" : "") + '> Klassisk</label>' +
        '<label class="fo-kryss"><input type="radio" name="foTiTyp" value="aktiv"' + (tp.typ === "aktiv" ? " checked" : "") + '> Aktiv – rader med ansvarig bevakas som leveranser</label></div>' +
        '<div class="falt"><label>Beroenden</label><label class="fo-kryss"><input type="radio" name="foTiOmpl" value="forslag"' + (tp.omplanering !== "auto" ? " checked" : "") + '> Visa konsekvenser och föreslå flytt (standard)</label>' +
        '<label class="fo-kryss"><input type="radio" name="foTiOmpl" value="auto"' + (tp.omplanering === "auto" ? " checked" : "") + '> Flytta efterföljande aktiviteter automatiskt i arbetsversionen</label></div>' +
        '<div class="falt"><label for="foTiFria">Arbetsfria dagar utöver helger <span class="hjalp">(ett datum per rad, t.ex. 2026-12-24)</span></label><textarea class="f" id="foTiFria" rows="4">' + esc((tp.fria || []).join("\n")) + '</textarea></div>', [
        { txt: "Ta bort tidplanen", vanster: true, fara: true, fn: () => { stangModal(); foFragaOrsak("Ta bort tidplanen", "Tidplanen döljs men finns kvar i historiken och projektexporten.", "Ta bort", o => foGor("tpInst", { id: tp.id, borttagen: true, orsak: o })); } },
        { txt: "Avbryt", fn: stangModal },
        { txt: "Spara", primar: true, fn: () => {
            if (foGor("tpInst", { id: tp.id, namn: document.getElementById("foTiNamn").value, typ: (document.querySelector('input[name="foTiTyp"]:checked') || {}).value,
                omplanering: (document.querySelector('input[name="foTiOmpl"]:checked') || {}).value, fria: document.getElementById("foTiFria").value.split(/\s+/).filter(Boolean) })) stangModal();
        } }]);
}
function foTpPublDialog(tp) {
    const forsta = !tp.gallande, andr = forsta ? [] : foTpJamfor(tp.gallande.rader, tp.rader);
    const kons = foTpKonflikter(tp);
    modal(forsta ? "Fastställ tidplanen" : "Publicera revision " + foTpRevBet(tp.revisioner.length), tp.namn,
        (forsta ? '<p>Tidplanen blir projektets gällande styrdokument. Därefter ändrar uppföljning och prognoser aldrig de fastställda tiderna. Ändringar görs genom en revidering.</p>' :
            '<div class="falt"><label for="foTpAnl">Anledning till revideringen</label><input class="f" id="foTpAnl" placeholder="Till exempel Ändrad bygglovsprocess"></div>' +
            '<p class="hjalp">' + andr.length + ' ändringar mot rev ' + esc(tp.gallande.rev) + ':</p><ul class="fo-tp-andr">' + andr.slice(0, 20).map(a => '<li>' + esc(a) + '</li>').join("") + (andr.length > 20 ? '<li>…</li>' : "") + '</ul>') +
        (kons.length ? '<p class="notis">' + kons.length + ' aktiviteter börjar innan det de beror på är klart. Du kan publicera ändå – det är din bedömning som gäller.</p>' : "") +
        '<p class="hjalp">Projektgruppen aviseras' + (forsta ? "" : " med en sammanfattning av ändringarna") + '.</p>', [
        { txt: "Avbryt", fn: stangModal },
        { txt: forsta ? "Fastställ" : "Publicera", primar: true, fn: () => {
            const anl = document.getElementById("foTpAnl");
            const r = foGor("tpPublicera", { tid: tp.id, anledning: anl ? anl.value : "" });
            if (r) { stangModal(); foTpAngra[tp.id] = []; status(forsta ? "Tidplanen är fastställd som rev " + r.rev + "." : "Revision " + r.rev + " är publicerad och gäller nu."); }
        } }]);
}

/* ---------- aktivitetsbanken (inspirationspanel) ---------- */
let foTpBankSok = "", foTpBankKat = "", foTpBankDisc = "", foTpBankSkede = "", foTpBankVal = new Set();
function foTpBankAlla(p) { return FO_TP_BANK.concat(p.tpBank || []); }
function foTpBankPanel(p) {
    const alla = foTpBankAlla(p);
    const kat = [...new Set(alla.map(x => x.kat))];
    const q = foTpBankSok.trim().toLowerCase();
    const l = alla.filter(x => (!foTpBankKat || x.kat === foTpBankKat) && (!foTpBankDisc || x.disc === foTpBankDisc) && (!foTpBankSkede || x.skede === foTpBankSkede) &&
        (!q || (x.namn + " " + x.kat + " " + x.resultat + " " + x.disc).toLowerCase().includes(q)));
    const disc = [...new Set(alla.map(x => x.disc).filter(Boolean))].sort();
    const grupper = {};
    l.slice(0, 400).forEach(x => { (grupper[x.kat] = grupper[x.kat] || []).push(x); });
    return '<aside class="fo-tp-bank fo-tp-lada' + (foTpBankOppen ? " oppen" : "") + '" id="foTpBankLada" aria-label="Aktivitetsbank"' + (foTpBankOppen ? "" : " inert") + '><div class="fo-tp-bankhuvud"><b>Aktivitetsbank</b><span><button type="button" class="p4d-lank" id="foTpBankImp">Importera …</button>' +
        '<button type="button" class="fo-tp-ladstang" id="foTpBankStang" aria-label="Stäng aktivitetsbanken">×</button></span></div>' +
        '<input class="f" id="foTpBankSok" placeholder="Sök aktivitet …" value="' + esc(foTpBankSok) + '">' +
        '<div class="fo-tp-bankfilter"><select class="f" id="foTpBankKat"><option value="">Alla kategorier</option>' + kat.map(k => '<option' + (k === foTpBankKat ? " selected" : "") + '>' + esc(k) + '</option>').join("") + '</select>' +
        '<select class="f" id="foTpBankDisc"><option value="">Disciplin</option>' + disc.map(k => '<option' + (k === foTpBankDisc ? " selected" : "") + '>' + esc(k) + '</option>').join("") + '</select>' +
        '<select class="f" id="foTpBankSkede"><option value="">Skede</option>' + Object.keys(FO_TP_SKEDEN).map(k => '<option value="' + k + '"' + (k === foTpBankSkede ? " selected" : "") + '>' + FO_TP_SKEDEN[k] + '</option>').join("") + '</select></div>' +
        '<div class="fo-tp-banklista">' + (Object.keys(grupper).length ? Object.keys(grupper).map(k => '<div class="fo-tp-bankgrupp"><div class="fo-tp-bankkat"><span>' + esc(k) + '</span><button type="button" class="p4d-lank" data-bankpaket="' + esc(k) + '" title="Lägg till hela kategorin som en grupp">+ alla ' + grupper[k].length + '</button></div>' +
            grupper[k].map(x => '<label class="fo-tp-bankrad" title="' + esc(x.resultat || "") + '"><input type="checkbox" data-bankval="' + x.id + '"' + (foTpBankVal.has(x.id) ? " checked" : "") + '><span>' + esc(x.namn) + '<small>' + [x.disc, FO_TP_SKEDEN[x.skede] || "", x.dagar ? x.dagar + " dgr" : "milstolpe", x.kalla === "projekt" ? "projektets" : ""].filter(Boolean).join(" · ") + '</small></span>' +
                '<button type="button" class="fo-tp-banklagg" data-banklagg="' + x.id + '" aria-label="Lägg till ' + esc(x.namn) + '">+</button></label>').join("") + '</div>').join("") : '<p class="hjalp">Inga träffar.</p>') + '</div>' +
        '<div class="fo-tp-bankfot"><button type="button" class="p4-btn p4-btn-primar" id="foTpBankLaggValda"' + (foTpBankVal.size ? "" : " disabled") + '>Lägg till valda (' + foTpBankVal.size + ')</button></div>' +
        '<p class="hjalp fo-tp-bankinfo">Raderna kopieras in och blir vanliga, redigerbara rader. Ändringar i banken ändrar aldrig befintliga tidplaner. Banken är ett stöd – den säger inte att en tidplan är komplett.</p></aside>';
}
function foTpBankTillRader(tp, poster, somGrupp) {
    const p = foP, efter = foTpMark || (tp.rader[tp.rader.length - 1] || {}).id;
    const ref = tp.rader.find(r => r.id === efter);
    const niva = ref ? (ref.niva || 0) : 0;
    let start = foTpNasta(tp, ref && (ref.slut || ref.start) ? foTpArbPlus(tp, ref.slut || ref.start, 1) : foIdag(), 1);
    const rader = [];
    if (somGrupp) rader.push({ id: foId(), namn: somGrupp, niva, typ: "akt", start, slut: start });
    poster.forEach(x => {
        const discObj = p.discipliner.find(d => d.kod.toUpperCase() === String(x.disc || "").toUpperCase());
        const r = { id: foId(), namn: x.namn, niva: niva + (somGrupp ? 1 : 0), typ: x.dagar ? "akt" : "mil", start, slut: x.dagar ? foTpSlutAv(tp, start, x.dagar) : "",
            ansv: discObj ? { disc: discObj.id } : null, resultat: x.resultat || "", bank: x.id, aktiv: false };
        rader.push(r);
        if (!somGrupp) start = foTpArbPlus(tp, r.slut || r.start, 1);
    });
    const n = foTpGor(tp, "tpRader", { rader, efter }, true);
    if (n) { foTpMark = rader[rader.length - 1].id; foTpBankVal.clear(); foRita(); status(n + (n === 1 ? " aktivitet tillagd." : " aktiviteter tillagda.") + " Justera datum direkt i raderna."); }
}
function foTpKopplaBank(yta, tp) {
    const p = foP, alla = () => foTpBankAlla(p);
    const sok = document.getElementById("foTpBankSok");
    if (!sok) return;
    let t = null;
    sok.addEventListener("input", () => { clearTimeout(t); t = setTimeout(() => { foTpBankSok = sok.value; foRita(); setTimeout(() => { const s = document.getElementById("foTpBankSok"); if (s) { s.focus(); s.setSelectionRange(s.value.length, s.value.length); } }, 0); }, 200); });
    [["foTpBankKat", v => foTpBankKat = v], ["foTpBankDisc", v => foTpBankDisc = v], ["foTpBankSkede", v => foTpBankSkede = v]].forEach(([id, fn]) => {
        document.getElementById(id).addEventListener("change", (e) => { fn(e.target.value); foRita(); });
    });
    yta.querySelectorAll("[data-bankval]").forEach(k => k.addEventListener("change", () => { k.checked ? foTpBankVal.add(k.dataset.bankval) : foTpBankVal.delete(k.dataset.bankval); foRita(); }));
    yta.querySelectorAll("[data-banklagg]").forEach(b => b.addEventListener("click", (e) => { e.preventDefault(); const x = alla().find(y => y.id === b.dataset.banklagg); if (x) foTpBankTillRader(tp, [x]); }));
    yta.querySelectorAll("[data-bankpaket]").forEach(b => b.addEventListener("click", () => foTpBankTillRader(tp, alla().filter(x => x.kat === b.dataset.bankpaket), b.dataset.bankpaket)));
    document.getElementById("foTpBankLaggValda").addEventListener("click", () => foTpBankTillRader(tp, alla().filter(x => foTpBankVal.has(x.id))));
    document.getElementById("foTpBankImp").addEventListener("click", foTpBankImport);
}
// Massimport: klistra in från Excel (kolumner: Kategori, Aktivitet, Disciplin, Skede, Dagar, Resultat)
function foTpBankImport() {
    modal("Importera aktiviteter", "Till projektets aktivitetsbank",
        '<p class="hjalp" style="margin-top:0">Kopiera rader från Excel och klistra in här. Kolumner i ordning: <b>Kategori, Aktivitet, Disciplin, Skede, Dagar, Resultat</b>. Bara Aktivitet krävs. Skede: PS, SH, BH, FU, PR eller AV. Dubbletter hoppas över.</p>' +
        '<textarea class="f" id="foTbImp" rows="10" placeholder="Arkitektur&#9;Planritningar BH&#9;A&#9;BH&#9;20&#9;Planer"></textarea><p class="hjalp" id="foTbAntal"></p>', [
        { txt: "Avbryt", fn: stangModal },
        { txt: "Importera", primar: true, fn: () => {
            const rader = foTpTolkaImport(document.getElementById("foTbImp").value);
            if (!rader.length) return status("Hittade inga rader att importera.", true);
            const n = foGor("tpBank", { rader });
            stangModal(); status((n || 0) + " aktiviteter importerades till projektets bank.");
        } }]);
    const ta = document.getElementById("foTbImp");
    ta.addEventListener("input", () => { document.getElementById("foTbAntal").textContent = foTpTolkaImport(ta.value).length + " rader hittade."; });
}
function foTpTolkaImport(text) {
    return String(text || "").split(/\r?\n/).map(r => r.split(r.includes("\t") ? "\t" : /;|\|/)).filter(c => c.length && c.join("").trim())
        .map(c => c.length === 1 ? { namn: c[0] } : { kat: c[0], namn: c[1], disc: c[2], skede: c[3], dagar: String(c[4] || "").replace(",", "."), resultat: c[5] })
        .filter(r => r.namn && r.namn.trim() && !/^aktivitet$/i.test(r.namn.trim()));
}

/* ---------- export och utskrift ---------- */
function foTpExportera(tp) {
    const p = foP, rader = foTpStruktur(foTpVisade(tp)), idag = foIdag();
    const rad = v => '"' + String(v == null ? "" : v).replace(/"/g, '""') + '"';
    const csv = "﻿" + ["Nr", "Nivå", "Aktivitet", "Typ", "Ansvarig", "Start", "Slut", "Arbetsdagar", "Efter", "Status", "Prognos", "Genomförd", "Resultat"].map(rad).join(";") + "\r\n" +
        rader.map((x, i) => { const u = (tp.uppf || {})[x.r.id] || {}; return [i + 1, x.r.niva || 0, x.r.namn, x.grupp ? "Grupp" : x.r.typ === "mil" ? "Milstolpe" : "Aktivitet", foTpAnsvText(p, x.r.ansv), x.start, x.r.typ === "mil" ? "" : x.slut,
            x.r.typ === "mil" ? 0 : foTpDagar(tp, x.start, x.slut), (x.r.fore || []).map(f => rader.findIndex(y => y.r.id === f) + 1).filter(n => n > 0).join(","),
            tp.gallande && !x.grupp ? FO_TP_LAGE[foTpStatus(tp, x.r, idag)].namn : "", u.prognos || "", u.utfall || "", x.r.resultat || ""].map(rad).join(";"); }).join("\r\n");
    foLaddaNer(foFilnamn(p.namn + "-" + tp.namn) + ".csv", csv, "text/csv;charset=utf-8");
}
function foTpSkrivDialog(tp) {
    const p = foP;
    modal("Skriv ut eller spara som PDF", tp.namn,
        '<div class="tva"><div class="falt"><label for="foTsFormat">Format</label><select class="f" id="foTsFormat">' + ["A4", "A3", "A2", "A1"].map(f => '<option' + (f === "A3" ? " selected" : "") + '>' + f + '</option>').join("") + '</select></div>' +
        '<div class="falt"><label for="foTsRikt">Riktning</label><select class="f" id="foTsRikt"><option value="landscape">Liggande</option><option value="portrait">Stående</option></select></div></div>' +
        '<div class="tva"><div class="falt"><label for="foTsFran">Från</label><input class="f" type="date" id="foTsFran"></div><div class="falt"><label for="foTsTill">Till</label><input class="f" type="date" id="foTsTill"></div></div>' +
        '<div class="falt"><label for="foTsDisc">Disciplin</label><select class="f" id="foTsDisc"><option value="">Alla</option>' + p.discipliner.filter(d => d.aktiv).map(d => '<option value="' + d.id + '">' + esc(d.kod + " " + d.namn) + '</option>').join("") + '</select></div>' +
        '<label class="fo-kryss"><input type="checkbox" id="foTsStatus"' + (tp.gallande ? " checked" : "") + '> Visa status (intern uppföljning)</label>', [
        { txt: "Avbryt", fn: stangModal },
        { txt: "Förhandsgranska", primar: true, fn: () => {
            const v = id => document.getElementById(id).value;
            const html = foTpUtskrift(tp, { format: v("foTsFormat"), rikt: v("foTsRikt"), fran: v("foTsFran"), till: v("foTsTill"), disc: v("foTsDisc"), status: document.getElementById("foTsStatus").checked });
            stangModal(); foRapOppnaFonster(html, false);
        } }]);
}
function foTpUtskrift(tp, o) {
    const p = foP, idag = foIdag(), rev = tp.lage === "faststalld" && tp.gallande ? tp.gallande : null;
    let s = foTpStruktur(foTpVisade(tp));
    if (o.disc) s = s.filter(x => x.grupp || foTpAnsvDisc(p, x.r.ansv) === o.disc);
    const dat = s.flatMap(x => [x.start, x.slut]).filter(Boolean).sort();
    const fran = o.fran || dat[0] || idag, till = o.till || dat[dat.length - 1] || idag;
    const tot = Math.max(1, (new Date(till) - new Date(fran)) / 864e5 + 1);
    const pos = iso => Math.max(0, Math.min(100, ((new Date(iso) - new Date(fran)) / 864e5) / tot * 100));
    const manader = []; for (let d = new Date(fran.slice(0, 7) + "-01T12:00:00"); d <= new Date(till); d.setMonth(d.getMonth() + 1)) manader.push(d.toISOString().slice(0, 10));
    const k = p.personer.find(x => x.id === foJagId());
    return '<!doctype html><html lang="sv"><head><meta charset="utf-8"><title>' + esc(tp.namn) + '</title><style>' +
        '@page{size:' + o.format + ' ' + o.rikt + ';margin:12mm}*{box-sizing:border-box}body{font-family:Inter,Segoe UI,Arial,sans-serif;color:#1d1d1b;font-size:9pt;margin:0}' +
        'header{display:flex;justify-content:space-between;align-items:flex-end;border-bottom:1.5pt solid #1d1d1b;padding-bottom:6pt;margin-bottom:8pt}h1{font-size:15pt;margin:0}.meta{font-size:8pt;color:#555;text-align:right}' +
        'table{width:100%;border-collapse:collapse;table-layout:fixed}th,td{border-bottom:.5pt solid #ccc;padding:2.5pt 4pt;text-align:left;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;height:15pt}th{font-size:7.5pt;text-transform:uppercase;color:#555;background:#f2f0ea}' +
        '.g td{font-weight:700;background:#faf9f6}.tl{position:relative;padding:0}.bar{position:absolute;top:3pt;bottom:3pt;background:#dcefe4;border:1pt solid #2f7d4f}.g .bar{background:#1d1d1b;border-color:#1d1d1b;top:5pt;bottom:5pt}' +
        '.mil{position:absolute;top:3pt;width:8pt;height:8pt;background:#1d1d1b;transform:rotate(45deg);margin-left:-4pt}.man{position:absolute;top:0;bottom:0;border-left:.5pt solid #ddd;font-size:7pt;color:#777;padding-left:2pt}.th-tl{position:relative}' +
        '@media screen{body{padding:16px}}</style></head><body><header><div><h1>' + esc(tp.namn) + '</h1>' + esc(p.namn) + '</div><div class="meta">' + (rev ? "Fastställd revision " + esc(rev.rev) + " · " + foDatumKort(rev.tid) : "Utkast – ej fastställd") +
        '<br>Utskriven ' + idag + (k ? " av " + esc(foPersonNamn(p, k.id)) : "") + (o.disc ? "<br>Disciplin " + esc(foDiscText(p, o.disc)) : "") + '</div></header>' +
        '<table><colgroup><col style="width:3%"><col style="width:24%"><col style="width:8%"><col style="width:7%"><col style="width:7%">' + (o.status ? '<col style="width:9%">' : "") + '<col></colgroup>' +
        '<thead><tr><th>#</th><th>Aktivitet</th><th>Ansvarig</th><th>Start</th><th>Slut</th>' + (o.status ? '<th>Status</th>' : "") + '<th class="th-tl">' +
        manader.filter(m => m >= fran || pos(foTpPlus(m.slice(0, 7) + "-01", 32).slice(0, 7) + "-01") > 8).map(m => '<span class="man" style="left:' + pos(m < fran ? fran : m) + '%">' + ["jan", "feb", "mar", "apr", "maj", "jun", "jul", "aug", "sep", "okt", "nov", "dec"][+m.slice(5, 7) - 1] + " " + m.slice(0, 4) + '</span>').join("") + '</th></tr></thead><tbody>' +
        s.map((x, i) => '<tr class="' + (x.grupp ? "g" : "") + '"><td>' + (i + 1) + '</td><td style="padding-left:' + (4 + (x.r.niva || 0) * 9) + 'pt">' + esc(x.r.namn) + '</td><td>' + esc(foTpAnsvText(p, x.r.ansv)) + '</td><td>' + (x.start || "") + '</td><td>' + (x.r.typ === "mil" ? "" : x.slut || "") + '</td>' +
            (o.status ? '<td>' + (!x.grupp && rev ? FO_TP_LAGE[foTpStatus(tp, x.r, idag)].namn : "") + '</td>' : "") + '<td class="tl">' +
            (x.start && x.start <= till && (x.slut || x.start) >= fran ? (x.r.typ === "mil" ? '<span class="mil" style="left:' + pos(x.start) + '%"></span>' :
                '<span class="bar" style="left:' + pos(x.start < fran ? fran : x.start) + '%;width:' + Math.max(.4, pos(x.slut > till ? till : x.slut) - pos(x.start < fran ? fran : x.start) + 100 / tot) + '%"></span>') : "") + '</td></tr>').join("") +
        '</tbody></table></body></html>';
}
