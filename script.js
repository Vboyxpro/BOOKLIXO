// IDE MÁSOLD BE A SAJÁT GOOGLE APPS SCRIPT WEBALKALMAZÁS URL-EDET!
const SCRIPT_URL = "https://script.google.com/macros/s/AKfycbzWwJRwwt2X7av1RI8-uZjNi_tFE7OjG2QJCArTFDc7_rx1w3eWk-Ghz2eOM0xPPLvuTA/exec";

let adminSession = JSON.parse(localStorage.getItem("booklixo_admin")) || null;
let sablonData = [];
let foglalasokData = [];
let kivetelekData = [];
let weekOffset = 0;
let activeSlot = null;

const dayNames = ["Hétfő", "Kedd", "Szerda", "Csütörtök", "Péntek", "Szombat", "Vasárnap"];

// DOM elemek
const loginScreen = document.getElementById("login-screen");
const adminScreen = document.getElementById("admin-screen");
const adminLoginForm = document.getElementById("admin-login-form");
const loginBtn = document.getElementById("login-btn");
const loginMsg = document.getElementById("login-msg");
const logoutBtn = document.getElementById("logout-btn");
const adminMsg = document.getElementById("admin-msg");

const admPrevWeek = document.getElementById("adm-prev-week");
const admNextWeek = document.getElementById("adm-next-week");
const admWeekLabel = document.getElementById("adm-week-label");
const admCalendarGrid = document.getElementById("adm-calendar-grid");

const templateEditor = document.getElementById("template-editor");
const saveTemplateBtn = document.getElementById("save-template-btn");
const toggleExcBtn = document.getElementById("toggle-exc-btn");
const exceptionsList = document.getElementById("exceptions-list");
const embedCodeBox = document.getElementById("embed-code-box");
const copyEmbedBtn = document.getElementById("copy-embed-btn");

const admModal = document.getElementById("adm-modal");
const admCloseModal = document.getElementById("adm-close-modal");
const admModalTitle = document.getElementById("adm-modal-title");
const admSlotInfo = document.getElementById("adm-slot-info");
const admBookForm = document.getElementById("adm-book-form");
const admManageBox = document.getElementById("adm-manage-box");

// Indítás
function init() {
    if (adminSession && adminSession.loggedIn) {
        showAdmin();
    } else {
        loginScreen.classList.remove("hidden");
        adminScreen.classList.add("hidden");
    }
}

function showAdmin() {
    loginScreen.classList.add("hidden");
    adminScreen.classList.remove("hidden");
    generateEmbedCode();
    loadAdminData();
}

// Bejelentkezés
adminLoginForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    loginBtn.disabled = true;
    loginBtn.textContent = "Ellenőrzés...";
    loginMsg.classList.add("hidden");

    const user = document.getElementById("admin-user").value.trim();
    const pass = document.getElementById("admin-pass").value.trim();

    try {
        const res = await fetch(`${SCRIPT_URL}?action=login&user=${encodeURIComponent(user)}&pass=${encodeURIComponent(pass)}`);
        const result = await res.json();

        if (result.status === "ok") {
            adminSession = { loggedIn: true, user };
            localStorage.setItem("booklixo_admin", JSON.stringify(adminSession));
            adminLoginForm.reset();
            showAdmin();
        } else {
            showMsg(loginMsg, result.message, "error");
        }
    } catch (err) {
        showMsg(loginMsg, "Hálózati hiba történt!", "error");
    } finally {
        loginBtn.disabled = false;
        loginBtn.textContent = "Belépés az Adminba";
    }
});

logoutBtn.addEventListener("click", () => {
    adminSession = null;
    localStorage.removeItem("booklixo_admin");
    init();
});

// Fülek váltása
document.querySelectorAll(".tab-btn").forEach(btn => {
    btn.addEventListener("click", () => {
        document.querySelectorAll(".tab-btn").forEach(b => b.classList.remove("active"));
        btn.classList.add("active");

        const target = btn.getAttribute("data-tab");
        document.querySelectorAll(".tab-content").forEach(t => t.classList.add("hidden"));
        document.getElementById(target).classList.remove("hidden");
    });
});

// Adatok betöltése
async function loadAdminData() {
    admCalendarGrid.innerHTML = '<p class="muted-text">Adatok betöltése...</p>';
    try {
        const res = await fetch(`${SCRIPT_URL}?action=get_all`);
        const data = await res.json();
        if (data.status === "ok") {
            sablonData = data.sablon || [];
            foglalasokData = data.foglalasok || [];
            kivetelekData = data.kivetelek || [];
            renderAdminWeek();
            renderTemplateEditor();
            renderExceptions();
        }
    } catch (err) {
        admCalendarGrid.innerHTML = '<p class="muted-text" style="color:#ef4444;">Hiba az adatok betöltésekor.</p>';
    }
}
// Hétfő számítása és dátum segédfüggvények
function getMonday(offset) {
    const now = new Date();
    const day = now.getDay();
    const diff = now.getDate() - day + (day === 0 ? -6 : 1) + (offset * 7);
    const monday = new Date(now.setDate(diff));
    monday.setHours(0, 0, 0, 0);
    return monday;
}

function formatDateISO(dateObj) {
    const y = dateObj.getFullYear();
    const m = String(dateObj.getMonth() + 1).padStart(2, "0");
    const d = String(dateObj.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
}

function generateTimeSlots(startStr, endStr, durationMin) {
    const slots = [];
    const [sh, sm] = startStr.split(":").map(Number);
    const [eh, em] = endStr.split(":").map(Number);
    let current = sh * 60 + sm;
    const end = eh * 60 + em;

    while (current + durationMin <= end) {
        const hh = String(Math.floor(current / 60)).padStart(2, "0");
        const mm = String(current % 60).padStart(2, "0");
        slots.push(`${hh}:${mm}`);
        current += durationMin;
    }
    return slots;
}

// Admin naptár kirajzolása
function renderAdminWeek() {
    const monday = getMonday(weekOffset);
    const sunday = new Date(monday);
    sunday.setDate(monday.getDate() + 6);

    admWeekLabel.textContent = `${monday.toLocaleDateString("hu-HU")} – ${sunday.toLocaleDateString("hu-HU")}`;
    admCalendarGrid.innerHTML = "";

    for (let i = 0; i < 7; i++) {
        const currentDay = new Date(monday);
        currentDay.setDate(monday.getDate() + i);
        const dateISO = formatDateISO(currentDay);
        const dayIndex = i + 1;

        const col = document.createElement("div");
        col.className = "day-col";
        col.innerHTML = `
            <div class="day-header">
                <div class="day-name">${dayNames[i]}</div>
                <div class="day-date">${currentDay.toLocaleDateString("hu-HU", { month: "short", day: "numeric" })}</div>
            </div>
        `;

        const exception = kivetelekData.find(k => k.datum === dateISO);
        const dayTemplate = sablonData.find(s => s.nap === dayIndex);

        if (exception) {
            col.innerHTML += `<div class="no-slots">🚫 ${exception.ok}</div>`;
        } else if (!dayTemplate || dayTemplate.aktiv !== "igen") {
            col.innerHTML += `<div class="no-slots">Zárva</div>`;
        } else {
            const slots = generateTimeSlots(dayTemplate.tol, dayTemplate.ig, dayTemplate.idotartam);
            slots.forEach(timeStr => {
                const booking = foglalasokData.find(f => f.datum === dateISO && f.ido === timeStr);
                const btn = document.createElement("button");

                if (booking) {
                    btn.className = "slot-btn slot-booked";
                    btn.innerHTML = `${timeStr} • ${booking.nev}<span class="slot-sub">${booking.megjegyzes || "Foglalt"}</span>`;
                    btn.addEventListener("click", () => openManageModal(dateISO, timeStr, booking));
                } else {
                    btn.className = "slot-btn slot-free";
                    btn.textContent = `${timeStr} (Szabad)`;
                    btn.addEventListener("click", () => openNewBookModal(dateISO, timeStr));
                }
                col.appendChild(btn);
            });
        }
        admCalendarGrid.appendChild(col);
    }
}

admPrevWeek.addEventListener("click", () => { weekOffset--; renderAdminWeek(); });
admNextWeek.addEventListener("click", () => { weekOffset++; renderAdminWeek(); });

// Új foglalás ablak megnyitása (szabad helyre)
function openNewBookModal(datum, ido) {
    activeSlot = { datum, ido, booking: null };
    admModalTitle.textContent = "Új foglalás rögzítése";
    admSlotInfo.textContent = `📅 ${datum} • ⏰ ${ido} (Szabad hely)`;
    admBookForm.reset();
    admBookForm.classList.remove("hidden");
    admManageBox.classList.add("hidden");
    admModal.classList.remove("hidden");
}

// Meglévő foglalás kezelése ablak (szürke helyre)
function openManageModal(datum, ido, booking) {
    activeSlot = { datum, ido, booking };
    admModalTitle.textContent = "Foglalás kezelése";
    admSlotInfo.textContent = `📅 ${datum} • ⏰ ${ido} (Foglalt)`;
    document.getElementById("det-name").textContent = booking.nev;
    document.getElementById("det-contact").textContent = booking.kontakt || "Nincs megadva";
    document.getElementById("det-note-input").value = booking.megjegyzes || "";
    admBookForm.classList.add("hidden");
    admManageBox.classList.remove("hidden");
    admModal.classList.remove("hidden");
}

admCloseModal.addEventListener("click", () => admModal.classList.add("hidden"));

// Admin új foglalás mentése
admBookForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const btn = document.getElementById("adm-save-book-btn");
    btn.disabled = true;
    btn.textContent = "Mentés...";

    const params = new URLSearchParams({
        action: "book",
        datum: activeSlot.datum,
        ido: activeSlot.ido,
        nev: document.getElementById("adm-guest-name").value.trim(),
        kontakt: document.getElementById("adm-guest-contact").value.trim(),
        megjegyzes: document.getElementById("adm-guest-note").value.trim()
    });

    try {
        const res = await fetch(`${SCRIPT_URL}?${params.toString()}`);
        const result = await res.json();
        showMsg(adminMsg, result.message, result.status === "ok" ? "ok" : "error");
        admModal.classList.add("hidden");
        await loadAdminData();
    } catch (err) {
        alert("Hiba a mentés során!");
    } finally {
        btn.disabled = false;
        btn.textContent = "Foglalás rögzítése";
    }
});

// Megjegyzés frissítése
document.getElementById("adm-update-note-btn").addEventListener("click", async () => {
    if (!activeSlot || !activeSlot.booking) return;
    const note = document.getElementById("det-note-input").value.trim();
    const params = new URLSearchParams({
        action: "update_note",
        id: activeSlot.booking.id,
        megjegyzes: note
    });
    await fetch(`${SCRIPT_URL}?${params.toString()}`);
    showMsg(adminMsg, "Megjegyzés elmentve!", "ok");
    admModal.classList.add("hidden");
    await loadAdminData();
});

// Foglalás törlése -> Hely felszabadítása (újra zöld lesz!)
document.getElementById("adm-free-slot-btn").addEventListener("click", async () => {
    if (!activeSlot || !activeSlot.booking) return;
    if (!confirm("Törlöd a foglalást? Az időpont újra zöld (szabad) lesz a honlapon is!")) return;

    const params = new URLSearchParams({
        action: "delete_booking",
        id: activeSlot.booking.id
    });
    const res = await fetch(`${SCRIPT_URL}?${params.toString()}`);
    const result = await res.json();
    showMsg(adminMsg, result.message, "ok");
    admModal.classList.add("hidden");
    await loadAdminData();
});
// Heti sablon szerkesztő kirajzolása
function renderTemplateEditor() {
    templateEditor.innerHTML = "";
    for (let i = 1; i <= 7; i++) {
        const item = sablonData.find(s => s.nap === i) || { nap: i, aktiv: "nem", tol: "09:00", ig: "17:00", idotartam: 60 };
        const row = document.createElement("div");
        row.className = "template-row";
        row.dataset.nap = i;
        row.innerHTML = `
            <strong>${dayNames[i - 1]}</strong>
            <select class="tpl-aktiv">
                <option value="igen" ${item.aktiv === "igen" ? "selected" : ""}>Nyitva</option>
                <option value="nem" ${item.aktiv !== "igen" ? "selected" : ""}>Zárva</option>
            </select>
            <input type="time" class="tpl-tol" value="${item.tol}">
            <input type="time" class="tpl-ig" value="${item.ig}">
            <select class="tpl-dur">
                <option value="30" ${item.idotartam == 30 ? "selected" : ""}>30 perc</option>
                <option value="45" ${item.idotartam == 45 ? "selected" : ""}>45 perc</option>
                <option value="60" ${item.idotartam == 60 ? "selected" : ""}>60 perc</option>
                <option value="90" ${item.idotartam == 90 ? "selected" : ""}>90 perc</option>
            </select>
        `;
        templateEditor.appendChild(row);
    }
}

saveTemplateBtn.addEventListener("click", async () => {
    saveTemplateBtn.disabled = true;
    saveTemplateBtn.textContent = "Mentés...";

    const rows = document.querySelectorAll(".template-row");
    const newList = [];
    rows.forEach(r => {
        newList.push({
            nap: Number(r.dataset.nap),
            aktiv: r.querySelector(".tpl-aktiv").value,
            tol: r.querySelector(".tpl-tol").value,
            ig: r.querySelector(".tpl-ig").value,
            idotartam: Number(r.querySelector(".tpl-dur").value)
        });
    });

    const params = new URLSearchParams({
        action: "save_template",
        data: JSON.stringify(newList)
    });

    await fetch(`${SCRIPT_URL}?${params.toString()}`);
    showMsg(adminMsg, "Heti beosztás elmentve!", "ok");
    saveTemplateBtn.disabled = false;
    saveTemplateBtn.textContent = "Heti beosztás mentése";
    await loadAdminData();
});

// Kivételek (Szabadnapok) kezelése
function renderExceptions() {
    exceptionsList.innerHTML = "";
    kivetelekData.forEach(exc => {
        const pill = document.createElement("span");
        pill.className = "exc-pill";
        pill.textContent = `🚫 ${exc.datum} (${exc.ok}) ✕`;
        pill.title = "Kattints a feloldáshoz";
        pill.addEventListener("click", async () => {
            await fetch(`${SCRIPT_URL}?action=toggle_exception&datum=${encodeURIComponent(exc.datum)}`);
            await loadAdminData();
        });
        exceptionsList.appendChild(pill);
    });
}

toggleExcBtn.addEventListener("click", async () => {
    const d = document.getElementById("exc-date").value;
    const ok = document.getElementById("exc-reason").value.trim() || "Szabadnap";
    if (!d) return alert("Válassz ki egy dátumot!");

    await fetch(`${SCRIPT_URL}?action=toggle_exception&datum=${encodeURIComponent(d)}&ok=${encodeURIComponent(ok)}`);
    showMsg(adminMsg, "Kivétel nap frissítve!", "ok");
    await loadAdminData();
});

// Kész IFRAME kód generálása és másolása
function generateEmbedCode() {
    const baseUrl = window.location.href.replace("index.html", "").replace(/\/$/, "");
    const bookingUrl = `${baseUrl}/booking.html`;
    embedCodeBox.value = `<iframe src="${bookingUrl}" width="100%" height="650" frameborder="0" style="border-radius:16px; max-width:900px;"></iframe>`;
}

copyEmbedBtn.addEventListener("click", () => {
    embedCodeBox.select();
    document.execCommand("copy");
    showMsg(adminMsg, "Beágyazó kód a vágólapra másolva!", "ok");
});

function showMsg(el, text, type) {
    el.textContent = text;
    el.className = `status-msg ${type}`;
    el.classList.remove("hidden");
    setTimeout(() => el.classList.add("hidden"), 3500);
}

// PWA Service Worker és Telepítő Banner
if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
}

let deferredPrompt;
const pwaBanner = document.getElementById("pwa-banner");
const pwaInstallBtn = document.getElementById("pwa-install-btn");
const pwaCloseBtn = document.getElementById("pwa-close-btn");

if (pwaBanner && !window.matchMedia("(display-mode: standalone)").matches) {
    pwaBanner.classList.remove("hidden");
}

window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferredPrompt = e;
    if (pwaBanner) pwaBanner.classList.remove("hidden");
});

if (pwaInstallBtn) {
    pwaInstallBtn.addEventListener("click", async () => {
        if (deferredPrompt) {
            deferredPrompt.prompt();
            const { outcome } = await deferredPrompt.userChoice;
            if (outcome === "accepted" && pwaBanner) pwaBanner.classList.add("hidden");
            deferredPrompt = null;
        } else {
            alert("A telepítéshez kattints a böngésző menüjében a Hozzáadás a kezdőképernyőhöz opcióra!");
        }
    });
}

if (pwaCloseBtn) pwaCloseBtn.addEventListener("click", () => pwaBanner.classList.add("hidden"));
window.addEventListener("appinstalled", () => { if (pwaBanner) pwaBanner.classList.add("hidden"); });

init();
