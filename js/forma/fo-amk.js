/* ======================================================================
   Wimo Forma · Arbetsmiljö & kvalitet: egenkontroller, kvalitetssäkring,
   arbetsmiljöplan och granskningssynpunkter
   Dokumentbaserat: disciplinerna lämnar sina egna dokument (egenkontroller,
   granskningsprotokoll, arbetsmiljöplan) och Forma följer upp vad som är lämnat,
   saknas, är försenat eller godkänt. Varje inlämning sparas som en version.
   Granskningssynpunkter är ett eget register: en synpunkt riktas till en
   disciplin, besvaras och bedöms av granskaren. Inget raderas.
   Data: p.amkDok = [{ id, nr, typ ek|qa|amp, namn, disc, senast, status ej|lamnad|komplettera|godkand,
                       versioner: [{ id, bilagor, kommentar, tid, av }], bedomning, hist, makulerad, skapad, av }]
         p.synpunkter = [{ id, nr, text, handling, lev: { tid, rad, namn } | null, levText, till (disc),
                       status oppen|besvarad|atgardad|kvarstar, svar: [{ id, text, bilagor, tid, av }], bilagor, hist, makulerad, skapad, av }]
   ====================================================================== */

const FO_AMK_TYP = {
    ek: { namn: "Egenkontroller", en: "egenkontroll", ex: "Till exempel Egenkontroll systemhandling", hjalp: "Disciplinernas egenkontroller inför varje handlingsleverans. Lägg upp vilka egenkontroller som ska lämnas, så följer Forma upp vad som är lämnat, saknas eller är försenat." },
    qa: { namn: "Granskningsprotokoll", en: "granskningsprotokoll", ex: "Till exempel Intern granskning bygghandling", hjalp: "Protokoll från intern granskning och samgranskning. Dokumenten lämnas av disciplinerna och godkänns av projekteringsledaren." },
    amp: { namn: "Arbetsmiljöplan", en: "dokument", ex: "Till exempel Arbetsmiljöplan, Överlämning till BAS-U", hjalp: "BAS-P:s dokument: arbetsmiljöplanen, riskbedömningar och överlämningen till BAS-U. Varje ny version sparas, och tidigare versioner finns kvar." }
};
const FO_AMK_STATUS = { ej: { namn: "Ej lämnad", kl: "ej" }, lamnad: { namn: "Lämnad", kl: "lamnad" }, komplettera: { namn: "Komplettering begärd", kl: "kompl" }, godkand: { namn: "Godkänd", kl: "godk" } };
const FO_SYNP_STATUS = { oppen: { namn: "Öppen", kl: "oppen" }, besvarad: { namn: "Besvarad", kl: "besv" }, atgardad: { namn: "Åtgärdad", kl: "atg" }, kvarstar: { namn: "Kvarstår", kl: "kvar" } };
const FO_AMK_MALL = {
    ek: ["Egenkontroll programhandling", "Egenkontroll systemhandling", "Egenkontroll bygghandling"],
    qa: ["Intern granskning systemhandling", "Intern granskning bygghandling", "Samgranskning bygghandling"],
    amp: ["Arbetsmiljöplan", "Riskbedömningar BAS-P", "Överlämning till BAS-U"]
};
function foAmkDok(p) { if (!Array.isArray(p.amkDok)) p.amkDok = []; return p.amkDok; }
function foSynp(p) { if (!Array.isArray(p.synpunkter)) p.synpunkter = []; return p.synpunkter; }
function foAmkDokNr(d) { return { ek: "EK-", qa: "GP-", amp: "AP-" }[d.typ] + String(d.nr).padStart(3, "0"); }
function foSynpNr(s) { return "G-" + String(s.nr).padStart(3, "0"); }
function foAmkSen(d, idag) { return d.status !== "godkand" && d.status !== "lamnad" && d.senast && d.senast < (idag || foIdag()); }
function foAmkKanBedoma(p, av, x) { return !av || x.av === av || foKanLeda(p, av); }
const foAmkBilRensa = (l) => (Array.isArray(l) ? l : []).filter(b => b && b.id && b.namn).slice(0, 20).map(b => ({ id: String(b.id), namn: String(b.namn).slice(0, 200), typ: String(b.typ || ""), storlek: +b.storlek || 0 }));

/* ---------- ändringar ---------- */
FO_NY_SAMLING.amkDokNy = "amkDok";
FO_NY_SAMLING.synpNy = "synpunkter";
Object.assign(FO_OPS, {
    // en eller flera dokumentkrav (en per disciplin när discer anges)
    amkDokNy(p, a, ctx) {
        foKrav(FO_AMK_TYP[a.typ], "Okänd typ.");
        const namn = String(a.namn || "").trim().slice(0, 200);
        foKrav(namn, "Skriv vad som ska lämnas.");
        const l = foAmkDok(p), discer = Array.isArray(a.discer) && a.discer.length ? a.discer.filter(d => foDisc(p, d)) : [a.disc && foDisc(p, a.disc) ? a.disc : ""];
        foKrav(discer.length, "Välj disciplin.");
        const ut = [];
        discer.forEach((d, i) => {
            p.seq.amk = Math.max(p.seq.amk || 0, l.reduce((m, x) => Math.max(m, x.nr), 0)) + 1;
            const x = { id: i ? a.id + "-" + i : a.id || foId(), nr: p.seq.amk, typ: a.typ, namn, disc: d, senast: /^\d{4}-\d{2}-\d{2}$/.test(a.senast || "") ? a.senast : "",
                status: "ej", versioner: [], bedomning: null, hist: [], makulerad: null, skapad: ctx.tid, andrad: ctx.tid, av: ctx.av };
            foHist(x, ctx, "Lades upp");
            l.push(x); ut.push(x);
        });
        foLogg(p, ctx, ut[0].id, FO_AMK_TYP[a.typ].namn + ": " + namn + (ut.length > 1 ? " (" + ut.length + " discipliner)" : "") + " lades upp");
        return ut[0];
    },
    amkDokFalt(p, a, ctx) {
        const x = foAmkDok(p).find(y => y.id === a.id); foKrav(x, "Dokumentet finns inte.");
        foKrav(!x.makulerad, "Dokumentet är borttaget.");
        const andr = [];
        if (a.namn !== undefined && String(a.namn).trim() && String(a.namn).trim() !== x.namn) { x.namn = String(a.namn).trim().slice(0, 200); andr.push("Namnet ändrades"); }
        if (a.senast !== undefined && (a.senast || "") !== x.senast && (!a.senast || /^\d{4}-\d{2}-\d{2}$/.test(a.senast))) { x.senast = a.senast || ""; andr.push("Lämnas senast: " + (x.senast || "–")); }
        if (a.disc !== undefined && a.disc !== x.disc && (!a.disc || foDisc(p, a.disc))) { x.disc = a.disc || ""; andr.push("Disciplin: " + (foDiscText(p, x.disc) || "–")); }
        if (!andr.length) return null;
        x.andrad = ctx.tid; andr.forEach(t => foHist(x, ctx, t));
        return true;
    },
    // lämna in en ny version (filer och/eller kommentar)
    amkDokLamna(p, a, ctx) {
        const x = foAmkDok(p).find(y => y.id === a.id); foKrav(x, "Dokumentet finns inte.");
        foKrav(!x.makulerad, "Dokumentet är borttaget.");
        const bil = foAmkBilRensa(a.bilagor), kom = String(a.kommentar || "").trim().slice(0, 2000);
        foKrav(bil.length, "Bifoga dokumentet.");
        x.versioner.push({ id: a.vid || foId(), bilagor: bil, kommentar: kom, tid: ctx.tid, av: ctx.av });
        x.status = "lamnad"; x.bedomning = null; x.andrad = ctx.tid;
        foHist(x, ctx, "Version " + x.versioner.length + " lämnades" + (kom ? ": " + kom : ""));
        foLogg(p, ctx, x.id, foAmkDokNr(x) + " " + x.namn + " lämnades (version " + x.versioner.length + ")");
        return true;
    },
    amkDokBedom(p, a, ctx) {
        const x = foAmkDok(p).find(y => y.id === a.id); foKrav(x, "Dokumentet finns inte.");
        foKrav(foAmkKanBedoma(p, ctx.av, x), "Det är den som lade upp dokumentet eller projekteringsledaren som bedömer det.");
        foKrav(["godkand", "komplettera", "lamnad"].includes(a.status), "Okänd bedömning.");
        foKrav(x.versioner.length, "Inget är lämnat ännu.");
        const kom = String(a.kommentar || "").trim().slice(0, 2000);
        if (a.status === "komplettera") foKrav(kom, "Skriv vad som behöver kompletteras.");
        if (x.status === a.status && !kom) return null;
        x.status = a.status; x.bedomning = a.status === "lamnad" ? null : { status: a.status, kommentar: kom, tid: ctx.tid, av: ctx.av }; x.andrad = ctx.tid;
        foHist(x, ctx, (a.status === "godkand" ? "Godkänd" : a.status === "komplettera" ? "Komplettering begärd" : "Bedömningen ångrades") + (kom ? ": " + kom : ""));
        foLogg(p, ctx, x.id, foAmkDokNr(x) + " " + x.namn + ": " + FO_AMK_STATUS[a.status].namn.toLowerCase());
        return true;
    },
    amkDokTaBort(p, a, ctx) {
        const x = foAmkDok(p).find(y => y.id === a.id); foKrav(x, "Dokumentet finns inte.");
        foKrav(foAmkKanBedoma(p, ctx.av, x), "Bara den som lade upp dokumentet och projekteringsledaren kan ta bort det.");
        if (a.aterstall) { if (!x.makulerad) return null; x.makulerad = null; foHist(x, ctx, "Återställdes"); }
        else { foKrav(String(a.orsak || "").trim(), "Ange varför det tas bort."); if (x.makulerad) return null; x.makulerad = { orsak: String(a.orsak).trim().slice(0, 500), tid: ctx.tid, av: ctx.av }; foHist(x, ctx, "Borttaget: " + x.makulerad.orsak); }
        x.andrad = ctx.tid;
        foLogg(p, ctx, x.id, foAmkDokNr(x) + (a.aterstall ? " återställdes" : " togs bort"));
        return true;
    },
    /* granskningssynpunkter */
    synpNy(p, a, ctx) {
        const text = String(a.text || "").trim().slice(0, 4000);
        foKrav(text, "Skriv synpunkten.");
        foKrav(a.till && foDisc(p, a.till), "Välj vilken disciplin synpunkten gäller.");
        const l = foSynp(p);
        p.seq.synp = Math.max(p.seq.synp || 0, l.reduce((m, x) => Math.max(m, x.nr), 0)) + 1;
        const lev = a.lev && a.lev.tid && a.lev.rad ? { tid: String(a.lev.tid), rad: String(a.lev.rad), namn: String(a.lev.namn || "").slice(0, 200) } : null;
        const x = { id: a.id || foId(), nr: p.seq.synp, text, handling: String(a.handling || "").trim().slice(0, 200), lev, levText: lev ? "" : String(a.levText || "").trim().slice(0, 200),
            till: a.till, status: "oppen", svar: [], bilagor: foAmkBilRensa(a.bilagor), hist: [], makulerad: null, skapad: ctx.tid, andrad: ctx.tid, av: ctx.av };
        foHist(x, ctx, "Synpunkten registrerades");
        l.push(x);
        foLogg(p, ctx, x.id, "Granskningssynpunkt " + foSynpNr(x) + " till " + foDiscText(p, x.till));
        return x;
    },
    synpSvar(p, a, ctx) {
        const x = foSynp(p).find(y => y.id === a.id); foKrav(x, "Synpunkten finns inte.");
        foKrav(!x.makulerad, "Synpunkten är borttagen.");
        const text = String(a.text || "").trim().slice(0, 4000), bil = foAmkBilRensa(a.bilagor);
        foKrav(text || bil.length, "Skriv ett svar.");
        x.svar.push({ id: a.sid || foId(), text, bilagor: bil, tid: ctx.tid, av: ctx.av });
        if (x.status === "oppen" || x.status === "kvarstar") x.status = "besvarad";
        x.andrad = ctx.tid; foHist(x, ctx, "Besvarades");
        foLogg(p, ctx, x.id, "Granskningssynpunkt " + foSynpNr(x) + " besvarades");
        return true;
    },
    synpStatus(p, a, ctx) {
        const x = foSynp(p).find(y => y.id === a.id); foKrav(x, "Synpunkten finns inte.");
        foKrav(!x.makulerad, "Synpunkten är borttagen.");
        foKrav(FO_SYNP_STATUS[a.status], "Okänd status.");
        foKrav(foAmkKanBedoma(p, ctx.av, x), "Det är granskaren som registrerade synpunkten eller projekteringsledaren som bedömer den.");
        if (x.status === a.status) return null;
        const kom = String(a.kommentar || "").trim().slice(0, 2000);
        if (a.status === "kvarstar") foKrav(kom, "Skriv varför synpunkten kvarstår.");
        x.status = a.status; x.andrad = ctx.tid;
        if (kom) x.svar.push({ id: a.sid || foId(), text: kom, bilagor: [], tid: ctx.tid, av: ctx.av, bedomning: a.status });
        foHist(x, ctx, "Status: " + FO_SYNP_STATUS[a.status].namn + (kom ? " – " + kom : ""));
        foLogg(p, ctx, x.id, "Granskningssynpunkt " + foSynpNr(x) + ": " + FO_SYNP_STATUS[a.status].namn.toLowerCase());
        return true;
    },
    synpFalt(p, a, ctx) {
        const x = foSynp(p).find(y => y.id === a.id); foKrav(x, "Synpunkten finns inte.");
        foKrav(foAmkKanBedoma(p, ctx.av, x), "Bara granskaren och projekteringsledaren kan ändra synpunkten.");
        foKrav(!x.makulerad, "Synpunkten är borttagen.");
        const andr = [];
        if (a.text !== undefined && String(a.text).trim() && String(a.text).trim() !== x.text) { x.text = String(a.text).trim().slice(0, 4000); andr.push("Texten ändrades"); }
        if (a.handling !== undefined && String(a.handling || "").trim() !== x.handling) { x.handling = String(a.handling || "").trim().slice(0, 200); andr.push("Handling: " + (x.handling || "–")); }
        if (a.till !== undefined && a.till !== x.till && foDisc(p, a.till)) { x.till = a.till; andr.push("Till: " + foDiscText(p, a.till)); }
        if (a.lev !== undefined) {
            const lev = a.lev && a.lev.tid && a.lev.rad ? { tid: String(a.lev.tid), rad: String(a.lev.rad), namn: String(a.lev.namn || "").slice(0, 200) } : null, lt = lev ? "" : String(a.levText || "").trim().slice(0, 200);
            if (JSON.stringify(lev) !== JSON.stringify(x.lev) || lt !== (x.levText || "")) { x.lev = lev; x.levText = lt; andr.push("Leverans: " + ((lev && lev.namn) || lt || "–")); }
        }
        if (!andr.length) return null;
        x.andrad = ctx.tid; andr.forEach(t => foHist(x, ctx, t));
        return true;
    },
    synpTaBort(p, a, ctx) {
        const x = foSynp(p).find(y => y.id === a.id); foKrav(x, "Synpunkten finns inte.");
        foKrav(foAmkKanBedoma(p, ctx.av, x), "Bara granskaren och projekteringsledaren kan ta bort synpunkten.");
        if (a.aterstall) { if (!x.makulerad) return null; x.makulerad = null; foHist(x, ctx, "Återställdes"); }
        else { foKrav(String(a.orsak || "").trim(), "Ange varför synpunkten tas bort."); if (x.makulerad) return null; x.makulerad = { orsak: String(a.orsak).trim().slice(0, 500), tid: ctx.tid, av: ctx.av }; foHist(x, ctx, "Borttagen: " + x.makulerad.orsak); }
        x.andrad = ctx.tid;
        foLogg(p, ctx, x.id, "Granskningssynpunkt " + foSynpNr(x) + (a.aterstall ? " återställdes" : " togs bort"));
        return true;
    }
});

/* ---------- sidan med flikar ---------- */
let foAmkFlik = "risk";
let foAmkFilter = { disc: "", status: "", q: "", lev: "", borttagna: false };
function foAmkFlikar(p) {
    const idag = foIdag(), d = foAmkDok(p).filter(x => !x.makulerad), s = foSynp(p).filter(x => !x.makulerad);
    const tal = { risk: (p.risker || []).filter(r => !r.makulerad && r.status !== "bort").length, ek: d.filter(x => x.typ === "ek" && foAmkSen(x, idag)).length,
        qa: s.filter(x => x.status === "oppen" || x.status === "kvarstar").length + d.filter(x => x.typ === "qa" && foAmkSen(x, idag)).length, amp: d.filter(x => x.typ === "amp" && foAmkSen(x, idag)).length };
    const namn = { risk: "Riskregister", ek: "Egenkontroller", qa: "Kvalitetssäkring", amp: "Arbetsmiljöplan" };
    const titel = { risk: "risker som inte är projekterade bort", ek: "försenade egenkontroller", qa: "öppna synpunkter och försenade protokoll", amp: "försenade dokument" };
    return '<div class="fo-snabbrad fo-amkflikar" role="tablist" aria-label="Arbetsmiljö och kvalitet">' + Object.keys(namn).map(k => '<button type="button" role="tab" class="fo-snabb' + (foAmkFlik === k ? " vald" : "") + '" data-amkflik="' + k + '" aria-selected="' + (foAmkFlik === k) + '"' +
        (tal[k] ? ' title="' + tal[k] + " " + titel[k] + '"' : "") + '>' + namn[k] + (tal[k] ? ' <span>' + tal[k] + '</span>' : "") + '</button>').join("") + '</div>';
}
function foVyAmk(yta) {
    const p = foP;
    if (foAmkFlik === "risk") {
        foVyRisk(yta);
        const t = yta.querySelector(".fo-sidtopp");
        if (t) t.insertAdjacentHTML("afterend", foAmkFlikar(p));
    } else {
        const jag = foJagId(), kan = foKanSkriva(p, jag), typ = foAmkFlik;
        let html = foTopp("Arbetsmiljö & kvalitet", (typ === "qa" ? '<button class="navknapp" type="button" id="foSynpExport">Exportera synpunkter</button>' : "") + '<button class="navknapp" type="button" id="foAmkExport">Exportera</button>' +
            (kan && typ === "qa" ? '<button class="p4-btn p4-btn-primar" type="button" id="foSynpNy">+ Ny synpunkt</button>' : ""));
        html += foAmkFlikar(p);
        if (typ === "qa") html += foSynpHtml(p, kan);
        html += foAmkDokHtml(p, typ, kan);
        yta.innerHTML = html;
        foAmkDokKoppla(yta, p, typ);
        if (typ === "qa") foSynpKoppla(yta, p);
    }
    yta.querySelectorAll("[data-amkflik]").forEach(b => b.addEventListener("click", () => { foAmkFlik = b.dataset.amkflik; foAmkFilter = { disc: "", status: "", q: "", lev: "", borttagna: false }; foRita(); }));
}

/* ---------- dokument som ska lämnas (egenkontroller, granskningsprotokoll, arbetsmiljöplan) ---------- */
function foAmkDokHtml(p, typ, kan) {
    const T = FO_AMK_TYP[typ], idag = foIdag(), f = foAmkFilter, alla = foAmkDok(p).filter(x => x.typ === typ);
    if (!alla.some(x => x.makulerad)) f.borttagna = false;
    const aktiva = alla.filter(x => !x.makulerad);
    const disc = p.discipliner.filter(d => d.aktiv).sort((a, b) => a.ordning - b.ordning);
    const sen = aktiva.filter(x => foAmkSen(x, idag)).length;
    const tal = [["", "Totalt", aktiva.length, ""], ["saknas", "Ej lämnade", aktiva.filter(x => x.status === "ej" || x.status === "komplettera").length, ""], ["sen", "Försenade", sen, sen ? "sen" : ""],
        ["lamnad", "Lämnade, ej bedömda", aktiva.filter(x => x.status === "lamnad").length, ""], ["godkand", "Godkända", aktiva.filter(x => x.status === "godkand").length, "godk"]];
    const ds = typ === "qa" ? f.dstatus || "" : f.status;
    const filt = x => (f.borttagna ? !!x.makulerad : !x.makulerad) && (!f.disc || x.disc === f.disc) &&
        (!ds || (ds === "saknas" ? x.status === "ej" || x.status === "komplettera" : ds === "sen" ? foAmkSen(x, idag) : x.status === ds));
    const lista = alla.filter(filt).sort((a, b) => (a.status === "godkand") - (b.status === "godkand") || (a.senast || "9999").localeCompare(b.senast || "9999") || a.namn.localeCompare(b.namn, "sv") || (foDiscText(p, a.disc)).localeCompare(foDiscText(p, b.disc), "sv"));
    let h = '<section class="fo-amkdok" data-amktyp="' + typ + '"><div class="fo-riskrub"><h2>' + T.namn + '</h2><p class="hjalp">' + T.hjalp + '</p></div>';
    h += '<div class="fo-riskkorten fo-amkkorten">' + tal.map(([k, n, v, kl]) => '<button type="button" class="fo-riskkort ' + kl + (ds === k ? " vald" : "") + '" data-amkdstat="' + k + '" aria-pressed="' + (ds === k) + '"><b>' + v + '</b><span>' + n + '</span></button>').join("") + '</div>';
    if (kan) h += '<div class="fo-nyfraga fo-amkny"><input class="f" id="foAmkNamn" list="foAmkMall" placeholder="' + esc(T.ex) + '" data-behall><datalist id="foAmkMall">' + FO_AMK_MALL[typ].map(m => '<option value="' + esc(m) + '">').join("") + '</datalist>' +
        '<div class="fo-nyrad"><label class="fo-litefalt fo-bred"><span>Lämnas av</span><select class="f" id="foAmkDisc"><option value="">Välj disciplin …</option><option value="*">Alla aktiva discipliner (' + disc.length + ')</option>' +
        disc.map(d => '<option value="' + d.id + '">' + esc(d.kod + " – " + d.namn) + '</option>').join("") + '</select></label>' +
        '<label class="fo-litefalt"><span>Lämnas senast</span><input class="f" type="date" id="foAmkSenast"></label><button type="button" class="p4-btn p4-btn-primar" id="foAmkLagg">Lägg till</button></div></div>';
    h += '<div class="fo-riskfilter"><select class="f" id="foAmkFDisc" aria-label="Disciplin"><option value="">Alla discipliner</option>' + disc.map(d => '<option value="' + d.id + '"' + (f.disc === d.id ? " selected" : "") + '>' + esc(d.kod + " " + d.namn) + '</option>').join("") + '</select>' +
        (alla.some(x => x.makulerad) ? '<label class="fo-kryss fo-riskborttagna"><input type="checkbox" id="foAmkBorttagna"' + (f.borttagna ? " checked" : "") + '> Visa borttagna (' + alla.filter(x => x.makulerad).length + ')</label>' : "") + '</div>';
    h += lista.length ? '<div class="fo-tabellram"><table class="lista fo-tabell fo-amktabell"><thead><tr><th class="fo-nrkol">Nr</th><th>' + (typ === "amp" ? "Dokument" : T.namn.replace(/er$/, "").replace(/protokoll$/, "protokoll")) + '</th><th>Disciplin</th><th>Lämnas senast</th><th>Status</th><th class="fo-snabbkol"><span class="sr">Öppna</span></th></tr></thead><tbody>' +
        lista.map(x => {
            const v = x.versioner[x.versioner.length - 1], st = FO_AMK_STATUS[x.status], s = foAmkSen(x, idag);
            return '<tr data-rad="' + x.id + '" class="fo-riskrad' + (x.makulerad || x.status === "godkand" ? " utford" : "") + (s ? " fo-sen" : "") + '" tabindex="0"><td class="fo-nrkol">' + foAmkDokNr(x) + '</td>' +
                '<td><span class="fo-fragetext">' + esc(x.namn) + '</span>' + (v ? '<small>Version ' + x.versioner.length + ' · ' + esc(v.bilagor.map(b => b.namn).join(", ")) + ' · ' + esc(foPersonNamn(p, v.av)) + ' ' + foDatumKort(v.tid) + '</small>' : "") +
                (x.status === "komplettera" && x.bedomning ? '<small class="fo-varntext">Komplettera: ' + esc(x.bedomning.kommentar) + '</small>' : "") + (x.makulerad ? '<small>Borttaget: ' + esc(x.makulerad.orsak) + '</small>' : "") + '</td>' +
                '<td>' + (foDiscChip(p, x.disc) || '<span class="fo-dampad">–</span>') + '</td><td class="dat">' + (x.senast ? foDatumVecka(x.senast) : "–") + (s ? ' <span class="fo-tagg t-sen">Försenad</span>' : "") + '</td>' +
                '<td><span class="fo-amkstatus ' + st.kl + '">' + st.namn + '</span></td><td class="fo-snabbkol"><button type="button" class="fo-minknapp" data-amkoppna="' + x.id + '">' + (kan && !x.makulerad && (x.status === "ej" || x.status === "komplettera") ? "Lämna" : "Öppna") + '</button></td></tr>';
        }).join("") + '</tbody></table></div>'
        : foTomt(alla.length ? "Inget här" : "Inga " + T.namn.toLowerCase() + " ännu", alla.length ? "Ändra filtret ovanför." : kan ? "Lägg till vad som ska lämnas ovanför, till exempel en per disciplin inför nästa handlingsleverans." : "Projekteringsledaren lägger upp vad som ska lämnas.");
    if (typ === "amp") {
        const r = (p.risker || []).filter(x => !x.makulerad);
        h += '<div class="fo-amprisk"><div><b>Riskregistret</b><span>' + r.length + ' risker (' + r.filter(foRiskArAm).length + ' arbetsmiljörisker, ' + r.filter(foRiskArBf).length + ' byggfelsrisker), varav ' + r.filter(x => x.status === "kvar").length + ' kvarstående. Kvarstående risker ska föras över till BAS-U.</span></div>' +
            '<button type="button" class="navknapp" data-amkflik="risk">Öppna riskregistret</button></div>';
    }
    return h + '</section>';
}
function foAmkDokKoppla(yta, p, typ) {
    const f = foAmkFilter, sek = yta.querySelector('.fo-amkdok');
    if (!sek) return;
    sek.querySelectorAll("[data-amkdstat]").forEach(b => b.addEventListener("click", () => { const k = typ === "qa" ? "dstatus" : "status"; f[k] = f[k] === b.dataset.amkdstat ? "" : b.dataset.amkdstat; foRita(); }));
    const fd = document.getElementById("foAmkFDisc"); if (fd) fd.addEventListener("change", () => { f.disc = fd.value; foRita(); });
    const fb = document.getElementById("foAmkBorttagna"); if (fb) fb.addEventListener("change", () => { f.borttagna = fb.checked; foRita(); });
    sek.querySelectorAll("[data-amkoppna]").forEach(b => b.addEventListener("click", (e) => { e.stopPropagation(); foAmkDokDialog(foAmkDok(foP).find(x => x.id === b.dataset.amkoppna)); }));
    sek.querySelectorAll("tr.fo-riskrad").forEach(tr => {
        tr.addEventListener("click", (e) => { if (e.target.closest("button, a")) return; foAmkDokDialog(foAmkDok(foP).find(x => x.id === tr.dataset.rad)); });
        tr.addEventListener("keydown", (e) => { if (e.key === "Enter") foAmkDokDialog(foAmkDok(foP).find(x => x.id === tr.dataset.rad)); });
    });
    const lagg = document.getElementById("foAmkLagg");
    if (lagg) {
        const gor = () => {
            const namn = document.getElementById("foAmkNamn").value.trim(), d = document.getElementById("foAmkDisc").value, sen = document.getElementById("foAmkSenast").value;
            if (!namn) { status("Skriv vad som ska lämnas.", true); return document.getElementById("foAmkNamn").focus(); }
            if (!d) { status("Välj vilken disciplin som lämnar.", true); return document.getElementById("foAmkDisc").focus(); }
            const discer = d === "*" ? p.discipliner.filter(x => x.aktiv).map(x => x.id) : [d];
            const x = foGor("amkDokNy", { id: foId(), typ, namn, discer, senast: sen });
            if (x) status(discer.length > 1 ? namn + " lades upp för " + discer.length + " discipliner." : foAmkDokNr(x) + " lades upp.");
        };
        lagg.addEventListener("click", gor);
        document.getElementById("foAmkNamn").addEventListener("keydown", e => { if (e.key === "Enter") gor(); });
    }
    const ex = document.getElementById("foAmkExport");
    if (ex) ex.addEventListener("click", () => {
        const rad = v => '"' + String(v == null ? "" : v).replace(/"/g, '""') + '"', idag = foIdag();
        const l = foAmkDok(p).filter(x => x.typ === typ && !x.makulerad);
        const csv = "﻿" + ["Nr", "Vad", "Disciplin", "Lämnas senast", "Status", "Försenad", "Versioner", "Senast lämnad", "Lämnad av", "Filer", "Bedömning"].map(rad).join(";") + "\r\n" + l.map(x => {
            const v = x.versioner[x.versioner.length - 1];
            return [foAmkDokNr(x), x.namn, foDiscText(p, x.disc), x.senast, FO_AMK_STATUS[x.status].namn, foAmkSen(x, idag) ? "Ja" : "", x.versioner.length, v ? foDag(v.tid) : "", v ? foPersonNamn(p, v.av) : "",
                v ? v.bilagor.map(b => b.namn).join(", ") : "", x.bedomning ? (x.bedomning.kommentar || "") : ""].map(rad).join(";");
        }).join("\r\n");
        foLaddaNer(foFilnamn(p.namn) + "-" + foFilnamn(FO_AMK_TYP[typ].namn).toLowerCase() + "-" + idag + ".csv", csv, "text/csv;charset=utf-8");
    });
}
function foAmkDokDialog(x) {
    if (!x) return;
    const p = foP, jag = foJagId(), kan = foKanSkriva(p, jag) && !x.makulerad, bed = foAmkKanBedoma(p, jag, x) && foKanSkriva(p, jag) && !x.makulerad;
    let nya = [];
    const disc = p.discipliner.filter(d => d.aktiv || d.id === x.disc).sort((a, b) => a.ordning - b.ordning);
    const kropp = (x.makulerad ? '<div class="notis">Borttaget: ' + esc(x.makulerad.orsak) + '</div>' : "") +
        (x.status === "komplettera" && x.bedomning ? '<div class="notis"><b>Komplettering begärd</b> av ' + esc(foPersonNamn(p, x.bedomning.av)) + ' ' + foNarText(x.bedomning.tid) + ': ' + esc(x.bedomning.kommentar) + '</div>' : "") +
        (x.status === "godkand" && x.bedomning ? '<div class="notis ok">Godkänd av ' + esc(foPersonNamn(p, x.bedomning.av)) + ' ' + foNarText(x.bedomning.tid) + (x.bedomning.kommentar ? ': ' + esc(x.bedomning.kommentar) : "") + '</div>' : "") +
        (bed ? '<div class="tva"><div class="falt"><label for="foAdNamn">Vad ska lämnas</label><input class="f" id="foAdNamn" value="' + esc(x.namn) + '"></div>' +
            '<div class="falt"><label for="foAdSen">Lämnas senast</label><input class="f" type="date" id="foAdSen" value="' + esc(x.senast) + '"></div></div>' +
            '<div class="falt"><label for="foAdDisc">Lämnas av</label><select class="f" id="foAdDisc"><option value="">–</option>' + disc.map(d => '<option value="' + d.id + '"' + (x.disc === d.id ? " selected" : "") + '>' + esc(d.kod + " – " + d.namn) + '</option>').join("") + '</select></div>' : "") +
        '<div class="falt"><label>Lämnade versioner</label>' + (x.versioner.length ? '<ol class="fo-amkver" reversed>' + x.versioner.slice().reverse().map((v, i) => '<li><div class="fo-amkverrub"><b>Version ' + (x.versioner.length - i) + '</b><span>' + esc(foPersonNamn(p, v.av)) + ' · ' + foNarText(v.tid) + '</span></div>' +
            (v.kommentar ? '<p>' + esc(v.kommentar) + '</p>' : "") + '<div data-amkver="' + v.id + '">' + foBilagorHtml(v.bilagor) + '</div></li>').join("") + '</ol>' : '<p class="hjalp" style="margin:0">Inget är lämnat ännu.</p>') + '</div>' +
        (kan ? '<div class="falt fo-amklamna"><label for="foAdKom">' + (x.versioner.length ? "Lämna en ny version" : "Lämna in") + '</label>' + foFilZon("foAdFil", "Dra hit, klistra in eller välj dokumentet") + '<div id="foAdNya"></div>' +
            '<input class="f" id="foAdKom" placeholder="Kommentar (frivillig), till exempel Reviderad efter granskning"></div>' : "") +
        (bed && x.versioner.length ? '<div class="falt"><label for="foAdBed">Bedömning <span class="hjalp">(krävs vid komplettering)</span></label><input class="f" id="foAdBed" placeholder="Till exempel Saknar kontroll av brandcellsgränser"></div>' : "") +
        (x.hist.length ? '<details class="fo-histdet"><summary>Historik (' + x.hist.length + ')</summary><ul class="fo-hist">' + x.hist.slice().reverse().map(h => '<li><span>' + foNarText(h.tid) + '</span>' + esc(h.text) + ' <small>' + esc(foPersonNamn(p, h.av)) + '</small></li>').join("") + '</ul></details>' : "");
    const knappar = [];
    if (bed) knappar.push({ txt: "Ta bort", vanster: true, fara: true, fn: () => { stangModal(); foFragaOrsak("Ta bort " + foAmkDokNr(x), "Det döljs i listan men finns kvar med alla versioner och kan återställas.", "Ta bort", o => foGor("amkDokTaBort", { id: x.id, orsak: o })); } });
    if (x.makulerad && foAmkKanBedoma(p, jag, x) && foKanSkriva(p, jag)) knappar.push({ txt: "Återställ", vanster: true, fn: () => { stangModal(); foGor("amkDokTaBort", { id: x.id, aterstall: true }); } });
    knappar.push({ txt: "Stäng", fn: stangModal });
    const bedom = (st) => { const kom = document.getElementById("foAdBed").value; if (st === "komplettera" && !kom.trim()) { status("Skriv vad som behöver kompletteras.", true); return document.getElementById("foAdBed").focus(); } if (foGor("amkDokBedom", { id: x.id, status: st, kommentar: kom })) { stangModal(); status(foAmkDokNr(x) + (st === "godkand" ? " är godkänd." : " behöver kompletteras.")); } };
    if (bed && x.versioner.length && x.status !== "komplettera") knappar.push({ txt: "Begär komplettering", fn: () => bedom("komplettera") });
    if (bed && x.versioner.length && x.status !== "godkand") knappar.push({ txt: "Godkänn", fn: () => bedom("godkand") });
    if (kan || bed) knappar.push({ txt: "Spara", primar: true, fn: () => {
        let gjort = false;
        if (bed) { const r = foGor("amkDokFalt", { id: x.id, namn: document.getElementById("foAdNamn").value, senast: document.getElementById("foAdSen").value, disc: document.getElementById("foAdDisc").value }, true); if (r) gjort = true; }
        if (kan && nya.length) { if (!foGor("amkDokLamna", { id: x.id, vid: foId(), bilagor: nya, kommentar: document.getElementById("foAdKom").value })) return; gjort = true; status(foAmkDokNr(x) + " är lämnad."); }
        else if (kan && document.getElementById("foAdKom").value.trim()) { status("Bifoga dokumentet för att lämna in.", true); return; }
        stangModal(); foRita(); if (gjort && !nya.length) status("Sparat.");
    } });
    modal(foAmkDokNr(x) + " " + x.namn, FO_AMK_TYP[x.typ].namn + " · " + (foDiscText(p, x.disc) || "ingen disciplin") + " · " + (x.makulerad ? "Borttaget" : FO_AMK_STATUS[x.status].namn), kropp, knappar);
    const m = document.querySelector("#overlay .modal"); if (m) m.classList.add("fo-riskmodal");
    x.versioner.forEach(v => { const el = document.querySelector('[data-amkver="' + v.id + '"]'); if (el) foKopplaBilagor(el, v.bilagor); });
    const zon = document.getElementById("foAdFil");
    if (zon) foFilMottagare(zon, document.getElementById("foAdKom"), meta => {
        nya = nya.concat(meta);
        const el = document.getElementById("foAdNya"); el.innerHTML = foBilagorHtml(nya) + '<p class="hjalp">Lämnas när du trycker Spara.</p>'; foKopplaBilagor(el, nya);
    });
}

/* ---------- granskningssynpunkter ---------- */
function foSynpLeveranser(p) {
    const ut = [];
    (p.tidplaner || []).filter(tp => !tp.borttagen).forEach(tp => {
        foTpStruktur(foTpVisade(tp)).forEach(x => { if (!x.grupp && x.r.namn) ut.push({ tid: tp.id, rad: x.r.id, namn: x.r.namn, tp: tp.namn, slut: x.r.typ === "mil" ? x.r.start : x.r.slut }); });
    });
    return ut;
}
function foSynpLevNamn(s) { return s.lev ? s.lev.namn : s.levText || ""; }
function foSynpHtml(p, kan) {
    const f = foAmkFilter, alla = foSynp(p), jag = foJagId(), minaDisc = foPersonDisc(p, jag);
    if (!alla.some(x => x.makulerad)) f.sborttagna = false;
    const aktiva = alla.filter(x => !x.makulerad), antal = k => aktiva.filter(x => x.status === k).length;
    const levs = [...new Set(aktiva.map(foSynpLevNamn).filter(Boolean))].sort((a, b) => a.localeCompare(b, "sv"));
    const sok = foNormal(f.q || "");
    const lista = alla.filter(x => (f.sborttagna ? !!x.makulerad : !x.makulerad) && (!f.status || (f.status === "mina" ? minaDisc.includes(x.till) && (x.status === "oppen" || x.status === "kvarstar") : x.status === f.status)) &&
        (!f.disc || x.till === f.disc) && (!f.lev || foSynpLevNamn(x) === f.lev) && (!sok || foNormal([foSynpNr(x), x.text, x.handling, foSynpLevNamn(x), x.svar.map(s => s.text).join(" ")].join(" ")).includes(sok)))
        .sort((a, b) => b.nr - a.nr);
    const disc = p.discipliner.filter(d => d.aktiv).sort((a, b) => a.ordning - b.ordning);
    const kort = (k, n, v, kl) => '<button type="button" class="fo-riskkort ' + kl + (f.status === k ? " vald" : "") + '" data-synpstat="' + k + '" aria-pressed="' + (f.status === k) + '"><b>' + v + '</b><span>' + n + '</span></button>';
    let h = '<section class="fo-risk fo-synp"><div class="fo-riskrub"><h2>Granskningssynpunkter</h2><p class="hjalp">Synpunkter från intern granskning och samgranskning inför handlingsleveranser. Synpunkten riktas till en disciplin som svarar, och granskaren bedömer om den är åtgärdad.</p></div>' +
        '<div class="fo-riskkorten">' + kort("oppen", "Öppna", antal("oppen"), "") + kort("besvarad", "Besvarade, att bedöma", antal("besvarad"), "utred") + kort("atgardad", "Åtgärdade", antal("atgardad"), "bort") + kort("kvarstar", "Kvarstår", antal("kvarstar"), "kvar") + '</div>' +
        '<div class="fo-riskfilter"><label class="fo-risksok"><span class="sr">Sök synpunkt</span><input class="f" id="foSynpSok" type="search" placeholder="Sök synpunkt, handling …" value="' + esc(f.q || "") + '" data-behall></label>' +
        '<select class="f" id="foSynpDisc" aria-label="Disciplin"><option value="">Alla discipliner</option>' + disc.map(d => '<option value="' + d.id + '"' + (f.disc === d.id ? " selected" : "") + '>' + esc(d.kod + " " + d.namn) + '</option>').join("") + '</select>' +
        (levs.length ? '<select class="f" id="foSynpLev" aria-label="Leverans"><option value="">Alla leveranser</option>' + levs.map(l => '<option' + (f.lev === l ? " selected" : "") + '>' + esc(l) + '</option>').join("") + '</select>' : "") +
        (minaDisc.length ? '<button type="button" class="fo-snabb' + (f.status === "mina" ? " vald" : "") + '" data-synpstat="mina">Till min disciplin</button>' : "") + '</div>';
    h += lista.length ? '<div class="fo-tabellram"><table class="lista fo-tabell fo-synptabell"><thead><tr><th class="fo-nrkol">Nr</th><th>Synpunkt</th><th>Till</th><th>Status</th><th>Senaste svar</th><th class="fo-snabbkol"><span class="sr">Öppna</span></th></tr></thead><tbody>' +
        lista.map(x => {
            const st = FO_SYNP_STATUS[x.status], s = x.svar[x.svar.length - 1];
            return '<tr data-rad="' + x.id + '" class="fo-riskrad fo-synprad' + (x.makulerad || x.status === "atgardad" ? " utford" : "") + '" tabindex="0"><td class="fo-nrkol">' + foSynpNr(x) + '</td>' +
                '<td><span class="fo-fragetext">' + esc(x.text) + '</span><small>' + [x.handling, foSynpLevNamn(x)].filter(Boolean).map(esc).join(" · ") + ((x.bilagor || []).length ? ' · <span class="fo-gemtal"><i class="fo-gem" aria-hidden="true"></i>' + x.bilagor.length + '</span>' : "") + '</small>' +
                (x.makulerad ? '<small>Borttagen: ' + esc(x.makulerad.orsak) + '</small>' : "") + '</td><td>' + foDiscChip(p, x.till) + '</td><td><span class="fo-riskstatus fo-synpst ' + st.kl + '">' + st.namn + '</span></td>' +
                '<td>' + (s ? '<span class="fo-synpsvar">' + esc((s.text || "(bilaga)").slice(0, 90)) + (String(s.text || "").length > 90 ? " …" : "") + '</span><small>' + esc(foPersonNamn(p, s.av)) + ' ' + foDatumKort(s.tid) + '</small>' : '<span class="fo-dampad">–</span>') + '</td>' +
                '<td class="fo-snabbkol"><button type="button" class="fo-minknapp" data-synpoppna="' + x.id + '">' + (kan && !x.makulerad && minaDisc.includes(x.till) && x.status !== "atgardad" ? "Svara" : "Öppna") + '</button></td></tr>';
        }).join("") + '</tbody></table></div>'
        : foTomt(alla.length ? "Inga synpunkter här" : "Inga granskningssynpunkter ännu", alla.length ? "Ändra sökningen eller filtret." : "Registrera en synpunkt när en handling granskas.");
    if (alla.some(x => x.makulerad)) h += '<label class="fo-kryss fo-riskborttagna"><input type="checkbox" id="foSynpBorttagna"' + (f.sborttagna ? " checked" : "") + '> Visa borttagna synpunkter (' + alla.filter(x => x.makulerad).length + ')</label>';
    return h + '</section>';
}
function foSynpKoppla(yta, p) {
    const f = foAmkFilter;
    yta.querySelectorAll("[data-synpstat]").forEach(b => b.addEventListener("click", () => { f.status = f.status === b.dataset.synpstat ? "" : b.dataset.synpstat; foRita(); }));
    const on = (id, fn, ev) => { const el = document.getElementById(id); if (el) el.addEventListener(ev || "change", () => fn(el)); };
    on("foSynpDisc", el => { f.disc = el.value; foRita(); });
    on("foSynpLev", el => { f.lev = el.value; foRita(); });
    on("foSynpBorttagna", el => { f.sborttagna = el.checked; foRita(); });
    const s = document.getElementById("foSynpSok");
    if (s) { let t = 0; s.addEventListener("input", () => { clearTimeout(t); t = setTimeout(() => { f.q = s.value; const pos = s.selectionStart; foRita(); const n = document.getElementById("foSynpSok"); if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch (e) { } } }, 180); }); }
    on("foSynpNy", () => foSynpDialog(null), "click");
    yta.querySelectorAll("[data-synpoppna]").forEach(b => b.addEventListener("click", (e) => { e.stopPropagation(); foSynpDialog(foSynp(foP).find(x => x.id === b.dataset.synpoppna)); }));
    yta.querySelectorAll("tr.fo-synprad").forEach(tr => {
        tr.addEventListener("click", (e) => { if (e.target.closest("button, a")) return; foSynpDialog(foSynp(foP).find(x => x.id === tr.dataset.rad)); });
        tr.addEventListener("keydown", (e) => { if (e.key === "Enter") foSynpDialog(foSynp(foP).find(x => x.id === tr.dataset.rad)); });
    });
    on("foSynpExport", () => {
        const rad = v => '"' + String(v == null ? "" : v).replace(/"/g, '""') + '"';
        const csv = "﻿" + ["Nr", "Synpunkt", "Handling", "Leverans", "Till", "Status", "Registrerad", "Av", "Svar"].map(rad).join(";") + "\r\n" + foSynp(p).filter(x => !x.makulerad).map(x => [foSynpNr(x), x.text, x.handling, foSynpLevNamn(x), foDiscText(p, x.till),
            FO_SYNP_STATUS[x.status].namn, foDag(x.skapad), foPersonNamn(p, x.av), x.svar.map(s => foPersonNamn(p, s.av) + " " + foDag(s.tid) + ": " + s.text).join(" | ")].map(rad).join(";")).join("\r\n");
        foLaddaNer(foFilnamn(p.namn) + "-granskningssynpunkter-" + foIdag() + ".csv", csv, "text/csv;charset=utf-8");
    }, "click");
}
function foSynpDialog(x) {
    const p = foP, jag = foJagId(), ny = !x, skriv = foKanSkriva(p, jag) && !(x && x.makulerad), bed = x && !x.makulerad && foAmkKanBedoma(p, jag, x) && foKanSkriva(p, jag);
    const andra = ny || bed;
    let bil = [], svarBil = [];
    const disc = p.discipliner.filter(d => d.aktiv || (x && d.id === x.till)).sort((a, b) => a.ordning - b.ordning);
    const levs = foSynpLeveranser(p), levV = x && x.lev ? x.lev.tid + ":" + x.lev.rad : "";
    const levSel = '<select class="f" id="foSpLev"' + (andra ? "" : " disabled") + '><option value="">Ingen eller fritext …</option>' + [...new Set(levs.map(l => l.tid))].map(tid => {
        const l = levs.filter(y => y.tid === tid);
        return '<optgroup label="' + esc(l[0].tp) + '">' + l.map(y => '<option value="' + y.tid + ':' + y.rad + '"' + (levV === y.tid + ":" + y.rad ? " selected" : "") + '>' + esc(y.namn + (y.slut ? " · " + foDatumKort(y.slut) : "")) + '</option>').join("") + '</optgroup>';
    }).join("") + '</select>';
    const kropp = (x && x.makulerad ? '<div class="notis">Borttagen: ' + esc(x.makulerad.orsak) + '</div>' : "") +
        (andra ? '<div class="falt"><label for="foSpText">Synpunkt</label><textarea class="f" id="foSpText" rows="3" placeholder="Till exempel: Brandcellsgräns saknas mellan trapphus och korridor plan 2.">' + esc(x ? x.text : "") + '</textarea></div>' +
            '<div class="tva"><div class="falt"><label for="foSpTill">Till disciplin</label><select class="f" id="foSpTill"><option value="">Välj …</option>' + disc.map(d => '<option value="' + d.id + '"' + (x && x.till === d.id ? " selected" : "") + '>' + esc(d.kod + " – " + d.namn) + '</option>').join("") + '</select></div>' +
            '<div class="falt"><label for="foSpHand">Handling</label><input class="f" id="foSpHand" value="' + esc(x ? x.handling : "") + '" placeholder="Till exempel A-40-1-201"></div></div>' +
            '<div class="tva"><div class="falt"><label for="foSpLev">Leverans i tidplanen</label>' + levSel + '</div><div class="falt"><label for="foSpLevText">eller leverans (fritext)</label><input class="f" id="foSpLevText" value="' + esc(x ? x.levText || "" : "") + '" placeholder="Till exempel Bygghandling hus A"></div></div>'
            : '<div class="fo-synptext"><p>' + esc(x.text) + '</p><small>' + [foDiscText(p, x.till) && "Till " + foDiscText(p, x.till), x.handling, foSynpLevNamn(x)].filter(Boolean).map(esc).join(" · ") + '</small></div>') +
        (x ? '<div id="foSpBil">' + foBilagorHtml(x.bilagor || []) + '</div>' : '<div class="falt">' + foFilZon("foSpFil", "Bifoga skärmklipp eller ritning") + '<div id="foSpNyBil"></div></div>') +
        (x ? '<div class="falt"><label>Svar och bedömning</label>' + (x.svar.length ? '<ul class="fo-synptrad">' + x.svar.map(s => '<li class="' + (s.bedomning ? "bed" : "") + '"><div><b>' + esc(foPersonNamn(p, s.av)) + '</b><span>' + foNarText(s.tid) + (s.bedomning ? " · " + FO_SYNP_STATUS[s.bedomning].namn : "") + '</span></div>' +
            (s.text ? '<p>' + esc(s.text) + '</p>' : "") + '<div data-spsvar="' + s.id + '">' + foBilagorHtml(s.bilagor || []) + '</div></li>').join("") + '</ul>' : '<p class="hjalp" style="margin:0">Inga svar ännu.</p>') + '</div>' +
            (skriv && x.status !== "atgardad" ? '<div class="falt"><label for="foSpSvar">Svara</label><textarea class="f" id="foSpSvar" rows="2" placeholder="Till exempel: Åtgärdat i A-40-1-201 rev B."></textarea>' + foFilZon("foSpSvarFil", "Bifoga") + '<div id="foSpSvarBil"></div></div>' : "") +
            (x.hist.length ? '<details class="fo-histdet"><summary>Historik (' + x.hist.length + ')</summary><ul class="fo-hist">' + x.hist.slice().reverse().map(h => '<li><span>' + foNarText(h.tid) + '</span>' + esc(h.text) + ' <small>' + esc(foPersonNamn(p, h.av)) + '</small></li>').join("") + '</ul></details>' : "") : "");
    const knappar = [];
    if (bed) knappar.push({ txt: "Ta bort", vanster: true, fara: true, fn: () => { stangModal(); foFragaOrsak("Ta bort " + foSynpNr(x), "Synpunkten döljs men finns kvar med svar och historik och kan återställas.", "Ta bort", o => foGor("synpTaBort", { id: x.id, orsak: o })); } });
    if (x && x.makulerad && foAmkKanBedoma(p, jag, x) && foKanSkriva(p, jag)) knappar.push({ txt: "Återställ", vanster: true, fn: () => { stangModal(); foGor("synpTaBort", { id: x.id, aterstall: true }); } });
    knappar.push({ txt: ny ? "Avbryt" : "Stäng", fn: stangModal });
    const lev = () => { const v = document.getElementById("foSpLev").value; if (!v) return null; const [tid, rad] = v.split(":"), l = levs.find(y => y.tid === tid && y.rad === rad); return l ? { tid, rad, namn: l.namn } : null; };
    const svaraForst = () => {
        const t = document.getElementById("foSpSvar");
        if (t && (t.value.trim() || svarBil.length)) return foGor("synpSvar", { id: x.id, sid: foId(), text: t.value, bilagor: svarBil }, true);
        return null;
    };
    if (bed && x.status !== "kvarstar" && x.status !== "oppen") knappar.push({ txt: "Kvarstår", fn: () => {
        const t = document.getElementById("foSpSvar"), kom = t ? t.value : "";
        if (!kom.trim()) { status("Skriv varför synpunkten kvarstår i svarsrutan.", true); return t && t.focus(); }
        if (foGor("synpStatus", { id: x.id, status: "kvarstar", kommentar: kom, sid: foId() })) { stangModal(); status(foSynpNr(x) + " kvarstår."); }
    } });
    if (bed && x.status !== "atgardad") knappar.push({ txt: "Åtgärdad", fn: () => { const t = document.getElementById("foSpSvar"); if (foGor("synpStatus", { id: x.id, status: "atgardad", kommentar: t ? t.value : "", sid: foId() })) { stangModal(); status(foSynpNr(x) + " är åtgärdad."); } } });
    if (bed && x.status === "atgardad") knappar.push({ txt: "Öppna igen", fn: () => { if (foGor("synpStatus", { id: x.id, status: "oppen" })) { stangModal(); status(foSynpNr(x) + " är öppen igen."); } } });
    if (ny || skriv) knappar.push({ txt: ny ? "Registrera synpunkt" : "Spara", primar: true, fn: () => {
        if (ny) {
            const text = document.getElementById("foSpText").value, till = document.getElementById("foSpTill").value;
            if (!text.trim()) { status("Skriv synpunkten.", true); return document.getElementById("foSpText").focus(); }
            if (!till) { status("Välj vilken disciplin synpunkten gäller.", true); return document.getElementById("foSpTill").focus(); }
            const r = foGor("synpNy", { id: foId(), text, till, handling: document.getElementById("foSpHand").value, lev: lev(), levText: document.getElementById("foSpLevText").value, bilagor: bil });
            if (r) { stangModal(); status("Synpunkt " + foSynpNr(r) + " är registrerad."); setTimeout(() => foMarkeraRad(r.id), 40); }
            return;
        }
        let gjort = false;
        if (bed) { if (!document.getElementById("foSpText").value.trim()) { status("Skriv synpunkten.", true); return; }
            if (foGor("synpFalt", { id: x.id, text: document.getElementById("foSpText").value, till: document.getElementById("foSpTill").value, handling: document.getElementById("foSpHand").value, lev: lev(), levText: document.getElementById("foSpLevText").value }, true)) gjort = true; }
        if (svaraForst()) gjort = true;
        stangModal(); foRita(); status(gjort ? "Sparat." : "Inget ändrades.");
    } });
    modal(ny ? "Ny granskningssynpunkt" : "Synpunkt " + foSynpNr(x), x ? (x.makulerad ? "Borttagen" : FO_SYNP_STATUS[x.status].namn) + " · registrerad " + foDatumKort(x.skapad) + " av " + foPersonNamn(p, x.av) : "Riktas till en disciplin som svarar", kropp, knappar);
    const m = document.querySelector("#overlay .modal"); if (m) m.classList.add("fo-riskmodal");
    if (x) { const b = document.getElementById("foSpBil"); if (b) foKopplaBilagor(b, x.bilagor || []); x.svar.forEach(s => { const el = document.querySelector('[data-spsvar="' + s.id + '"]'); if (el) foKopplaBilagor(el, s.bilagor || []); }); }
    const z1 = document.getElementById("foSpFil");
    if (z1) foFilMottagare(z1, document.getElementById("foSpText"), meta => { bil = bil.concat(meta); const el = document.getElementById("foSpNyBil"); el.innerHTML = foBilagorHtml(bil); foKopplaBilagor(el, bil); });
    const z2 = document.getElementById("foSpSvarFil");
    if (z2) foFilMottagare(z2, document.getElementById("foSpSvar"), meta => { svarBil = svarBil.concat(meta); const el = document.getElementById("foSpSvarBil"); el.innerHTML = foBilagorHtml(svarBil); foKopplaBilagor(el, svarBil); });
    setTimeout(() => { const t = document.getElementById(ny ? "foSpText" : "foSpSvar"); if (t) t.focus(); }, 30);
}
