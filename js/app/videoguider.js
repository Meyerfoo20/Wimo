/* ======================================================================
   Wimo · Videoguider
   Korta filmer som visar hur Wimo Plan fungerar. Alla finns under Hjälp,
   och varje film finns också där den hör hemma (Tavlan, Anteckningar …).
   En knapp med data-videoguide="id" öppnar filmen i en spelare ovanpå sidan.
   Filmerna ligger i mappen video/. Plan och Forma har var sin serie (fältet modul).
   ====================================================================== */

const VIDEOGUIDER = [
    { id: "tavlan", nr: 1, titel: "Tavlan", langd: "0:55",
      text: "Bläddra i veckorna, lägg till en post, markera klart, dra till en annan dag, filtrera och skriv upp hinder." },
    { id: "anteckningar", nr: 2, titel: "Anteckningar", langd: "0:41",
      text: "Skriv anteckningar på en post, hitta dem under Anteckningar, sök, filtrera och maila vidare." },
    { id: "anvandare", nr: 3, titel: "Nya användare", langd: "0:37",
      text: "Som projektadmin: dela projektkoden, godkänn ansökningar, välj roll och ändra behörigheter under Medlemmar…" },
    { id: "visning", nr: 4, titel: "Visningsläge", langd: "0:36",
      text: "Visa tavlan stort på tv:n i boden, välj 1, 2 eller 4 veckor och skapa en länk till en skärm utan inloggning." },
    { id: "planera", nr: 5, titel: "Planera moment", langd: "1:56",
      text: "Femstegsguiden från vad och när till material, ledtider och förutsättningar – och vad du ska tänka på i varje steg." },
    // Wimo Forma
    { id: "forma-fragor", modul: "forma", nr: 1, titel: "Frågor & svar", langd: "1:29",
      text: "Ställ en fråga, välj vem som ska svara, registrera ett muntligt besked och klarmarkera – och vad du ska tänka på." },
    { id: "forma-moten", modul: "forma", nr: 2, titel: "Möten & protokoll", langd: "1:21",
      text: "Tekniska frågor per mötesforum, mötesvyn under mötet, låst sammanställning och registrering av protokoll." },
    { id: "forma-atgarder", modul: "forma", nr: 3, titel: "Åtgärder & beslutslogg", langd: "1:19",
      text: "Skapa åtgärder direkt från frågor, följ upp per disciplin, inkludera i beslutsloggen och fastställ beslut." },
    { id: "forma-tidplaner", modul: "forma", nr: 4, titel: "Tidplaner", langd: "1:15",
      text: "Skapa en tidplan, hämta aktiviteter ur aktivitetsbanken, ange ansvar och beroenden, lägg in milstolpar och fastställ." },
    { id: "forma-org", modul: "forma", nr: 5, titel: "Projektmedlemmar & inställningar", langd: "1:07",
      text: "Lägg till kontakter med kategori, disciplin och behörighet, ställ in svarstid och aviseringar och utse mottagare per disciplin." }
];
// Antal guider per modul i serien (även de som inte är gjorda än)
const VIDEOGUIDE_SERIE = { plan: 5, forma: 5 };
function videoguideModul(g) { return (g && g.modul) || "plan"; }
function videoguiderI(modul) { return VIDEOGUIDER.filter(x => videoguideModul(x) === modul); }

function videoguide(id) { return VIDEOGUIDER.find(g => g.id === id); }
function videoguideFil(g) { return "video/wimo-" + g.id + ".mp4"; }
function videoguideBild(g) { return "video/wimo-" + g.id + ".jpg"; }

// Liten knapp: ▶ Se videoguiden (0:55)
function videoguideKnapp(id, etikett) {
    const g = videoguide(id);
    if (!g) return "";
    return '<button type="button" class="vg-knapp" data-videoguide="' + g.id + '" title="Spela upp videoguiden om ' + g.titel + '">' +
        '<span class="vg-play" aria-hidden="true"></span>' + (etikett || "Se videoguiden") +
        ' <span class="vg-langd">' + g.langd + "</span></button>";
}

// Kort med bild, för Hjälp
function videoguideKort(g) {
    return '<button type="button" class="vg-kort" data-videoguide="' + g.id + '">' +
        '<span class="vg-bild"><img src="' + videoguideBild(g) + '" alt="" loading="lazy">' +
        '<span class="vg-stor-play" aria-hidden="true"></span><span class="vg-tid">' + g.langd + "</span></span>" +
        '<span class="vg-kort-text"><small>Guide ' + g.nr + "</small><b>" + g.titel + "</b><span>" + g.text + "</span></span></button>";
}
function videoguiderHtml(modul) {
    return '<div class="vg-grid">' + videoguiderI(modul || "plan").map(videoguideKort).join("") + "</div>";
}

/* ---------- spelaren ---------- */

let vgForraFokus = null;

function spelaVideoguide(id) {
    const g = videoguide(id);
    if (!g) return;
    stangVideoguide();
    const serie = videoguiderI(videoguideModul(g));
    vgForraFokus = document.activeElement;
    const el = document.createElement("div");
    el.className = "vg-overlay";
    el.id = "vgOverlay";
    el.setAttribute("role", "dialog");
    el.setAttribute("aria-modal", "true");
    el.setAttribute("aria-label", "Videoguide: " + g.titel);
    el.innerHTML =
        '<div class="vg-ruta">' +
        '<div class="vg-topp"><div><small>Videoguide ' + g.nr + " av " + (VIDEOGUIDE_SERIE[videoguideModul(g)] || serie.length) + "</small><b>" + g.titel + "</b></div>" +
        '<button type="button" class="vg-stang" aria-label="Stäng videon">×</button></div>' +
        '<video class="vg-video" src="' + videoguideFil(g) + '" poster="' + videoguideBild(g) + '" controls autoplay playsinline preload="metadata"></video>' +
        (serie.length > 1 ? '<div class="vg-fler">' + serie.filter(x => x.id !== g.id).map(x =>
            '<button type="button" class="vg-lank" data-videoguide="' + x.id + '">Nästa: ' + x.titel + " →</button>").join("") + "</div>" : "") +
        "</div>";
    document.body.appendChild(el);
    el.addEventListener("click", e => { if (e.target === el) stangVideoguide(); });
    el.querySelector(".vg-stang").addEventListener("click", stangVideoguide);
    el.querySelector(".vg-stang").focus();
}

function stangVideoguide() {
    const el = document.getElementById("vgOverlay");
    if (!el) return;
    const v = el.querySelector("video");
    if (v) { try { v.pause(); } catch (e) { } }
    el.remove();
    if (vgForraFokus && vgForraFokus.focus) { try { vgForraFokus.focus(); } catch (e) { } }
    vgForraFokus = null;
}

// Alla knappar med data-videoguide, var de än ritas
document.addEventListener("click", e => {
    const k = e.target.closest("[data-videoguide]");
    if (!k) return;
    e.preventDefault();
    e.stopPropagation();
    spelaVideoguide(k.dataset.videoguide);
}, true);

document.addEventListener("keydown", e => {
    if (e.key === "Escape" && document.getElementById("vgOverlay")) {
        e.stopPropagation();
        stangVideoguide();
    }
}, true);
