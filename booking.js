// IDE MÁSOLD BE A SAJÁT GOOGLE APPS SCRIPT WEBALKALMAZÁS URL-EDET!
const SCRIPT_URL = "https://script.google.com/macros/s/AKfycbzWwJRwwt2X7av1RI8-uZjNi_tFE7OjG2QJCArTFDc7_rx1w3eWk-Ghz2eOM0xPPLvuTA/exec";

let sablonData = [];
let foglalasokData = [];
let kivetelekData = [];
let weekOffset = 0; // 0 = aktuális hét, 1 = következő hét, stb.
let selectedSlot = null;

const dayNames = ["Hétfő", "Kedd", "Szerda", "Csütörtök", "Péntek", "Szombat", "Vasárnap"];

const calendarGrid = document.getElementById("calendar-grid");
const weekRangeLabel = document.getElementById("week-range-label");
const prevWeekBtn = document.getElementById("prev-week-btn");
const nextWeekBtn = document.getElementById("next-week-btn");

const bookingModal = document.getElementById("booking-modal");
const closeModalBtn = document.getElementById("close-modal-btn");
const selectedSlotInfo = document.getElementById("selected-slot-info");
const publicBookingForm = document.getElementById("public-booking-form");
const confirmBookingBtn = document.getElementById("confirm-booking-btn");
const bookingMsg = document.getElementById("booking-msg");

// Adatok betöltése
async function loadCalendarData() {
    calendarGrid.innerHTML = '<p class="loading-text">Időpontok betöltése...</p>';
    try {
        const res = await fetch(`${SCRIPT_URL}?action=get_all`);
        const data = await res.json();
        if (data.status === "ok") {
            sablonData = data.sablon || [];
            foglalasokData = data.foglalasok || [];
            kivetelekData = data.kivetelek || [];
            renderWeek();
        }
    } catch (err) {
        calendarGrid.innerHTML = '<p class="loading-text" style="color:#ef4444;">Hiba az időpontok betöltésekor.</p>';
    }
}

// Hétfő kiszámítása az adott weekOffset alapján
function getMonday(offset) {
    const now = new Date();
    const day = now.getDay(); // 0 = Vasárnap, 1 = Hétfő...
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

// Idősávok generálása (pl. 09:00-tól 12:00-ig 60 percesével -> ["09:00", "10:00", "11:00"])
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

// Heti naptár kirajzolása
function renderWeek() {
    prevWeekBtn.disabled = (weekOffset <= 0);
    const monday = getMonday(weekOffset);
    const sunday = new Date(monday);
    sunday.setDate(monday.getDate() + 6);

    weekRangeLabel.textContent = `${monday.toLocaleDateString("hu-HU")} – ${sunday.toLocaleDateString("hu-HU")}`;
    calendarGrid.innerHTML = "";

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    for (let i = 0; i < 7; i++) {
        const currentDay = new Date(monday);
        currentDay.setDate(monday.getDate() + i);
        const dateISO = formatDateISO(currentDay);
        const dayIndex = i + 1; // 1..7

        const col = document.createElement("div");
        col.className = "day-col";
        col.innerHTML = `
            <div class="day-header">
                <div class="day-name">${dayNames[i]}</div>
                <div class="day-date">${currentDay.toLocaleDateString("hu-HU", { month: "short", day: "numeric" })}</div>
            </div>
        `;

        // Múltbeli nap vagy kivétel (szabadnap) ellenőrzése
        const isPast = currentDay < today;
        const exception = kivetelekData.find(k => k.datum === dateISO);
        const dayTemplate = sablonData.find(s => s.nap === dayIndex);

        if (isPast) {
            col.innerHTML += `<div class="no-slots">Elmúlt nap</div>`;
        } else if (exception) {
            col.innerHTML += `<div class="no-slots">🚫 ${exception.ok}</div>`;
        } else if (!dayTemplate || dayTemplate.aktiv !== "igen") {
            col.innerHTML += `<div class="no-slots">Zárva</div>`;
        } else {
            const slots = generateTimeSlots(dayTemplate.tol, dayTemplate.ig, dayTemplate.idotartam);
            if (slots.length === 0) {
                col.innerHTML += `<div class="no-slots">Nincs idősáv</div>`;
            } else {
                slots.forEach(timeStr => {
                    const isBooked = foglalasokData.some(f => f.datum === dateISO && f.ido === timeStr);
                    const btn = document.createElement("button");
                    if (isBooked) {
                        btn.className = "slot-btn slot-booked";
                        btn.textContent = `${timeStr} (Foglalt)`;
                        btn.disabled = true;
                    } else {
                        btn.className = "slot-btn slot-free";
                        btn.textContent = timeStr;
                        btn.addEventListener("click", () => openBookingModal(dateISO, timeStr, dayNames[i]));
                    }
                    col.appendChild(btn);
                });
            }
        }
        calendarGrid.appendChild(col);
    }
}

prevWeekBtn.addEventListener("click", () => {
    if (weekOffset > 0) {
        weekOffset--;
        renderWeek();
    }
});

nextWeekBtn.addEventListener("click", () => {
    weekOffset++;
    renderWeek();
});

// Foglaló ablak megnyitása
function openBookingModal(datum, ido, dayName) {
    selectedSlot = { datum, ido };
    selectedSlotInfo.textContent = `📅 ${datum} (${dayName}) • ⏰ ${ido}`;
    bookingMsg.classList.add("hidden");
    publicBookingForm.reset();
    bookingModal.classList.remove("hidden");
}

closeModalBtn.addEventListener("click", () => bookingModal.classList.add("hidden"));

// Foglalás beküldése
publicBookingForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!selectedSlot) return;

    confirmBookingBtn.disabled = true;
    confirmBookingBtn.textContent = "Foglalás folyamatban...";
    bookingMsg.classList.add("hidden");

    const params = new URLSearchParams({
        action: "book",
        datum: selectedSlot.datum,
        ido: selectedSlot.ido,
        nev: document.getElementById("guest-name").value.trim(),
        kontakt: document.getElementById("guest-contact").value.trim(),
        megjegyzes: document.getElementById("guest-note").value.trim()
    });

    try {
        const res = await fetch(`${SCRIPT_URL}?${params.toString()}`);
        const result = await res.json();

        if (result.status === "ok") {
            bookingMsg.textContent = "✅ " + result.message;
            bookingMsg.className = "msg-box msg-ok";
            bookingMsg.classList.remove("hidden");
            await loadCalendarData();
            setTimeout(() => bookingModal.classList.add("hidden"), 1300);
        } else {
            bookingMsg.textContent = "❌ " + result.message;
            bookingMsg.className = "msg-box msg-err";
            bookingMsg.classList.remove("hidden");
            await loadCalendarData();
        }
    } catch (err) {
        bookingMsg.textContent = "Hálózati hiba történt!";
        bookingMsg.className = "msg-box msg-err";
        bookingMsg.classList.remove("hidden");
    } finally {
        confirmBookingBtn.disabled = false;
        confirmBookingBtn.textContent = "Időpont lefoglalása";
    }
});

loadCalendarData();
