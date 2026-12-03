// SCK6 lot — top-down layout matching the satellite view:
//   Grant Line Rd along the top (north), SCK6 building along the bottom (south),
//   a main east–west aisle splitting the lot into a north half and a south half.
//   Zones run west → east. Entrance drives come off Grant Line between zones in the
//   north half; the one between Zone 2 and Zone 3 is the MAIN ENTRANCE.
//
// Each zone has two groups: groups[0] = north half, groups[1] = south half.
// Each group is a list of row pairs. A pair = two columns of spots facing a shared drive aisle.
// Pairs are separated by pedestrian walkways. Spot 1 is the north end of each column.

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
  {
    name: "Zone 4",
    groups: [
      [["4A","4B"],["4C","4D"],["4E","4F"]],
      [["4G","4H"],["4I","4J"],["4K","4L"]],
    ],
    spots: 16
  },
];

// Drive between zones (west → east): "entrance" = side entrance, "main" = main entrance.
// Layout is symmetric (7 row-pairs each side) so the MAIN ENTRANCE sits in the center.
const LANES = ["entrance", "main", "entrance"];

const KEY = "sck6-car-spot";
const GPS_KEY = "sck6-gps-pin";
const ZOOM_KEY = "sck6-zoom";
const VIEW_KEY = "sck6-view";

const $ = (id) => document.getElementById(id);
const lot = $("parking-lot");
const lotEl = $("lot");
const scroller = $("lot-scroll");
const banner = $("saved-banner");
const locEl = $("saved-loc");
const noteEl = $("saved-note");
const timeEl = $("saved-time");
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};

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
  const sp = lot.querySelector(".spot.selected");
  if (!sp) return;
  // Center the spot inside the map viewport, and bring the map into view
  const s = scroller.getBoundingClientRect(), r = sp.getBoundingClientRect();
  scroller.scrollTo({
    left: scroller.scrollLeft + (r.left + r.width / 2) - (s.left + s.width / 2),
    top: scroller.scrollTop + (r.top + r.height / 2) - (s.top + s.height / 2),
    behavior: reduceMotion ? "auto" : "smooth",
  });
  if (pulse) {
    scroller.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "nearest" });
    sp.classList.remove("pulse");
    void sp.offsetWidth; // restart animation
    sp.classList.add("pulse");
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
sheet.addEventListener("click", (e) => { if (e.target === sheet) sheet.close("cancel"); });

// ── Lot rendering ──
function makeSpotCol(sec, rowName, side, saved) {
  const col = el("div", `spot-col ${side}`);
  col.appendChild(el("div", "col-label", rowName));
  for (let i = 1; i <= sec.spots; i++) {
    const sp = el("button", "spot");
    sp.type = "button";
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

function makeZoneHalf(sec, pairs, saved, which) {
  const zh = el("div", `zone-half ${which}`);
  if (saved && saved.sec === sec.name && pairs.flat().includes(saved.row)) zh.classList.add("has-car");
  zh.appendChild(el("div", "zone-tag", sec.name));
  pairs.forEach(([a, b], i) => {
    if (i > 0) zh.appendChild(el("div", "walk"));
    const pair = el("div", "pair");
    pair.appendChild(makeSpotCol(sec, a, "a", saved));
    pair.appendChild(el("div", "p-aisle"));
    pair.appendChild(makeSpotCol(sec, b, "b", saved));
    zh.appendChild(pair);
  });
  return zh;
}

function makeEntrance(isMain) {
  const ent = el("div", isMain ? "ent main" : "ent");
  ent.appendChild(el("div", "ent-arrow", "▼"));
  ent.appendChild(el("div", "ent-label", isMain ? "MAIN ENTRANCE" : "ENTRANCE"));
  return ent;
}

function render() {
  lot.innerHTML = "";
  const saved = load();
  const map = el("div", "map");

  const road = el("div", "grant-line");
  road.appendChild(el("span", "road-label", "Grant Line Rd"));
  road.appendChild(el("span", "compass", "▲N"));
  map.appendChild(road);

  const row = el("div", "lot-row");
  const body = el("div", "lot-body");
  const north = el("div", "half north");
  const south = el("div", "half south");

  SECTIONS.forEach((sec, si) => {
    if (si > 0) {
      const isMain = LANES[si - 1] === "main";
      north.appendChild(makeEntrance(isMain));
      south.appendChild(el("div", isMain ? "drv wide" : "drv"));
    }
    north.appendChild(makeZoneHalf(sec, sec.groups[0], saved, "north"));
    south.appendChild(makeZoneHalf(sec, sec.groups[1], saved, "south"));
  });

  body.appendChild(north);
  body.appendChild(el("div", "main-aisle"));
  body.appendChild(south);
  row.appendChild(body);
  row.appendChild(el("div", "east-road"));
  map.appendChild(row);

  const bld = el("div", "building");
  const roof = el("div", "bldg");
  const logo = el("img");
  logo.src = "sck6-logo.png";
  logo.alt = "";
  roof.appendChild(logo);
  roof.appendChild(el("span", null, "SCK6"));
  bld.appendChild(roof);
  map.appendChild(bld);

  lot.appendChild(map);
}

// One delegated listener for every spot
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
    const o = el("option", null, v);
    o.value = v;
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

// ── Zoom ──
// CSS `zoom` resizes layout, so scrolling stays correct at any level.
const ZMIN = 0.3, ZMAX = 3;
const zoomBadge = $("zoom-badge");
let zoomLevel = Number(localStorage.getItem(ZOOM_KEY)) || 0;
let badgeTimer;

function setZoom(z, anchorX, anchorY) {
  z = Math.min(Math.max(z, ZMIN), ZMAX);
  const s = scroller.getBoundingClientRect();
  // Keep the point under the fingers (or the viewport center) fixed while zooming
  const ax = anchorX ?? s.left + s.width / 2;
  const ay = anchorY ?? s.top + s.height / 2;
  const r = lotEl.getBoundingClientRect();
  const old = zoomLevel || 1;
  const cx = (ax - r.left) / old, cy = (ay - r.top) / old;
  zoomLevel = z;
  lotEl.style.zoom = z;
  const r2 = lotEl.getBoundingClientRect();
  scroller.scrollLeft += (r2.left + cx * z) - ax;
  scroller.scrollTop += (r2.top + cy * z) - ay;
  localStorage.setItem(ZOOM_KEY, z);
  zoomBadge.textContent = `${Math.round(z * 100)}%`;
  zoomBadge.classList.add("show");
  clearTimeout(badgeTimer);
  badgeTimer = setTimeout(() => zoomBadge.classList.remove("show"), 900);
}

function fitZoom() {
  lotEl.style.zoom = 1;
  const w = lotEl.getBoundingClientRect().width;
  const h = lotEl.getBoundingClientRect().height;
  const availW = scroller.clientWidth - 16;
  const availH = scroller.clientHeight - 16;
  // Fit the whole lot on screen, centered on the main entrance
  zoomLevel = 1;
  setZoom(Math.min(availW / w, availH / h, 1.6));
  centerEntrance(false);
}

// Scroll so the MAIN ENTRANCE is in the middle of the map viewport
function centerEntrance(smooth = true) {
  const ent = lot.querySelector(".ent.main");
  if (!ent) return;
  // Entrance centered along the zones axis; whole lot centered across it
  const s = scroller.getBoundingClientRect(), e = ent.getBoundingClientRect(), l = lotEl.getBoundingClientRect();
  const tx = isPortrait ? l.left + l.width / 2 : e.left + e.width / 2;
  const ty = isPortrait ? e.top + e.height / 2 : l.top + l.height / 2;
  scroller.scrollTo({
    left: scroller.scrollLeft + tx - (s.left + s.width / 2),
    top: scroller.scrollTop + ty - (s.top + s.height / 2),
    behavior: smooth && !reduceMotion ? "smooth" : "auto",
  });
}
$("zoom-entrance").addEventListener("click", () => centerEntrance());

$("zoom-in").addEventListener("click", () => setZoom(zoomLevel * 1.3));
$("zoom-out").addEventListener("click", () => setZoom(zoomLevel / 1.3));
$("zoom-reset").addEventListener("click", fitZoom);

// Pinch-to-zoom on the map (two fingers). One finger still pans/scrolls.
let pinch = null;
const dist = (t) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
const mid = (t) => [(t[0].clientX + t[1].clientX) / 2, (t[0].clientY + t[1].clientY) / 2];

scroller.addEventListener("touchstart", (e) => {
  if (e.touches.length === 2) {
    const [mx, my] = mid(e.touches);
    pinch = { d: dist(e.touches), z: zoomLevel, mx, my };
  }
}, { passive: true });

let pinchFrame = 0;
scroller.addEventListener("touchmove", (e) => {
  if (!pinch || e.touches.length !== 2) return;
  e.preventDefault(); // stop the browser zooming the whole page
  const d = dist(e.touches);
  const [mx, my] = mid(e.touches);
  cancelAnimationFrame(pinchFrame);
  pinchFrame = requestAnimationFrame(() => {
    // Two-finger drag also pans
    scroller.scrollLeft -= mx - pinch.mx;
    scroller.scrollTop -= my - pinch.my;
    pinch.mx = mx; pinch.my = my;
    setZoom(pinch.z * (d / pinch.d), mx, my);
  });
}, { passive: false });

scroller.addEventListener("touchend", (e) => { if (e.touches.length < 2) pinch = null; });
scroller.addEventListener("touchcancel", () => { pinch = null; });
// iOS Safari fires its own gesture events — block them so only the map zooms
["gesturestart", "gesturechange"].forEach((t) => scroller.addEventListener(t, (e) => e.preventDefault()));

// Desktop: click-and-drag to pan (a short click still selects a spot)
let drag = null;
scroller.addEventListener("pointerdown", (e) => {
  if (e.pointerType !== "mouse" || e.button !== 0) return;
  drag = { x: e.clientX, y: e.clientY, l: scroller.scrollLeft, t: scroller.scrollTop, moved: false };
});
window.addEventListener("pointermove", (e) => {
  if (!drag) return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  if (!drag.moved && Math.hypot(dx, dy) < 5) return;
  drag.moved = true;
  scroller.classList.add("dragging");
  scroller.scrollLeft = drag.l - dx;
  scroller.scrollTop = drag.t - dy;
});
window.addEventListener("pointerup", () => {
  if (drag && drag.moved) {
    // swallow the click that follows a drag so it doesn't open the save sheet
    const swallow = (ev) => { ev.stopPropagation(); ev.preventDefault(); };
    window.addEventListener("click", swallow, { capture: true, once: true });
    setTimeout(() => window.removeEventListener("click", swallow, { capture: true }), 50);
  }
  drag = null;
  scroller.classList.remove("dragging");
});

// Desktop: Ctrl + wheel or trackpad pinch
scroller.addEventListener("wheel", (e) => {
  if (!e.ctrlKey) return;
  e.preventDefault();
  setZoom(zoomLevel * Math.exp(-e.deltaY * 0.01), e.clientX, e.clientY);
}, { passive: false });

// ── Portrait toggle (remembered) ──
// Portrait rotates the map 90° clockwise: Grant Line on the right, building on the left.
const toggleBtn = $("view-toggle");
const savedView = localStorage.getItem(VIEW_KEY);
let isPortrait = savedView ? savedView === "portrait" : window.innerWidth <= 700;
function applyView() {
  lotEl.classList.toggle("portrait", isPortrait);
  toggleBtn.textContent = isPortrait ? "🖥️ Landscape View" : "📱 Portrait View";
}
toggleBtn.addEventListener("click", () => {
  isPortrait = !isPortrait;
  localStorage.setItem(VIEW_KEY, isPortrait ? "portrait" : "landscape");
  applyView();
  fitZoom();
});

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
render();
syncQuickPick(load());
refreshTimes();
if (zoomLevel) { lotEl.style.zoom = zoomLevel; } else { fitZoom(); }
// Open centered on your car if saved, otherwise on the main entrance
setTimeout(() => (load() ? find(false) : centerEntrance(false)), 150);

// ── Ambient animation (skipped for reduced-motion users, paused in background) ──
if (!reduceMotion) {
  for (let i = 0; i < 15; i++) {
    const p = el("div", "particle");
    p.style.left = Math.random() * 100 + "vw";
    p.style.animationDuration = (6 + Math.random() * 10) + "s";
    p.style.animationDelay = (Math.random() * 10) + "s";
    p.style.opacity = 0.2 + Math.random() * 0.4;
    document.body.appendChild(p);
  }

  // Traffic on Grant Line Rd (westbound in the north lane, eastbound in the south lane)
  const CARS = ["🚗", "🚙", "🛻", "🚕", "🚐"];
  const spawnCar = () => {
    const road = lot.querySelector(".grant-line");
    if (!road || document.hidden) return;
    const w = road.clientWidth, h = road.clientHeight;
    if (!w || !h) return;
    const car = el("div", "driving-car", CARS[Math.floor(Math.random() * CARS.length)]);
    road.appendChild(car);
    const east = Math.random() > 0.5;
    const flip = east ? " scaleX(-1)" : "";
    const dur = 6000 + Math.random() * 4000;
    let frames;
    if (isPortrait) {
      // Road is vertical; north is to the right, west is up
      car.style.left = (east ? 4 : w - 22) + "px";
      const s = east ? -24 : h + 24, e = east ? h + 24 : -24;
      frames = [{ transform: `translateY(${s}px) rotate(90deg)${flip}` }, { transform: `translateY(${e}px) rotate(90deg)${flip}` }];
    } else {
      car.style.top = (east ? h - 20 : 2) + "px";
      const s = east ? -24 : w + 24, e = east ? w + 24 : -24;
      frames = [{ transform: `translateX(${s}px)${flip}` }, { transform: `translateX(${e}px)${flip}` }];
    }
    car.animate(frames, { duration: dur, easing: "linear", fill: "forwards" }).onfinish = () => car.remove();
  };
  (function carLoop() { spawnCar(); setTimeout(carLoop, 1500 + Math.random() * 2500); })();
}

// ── Offline support ──
if ("serviceWorker" in navigator && location.protocol === "https:") {
  navigator.serviceWorker.register("sw.js").catch(() => {});
}
