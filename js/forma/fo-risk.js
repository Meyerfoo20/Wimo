/* ======================================================================
   Wimo Forma · Arbetsmiljö & kvalitet: riskregister
   Projektets gemensamma, levande register över arbetsmiljörisker i bygg- och
   bruksskedet. Risker skapas fritt eller hämtas från riskbanken, bedöms i en
   riskmatris (sannolikhet × konsekvens) och följs till "Projekterad bort" eller
   "Kvarstående". Inget raderas: en borttagen risk finns kvar med historik.
   Data: p.risker = [{ id, nr, text, disc, disciplinerFler, omrade, slag, losning, s, k,
   status, ansvarig, plats, bank, bilagor, kopplingar, hist, makulerad }]
   ====================================================================== */

const FO_RISK_STATUS = {
    identifierad: { namn: "Identifierad", kl: "ident" },
    utredning: { namn: "Under utredning", kl: "utred" },
    bort: { namn: "Projekterad bort", kl: "bort" },
    kvar: { namn: "Kvarstående", kl: "kvar" }
};
const FO_RISK_OMRADE = { bygg: "Byggskede", bruk: "Bruksskede", bada: "Båda" };
// Bedömning av risktyp: arbetsmiljörisk, byggfelsrisk eller båda ("" = inte bedömd, t.ex. äldre risker)
const FO_RISK_SLAG = { am: "Arbetsmiljörisk", bf: "Byggfelsrisk", bada: "Arbetsmiljö- och byggfelsrisk" };
const foRiskArAm = (r) => r.slag === "am" || r.slag === "bada";
const foRiskArBf = (r) => r.slag === "bf" || r.slag === "bada";
function foRiskSlagChips(r) {
    return (foRiskArAm(r) ? '<span class="fo-riskslag am">Arbetsmiljö</span>' : "") + (foRiskArBf(r) ? '<span class="fo-riskslag bf">Byggfel</span>' : "");
}
// riskvärde = sannolikhet × konsekvens (1–25)
function foRiskVarde(r) { return r && r.s && r.k ? r.s * r.k : 0; }
function foRiskNiva(v) { return !v ? null : v <= 5 ? { namn: "Låg", kl: "lag" } : v <= 12 ? { namn: "Medel", kl: "medel" } : { namn: "Hög", kl: "hog" }; }
function foRisker(p) { if (!Array.isArray(p.risker)) p.risker = []; return p.risker; }
function foRisk(p, id) { return foRisker(p).find(x => x.id === id) || null; }
function foRiskNr(r) { return String(r.nr).padStart(3, "0"); }
function foRiskDiscer(r) { return [r.disc].concat(r.disciplinerFler || []).filter(Boolean).filter((d, i, a) => a.indexOf(d) === i); }

// Riskbanken: inspiration för projekteringen. Disciplin anges som kod och matchas mot projektets discipliner.
const FO_RISKBANK = [
    { id: "mark", namn: "Mark och geoteknik", risker: [
        ["Instabila schaktslänter i lös lera", "K", "bygg", "Geoteknisk utredning. Ange släntlutning eller spont i handlingarna."],
        ["Befintliga markledningar i schaktområdet", "M", "bygg", "Ledningsanvisning och inmätning före schakt. Redovisa ledningarna på ritning."],
        ["Förorenad mark", "M", "bygg", "Miljöteknisk markundersökning och åtgärdsplan innan schakt."],
        ["Högt grundvatten vid schakt", "K", "bygg", "Projektera länshållning eller grundvattensänkning."]] },
    { id: "grund", namn: "Grundläggning och schakt", risker: [
        ["Schakt intill befintlig byggnad", "K", "bygg", "Stödkonstruktion och sättningsmätning på grannbyggnaden."],
        ["Djupa schakt med fallrisk", "K", "bygg", "Redovisa skyddsräcken och avspärrning. Minska schaktdjupet där det går."],
        ["Pålning med vibrationer mot grannar", "K", "bygg", "Vibrationsmätning eller borrade pålar i stället för slagna."],
        ["Tunga armeringsarbeten i grundsulor", "K", "bygg", "Prefabricerade armeringskorgar som lyfts på plats."]] },
    { id: "stomme", namn: "Stomme och prefab", risker: [
        ["Stabilitet vid prefabmontage", "K", "bygg", "Projektera montageordning och tillfällig stabilisering."],
        ["Tunga lyft av stora element", "K", "bygg", "Anpassa elementvikter efter kranens kapacitet och projektera lyftöglor."],
        ["Arbete på hög höjd vid montage", "K", "bygg", "Förbered infästningar för skyddsräcken och fallskydd i elementen."],
        ["Håltagning i bärande stomme i efterhand", "K", "bygg", "Samordna håltagningar tidigt och gjut in ursparingar."]] },
    { id: "tak", namn: "Tak och taksäkerhet", risker: [
        ["Fallrisk vid takunderhåll", "A", "bruk", "Taksäkerhet: förankringspunkter, räcken och gångbryggor."],
        ["Takarbete utan kantskydd under byggtiden", "A", "bygg", "Projektera infästningar för kantskydd."],
        ["Genomfall genom takfönster och ljuskupoler", "A", "bada", "Genomfallsskydd eller galler under glaset."],
        ["Snöras över entréer", "A", "bruk", "Snörasskydd och placering av entréer."]] },
    { id: "fasad", namn: "Fasader och klimatskal", risker: [
        ["Fasadmontage från lift nära trafik", "A", "bygg", "Prefabricerade fasadelement och avspärrade arbetsytor."],
        ["Fönsterputs och underhåll på höga fasader", "A", "bruk", "Fönster som kan putsas inifrån eller fasta förankringar för fasadåtkomst."],
        ["Lösa fasadmaterial som kan falla", "A", "bada", "Dimensionera och redovisa infästningar, kontroll vid montage."]] },
    { id: "inst", namn: "Installationer och teknikrum", risker: [
        ["Otillräckligt serviceutrymme framför ventilationsaggregat", "V", "bruk", "Redovisa serviceytor enligt tillverkaren på ritning."],
        ["Tunga installationskomponenter som ska bytas", "VS", "bruk", "Projektera transportväg och lyftanordning för byte."],
        ["Svår åtkomst för filterbyte", "V", "bruk", "Placera aggregat lättåtkomligt, inte ovanför undertak."],
        ["Trånga installationsschakt", "VS", "bada", "Schaktmått som ger plats för montage och service."],
        ["Elektriska risker i ställverk", "E", "bruk", "Ljusbågsskydd och avskilda utrymmen."]] },
    { id: "rivning", namn: "Rivning och ombyggnad", risker: [
        ["Asbest eller PCB i befintliga material", "A", "bygg", "Miljöinventering före rivning."],
        ["Okända bärande delar vid rivning", "K", "bygg", "Statisk utredning och rivningsordning."],
        ["Damm och buller i lokaler i drift", "A", "bygg", "Etappindelning och avskärmning."]] },
    { id: "brand", namn: "Brand och utrymning", risker: [
        ["Brandrisk vid heta arbeten", "Br", "bygg", "Välj kalla metoder i handlingarna, till exempel pressade eller skruvade förband."],
        ["Utrymningsvägar blockeras under byggtiden", "Br", "bygg", "Etappvis utrymningsplan."],
        ["Brandcellsgränser genombrutna av installationer", "Br", "bada", "Redovisa brandtätningar för alla genomföringar."]] },
    { id: "lyft", namn: "Transporter och lyft", risker: [
        ["Fordon och gående på samma ytor", "A", "bygg", "Separera gång- och körvägar i APD-planen."],
        ["Lyft över allmän plats eller grannfastighet", "K", "bygg", "Redovisa kranplacering och lyftzoner."],
        ["Leveranser till trång tomt", "A", "bygg", "Lossningsytor och tidsstyrda leveranser."]] },
    { id: "kemi", namn: "Kemiska och hälsofarliga ämnen", risker: [
        ["Isocyanater i fogmassor och lim", "A", "bygg", "Välj produkter utan isocyanater."],
        ["Kvartsdamm vid bilning och slipning", "K", "bygg", "Undvik efterbearbetning, gjut in ursparingar och detaljer."],
        ["Lösningsmedel i golvbeläggning", "A", "bygg", "Välj emissionssnåla produkter."]] },
    { id: "ergo", namn: "Ergonomi och åtkomlighet", risker: [
        ["Tunga byggskivor", "A", "bygg", "Mindre skivformat och lyfthjälpmedel."],
        ["Montage över axelhöjd i tak", "VS", "bygg", "Prefabricerade moduler som kan monteras från golv."],
        ["Svåråtkomliga rensluckor och injusteringsdon", "VS", "bruk", "Placera dem i åtkomlig höjd."]] },
    { id: "drift", namn: "Drift, service och underhåll", risker: [
        ["Byte av belysning på hög höjd", "E", "bruk", "Nedfirningsbara eller långlivade armaturer."],
        ["Rengöring av glastak och atrier", "A", "bruk", "Gångbanor och förankringspunkter."],
        ["Service av aggregat på tak", "V", "bruk", "Säker väg till taket och räcken runt aggregaten."]] },
    { id: "samord", namn: "Samordning och tidplanering", risker: [
        ["Parallella arbeten på samma yta", "A", "bygg", "Samordnad tidplan och etappindelning."],
        ["Sena handlingar som leder till forcering", "A", "bygg", "Leveransplan för handlingarna i projekteringstidplanen."],
        ["Sena ändringar som påverkar arbetsmiljön", "A", "bada", "Arbetsmiljögenomgång vid varje större ändring."]] }
];
function foRiskBankDisc(p, kod) {
    const d = p.discipliner.find(x => x.aktiv !== false && String(x.kod).toLowerCase() === String(kod || "").toLowerCase());
    return d ? d.id : "";
}

/* ---------- ändringar ---------- */
FO_NY_SAMLING.nyRisk = "risker";
function foRiskKanTa(p, ctx, r) { return !ctx.av || r.av === ctx.av || foKanLeda(p, ctx.av); }
function foRiskRensa(p, a) {
    const ut = {};
    if (a.text !== undefined) ut.text = String(a.text || "").trim().slice(0, 2000);
    if (a.losning !== undefined) ut.losning = String(a.losning || "").trim().slice(0, 4000);
    if (a.plats !== undefined) ut.plats = String(a.plats || "").trim().slice(0, 200);
    if (a.disc !== undefined) ut.disc = a.disc && foDisc(p, a.disc) ? a.disc : "";
    if (a.disciplinerFler !== undefined) ut.disciplinerFler = (Array.isArray(a.disciplinerFler) ? a.disciplinerFler : []).filter(d => foDisc(p, d));
    if (a.omrade !== undefined) ut.omrade = FO_RISK_OMRADE[a.omrade] ? a.omrade : "";
    if (a.slag !== undefined) ut.slag = FO_RISK_SLAG[a.slag] ? a.slag : "";
    if (a.s !== undefined) ut.s = +a.s >= 1 && +a.s <= 5 ? +a.s : null;
    if (a.k !== undefined) ut.k = +a.k >= 1 && +a.k <= 5 ? +a.k : null;
    if (a.status !== undefined && FO_RISK_STATUS[a.status]) ut.status = a.status;
    if (a.ansvarig !== undefined) ut.ansvarig = a.ansvarig && (a.ansvarig.person || a.ansvarig.disc) ? a.ansvarig : null;
    return ut;
}
Object.assign(FO_OPS, {
    nyRisk(p, a, ctx) {
        const v = foRiskRensa(p, a);
        foKrav(v.text, "Beskriv risken.");
        const l = foRisker(p);
        p.seq.risk = Math.max(p.seq.risk || 0, l.reduce((m, x) => Math.max(m, x.nr), 0)) + 1;
        const x = Object.assign({ id: a.id || foId(), nr: p.seq.risk, text: "", disc: "", disciplinerFler: [], omrade: "", slag: "", losning: "", s: null, k: null, status: "identifierad",
            ansvarig: null, plats: "", bank: typeof a.bank === "string" ? a.bank.slice(0, 40) : "", bilagor: [], kopplingar: [], hist: [], makulerad: null,
            skapad: ctx.tid, andrad: ctx.tid, av: ctx.av }, v);
        x.bilagor = Array.isArray(a.bilagor) ? a.bilagor.slice(0, 20) : [];
        x.kopplingar = (Array.isArray(a.kopplingar) ? a.kopplingar : []).filter(k => k && ["fraga", "atgard", "beslut", "protokoll"].includes(k.typ) && foObj(p, k)).slice(0, 30);
        foHist(x, ctx, "Risken registrerades" + (x.bank ? " från riskbanken" : ""));
        l.push(x);
        foLogg(p, ctx, x.id, "Risk " + foRiskNr(x) + " registrerades");
        return x;
    },
    riskFalt(p, a, ctx) {
        const r = foRisk(p, a.id); foKrav(r, "Risken finns inte.");
        foKrav(!r.makulerad, "Risken är borttagen. Återställ den först.");
        const v = foRiskRensa(p, a), andr = [];
        if (v.text === "") throw new Error("Beskriv risken.");
        const namn = { text: "Beskrivningen", losning: "Lösningen", plats: "Plats", omrade: "Riskområde", slag: "Risktyp", disc: "Berörd disciplin", disciplinerFler: "Fler discipliner", ansvarig: "Ansvarig" };
        Object.keys(v).forEach(k => {
            if (JSON.stringify(v[k]) === JSON.stringify(r[k] === undefined ? null : r[k])) return;
            if (k === "status") andr.push("Status: " + FO_RISK_STATUS[v.status].namn);
            else if (k === "s" || k === "k") { if (!andr.some(t => t.startsWith("Riskbedömning"))) andr.push("Riskbedömning"); }
            else if (k === "disc") andr.push("Berörd disciplin: " + (foDiscText(p, v.disc) || "–"));
            else if (k === "omrade") andr.push("Riskområde: " + (FO_RISK_OMRADE[v.omrade] || "–"));
            else if (k === "slag") andr.push("Risktyp: " + (FO_RISK_SLAG[v.slag] || "ej bedömd"));
            else if (k === "ansvarig") andr.push("Ansvarig: " + (foPartText(p, v.ansvarig) || "–"));
            else andr.push(namn[k] + " ändrades");
            r[k] = v[k];
        });
        const ri = andr.findIndex(t => t === "Riskbedömning");
        if (ri >= 0) { const val = foRiskVarde(r); andr[ri] = "Riskbedömning: " + (val ? r.s + " × " + r.k + " = " + val + " (" + foRiskNiva(val).namn.toLowerCase() + ")" : "ingen"); }
        if (Array.isArray(a.bilagor) && a.bilagor.length) { r.bilagor = (r.bilagor || []).concat(a.bilagor).slice(0, 30); andr.push(a.bilagor.length === 1 ? "Bilaga lades till" : a.bilagor.length + " bilagor lades till"); }
        (Array.isArray(a.koppla) ? a.koppla : a.koppla ? [a.koppla] : []).forEach(kp => {
            if (!kp || !["fraga", "atgard", "beslut", "protokoll"].includes(kp.typ) || !foObj(p, kp) || (r.kopplingar || []).some(k => k.typ === kp.typ && k.id === kp.id)) return;
            r.kopplingar = (r.kopplingar || []).concat({ typ: kp.typ, id: kp.id }); andr.push("Kopplad till " + foObjNamn(p, kp));
        });
        if (a.koppling_bort) { const fore = (r.kopplingar || []).length; r.kopplingar = (r.kopplingar || []).filter(k => !(k.typ === a.koppling_bort.typ && k.id === a.koppling_bort.id)); if (r.kopplingar.length < fore) andr.push("Koppling borttagen"); }
        if (!andr.length) return null;
        r.andrad = ctx.tid;
        andr.forEach(t => foHist(r, ctx, t));
        foLogg(p, ctx, r.id, "Risk " + foRiskNr(r) + ": " + andr.join(", "));
        return true;
    },
    // ta bort (makulera) eller återställa – risken finns alltid kvar med historik
    riskTaBort(p, a, ctx) {
        const r = foRisk(p, a.id); foKrav(r, "Risken finns inte.");
        foKrav(foRiskKanTa(p, ctx, r), "Bara den som registrerade risken och projekteringsledaren kan ta bort den.");
        if (a.aterstall) {
            if (!r.makulerad) return null;
            r.makulerad = null; foHist(r, ctx, "Risken återställdes");
        } else {
            foKrav(String(a.orsak || "").trim(), "Ange varför risken tas bort.");
            if (r.makulerad) return null;
            r.makulerad = { orsak: String(a.orsak).trim().slice(0, 500), tid: ctx.tid, av: ctx.av }; foHist(r, ctx, "Borttagen: " + r.makulerad.orsak);
        }
        r.andrad = ctx.tid;
        foLogg(p, ctx, r.id, "Risk " + foRiskNr(r) + (a.aterstall ? " återställdes" : " togs bort"));
        return true;
    }
});

/* ---------- vyn ---------- */
let foRiskFilter = { q: "", status: "", disc: "", omrade: "", slag: "", niva: "", borttagna: false };
function foVyRisk(yta) {
    const p = foP, jag = foJagId(), kan = foKanSkriva(p, jag), l = foRisker(p), f = foRiskFilter;
    if (!l.some(r => r.makulerad)) f.borttagna = false;
    const aktiva = l.filter(r => !r.makulerad);
    const antal = k => aktiva.filter(r => r.status === k).length;
    const sok = foNormal(f.q || "");
    const lista = l.filter(r => (f.borttagna ? !!r.makulerad : !r.makulerad) && (!f.status || r.status === f.status) && (!f.disc || foRiskDiscer(r).includes(f.disc)) &&
        (!f.omrade || r.omrade === f.omrade || (f.omrade !== "bada" && r.omrade === "bada")) &&
        (!f.slag || (f.slag === "am" ? foRiskArAm(r) : f.slag === "bf" ? foRiskArBf(r) : !r.slag)) && (!f.niva || (foRiskNiva(foRiskVarde(r)) || { kl: "ingen" }).kl === f.niva) &&
        (!sok || foNormal([foRiskNr(r), r.text, r.losning, r.plats, foRiskDiscer(r).map(d => foDiscText(p, d)).join(" ")].join(" ")).includes(sok)))
        .sort((a, b) => b.nr - a.nr);
    const kort = (k, n, tal, kl) => '<button type="button" class="fo-riskkort ' + kl + (f.status === k ? " vald" : "") + '" data-riskstat="' + k + '" aria-pressed="' + (f.status === k) + '"><b>' + tal + '</b><span>' + n + '</span></button>';
    const disc = p.discipliner.filter(d => d.aktiv).sort((a, b) => a.ordning - b.ordning);
    const filtrerat = f.status || f.disc || f.omrade || f.slag || f.niva || f.q || f.borttagna;
    let html = foTopp("Arbetsmiljö & kvalitet", '<button class="navknapp" type="button" id="foRiskBankKnapp">Riskbank</button><button class="navknapp" type="button" id="foRiskExport">Exportera</button>' +
        (kan ? '<button class="p4-btn p4-btn-primar" type="button" id="foRiskNy">+ Ny risk</button>' : ""));
    html += '<section class="fo-risk"><div class="fo-riskrub"><h2>Riskregister</h2><p class="hjalp">Projektets gemensamma register över arbetsmiljö- och byggfelsrisker i bygg- och bruksskedet. Alla i projektgruppen kan registrera och följa upp risker.</p></div>' +
        '<div class="fo-riskkorten">' + kort("", "Identifierade risker", aktiva.length, "alla") + kort("bort", "Projekterade bort", antal("bort"), "bort") + kort("utredning", "Under utredning", antal("utredning"), "utred") + kort("kvar", "Kvarstående risker", antal("kvar"), "kvar") + '</div>' +
        '<div class="fo-riskfilter"><label class="fo-risksok"><span class="sr">Sök risk</span><input class="f" id="foRiskSok" type="search" placeholder="Sök risk …" value="' + esc(f.q || "") + '" data-behall></label>' +
        '<select class="f" id="foRiskDisc" aria-label="Disciplin"><option value="">Alla discipliner</option>' + disc.map(d => '<option value="' + d.id + '"' + (f.disc === d.id ? " selected" : "") + '>' + esc(d.kod + " " + d.namn) + '</option>').join("") + '</select>' +
        '<select class="f" id="foRiskOmr" aria-label="Riskområde"><option value="">Bygg- och bruksskede</option>' + Object.keys(FO_RISK_OMRADE).map(k => '<option value="' + k + '"' + (f.omrade === k ? " selected" : "") + '>' + FO_RISK_OMRADE[k] + '</option>').join("") + '</select>' +
        '<select class="f" id="foRiskSlag" aria-label="Risktyp"><option value="">Alla risktyper</option><option value="am"' + (f.slag === "am" ? " selected" : "") + '>Arbetsmiljörisker</option><option value="bf"' + (f.slag === "bf" ? " selected" : "") + '>Byggfelsrisker</option><option value="ej"' + (f.slag === "ej" ? " selected" : "") + '>Ej bedömd typ</option></select>' +
        '<select class="f" id="foRiskNiva" aria-label="Risknivå"><option value="">Alla risknivåer</option><option value="hog"' + (f.niva === "hog" ? " selected" : "") + '>Hög</option><option value="medel"' + (f.niva === "medel" ? " selected" : "") + '>Medel</option><option value="lag"' + (f.niva === "lag" ? " selected" : "") + '>Låg</option><option value="ingen"' + (f.niva === "ingen" ? " selected" : "") + '>Ej bedömd</option></select>' +
        (filtrerat ? '<button type="button" class="p4d-lank" id="foRiskRensa">Rensa filter</button>' : "") + '</div>';
    html += lista.length ? '<div class="fo-tabellram"><table class="lista fo-tabell fo-risktabell"><thead><tr><th class="fo-nrkol">Nr</th><th>Risk</th><th>Nivå</th><th>Ansvar</th><th>Status</th><th class="fo-snabbkol"><span class="sr">Ändra</span></th></tr></thead><tbody>' +
        lista.map(r => {
            const v = foRiskVarde(r), n = foRiskNiva(v), st = FO_RISK_STATUS[r.status] || FO_RISK_STATUS.identifierad;
            const ansv = foRiskDiscer(r).map(d => foDiscChip(p, d)).join(" ");
            return '<tr data-rad="' + r.id + '" class="fo-riskrad' + (r.makulerad ? " utford" : "") + '" tabindex="0"><td class="fo-nrkol">' + foRiskNr(r) + '</td>' +
                '<td><span class="fo-fragetext">' + esc(r.text) + '</span>' + (r.slag ? '<span class="fo-riskslagrad">' + foRiskSlagChips(r) + '</span>' : "") + '<small>' + [FO_RISK_OMRADE[r.omrade], r.plats].filter(Boolean).map(esc).join(" · ") +
                (r.losning ? (r.omrade || r.plats ? " · " : "") + "Lösning: " + esc(r.losning.slice(0, 120)) + (r.losning.length > 120 ? " …" : "") : "") +
                ((r.bilagor || []).length ? ' · <span class="fo-gemtal"><i class="fo-gem" aria-hidden="true"></i>' + r.bilagor.length + '</span>' : "") + '</small>' +
                (r.makulerad ? '<small>Borttagen: ' + esc(r.makulerad.orsak) + '</small>' : "") + '</td>' +
                '<td>' + (n ? '<span class="fo-riskniva ' + n.kl + '" title="Sannolikhet ' + r.s + ' × konsekvens ' + r.k + '">' + v + ' ' + n.namn + '</span>' : '<span class="fo-dampad">Ej bedömd</span>') + '</td>' +
                '<td>' + (ansv || '<span class="fo-dampad">–</span>') + '</td>' +
                '<td><span class="fo-riskstatus ' + st.kl + '">' + st.namn + '</span></td>' +
                '<td class="fo-snabbkol"><button type="button" class="fo-minknapp" data-riskandra="' + r.id + '">' + (kan && !r.makulerad ? "Ändra" : "Visa") + '</button></td></tr>';
        }).join("") + '</tbody></table></div>'
        : foTomt(l.length ? "Inga risker här" : "Inga risker ännu", l.length ? "Ändra sökningen eller filtret." : "Registrera projektets första risk, eller hämta inspiration från riskbanken.");
    html += '<button type="button" class="fo-riskbankrad" id="foRiskBankRad">Hämta inspiration från riskbanken<span aria-hidden="true">›</span></button>' +
        (l.some(r => r.makulerad) ? '<label class="fo-kryss fo-riskborttagna"><input type="checkbox" id="foRiskBorttagna"' + (f.borttagna ? " checked" : "") + '> Visa borttagna risker (' + l.filter(r => r.makulerad).length + ')</label>' : "") + '</section>';
    yta.innerHTML = html;
    const g = (id, fn, ev) => { const el = document.getElementById(id); if (el) el.addEventListener(ev || "click", () => fn(el)); };
    yta.querySelectorAll("[data-riskstat]").forEach(b => b.addEventListener("click", () => { f.status = f.status === b.dataset.riskstat ? "" : b.dataset.riskstat; foRita(); }));
    g("foRiskDisc", el => { f.disc = el.value; foRita(); }, "change");
    g("foRiskOmr", el => { f.omrade = el.value; foRita(); }, "change");
    g("foRiskSlag", el => { f.slag = el.value; foRita(); }, "change");
    g("foRiskNiva", el => { f.niva = el.value; foRita(); }, "change");
    g("foRiskBorttagna", el => { f.borttagna = el.checked; foRita(); }, "change");
    g("foRiskRensa", () => { foRiskFilter = { q: "", status: "", disc: "", omrade: "", slag: "", niva: "", borttagna: false }; foRita(); });
    const s = document.getElementById("foRiskSok");
    if (s) { let t = 0; s.addEventListener("input", () => { clearTimeout(t); t = setTimeout(() => { f.q = s.value; const pos = s.selectionStart; foRita(); const n = document.getElementById("foRiskSok"); if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch (e) { } } }, 180); }); }
    g("foRiskNy", () => foRiskDialog(null));
    g("foRiskBankKnapp", () => foRiskBankDialog());
    g("foRiskBankRad", () => foRiskBankDialog());
    yta.querySelectorAll("[data-riskandra]").forEach(b => b.addEventListener("click", (e) => { e.stopPropagation(); foRiskDialog(foRisk(p, b.dataset.riskandra)); }));
    yta.querySelectorAll(".fo-riskrad").forEach(tr => {
        tr.addEventListener("click", (e) => { if (e.target.closest("button, a")) return; foRiskDialog(foRisk(p, tr.dataset.rad)); });
        tr.addEventListener("keydown", (e) => { if (e.key === "Enter") foRiskDialog(foRisk(p, tr.dataset.rad)); });
    });
    g("foRiskExport", () => {
        const rad = v => '"' + String(v == null ? "" : v).replace(/"/g, '""') + '"';
        const csv = "﻿" + ["Nr", "Risk", "Risktyp", "Riskområde", "Berörd disciplin", "Fler discipliner", "Plats", "Sannolikhet", "Konsekvens", "Riskvärde", "Nivå", "Föreslagen lösning", "Ansvarig", "Status", "Registrerad", "Av"].map(rad).join(";") + "\r\n" +
            lista.map(r => { const v = foRiskVarde(r); return [foRiskNr(r), r.text, FO_RISK_SLAG[r.slag] || "", FO_RISK_OMRADE[r.omrade] || "", foDiscText(p, r.disc), (r.disciplinerFler || []).map(d => foDiscText(p, d)).join(", "), r.plats, r.s || "", r.k || "", v || "",
                v ? foRiskNiva(v).namn : "", r.losning, foPartText(p, r.ansvarig), r.makulerad ? "Borttagen" : (FO_RISK_STATUS[r.status] || {}).namn, foDag(r.skapad), foPersonNamn(p, r.av)].map(rad).join(";"); }).join("\r\n");
        foLaddaNer(foFilnamn(p.namn) + "-riskregister-" + foIdag() + ".csv", csv, "text/csv;charset=utf-8");
    });
}

/* ---------- riskmatris ---------- */
function foRiskMatrisHtml(s, k, las) {
    let h = '<div class="fo-riskmatris' + (las ? " las" : "") + '" role="grid" aria-label="Riskmatris: sannolikhet gånger konsekvens"><span class="fo-rmk">Konsekvens</span><span class="fo-rms">Sannolikhet</span><div class="fo-rmrut">';
    h += '<span></span>' + [1, 2, 3, 4, 5].map(x => '<span class="fo-rmhuv">' + x + '</span>').join("");
    for (let si = 5; si >= 1; si--) {
        h += '<span class="fo-rmhuv">' + si + '</span>';
        for (let ki = 1; ki <= 5; ki++) {
            const v = si * ki, n = foRiskNiva(v), vald = si === s && ki === k;
            h += '<button type="button" class="fo-rmcell ' + n.kl + (vald ? " vald" : "") + '" data-rm="' + si + ':' + ki + '" aria-pressed="' + vald + '"' + (las ? " disabled" : "") +
                ' title="Sannolikhet ' + si + ', konsekvens ' + ki + ' = ' + v + ' (' + n.namn.toLowerCase() + ')">' + v + '</button>';
        }
    }
    return h + '</div></div>';
}

/* ---------- ny risk / visa och ändra ---------- */
function foRiskDialog(r, mall) {
    const p = foP, jag = foJagId(), ny = !r, kan = foKanSkriva(p, jag) && !(r && r.makulerad);
    const v = r ? JSON.parse(JSON.stringify(r)) : Object.assign({ text: "", disc: "", disciplinerFler: [], omrade: "", slag: "", losning: "", s: null, k: null, status: "identifierad", ansvarig: null, plats: "", bilagor: [], kopplingar: [], bank: "" }, mall || {});
    let nyaBilagor = [], nyaKopplingar = [];
    const disc = p.discipliner.filter(d => d.aktiv || d.id === v.disc).sort((a, b) => a.ordning - b.ordning);
    const dis = kan ? "" : " disabled";
    const kopplingsVal = () => '<select class="f" id="foRdKoppla" aria-label="Koppla information"' + dis + '><option value="">Koppla till fråga, åtgärd eller beslut …</option>' +
        '<optgroup label="Frågor">' + p.fragor.filter(f => !f.makulerad).sort((a, b) => b.nr - a.nr).slice(0, 200).map(f => '<option value="fraga:' + f.id + '">Fråga ' + f.nr + ' – ' + esc(f.text.slice(0, 70)) + '</option>').join("") + '</optgroup>' +
        '<optgroup label="Åtgärder">' + p.atgarder.filter(a => a.status !== "makulerad").sort((a, b) => b.nr - a.nr).slice(0, 200).map(a => '<option value="atgard:' + a.id + '">Å-' + a.nr + ' – ' + esc(a.text.slice(0, 70)) + '</option>').join("") + '</optgroup>' +
        '<optgroup label="Beslut">' + p.beslut.slice(0, 200).map(b => '<option value="beslut:' + b.id + '">Beslut ' + esc(b.nr) + ' – ' + esc(String(b.text || "").slice(0, 70)) + '</option>').join("") + '</optgroup></select>';
    const kopplingarHtml = () => (v.kopplingar || []).concat(nyaKopplingar).map(k => '<span class="fo-riskkopp"><button type="button" class="p4d-lank" data-rdgatill="' + k.typ + ':' + k.id + '">' + esc(foObjNamn(p, k)) + '</button>' +
        (kan ? '<button type="button" class="fo-riskkopp-bort" data-rdkoppbort="' + k.typ + ':' + k.id + '" aria-label="Ta bort kopplingen">×</button>' : "") + '</span>').join("");
    const varde = () => { const val = foRiskVarde(v), n = foRiskNiva(val); return '<span>Beräknat riskvärde</span><b>' + (val || "–") + '</b>' + (n ? '<em class="fo-riskniva ' + n.kl + '">' + n.namn + '</em>' : '<em class="fo-dampad">Ej bedömd</em>'); };
    const sel15 = (id, val, namn) => '<select class="f" id="' + id + '"' + dis + '><option value="">–</option>' + [1, 2, 3, 4, 5].map(x => '<option value="' + x + '"' + (val === x ? " selected" : "") + '>' + x + '</option>').join("") + '</select>';
    const oppenFler = !ny || v.s || v.k || (v.disciplinerFler || []).length || v.plats || v.ansvarig;
    const kropp = (v.bank ? '<p class="hjalp" style="margin-top:0">Från riskbanken. Anpassa texten efter projektet.</p>' : "") +
        (r && r.makulerad ? '<div class="notis">Risken är borttagen: ' + esc(r.makulerad.orsak) + ' (' + esc(foPersonNamn(p, r.makulerad.av)) + ' ' + foNarText(r.makulerad.tid) + ')</div>' : "") +
        '<div class="falt"><label for="foRdText">Beskriv risken</label><textarea class="f" id="foRdText" rows="2" placeholder="Till exempel: Otillräckligt serviceutrymme framför ventilationsaggregat."' + dis + '>' + esc(v.text) + '</textarea></div>' +
        '<div class="falt"><label for="foRdDisc">Berörd disciplin</label><select class="f" id="foRdDisc"' + dis + '><option value="">Välj disciplin …</option>' + disc.map(d => '<option value="' + d.id + '"' + (v.disc === d.id ? " selected" : "") + '>' + esc(d.kod + " – " + d.namn) + '</option>').join("") + '</select></div>' +
        '<div class="falt"><label>Bedömning</label><div class="fo-riskomr" aria-label="Risktyp">' +
            '<label class="fo-kryss"><input type="checkbox" id="foRdAm"' + (foRiskArAm(v) ? " checked" : "") + dis + '> Arbetsmiljörisk</label>' +
            '<label class="fo-kryss"><input type="checkbox" id="foRdBf"' + (foRiskArBf(v) ? " checked" : "") + dis + '> Byggfelsrisk</label></div>' +
            '<p class="hjalp" style="margin:2px 0 0">Kryssa i båda om risken är både en arbetsmiljörisk och en byggfelsrisk.</p></div>' +
        '<div class="falt"><label>Riskområde</label><div class="fo-riskomr" role="radiogroup" aria-label="Riskområde">' + Object.keys(FO_RISK_OMRADE).map(k => '<label class="fo-kryss"><input type="radio" name="foRdOmr" value="' + k + '"' + (v.omrade === k ? " checked" : "") + dis + '> ' + FO_RISK_OMRADE[k] + '</label>').join("") + '</div></div>' +
        '<div class="falt"><label for="foRdLosning">Föreslagen lösning eller åtgärd</label><textarea class="f" id="foRdLosning" rows="2" placeholder="Kan kompletteras senare …"' + dis + '>' + esc(v.losning) + '</textarea></div>' +
        (!ny ? '<div class="falt"><label for="foRdStatus">Status</label><select class="f" id="foRdStatus"' + dis + '>' + Object.keys(FO_RISK_STATUS).map(k => '<option value="' + k + '"' + (v.status === k ? " selected" : "") + '>' + FO_RISK_STATUS[k].namn + '</option>').join("") + '</select></div>' : "") +
        '<div id="foRdBilagor">' + foBilagorHtml(v.bilagor || []) + '</div><div id="foRdNyaBil"></div>' +
        '<div class="fo-riskkopplingar" id="foRdKopp">' + kopplingarHtml() + '</div>' +
        (kan ? '<div class="fo-riskverktyg">' + foFilZon("foRdFil", "Bifoga underlag") + '<div class="fo-riskkoppla">' + kopplingsVal() + '</div></div>' : "") +
        '<details class="fo-histdet fo-riskfler"' + (oppenFler ? " open" : "") + '><summary>Fler uppgifter</summary>' +
            '<div class="fo-riskbed"><div>' + foRiskMatrisHtml(v.s, v.k, !kan) + '</div><div class="fo-riskbedval">' +
            '<div class="tva"><div class="falt"><label for="foRdS">Sannolikhet</label>' + sel15("foRdS", v.s) + '</div><div class="falt"><label for="foRdK">Konsekvens</label>' + sel15("foRdK", v.k) + '</div></div>' +
            '<div class="fo-riskvarde" id="foRdVarde">' + varde() + '</div>' +
            '<p class="hjalp">1 = mycket liten, 5 = mycket stor. Riskvärdet är sannolikhet × konsekvens: 1–5 låg, 6–12 medel, 15–25 hög.</p></div></div>' +
            '<div class="falt"><label>Fler berörda discipliner</label>' + foValChips("rdfler", disc.filter(d => d.id !== v.disc).map(d => ({ id: d.id, namn: d.kod })), v.disciplinerFler || []) + '</div>' +
            '<div class="tva"><div class="falt"><label for="foRdAnsv">Ansvarig för uppföljning</label>' + foPartSelect("foRdAnsv", v.ansvarig, "Ingen vald", dis) + '</div>' +
            '<div class="falt"><label for="foRdPlats">Plats eller del</label><input class="f" id="foRdPlats" value="' + esc(v.plats || "") + '" placeholder="Till exempel Fläktrum plan 5"' + dis + '></div></div></details>' +
        (r && r.hist.length ? '<details class="fo-histdet"><summary>Historik (' + r.hist.length + ')</summary><ul class="fo-hist">' + r.hist.slice().reverse().map(h =>
            '<li><span>' + foNarText(h.tid) + '</span>' + esc(h.text) + ' <small>' + esc(foPersonNamn(p, h.av)) + '</small></li>').join("") + '</ul></details>' : "");
    const knappar = [];
    if (r && !r.makulerad && foRiskKanTa(p, { av: jag }, r) && kan) knappar.push({ txt: "Ta bort", vanster: true, fara: true, fn: () => { stangModal(); foFragaOrsak("Ta bort risk " + foRiskNr(r), "Risken döljs i registret men finns kvar med historik och kan återställas.", "Ta bort risken", o => { if (foGor("riskTaBort", { id: r.id, orsak: o })) status("Risk " + foRiskNr(r) + " är borttagen."); }); } });
    if (r && r.makulerad && foRiskKanTa(p, { av: jag }, r) && foKanSkriva(p, jag)) knappar.push({ txt: "Återställ", vanster: true, fn: () => { stangModal(); if (foGor("riskTaBort", { id: r.id, aterstall: true })) status("Risk " + foRiskNr(r) + " är återställd."); } });
    if (r && kan) knappar.push({ txt: "Skapa åtgärd", fn: () => { stangModal(); foAtgardDialog(null, { typ: "risk", id: r.id, forslag: r.losning || r.text, ansvarig: r.ansvarig || (r.disc ? { disc: r.disc } : null) }); } });
    knappar.push({ txt: kan ? "Avbryt" : "Stäng", fn: stangModal });
    if (kan) knappar.push({ txt: ny ? "Lägg till risk" : "Spara", primar: true, fn: () => {
        const $ = id => document.getElementById(id);
        const data = { text: $("foRdText").value, disc: $("foRdDisc").value, omrade: (document.querySelector('input[name="foRdOmr"]:checked') || {}).value || "", losning: $("foRdLosning").value,
            slag: $("foRdAm").checked && $("foRdBf").checked ? "bada" : $("foRdAm").checked ? "am" : $("foRdBf").checked ? "bf" : "",
            s: $("foRdS").value ? +$("foRdS").value : null, k: $("foRdK").value ? +$("foRdK").value : null, ansvarig: foPartFran($("foRdAnsv").value), plats: $("foRdPlats").value,
            disciplinerFler: [...document.querySelectorAll('.fo-valchips[data-val="rdfler"] .fo-valchip.pa')].map(b => b.dataset.id).filter(d => d !== $("foRdDisc").value) };
        if ($("foRdStatus")) data.status = $("foRdStatus").value;
        if (!String(data.text).trim()) { status("Beskriv risken.", true); return $("foRdText").focus(); }
        if (ny) {
            const ok = foGor("nyRisk", Object.assign({ id: foId(), bank: v.bank || "", bilagor: nyaBilagor, kopplingar: nyaKopplingar }, data));
            if (ok) { stangModal(); status("Risk " + foRiskNr(ok) + " är registrerad."); setTimeout(() => foMarkeraRad(ok.id), 40); }
            return;
        }
        // texten är kontrollerad ovan, så null betyder att inget ändrades
        const x = foGor("riskFalt", Object.assign({ id: r.id, bilagor: nyaBilagor, koppla: nyaKopplingar }, data));
        stangModal(); status(x ? "Risk " + foRiskNr(r) + " sparades." : "Inget ändrades.");
    } });
    modal(ny ? "Ny arbetsmiljörisk" : "Risk " + foRiskNr(r), r ? (r.makulerad ? "Borttagen" : (FO_RISK_STATUS[r.status] || {}).namn) + " · registrerad " + foDatumKort(r.skapad) + " av " + foPersonNamn(p, r.av) : "Registreras i projektets riskregister", kropp, knappar);
    const m = document.querySelector("#overlay .modal"); if (m) m.classList.add("fo-riskmodal");
    const $ = id => document.getElementById(id);
    // matrisen och listorna följer varandra
    const synka = () => {
        document.querySelectorAll(".fo-rmcell").forEach(c => { const [si, ki] = c.dataset.rm.split(":").map(Number), val = si === v.s && ki === v.k; c.classList.toggle("vald", val); c.setAttribute("aria-pressed", val); });
        $("foRdVarde").innerHTML = varde();
    };
    document.querySelectorAll(".fo-rmcell").forEach(c => c.addEventListener("click", () => { const [si, ki] = c.dataset.rm.split(":").map(Number); v.s = si; v.k = ki; $("foRdS").value = si; $("foRdK").value = ki; synka(); }));
    ["foRdS", "foRdK"].forEach(id => { const el = $(id); if (el) el.addEventListener("change", () => { v.s = $("foRdS").value ? +$("foRdS").value : null; v.k = $("foRdK").value ? +$("foRdK").value : null; synka(); }); });
    document.querySelectorAll('.fo-valchips[data-val="rdfler"] .fo-valchip').forEach(b => b.addEventListener("click", () => { if (!kan) return; const pa = !b.classList.contains("pa"); b.classList.toggle("pa", pa); b.setAttribute("aria-pressed", pa); }));
    foKopplaBilagor(document.getElementById("foRdBilagor"), v.bilagor || []);
    const ritaNya = () => { $("foRdNyaBil").innerHTML = nyaBilagor.length ? foBilagorHtml(nyaBilagor) + '<p class="hjalp">Sparas när du trycker ' + (ny ? "Lägg till risk" : "Spara") + '.</p>' : ""; foKopplaBilagor($("foRdNyaBil"), nyaBilagor); };
    const zon = $("foRdFil"); if (zon) foFilMottagare(zon, $("foRdText"), meta => { nyaBilagor = nyaBilagor.concat(meta); ritaNya(); });
    const kopplaRita = () => {
        $("foRdKopp").innerHTML = kopplingarHtml();
        $("foRdKopp").querySelectorAll("[data-rdkoppbort]").forEach(b => b.addEventListener("click", () => {
            const [typ, id] = b.dataset.rdkoppbort.split(":");
            if (nyaKopplingar.some(k => k.typ === typ && k.id === id)) nyaKopplingar = nyaKopplingar.filter(k => !(k.typ === typ && k.id === id));
            else if (r && foGor("riskFalt", { id: r.id, koppling_bort: { typ, id } }, true)) v.kopplingar = v.kopplingar.filter(k => !(k.typ === typ && k.id === id));
            kopplaRita();
        }));
        $("foRdKopp").querySelectorAll("[data-rdgatill]").forEach(b => b.addEventListener("click", () => {
            const [typ, id] = b.dataset.rdgatill.split(":"); stangModal();
            if (typ === "fraga") { const f = foFraga(p, id); if (f) foGaTill(f.lage === "klar" ? "klara" : "aktiva", id); }
            else if (typ === "atgard") { foGaTill("atgarder"); setTimeout(() => foMarkeraRad(id), 40); }
            else if (typ === "beslut") { foGaTill("beslut"); setTimeout(() => foMarkeraRad(id), 40); }
        }));
    };
    kopplaRita();
    const ks = $("foRdKoppla");
    if (ks) ks.addEventListener("change", () => {
        if (!ks.value) return;
        const [typ, id] = ks.value.split(":");
        if (!(v.kopplingar || []).concat(nyaKopplingar).some(k => k.typ === typ && k.id === id)) nyaKopplingar.push({ typ, id });
        ks.value = ""; kopplaRita();
    });
    setTimeout(() => { const t = $("foRdText"); if (t && kan && ny) t.focus(); }, 30);
}

/* ---------- riskbanken ---------- */
function foRiskBankDialog() {
    const p = foP, kan = foKanSkriva(p, foJagId());
    let oppen = "", q = "";
    modal("Riskbank – Projektering", "Exempel på vanliga arbetsmiljörisker att utgå från. Välj en risk så fylls den i som en ny risk som du kan anpassa.",
        '<label class="fo-risksok fo-bankssok"><span class="sr">Sök i riskbanken</span><input class="f" id="foRbSok" type="search" placeholder="Sök exempelvis tak, montage, service …"></label><div id="foRbLista" class="fo-rblista"></div>',
        [{ txt: "Stäng", fn: stangModal }]);
    const m = document.querySelector("#overlay .modal"); if (m) m.classList.add("fo-riskmodal");
    const rad = (kat, x, i) => {
        const finns = foRisker(p).some(r => !r.makulerad && r.bank === kat.id + ":" + i);
        return '<li><div><b>' + esc(x[0]) + '</b><small>' + esc([x[1], FO_RISK_OMRADE[x[2]]].join(" · ")) + ' — ' + esc(x[3]) + '</small></div>' +
            (kan ? '<button type="button" class="fo-minknapp" data-rbval="' + kat.id + ':' + i + '">' + (finns ? "Finns · lägg till igen" : "Använd") + '</button>' : "") + '</li>';
    };
    const rita = () => {
        const n = foNormal(q.trim());
        const el = document.getElementById("foRbLista"); if (!el) return;
        el.innerHTML = n ? (() => {
            const t = []; FO_RISKBANK.forEach(k => k.risker.forEach((x, i) => { if (foNormal(x.join(" ") + " " + k.namn).includes(n)) t.push(rad(k, x, i)); }));
            return t.length ? '<ul class="fo-rbrisker">' + t.join("") + '</ul>' : '<p class="hjalp">Inget i riskbanken matchar. Du kan registrera en egen risk i registret.</p>';
        })() : FO_RISKBANK.map(k => '<div class="fo-rbkat' + (oppen === k.id ? " oppen" : "") + '"><button type="button" class="fo-rbkatknapp" data-rbkat="' + k.id + '" aria-expanded="' + (oppen === k.id) + '"><span>' + esc(k.namn) + '</span><small>' + k.risker.length + '</small><span class="fo-rbpil" aria-hidden="true">›</span></button>' +
            (oppen === k.id ? '<ul class="fo-rbrisker">' + k.risker.map((x, i) => rad(k, x, i)).join("") + '</ul>' : "") + '</div>').join("");
        el.querySelectorAll("[data-rbkat]").forEach(b => b.addEventListener("click", () => { oppen = oppen === b.dataset.rbkat ? "" : b.dataset.rbkat; rita(); }));
        el.querySelectorAll("[data-rbval]").forEach(b => b.addEventListener("click", () => {
            const [kid, i] = b.dataset.rbval.split(":"), k = FO_RISKBANK.find(y => y.id === kid), x = k.risker[+i];
            stangModal();
            foRiskDialog(null, { text: x[0], disc: foRiskBankDisc(p, x[1]), omrade: x[2], losning: x[3], bank: kid + ":" + i });
        }));
    };
    const s = document.getElementById("foRbSok");
    s.addEventListener("input", () => { q = s.value; rita(); });
    rita();
    setTimeout(() => s.focus(), 30);
}
