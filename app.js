// SCK6 lot layout matching the Google Maps view
// 3 main sections, entrance lanes between section 1/2 and 2/3
// Each section has row groups separated by horizontal aisles
// Each row group has paired columns of spots with a vertical aisle

const SECTIONS = [
  {
    name: "Zone 1",
    groups: [
      [["1A","1B"],["1C","1D"],["1E","1F"]],
      [["1G","1H"],["1I","1J"],["1K","1L"]],
    ],
    spots: 16
  },
  {
    name: "Zone 2",
    groups: [
      [["2A","2B"],["2C","2D"],["2E","2F"],["2G","2H"]],
      [["2I","2J"],["2K","2L"],["2M","2N"],["2O","2P"]],
    ],
    spots: 16
  },
  {
    name: "Zone 3",
    groups: [
      [["3A","3B"],["3C","3D"],["3E","3F"],["3G","3H"]],
      [["3I","3J"],["3K","3L"],["3M","3N"],["3O","3P"]],
    ],
    spots: 16
  },
];

// Lane types between sections: "entrance" or "drive"
const LANES = ["entrance", "entrance"];

const KEY = "sck6-car-spot";
const GPS_KEY = "sck6-gps-pin";
const ZOOM_KEY = "sck6-zoom";
const VIEW_KEY = "sck6-view";

const $ = (id) => document.getElementById(id);
const lot = $("parking-lot");
const lotEl = $("lot");
const banner = $("saved-banner");
const locEl = $("saved-loc");
const noteEl = $("saved-note");
const timeEl = $("saved-time");
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// ── Storage helpers (never crash on corrupted data) ──
function readJSON(key) {
  try { const d = localStorage.getItem(key); return d ? JSON.parse(d) : null; }
  catch { localStorage.removeItem(key); return null; }
}
const load = () => readJSON(KEY);
const loadGps = () => readJSON(GPS_KEY);

// ── Toast ──
const toastEl = $("toast");
let toastTimer;
function toast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove("show"), 2600);
}

// ── Time formatting ──
function ago(iso) {
  const mins = Math.floor((Date.now() - new Date(iso)) / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min ago`;
  const h = Math.floor(mins / 60), m = mins % 60;
  if (h < 24) return m ? `${h}h ${m}m ago` : `${h}h ago`;
  const days = Math.floor(h / 24);
  return `${days} day${days > 1 ? "s" : ""} ago`;
}
function stamp(iso) {
  const t = new Date(iso);
  return `${t.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })} · ${t.toLocaleDateString([], { month: "short", day: "numeric" })}`;
}

// ── Saved spot ──
function save(sec, row, spot, note) {
  const d = { sec, row, spot, note: note || "", t: new Date().toISOString() };
  localStorage.setItem(KEY, JSON.stringify(d));
  showBanner(d);
  render();
  syncQuickPick(d);
  if (navigator.vibrate) navigator.vibrate(30);
  toast(`Saved ${sec} · Row ${row} · Spot ${spot}`);
  requestAnimationFrame(() => find(false));
}

function clearSpot() {
  if (!confirm("Clear your saved spot?")) return;
  localStorage.removeItem(KEY);
  showBanner(null);
  render();
  toast("Spot cleared");
}

function find(pulse = true) {
  const el = lot.querySelector(".spot.selected");
  if (!el) return;
  el.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "center", inline: "center" });
  if (pulse) {
    el.classList.remove("pulse");
    void el.offsetWidth; // restart animation
    el.classList.add("pulse");
  }
}

function showBanner(d) {
  if (!d) { banner.hidden = true; return; }
  banner.hidden = false;
  locEl.textContent = `${d.sec} → Row ${d.row} → Spot ${d.spot}`;
  noteEl.textContent = d.note ? `“${d.note}”` : "";
  noteEl.hidden = !d.note;
  timeEl.textContent = `Parked ${ago(d.t)} · ${stamp(d.t)}`;
}

// ── Confirm sheet ──
const sheet = $("sheet");
const sheetSpot = $("sheet-spot");
const sheetWarn = $("sheet-warn");
const sheetNote = $("sheet-note-input");
let pending = null;

function askSave(sec, row, spot) {
  const cur = load();
  if (cur && cur.sec === sec && cur.row === row && cur.spot === spot) { find(); return; }
  pending = { sec, row, spot };
  sheetSpot.textContent = `${sec} · Row ${row} · Spot ${spot}`;
  if (cur) {
    sheetWarn.hidden = false;
    sheetWarn.textContent = `This replaces ${cur.sec} · Row ${cur.row} · Spot ${cur.spot}`;
  } else {
    sheetWarn.hidden = true;
  }
  sheetNote.value = "";
  if (typeof sheet.showModal === "function") {
    sheet.showModal();
  } else if (confirm(`Save ${sheetSpot.textContent}?`)) {
    save(sec, row, spot);
  }
}

sheet.addEventListener("close", () => {
  if (sheet.returnValue === "save" && pending) {
    save(pending.sec, pending.row, pending.spot, sheetNote.value.trim());
  }
  pending = null;
  sheet.returnValue = "";
});
// Tap backdrop to dismiss
sheet.addEventListener("click", (e) => { if (e.target === sheet) sheet.close("cancel"); });

// ── Lot rendering ──
function makeSpotCol(sec, rowName, dir, saved) {
  const col = document.createElement("div");
  col.className = `spot-col ${dir}`;
  col.setAttribute("role", "row");

  const lbl = document.createElement("div");
  lbl.className = "col-label";
  lbl.textContent = rowName;
  col.appendChild(lbl);

  for (let i = 1; i <= sec.spots; i++) {
    const sp = document.createElement("button");
    sp.type = "button";
    sp.className = "spot";
    sp.dataset.sec = sec.name;
    sp.dataset.row = rowName;
    sp.dataset.spot = i;
    sp.title = `${sec.name} – Row ${rowName} – Spot ${i}`;
    sp.setAttribute("aria-label", sp.title);
    if (saved && saved.sec === sec.name && saved.row === rowName && saved.spot === i) {
      sp.classList.add("selected");
      sp.setAttribute("aria-current", "true");
      sp.textContent = i;
    }
    col.appendChild(sp);
  }
  return col;
}

function makePairBlock(sec, pairs, saved) {
  const block = document.createElement("div");
  block.className = "pair-block";
  pairs.forEach(([topRow, bottomRow]) => {
    const pair = document.createElement("div");
    pair.className = "row-pair";
    pair.appendChild(makeSpotCol(sec, topRow, "left", saved));
    const va = document.createElement("div");
    va.className = "v-aisle";
    pair.appendChild(va);
    pair.appendChild(makeSpotCol(sec, bottomRow, "right", saved));
    block.appendChild(pair);
  });
  return block;
}

function render() {
  lot.innerHTML = "";
  const saved = load();

  const sectionsRow = document.createElement("div");
  sectionsRow.className = "lot-sections";

  SECTIONS.forEach((sec, si) => {
    if (si > 0) {
      const isEntrance = LANES[si - 1] === "entrance";
      const lane = document.createElement("div");
      lane.className = isEntrance ? "entrance-lane" : "drive-lane";
      if (isEntrance) {
        const lbl = document.createElement("div");
        lbl.className = "lane-label";
        lbl.textContent = "▼ IN";
        lane.appendChild(lbl);
      }
      sectionsRow.appendChild(lane);
    }

    const secEl = document.createElement("div");
    secEl.className = "lot-section";
    if (saved && saved.sec === sec.name) secEl.classList.add("has-car");

    const title = document.createElement("div");
    title.className = "section-title";
    title.textContent = sec.name;
    secEl.appendChild(title);

    sec.groups.forEach((group, gi) => {
      if (gi > 0) {
        const aisle = document.createElement("div");
        aisle.className = "h-aisle";
        secEl.appendChild(aisle);
      }
      const half = Math.ceil(group.length / 2);
      const groupRow = document.createElement("div");
      groupRow.className = "group-row";
      groupRow.appendChild(makePairBlock(sec, group.slice(0, half), saved));
      const midRoad = document.createElement("div");
      midRoad.className = "mid-road";
      groupRow.appendChild(midRoad);
      groupRow.appendChild(makePairBlock(sec, group.slice(half), saved));
      secEl.appendChild(groupRow);
    });

    sectionsRow.appendChild(secEl);
  });

  lot.appendChild(sectionsRow);
}

// One delegated listener instead of ~700
lot.addEventListener("click", (e) => {
  const sp = e.target.closest(".spot");
  if (!sp) return;
  askSave(sp.dataset.sec, sp.dataset.row, Number(sp.dataset.spot));
});

$("clear-btn").addEventListener("click", clearSpot);
$("find-btn").addEventListener("click", () => find());

// ── Quick pick (dropdowns) ──
const qpZone = $("qp-zone"), qpRow = $("qp-row"), qpSpot = $("qp-spot");
const rowsFor = (sec) => sec.groups.flat(2);

function fillSelect(sel, values, selected) {
  sel.innerHTML = "";
  values.forEach((v) => {
    const o = document.createElement("option");
    o.value = o.textContent = v;
    if (String(v) === String(selected)) o.selected = true;
    sel.appendChild(o);
  });
}
function currentSection() { return SECTIONS.find((s) => s.name === qpZone.value) || SECTIONS[0]; }
function refreshRows(selRow, selSpot) {
  const sec = currentSection();
  fillSelect(qpRow, rowsFor(sec), selRow);
  fillSelect(qpSpot, Array.from({ length: sec.spots }, (_, i) => i + 1), selSpot);
}
function syncQuickPick(d) {
  fillSelect(qpZone, SECTIONS.map((s) => s.name), d ? d.sec : undefined);
  refreshRows(d ? d.row : undefined, d ? d.spot : undefined);
}
qpZone.addEventListener("change", () => refreshRows());
$("quick-pick").addEventListener("submit", (e) => {
  e.preventDefault();
  askSave(qpZone.value, qpRow.value, Number(qpSpot.value));
});

// ── Portrait toggle (remembered) ──
const toggleBtn = $("view-toggle");
const savedView = localStorage.getItem(VIEW_KEY);
let isPortrait = savedView ? savedView === "portrait" : window.innerWidth <= 700;
function applyView() {
  lot.classList.toggle("portrait", isPortrait);
  lotEl.classList.toggle("portrait", isPortrait);
  toggleBtn.textContent = isPortrait ? "🖥️ Landscape View" : "📱 Portrait View";
}
toggleBtn.addEventListener("click", () => {
  isPortrait = !isPortrait;
  localStorage.setItem(VIEW_KEY, isPortrait ? "portrait" : "landscape");
  applyView();
  find(false);
});

// ── Zoom (CSS zoom resizes layout, so scrolling stays correct) ──
const zoomResetBtn = $("zoom-reset");
let zoomLevel = Number(localStorage.getItem(ZOOM_KEY)) || 1;
function applyZoom() {
  zoomLevel = Math.round(Math.min(Math.max(zoomLevel, 0.5), 2.5) * 100) / 100;
  lotEl.style.zoom = zoomLevel;
  zoomResetBtn.textContent = `${Math.round(zoomLevel * 100)}%`;
  localStorage.setItem(ZOOM_KEY, zoomLevel);
}
$("zoom-in").addEventListener("click", () => { zoomLevel += 0.25; applyZoom(); find(false); });
$("zoom-out").addEventListener("click", () => { zoomLevel -= 0.25; applyZoom(); find(false); });
zoomResetBtn.addEventListener("click", () => { zoomLevel = 1; applyZoom(); });

// ── GPS ──
const gpsBtn = $("gps-btn");
const gpsBanner = $("gps-banner");
const gpsLoc = $("gps-loc");
const gpsTime = $("gps-time");

function showGpsBanner(d) {
  gpsBtn.disabled = false;
  if (!d) {
    gpsBanner.hidden = true;
    gpsBtn.classList.remove("active");
    gpsBtn.textContent = "📍 Drop GPS Pin";
    return;
  }
  gpsBanner.hidden = false;
  gpsBtn.classList.add("active");
  gpsBtn.textContent = "📍 Update GPS Pin";
  const acc = d.acc ? ` · ±${Math.round(d.acc)} m` : "";
  gpsLoc.textContent = `${d.lat.toFixed(5)}, ${d.lng.toFixed(5)}${acc}`;
  gpsTime.textContent = `Pinned ${ago(d.t)} · ${stamp(d.t)}`;
}

gpsBtn.addEventListener("click", () => {
  if (!navigator.geolocation) { toast("GPS isn't supported on this device."); return; }
  if (loadGps() && !confirm("Replace your saved GPS pin with your current location?")) return;
  gpsBtn.disabled = true;
  gpsBtn.textContent = "📡 Getting location…";
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      const d = { lat: pos.coords.latitude, lng: pos.coords.longitude, acc: pos.coords.accuracy, t: new Date().toISOString() };
      localStorage.setItem(GPS_KEY, JSON.stringify(d));
      showGpsBanner(d);
      if (navigator.vibrate) navigator.vibrate(30);
      toast(d.acc > 50 ? `Pin saved (weak signal, ±${Math.round(d.acc)} m)` : "GPS pin saved");
    },
    (err) => {
      const msg = {
        1: "Location permission denied. Allow location for this site in your browser settings.",
        2: "Couldn't find your location. Try again outside.",
        3: "GPS timed out. Try again.",
      }[err.code] || "Couldn't get location.";
      toast(msg);
      showGpsBanner(loadGps());
    },
    { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
  );
});

$("nav-btn").addEventListener("click", () => {
  const d = loadGps();
  if (d) window.open(`https://www.google.com/maps/dir/?api=1&destination=${d.lat},${d.lng}&travelmode=walking`, "_blank", "noopener");
});

$("gps-clear-btn").addEventListener("click", () => {
  if (!confirm("Clear your GPS pin?")) return;
  localStorage.removeItem(GPS_KEY);
  showGpsBanner(null);
  toast("GPS pin cleared");
});

// ── Keep "x min ago" fresh ──
function refreshTimes() { showBanner(load()); showGpsBanner(loadGps()); }
setInterval(refreshTimes, 60000);
document.addEventListener("visibilitychange", () => { if (!document.hidden) refreshTimes(); });

// ── Init ──
applyView();
applyZoom();
render();
syncQuickPick(load());
refreshTimes();
if (load()) setTimeout(() => find(false), 150);

// ── Ambient animation (skipped for reduced-motion users, paused in background) ──
if (!reduceMotion) {
  for (let i = 0; i < 15; i++) {
    const p = document.createElement("div");
    p.className = "particle";
    p.style.left = Math.random() * 100 + "vw";
    p.style.animationDuration = (6 + Math.random() * 10) + "s";
    p.style.animationDelay = (Math.random() * 10) + "s";
    p.style.opacity = 0.2 + Math.random() * 0.4;
    document.body.appendChild(p);
  }

  const CARS = ["🚗", "🚙", "🛻", "🚕", "🏎️"];
  const spawnCar = () => {
    const pa = lot.querySelector(".lot-sections");
    if (!pa || document.hidden) return;
    const w = pa.offsetWidth, h = pa.offsetHeight;
    if (!w || !h) return;
    const car = document.createElement("div");
    car.className = "driving-car";
    car.textContent = CARS[Math.floor(Math.random() * CARS.length)];
    pa.appendChild(car);
    const dur = 5000 + Math.random() * 4000;
    const fwd = Math.random() > 0.5;
    let frames;
    if (Math.random() > 0.5) {
      car.style.top = Math.floor(Math.random() * h) + "px";
      const s = fwd ? -20 : w + 20, e = fwd ? w + 20 : -20;
      frames = [{ transform: `translateX(${s}px)` }, { transform: `translateX(${e}px)` }];
    } else {
      car.style.left = Math.floor(Math.random() * w) + "px";
      const s = fwd ? -20 : h + 20, e = fwd ? h + 20 : -20;
      frames = [{ transform: `translateY(${s}px)` }, { transform: `translateY(${e}px)` }];
    }
    car.animate(frames, { duration: dur, easing: "linear", fill: "forwards" }).onfinish = () => car.remove();
  };
  (function carLoop() { spawnCar(); setTimeout(carLoop, 2000 + Math.random() * 2000); })();
}

// ── Offline support ──
if ("serviceWorker" in navigator && location.protocol === "https:") {
  navigator.serviceWorker.register("sw.js").catch(() => {});
}
