// The Long Table: the app on the phone. It shows what the server (or the sample) says, and sends what the table writes.
// Words are in strings.js, places and questions in places.js, sun and clock arithmetic in core.js, the server calls in api.js.
(function () {
  "use strict";
  // Which copy of the app this is. Shown at the foot of Our table, so a family can tell that an update arrived.
  var APP_VERSION = "2026-12-25.7";
  function $(id) { return document.getElementById(id); }
  function el(tag, className, text) {
    var n = document.createElement(tag);
    if (className) n.className = className;
    if (text !== undefined && text !== null) n.textContent = text;
    return n;
  }
  function add(parent) { for (var i = 1; i < arguments.length; i++) if (arguments[i]) parent.appendChild(arguments[i]); return parent; }

  // ---------- what this phone remembers ----------
  var STORE = "longtable.app", local = { little: false, drafts: {}, revealed: {}, ui: "", used: [], keyAsk: 0, homeAsk: 0 };
  try {
    var saved = JSON.parse(window.localStorage.getItem(STORE) || "null");
    if (saved && typeof saved === "object" && !Array.isArray(saved)) {
      local.little = saved.little === true;
      if (saved.drafts && typeof saved.drafts === "object" && !Array.isArray(saved.drafts)) Object.keys(saved.drafts).slice(0, 60).forEach(function (k) { if (typeof saved.drafts[k] === "string") local.drafts[k] = saved.drafts[k].slice(0, 3000); });
      if (saved.revealed && typeof saved.revealed === "object" && !Array.isArray(saved.revealed)) Object.keys(saved.revealed).slice(0, 2000).forEach(function (k) { local.revealed[k] = 1; });
      if (typeof saved.ui === "string" && Object.prototype.hasOwnProperty.call(STRINGS, saved.ui)) local.ui = saved.ui;
      if (Array.isArray(saved.used)) local.used = saved.used.filter(function (c) { return typeof c === "string" && /^[A-Z0-9]{8}$/.test(c); }).slice(-20);
      local.keyAsk = saved.keyAsk === 1 ? 1 : 0; local.homeAsk = saved.homeAsk === 1 ? 1 : 0;
    }
  } catch (e) { /* start fresh */ }
  var saveTimer = 0;
  function saveNow() { window.clearTimeout(saveTimer); saveTimer = 0; try { window.localStorage.setItem(STORE, JSON.stringify(local)); } catch (e) { /* this visit only */ } }
  function saveLocal() { window.clearTimeout(saveTimer); saveTimer = window.setTimeout(saveNow, 250); }
  // The last answer from the server is kept on the phone, so the app opens at once and still shows the table with no signal.
  var LAST = "longtable.last";
  function keepLast(data) {
    try { var s = JSON.stringify({ who: LTApi.key().slice(0, 12), data: data }); if (s.length < 400000) window.localStorage.setItem(LAST, s); } catch (e) { /* not kept */ }
  }
  function readLast() {
    try {
      var o = JSON.parse(window.localStorage.getItem(LAST) || "null");
      if (o && o.who === LTApi.key().slice(0, 12) && goodData(o.data)) return o.data;
    } catch (e) { /* none */ }
    return null;
  }
  function dropLast() { try { window.localStorage.removeItem(LAST); } catch (e) { /* none */ } }
  function goodData(d) { return !!d && typeof d === "object" && !!d.me && typeof d.me.lang === "string" && Array.isArray(d.links) && Array.isArray(d.dinners) && Array.isArray(d.gifts); }

  var VIEWS = ["tonight", "tables", "book", "our-table"];
  var state = {
    data: null, sig: "", view: "tonight", dirty: false, loading: false, offline: false,
    busy: {}, errors: {}, notes: {}, forms: {}, confirm: {}, photos: {}, photoBusy: {},
    why: {}, folds: {}, top: {}, offWhy: "", offDetail: "", invite: null, joinCode: "", keyShown: false, lost: false, move: null, arrived: {}, lit: {}, scrollTo: "", scrollError: false,
    welcome: { lang: "", measures: "" }
  };
  var zone = LT.viewerZone() || "UTC";
  function ui() {
    if (state.data && Object.prototype.hasOwnProperty.call(STRINGS, state.data.me.lang)) return state.data.me.lang;
    if (local.ui) return local.ui;
    var nav = window.navigator.language || "";
    return /^es\b/i.test(nav) ? "es" : /^ja\b/i.test(nav) ? "ja" : "en";
  }
  function t(key, vars) {
    var lang = ui(), s = Object.prototype.hasOwnProperty.call(STRINGS[lang], key) ? STRINGS[lang][key] : STRINGS.en[key];
    if (typeof s !== "string") return "";
    return s.replace(/\{(\w+)\}/g, function (m, k) { return vars && vars[k] !== undefined && vars[k] !== null ? String(vars[k]) : ""; });
  }
  function errorText(code) { return t("e_" + code) || t("e_server"); }

  // ---------- the map ----------
  var mapEl = $("map"), canvas = $("mapCanvas"), layer = $("mapLayer");
  var STRETCH = 1.25, NIGHT = [76, 87, 153], DAY = [232, 220, 169], FLAME = [255, 180, 58];
  function mix(a, b, f) { return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f]; }
  function drawMap(now) {
    var w = mapEl.clientWidth;
    if (!w || w < 20 || !canvas.getContext) return;
    var h = w * (MAP.rows * STRETCH) / MAP.cols, dpr = Math.min(window.devicePixelRatio || 1, 3), ctx = canvas.getContext("2d");
    if (!ctx) return;
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, w, h);
    var px = w / MAP.cols, py = h / MAP.rows, r = Math.max(0.55, Math.min(px, py) * 0.36), sun = LT.sunAt(now), glow = [], c, row;
    for (c = 0; c < MAP.cols; c++) {
      glow[c] = LT.tableGlow(LT.longitudeHour(-180 + (c + 0.5) * 360 / MAP.cols, now));
    }
    for (row = 0; row < MAP.rows; row++) {
      var lat = MAP.latTop - (row + 0.5) * (MAP.latTop - MAP.latBot) / MAP.rows, line = LAND[row];
      for (c = 0; c < MAP.cols; c++) {
        var x = (c + 0.5) * px, y = (row + 0.5) * py;
        if (line.charCodeAt(c) !== 35) { ctx.fillStyle = "rgba(180,186,219,0.085)"; ctx.beginPath(); ctx.arc(x, y, r * 0.55, 0, 6.2832); ctx.fill(); continue; }
        var s = LT.sunHeight(lat, -180 + (c + 0.5) * 360 / MAP.cols, sun), d = Math.max(0, Math.min(1, (s + 0.1) / 0.2));
        d = d * d * (3 - 2 * d);
        var col = mix(mix(NIGHT, DAY, d), FLAME, 0.9 * glow[c]);
        ctx.fillStyle = "rgb(" + (col[0] | 0) + "," + (col[1] | 0) + "," + (col[2] | 0) + ")";
        ctx.beginPath(); ctx.arc(x, y, r * (1 + 0.22 * glow[c]), 0, 6.2832); ctx.fill();
      }
    }
  }
  function placeDot(className, zoneName, key) {
    var at;
    if (LT.isKnownZone(zoneName)) at = key ? LT.lanternSpot({ id: key, zone: zoneName }) : LT.spot(LT.zones()[zoneName][0], LT.zones()[zoneName][1]);
    else { var c = LT.zoneCoord(zoneName, new Date()); at = LT.spot(c[0], c[1]); }
    var dot = el("i", className);
    dot.style.left = at.x + "%"; dot.style.top = at.y + "%";
    return dot;
  }
  var layerSig = "";
  function drawLayer() {
    var myZone = state.data ? state.data.me.zone : zone, parts = [myZone], seats = [], lanterns = [], now = Date.now();
    if (state.data) {
      state.data.links.forEach(function (l) { if (l.other) seats.push([l.other.zone, l.id]); });
      state.data.gifts.forEach(function (g) {
        if (!g.incoming || g.kind !== "wish" || now - g.at > 7 * 86400000) return;
        var d = state.data.dinners.filter(function (x) { return x.id === g.dinner; })[0];
        if (d && d.other) lanterns.push([d.other.zone, g.id]);
      });
    }
    var sig = JSON.stringify([myZone, seats, lanterns]);
    if (sig === layerSig) return;
    layerSig = sig;
    while (layer.firstChild) layer.removeChild(layer.firstChild);
    layer.appendChild(placeDot("here", myZone));
    seats.forEach(function (s) { layer.appendChild(placeDot("seat", s[0], s[1])); });
    lanterns.forEach(function (s) { layer.appendChild(placeDot("lantern", s[0], s[1])); });
  }
  // A place in the language of the screen. Names we have no translation for stay as they are.
  function cityName(en) { var map = typeof PLACE_NAMES === "object" && PLACE_NAMES ? PLACE_NAMES[ui()] : null; return (map && Object.prototype.hasOwnProperty.call(map, en) && map[en]) || en; }
  // Only a city from the app's own list is ever written on the screen. A zone we do not list is shown as the listed city in the
  // same part of the world that keeps the same clock, so a small town's name never appears and nothing typed elsewhere can.
  var listed = null, nearCache = Object.create(null);
  function placeName(zoneName) {
    if (!listed) { listed = Object.create(null); CITIES.forEach(function (c) { if (!listed[c[1]]) listed[c[1]] = c[0]; if (c[2] && !listed[c[2]]) listed[c[2]] = c[0]; }); }
    if (typeof zoneName !== "string" || !LT.isKnownZone(zoneName)) return "";
    if (listed[zoneName]) return cityName(listed[zoneName]);
    if (nearCache[zoneName] === undefined) {
      var now = new Date(), here = LT.clockIn(zoneName, now), area = zoneName.split("/")[0], found = "", any = "";
      if (here) CITIES.forEach(function (c) {
        var there = LT.clockIn(c[1], now);
        if (!there || Math.abs(there.hours - here.hours) > 0.01) return;
        if (!found && c[1].split("/")[0] === area) found = c[0];
        if (!any) any = c[0];
      });
      nearCache[zoneName] = found || any;
    }
    return nearCache[zoneName] ? cityName(nearCache[zoneName]) : "";
  }
  function thereLine(other, shortClock) {
    var place = placeName(other.zone), clock = clockThere(other.zone) || shortClock;
    return place ? t("table_there", { place: place, time: clock.time, moment: clock.moment }) : t("table_there_plain", { time: clock.time, moment: clock.moment });
  }
  function renderNow(now) {
    var names = [], line = "";
    // once a family is across the table, the line under the map is about them
    var near = state.data && state.data.links.filter(function (l) { return l.other; })[0];
    if (near) { var c = clockThere(near.other.zone); if (c) line = t("now_table", { time: c.time, name: near.other.name, moment: c.moment }); }
    if (!line) {
      try { names = LT.cityMoments(now).table.map(function (c) { return cityName(c.name); }); } catch (e) { names = []; }
      line = names.length ? t("now_dinner", { places: placeList(names, 3) }) : t("now_fallback");
    }
    if ($("nowLine").textContent !== line) $("nowLine").textContent = line;
    canvas.setAttribute("aria-label", t("map_label") + " " + line);
  }
  // A short list of place names, written the way this language writes lists.
  function placeList(names, max) {
    var sep = t("list_sep");
    if (names.length <= 1) return names[0] || "";
    if (names.length <= max) return t("list_and", { a: names.slice(0, -1).join(sep), b: names[names.length - 1] });
    return t("list_more", { list: names.slice(0, max).join(sep), n: names.length - max });
  }
  function clockThere(zoneName, short) {
    var now = new Date(), c = LT.clockIn(zoneName, now);
    if (!c) return null;
    var time = "";
    try { time = new Intl.DateTimeFormat(ui(), { timeZone: zoneName, hour: "numeric", minute: "2-digit" }).format(now); } catch (e) { time = c.h + ":" + (c.m < 10 ? "0" : "") + c.m; }
    return { time: time, moment: t((short ? "ms_" : "m_") + LT.momentAt(c.hours).key) };
  }
  function dateText(ms) {
    try { return new Intl.DateTimeFormat(ui(), { weekday: "long", month: "long", day: "numeric", year: "numeric" }).format(new Date(ms)); } catch (e) { return new Date(ms).toDateString(); }
  }

  // ---------- photos ----------
  // A plate is cropped to a square around its middle, so only the plate goes, and every table's photo has the same frame.
  function readPhoto(file, square) {
    return new Promise(function (resolve, reject) {
      if (!file || !/^image\//.test(file.type || "image/")) return reject({ code: "bad_photo" });
      var url;
      try { url = window.URL.createObjectURL(file); } catch (e) { return reject({ code: "bad_photo" }); }
      var img = new Image();
      img.onload = function () {
        try {
          var w = img.naturalWidth, h = img.naturalHeight;
          if (!w || !h) throw new Error("empty");
          var side = Math.min(w, h), sx = square ? (w - side) / 2 : 0, sy = square ? (h - side) / 2 : 0, sw = square ? side : w, sh = square ? side : h;
          var scale = Math.min(1, (square ? 800 : 1024) / Math.max(sw, sh)), c = document.createElement("canvas");
          c.width = Math.max(1, Math.round(sw * scale)); c.height = Math.max(1, Math.round(sh * scale));
          var ctx = c.getContext("2d");
          ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height);
          ctx.drawImage(img, sx, sy, sw, sh, 0, 0, c.width, c.height);
          var q = 0.82, out = c.toDataURL("image/jpeg", q);
          while (out.length > 500000 && q > 0.35) { q -= 0.12; out = c.toDataURL("image/jpeg", q); }
          window.URL.revokeObjectURL(url);
          if (out.indexOf("data:image/jpeg;base64,") !== 0 || out.length > 590000) return reject({ code: "bad_photo" });
          resolve(out.slice(23));
        } catch (e) { window.URL.revokeObjectURL(url); reject({ code: "bad_photo" }); }
      };
      img.onerror = function () { window.URL.revokeObjectURL(url); reject({ code: "bad_photo" }); };
      img.src = url;
    });
  }
  function photoImg(id, alt, className) {
    var img = el("img", className);
    img.alt = alt;
    LTApi.photoUrl(id).then(function (url) { img.src = url; }, function (e) {
      if (!img.parentNode) return;
      // The photo is safe on the server but did not reach this device. Say so in its place, and let one tap ask again.
      // (A photo that is truly gone, or the sample, is simply not shown. Nothing is drawn in its place.)
      var gone = !LTApi.live || (e && e.code === "not_found"), isPlate = /\bplate\b/.test(className || "");
      if (gone) { img.hidden = true; return; }
      var d = el("button", (className ? className + " " : "") + (isPlate ? "plain" : "") + " unloaded");
      d.type = "button"; d.textContent = t("photo_unloaded"); d.setAttribute("aria-label", alt + ". " + t("photo_unloaded")); d.addEventListener("click", function () { render(true); });
      img.parentNode.replaceChild(d, img);
    });
    return img;
  }
  // A button that opens the phone's camera or photo library, with a round preview of what was chosen.
  function photoPicker(key, addLabel, square, quiet) {
    var box = el("div", "field" + (quiet ? " photorow" : "")), input = el("input", "visually-hidden"), has = !!state.photos[key];
    input.type = "file"; input.accept = "image/*"; input.id = "file-" + key; input.tabIndex = -1; input.setAttribute("aria-hidden", "true");
    input.addEventListener("change", function () {
      var file = input.files && input.files[0];
      if (!file) return;
      state.photoBusy[key] = true; delete state.errors[key]; render(true);
      readPhoto(file, square).then(function (b64) { state.photos[key] = b64; }, function (e) { state.errors[key] = (e && e.code) || "bad_photo"; })
        .then(function () { delete state.photoBusy[key]; render(true); });
    });
    box.appendChild(input);
    if (has) {
      var img = el("img", square ? (quiet ? "plate small" : "plate") : "drawing"); img.alt = t("plate_alt_mine"); img.src = "data:image/jpeg;base64," + state.photos[key];
      box.appendChild(img);
    }
    var row = el("div", "row"), pick = button("pick-" + key, state.photoBusy[key] ? t("photo_working") : has ? t("plate_change") : addLabel, quiet && !has ? "btn quiet" : "btn", function () { input.click(); });
    pick.disabled = !!state.photoBusy[key];
    row.appendChild(pick);
    if (has) row.appendChild(button("drop-" + key, t("plate_remove"), "link", function () { delete state.photos[key]; render(true); }));
    box.appendChild(row);
    return box;
  }

  // ---------- small builders ----------
  function button(id, label, className, onClick) {
    var b = el("button", className, label);
    b.type = "button"; b.id = id;
    b.addEventListener("click", onClick);
    return b;
  }
  function errorBox(key) {
    var p = el("p", "error", state.errors[key] ? errorText(state.errors[key]) : "");
    // whoever runs this copy can ask the server for a short reason while trying it out
    if (state.errors[key] && state.why[key]) p.appendChild(el("span", "why", " [" + state.why[key] + "]"));
    p.setAttribute("role", "alert");
    return p;
  }
  function textField(key, labelText, opts) {
    opts = opts || {};
    var wrap = el("div", "field"), id = "f-" + key, label = el("label", null, labelText), input = el(opts.area ? "textarea" : "input", opts.tall ? "tall" : null);
    label.htmlFor = id; input.id = id;
    if (!opts.area) input.type = "text";
    if (opts.max) input.maxLength = opts.max;
    if (opts.lang) input.lang = opts.lang;
    if (opts.invalid) input.setAttribute("aria-invalid", "true");
    if (opts.off) input.disabled = true;
    if (opts.area) input.dir = "auto";
    input.autocomplete = "off";
    input.value = local.drafts[key] || "";
    add(wrap, label, input);
    var counter = null;
    if (opts.max && opts.area) { counter = el("p", "count", (local.drafts[key] || "").length + " / " + opts.max); wrap.appendChild(counter); }
    if (opts.hint) wrap.appendChild(el("p", "hint", opts.hint));
    input.addEventListener("input", function () {
      local.drafts[key] = input.value; saveLocal();
      if (counter) counter.textContent = input.value.length + " / " + opts.max;
    });
    return wrap;
  }
  function draft(key) { return (local.drafts[key] || "").trim(); }
  function clearDrafts(prefix) { Object.keys(local.drafts).forEach(function (k) { if (k.indexOf(prefix) === 0) delete local.drafts[k]; }); saveLocal(); }
  function chips(idPrefix, options, current, onPick) {
    var box = el("div", "chips");
    options.forEach(function (o) {
      var b = button(idPrefix + "-" + o[0], o[1], "chip", function () { onPick(o[0]); });
      b.setAttribute("aria-pressed", current === o[0] ? "true" : "false");
      box.appendChild(b);
    });
    return box;
  }

  // ---------- doing things ----------
  // Runs one call to the server, shows "checking" while it runs, shows the reason if it is refused, then refreshes.
  function act(key, start, onOk) {
    if (state.busy[key]) return;
    state.busy[key] = true; delete state.errors[key]; delete state.notes[key]; delete state.why[key];
    render(true);
    var p;
    try { p = start(); } catch (e) { p = Promise.reject({ code: "server" }); }
    p.then(function (r) {
      delete state.busy[key];
      if (onOk) { try { onOk(r); } catch (e) { /* the refresh below still runs */ } }
      return refresh(true);
    }, function (e) {
      delete state.busy[key];
      state.errors[key] = (e && typeof e.code === "string" && e.code) || "server";
      if (e && typeof e.detail === "string" && e.detail) state.why[key] = e.detail;
      // the answer was lost, but the thing itself may have arrived: look, so the screen shows what is true
      if ((state.errors[key] === "server" || state.errors[key] === "network") && LTApi.hasKey()) window.setTimeout(function () { refresh(false); }, 1500);
      // another tab set or claimed a table while this page stood open: show that table, and write nothing over it
      if (state.errors[key] === "has_table") { delete state.errors[key]; state.loading = true; render(true); refresh(true); return; }
      // the key is never thrown away because of one answer from the server: the family decides
      if (state.errors[key] === "no_table" && key !== "usekey") { delete state.errors[key]; state.lost = true; state.data = null; state.sig = ""; dropLast(); }
      state.scrollError = true;
      render(true);
    });
  }
  var syncing = false, asked = 0, applied = 0, misses = 0;
  function refresh(force) {
    if (!LTApi.hasKey()) { state.data = null; state.loading = false; render(force); return Promise.resolve(); }
    if (syncing && !force) return Promise.resolve();
    syncing = true;
    var mine = ++asked;
    return LTApi.sync().then(function (data) {
      syncing = false;
      if (mine < applied || !goodData(data)) return;          // an older answer never replaces a newer one
      applied = mine; misses = 0;
      var sig = JSON.stringify([data.me, data.links, data.dinners, data.gifts]), first = !state.sig;
      var changed = sig !== state.sig || state.offline || state.loading || state.lost;
      state.data = data; state.sig = sig; state.offline = false; state.loading = false; state.lost = false;
      // their answer has just landed: bring it into view once, unless someone is typing
      data.dinners.forEach(function (d) {
        if (d.state !== "done" || !d.theirs || d.reported || local.revealed[d.id] || state.arrived[d.id]) return;
        state.arrived[d.id] = 1;
        if (!first) say(t("arrived_live", { name: nameOf(d.other) }));
        if (!first && state.view === "tonight" && !fieldFocused()) state.scrollTo = "d-" + d.id;
      });
      if (changed) keepLast(data);
      if (changed || force) render(force);
      pushCheck();
    }, function (e) {
      syncing = false;
      if (mine < applied) return;
      // This device's key no longer opens the table (it was signed out, or the table is gone). What it last saw is another
      // family's words too, so it is forgotten here. The key itself stays until the family decides.
      if (e && e.code === "no_table") { state.lost = true; state.loading = false; state.data = null; state.sig = ""; dropLast(); render(true); return; }
      // One missed answer happens on any phone: a tunnel, a lift, the app coming back from the background. Ask once more
      // in a few seconds before telling the family anything. A page that has had no answer at all yet says so at once.
      misses += 1;
      if (misses === 1 && applied > 0 && !state.loading && !state.offline) {
        window.setTimeout(function () { if (!document.hidden) refresh(false); }, 4000);
        if (force) render(true);
        return;
      }
      // no signal, or the server is down: keep showing what the phone last saw, and never fall back to "set your table"
      var was = state.offline || state.loading, why = e && e.code === "network" ? "network" : "server", told = state.offWhy;
      state.offline = true; state.loading = false; state.offWhy = why; state.offDetail = e && typeof e.detail === "string" ? e.detail : "";
      if (force || !was || told !== why) render(force);
      // while the server is not answering, ask a little more often than usual, so the table comes back soon after it does
      window.setTimeout(function () { if (state.offline && !document.hidden) refresh(false); }, 8000);
    });
  }
  function leaveTable() { LTApi.forget(); dropLast(); state.data = null; state.sig = ""; state.offline = false; state.loading = false; state.lost = false; render(true); }
  function go(view) {
    // settings a family started to change and did not save are dropped when they leave, so the screen always starts from what is true
    if (state.view === "our-table" && view !== "our-table") { delete state.forms.table; delete local.drafts["t-name"]; saveLocal(); }
    if (view !== "our-table") { state.folds = {}; state.keyShown = false; state.move = null; }
    state.view = view; state.notes = {};
    try { if (window.location.hash !== "#" + view) window.location.hash = view; } catch (e) { /* the view still changes */ }
    render(true);
    try { window.scrollTo(0, 0); } catch (e) { /* fine */ }
    refresh(false);                                   // tapping a tab also checks for anything new
  }
  // One quiet line that screen readers speak when something changes without the family having pressed anything.
  function say(words) { var live = $("live"); if (live) { live.textContent = ""; window.setTimeout(function () { live.textContent = words; }, 60); } }
  function shown(id) { return !!local.revealed[id]; }
  function reveal(id) { local.revealed[id] = 1; saveLocal(); render(true); }
  function linkOf(d) { return state.data.links.filter(function (l) { return l.id === d.link; })[0] || null; }
  function giftsOf(d) { return state.data.gifts.filter(function (g) { return g.dinner === d.id; }); }
  function nameOf(other) { return other ? other.name : t("dinner_gone"); }
  function questionText(index) {
    var lang = Object.prototype.hasOwnProperty.call(QUESTION_TEXT, ui()) ? ui() : "en", q = QUESTION_TEXT[lang][index] || QUESTION_TEXT[lang][0];
    return local.little ? q.k : q.q;
  }

  // ---------- setting the table ----------
  function viewWelcome() {
    var v = el("div"), w = state.welcome, bad = state.errors.create;
    if (!w.lang) w.lang = ui();
    if (!w.measures) w.measures = /-US$/i.test(window.navigator.language || "") ? "us" : "metric";
    add(v, el("h2", null, t("welcome_title")), el("p", "quiet", t("welcome_lead")));
    var invited = LTApi.live ? !!draft("w-invite") : !!state.joinCode;
    if (invited || state.notes.moved) { var note = el("p", "status", t(state.notes.moved ? "welcome_code_moved" : "welcome_invited")); note.id = "invitedNote"; note.setAttribute("role", "status"); v.appendChild(note); }
    var nameField = textField("w-name", t("welcome_name"), { max: 40, hint: t("welcome_name_hint"), invalid: !!bad && bad !== "adult_needed" && bad !== "bad_invite" });
    v.appendChild(nameField);
    if (LTApi.live) v.appendChild(textField("w-invite", t("welcome_invite_label"), { max: 12, hint: t("welcome_invite_hint"), invalid: bad === "bad_invite" }));
    var check = el("div", "check"), box = el("input"), boxLabel = el("label", null, t("welcome_adult"));
    box.type = "checkbox"; box.id = "f-adult"; box.checked = !!w.adult; boxLabel.htmlFor = "f-adult";
    if (bad === "adult_needed") box.setAttribute("aria-invalid", "true");
    box.addEventListener("change", function () { w.adult = box.checked; });
    add(check, box, boxLabel); v.appendChild(check);
    v.appendChild(errorBox("create"));
    var row = el("div", "row"), goBtn = button("b-set", state.busy.create ? t("starting") : t("welcome_go"), "btn go wide", function () {
      if (!draft("w-name")) { state.errors.create = "too_short"; state.scrollError = true; render(true); return; }
      if (!w.adult) { state.errors.create = "adult_needed"; state.scrollError = true; render(true); return; }
      var code = LTApi.live ? codeOnly(draft("w-invite")) : state.joinCode, missed = "";
      if (code && code.length !== 8) { state.errors.create = "bad_invite"; state.scrollError = true; render(true); return; }
      act("create", function () {
        return LTApi.createTable({ name: draft("w-name"), lang: w.lang, zone: zone, measures: w.measures, adult: true }).then(function (r) {
          if (!code) return r;
          // they came by an invitation: ask to sit down right away, so there is no second button to find
          return LTApi.accept(code).then(function (a) { usedCode(code); state.notes.join = t("asked", { name: a && a.other ? a.other.name : "" }); return r; },
            function (e) { missed = (e && typeof e.code === "string" && e.code) || "server"; return r; });
        });
      }, function () {
        clearDrafts("w-"); delete state.notes.moved;
        // the table is set, but the invitation did not go through: say so where the invitation box is, with the code still in it
        if (missed) { local.drafts["j-code"] = prettyCode(code); state.errors.join = missed; state.scrollTo = "joinBlock"; }
        else clearDrafts("j-");
        local.ui = Object.prototype.hasOwnProperty.call(STRINGS, w.lang) ? w.lang : local.ui; if (LTApi.live) local.keyAsk = 1; saveLocal();
        state.view = code ? "tables" : "tonight";
        try { window.history.replaceState(null, "", "#" + state.view); window.scrollTo(0, 0); } catch (e) { /* fine */ }
      });
    });
    goBtn.disabled = !!state.busy.create;
    var nameInput = nameField.querySelector("input");
    if (nameInput) nameInput.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); goBtn.click(); } });
    add(row, goBtn); v.appendChild(row);
    var langWrap = el("div", "field"), langLabel = el("label", null, t("welcome_lang")), sel = el("select");
    langLabel.htmlFor = sel.id = "f-lang";
    TABLE_LANGS.forEach(function (l) { var o = el("option", null, l[1]); o.value = l[0]; if (l[0] === w.lang) o.selected = true; sel.appendChild(o); });
    sel.addEventListener("change", function () {
      w.lang = sel.value;
      // a language the screens are not written in yet goes back to the device's own, never stays on the last one picked
      local.ui = Object.prototype.hasOwnProperty.call(STRINGS, w.lang) ? w.lang : ""; saveLocal();
      render(true);
    });
    add(langWrap, langLabel, sel, el("p", "hint", t("welcome_lang_note")));
    v.appendChild(langWrap);
    if (LTApi.live) {
      var k = el("div", "block");
      add(k, el("h3", null, t("welcome_have_key")), el("p", "quiet", t("welcome_have_key_lead")), textField("w-key", t("welcome_key_label"), { invalid: !!state.errors.usekey }), errorBox("usekey"));
      var kr = el("div", "row"), kb = button("b-usekey", t("welcome_key_go"), "btn", function () {
        var typed = draft("w-key"), code = typed.toUpperCase().replace(/[^A-Z0-9]/g, "");
        var notFound = function (e) { return Promise.reject(e && e.code === "bad_code" ? { code: "bad_move", status: e.status } : e); };
        if (/^[a-f0-9]{32}\.[A-Za-z0-9_-]{20,80}$/.test(typed)) act("usekey", function () { return LTApi.useKey(typed).then(null, notFound); }, function () { clearDrafts("w-"); });
        else if (code.length === 8) act("usekey", function () {
          return LTApi.claim(code).then(null, function (e) {
            // an invitation from another family, typed into the box for moving a table: put it where it belongs
            if (e && e.code === "invite_code") return { moved: true };
            return notFound(e);
          });
        }, function (r) {
          if (!r || !r.moved) { clearDrafts("w-"); return; }
          local.drafts["w-invite"] = prettyCode(code); delete local.drafts["w-key"]; saveLocal();
          state.notes.moved = true; state.scrollTo = "invitedNote"; say(t("welcome_code_moved"));
        });
        else { state.errors.usekey = "bad_move"; render(true); }
      });
      kb.disabled = !!state.busy.usekey;
      add(kr, kb); k.appendChild(kr); v.appendChild(k);
    }
    var rules = el("div", "block");
    add(rules, el("h3", null, t("welcome_rules_title")), el("p", "quiet", t("welcome_rules")));
    v.appendChild(rules);
    var about = aboutBlock(); if (about) v.appendChild(about);
    return v;
  }
  // Who runs this copy of the app, from config.js. Families deserve to know before they set a table.
  function aboutBlock() {
    var a = window.LONGTABLE_ABOUT, str1 = function (x) { return typeof x === "string" ? x.trim().slice(0, 300) : ""; };
    if (!a || typeof a !== "object") return null;
    var who = str1(a.operator), contact = str1(a.contact), privacy = str1(a.privacy);
    if (!who && !contact && !privacy) return null;
    var b = el("div", "block"); b.id = "about";
    b.appendChild(el("h3", null, t("about_title")));
    if (who) b.appendChild(el("p", "quiet", t("about_run_by", { name: who })));
    if (contact) b.appendChild(el("p", "quiet", t("about_contact", { contact: contact })));
    if (/^https:\/\//.test(privacy)) { var p = el("p", "quiet"), link = el("a", null, t("about_privacy")); link.href = privacy; link.rel = "noopener"; link.target = "_blank"; link.style.color = "inherit"; p.appendChild(link); b.appendChild(p); }
    return b;
  }

  // ---------- one dinner ----------
  function saidBlock(title, words, opts) {
    var b = el("div", "said"), w = el("p", "words", words);
    w.dir = "auto";
    add(b, el("h4", null, title), w);
    if (opts && opts.ate) {
      var a = el("p", "ate"); a.dir = "auto";
      add(a, el("b", null, t(opts.mine ? "ate_mine" : "ate_theirs") + t("colon")), document.createTextNode(opts.ate));
      b.appendChild(a);
    }
    if (opts && opts.photo) b.appendChild(photoImg(opts.photo, t(opts.mine ? "plate_alt_mine" : "plate_alt_theirs"), "plate small"));
    var ateWas = opts && opts.ateOriginal && opts.ateOriginal !== opts.ate ? opts.ateOriginal : "";
    if (opts && ((opts.original && opts.original !== words) || ateWas)) {
      var o = el("p", "original"), own = opts.original && opts.original !== words ? opts.original : "";
      add(o, el("b", null, t("in_their_words") + t("colon")), document.createTextNode(own + (own && ateWas ? "\n" : "") + ateWas));
      if (opts.lang) o.lang = opts.lang;
      o.dir = "auto";
      b.appendChild(o);
    }
    return b;
  }
  // One side of the place setting: a photo that was really sent. A table that sent none has no empty plate drawn for it.
  function seat(side, caption, photoId, alt) {
    var f = el("figure", "seat-" + side);
    f.appendChild(photoImg(photoId, alt, "plate"));
    if (caption) f.appendChild(el("figcaption", null, caption));
    return f;
  }
  // Shown once both tables have answered and an adult has opened it: the candle, lit. When both tables sent a photo the two
  // sit either side of it, the way the tables sat. Otherwise a photo stays with its own answer, and nothing stands in for one
  // that was not sent.
  function bothPhotos(d) { return !!(d.mine && d.mine.photo && d.theirs && d.theirs.photo); }
  function setting(d, name) {
    var pair = bothPhotos(d), box = el("div", "setting" + (pair ? "" : " bare"));
    var candle = el("i", "candle lit");
    if (pair) {
      candle.appendChild(el("span", "visually-hidden", t("candle_lit")));
      add(box, seat("mine", t("seat_ours"), d.mine.photo, t("plate_alt_mine")), candle, seat("theirs", name, d.theirs.photo, t("plate_alt_theirs")));
    } else add(box, candle, el("p", "lit-note", t("candle_lit")));
    if (!state.lit[d.id]) { state.lit[d.id] = 1; box.className += " just-lit"; }
    return box;
  }
  function mineSaid(d, withPhoto) { return saidBlock(t("your_answer"), d.mine.text, { mine: true, ate: d.mine.ate, photo: withPhoto ? d.mine.photo : null }); }
  function wordingSwitch(idTail) {
    var seg = el("div", "seg"); seg.setAttribute("role", "group");
    [["grown", false], ["little", true]].forEach(function (o) {
      var b = button("word-" + o[0] + "-" + idTail, t("wording_" + o[0]), null, function () { local.little = o[1]; saveLocal(); render(true); });
      b.setAttribute("aria-pressed", local.little === o[1] ? "true" : "false"); seg.appendChild(b);
    });
    return seg;
  }
  // The first question every pair meets is itself "what did you have for dinner", so the extra line would ask it twice.
  var OPENER_QUESTION = 12;
  function answerForm(d) {
    var f = el("div"), key = "a-" + d.id, ateKey = key + "-ate", busy = !!state.busy[key], askAte = d.question !== OPENER_QUESTION;
    f.appendChild(textField(key, t("answer_label"), { area: true, max: 400, hint: t("answer_hint"), invalid: !!state.errors[key] }));
    if (askAte) f.appendChild(textField(ateKey, t("ate_label"), { max: 80, hint: t("ate_hint") }));
    // the photo is a small extra, and what may be in it is said before it is chosen
    add(f, photoPicker(key, t("plate_add"), true, true), el("p", "hint", t("plate_note")), errorBox(key));
    var row = el("div", "row"), b = button("send-" + d.id, busy ? t("sending") : t("put_on_table"), "btn go wide", function () {
      if (!draft(key)) { state.errors[key] = "empty"; state.scrollError = true; render(true); return; }
      var ate = askAte ? draft(ateKey) : "";
      act(key, function () { return LTApi.answer(d.id, draft(key), state.photos[key] || null, ate); }, function () { clearDrafts(key); delete state.photos[key]; });
    });
    b.disabled = busy || !!state.photoBusy[key];
    add(row, b); f.appendChild(row);
    return f;
  }
  // After our answer is down: a ready message to send the other family any way we like, since the app itself never pings anyone.
  function nudgeRow(d, name) {
    var row = el("div", "row"), key = "n-" + d.id, url = "";
    try { url = window.location.href.split("#")[0] + "#tonight"; } catch (e) { url = ""; }
    var msg = t("turn_message", { url: url });
    row.appendChild(button("nudge-" + d.id, state.notes[key] ? t("invite_copied") : t("turn_button", { name: name }), "btn", function () {
      var copied = function () { state.notes[key] = true; render(true); };
      try {
        if (window.navigator.share) { window.navigator.share({ text: msg }).catch(function () { /* they closed the sheet */ }); return; }
        window.navigator.clipboard.writeText(msg).then(copied, function () { state.notes[key + "f"] = true; render(true); });
      } catch (e) { state.notes[key + "f"] = true; render(true); }
    }));
    endDinner(row, d, "cancel_dinner");
    var wrap = el("div"); wrap.appendChild(row);
    if (pushCan() && push.state === "off") {
      // the moment a family most wants to know: offer it here, once they are waiting
      var prow = el("div", "row"), pb = button("notify-" + d.id, t("push_ask"), "link", function () { pushEnable("p-" + d.id); });
      pb.disabled = !!state.busy["p-" + d.id];
      prow.appendChild(pb); add(wrap, prow, errorBox("p-" + d.id));
    } else if (pushCan() && push.state === "on") wrap.appendChild(el("p", "hint", t("push_will")));
    if (state.notes[key + "f"]) { var ta = el("textarea"); ta.readOnly = true; ta.value = msg; ta.id = "f-nudge-" + d.id; ta.setAttribute("aria-label", t("code_fallback")); add(wrap, el("p", "hint", t("code_fallback")), ta); }
    wrap.appendChild(errorBox("x-" + d.id));
    return wrap;
  }
  function allergenLine(list) {
    var names = (list || []).map(function (a) { return t("a_" + a) || a; }).filter(Boolean);
    return (names.length ? t("recipe_allergens", { list: names.join(t("list_sep")) }) + " " : "") + t("recipe_check");
  }
  function listOf(tag, items) { var l = el(tag); (items || []).forEach(function (x) { if (typeof x === "string") l.appendChild(el("li", null, x)); }); return l; }
  function str(v) { return typeof v === "string" ? v : ""; }
  // One gift, as the table that received it or the table that gave it sees it.
  function giftBox(g, name) {
    var box = el("div", "gift"), what = t("what_" + g.kind), b = g.body && typeof g.body === "object" ? g.body : {};
    box.id = "g-" + g.id;
    box.appendChild(el("h4", null, g.incoming ? t("gift_from", { name: name, what: what }) : t("gift_left", { what: what, name: name })));
    if (g.incoming && !shown("g:" + g.id)) {
      // everything another family sends waits for an adult, not only the answer
      var gate = el("div", "row");
      gate.appendChild(button("open-" + g.id, t("open_it"), "btn go", function () { reveal("g:" + g.id); }));
      add(box, el("p", "hint", t("adult_first")), gate);
      return box;
    }
    if (g.kind === "recipe") {
      box.appendChild(el("p", "dish", str(b.title)));
      if (g.incoming) {
        if (str(b.intro)) box.appendChild(el("p", "quiet", b.intro));
        if (Array.isArray(b.ingredients) && b.ingredients.length) add(box, el("h5", null, t("recipe_ingredients")), listOf("ul", b.ingredients));
        if (Array.isArray(b.steps) && b.steps.length) add(box, el("h5", null, t("recipe_steps")), listOf("ol", b.steps));
        if (Array.isArray(b.swaps) && b.swaps.length) add(box, el("h5", null, t("recipe_swaps")), listOf("ul", b.swaps));
        var al = allergenLine(b.allergens);
        if (al) box.appendChild(el("p", "note small", al));
        box.appendChild(cookedArea(g, name));
      } else if (str(b.text) && !g.cooked) {
        var own = el("p", "words", b.text); own.style.whiteSpace = "pre-line"; own.style.marginTop = "0.375rem"; own.dir = "auto"; box.appendChild(own);
      } else if (g.cooked) {
        if (str(b.text)) { var own2 = el("p", "words", b.text); own2.style.whiteSpace = "pre-line"; own2.style.marginTop = "0.375rem"; own2.dir = "auto"; box.appendChild(own2); }
        var r = el("div", "rule");
        r.appendChild(el("p", "warm", t("cooked_in", { name: name, dish: str(b.title) })));
        if (!shown("c:" + g.cooked.id)) {
          var crow = el("div", "row");
          crow.appendChild(button("open-c-" + g.cooked.id, t("see_photo"), "btn go", function () { reveal("c:" + g.cooked.id); }));
          add(r, el("p", "hint", t("adult_first")), crow); box.appendChild(r);
          return box;
        }
        r.appendChild(photoImg(g.cooked.photo, t("cooked_theirs_alt"), "plate"));
        if (g.cooked.reaction) r.appendChild(el("p", "note", t("cooked_replied", { reaction: t("react_" + g.cooked.reaction) })));
        else {
          var ck = "react-" + g.cooked.id;
          add(r, el("p", "note", t("cooked_reply_label")), chips(ck, REACTIONS.map(function (x) { return [x, t("react_" + x)]; }), null, function (x) {
            act(ck, function () { return LTApi.react(g.cooked.id, x); });
          }), errorBox(ck));
        }
        box.appendChild(r);
      }
    } else if (g.kind === "word") {
      box.appendChild(el("p", "bigword", str(b.word)));
      if (str(b.say)) box.appendChild(el("p", "warm", t("word_say", { say: b.say })));
      box.appendChild(el("p", null, str(b.meaning)));
    } else if (g.kind === "custom") {
      var c = el("p", "words", str(b.text)); c.style.whiteSpace = "pre-line"; c.style.marginTop = "0.375rem"; c.dir = "auto"; box.appendChild(c);
    } else if (g.kind === "drawing") {
      if (g.photo) box.appendChild(photoImg(g.photo, t("gift_drawing"), "drawing"));
    } else if (g.kind === "wish") {
      var w = el("p", "wishline"); add(w, el("i"), document.createTextNode(t("wish_" + str(b.wish)))); box.appendChild(w);
    }
    return box;
  }
  function cookedArea(g, name) {
    var r = el("div", "rule"), key = "c-" + g.id;
    if (g.cooked) {
      add(r, photoImg(g.cooked.photo, t("cooked_yours_alt"), "plate small"), el("p", "note", t("cooked_sent", { name: name })));
      if (g.cooked.reaction) r.appendChild(el("p", "warm", t("cooked_their_reply", { name: name, reaction: t("react_" + g.cooked.reaction) })));
      return r;
    }
    if (!state.forms[key]) { r.appendChild(button("cook-" + g.id, t("cooked_button"), "btn", function () { state.forms[key] = true; render(true); })); return r; }
    r.appendChild(photoPicker(key, t("cooked_add"), true));
    var row = el("div", "row"), busy = !!state.busy[key];
    var send = button("cooksend-" + g.id, busy ? t("sending") : t("cooked_send", { name: name }), "btn go", function () {
      if (!state.photos[key]) { state.errors[key] = "bad_photo"; render(true); return; }
      act(key, function () { return LTApi.cooked(g.id, state.photos[key]); }, function () { delete state.photos[key]; delete state.forms[key]; });
    });
    send.disabled = busy || !state.photos[key] || !!state.photoBusy[key];
    add(row, send, button("cookno-" + g.id, t("gift_cancel"), "link", function () { delete state.forms[key]; delete state.photos[key]; delete state.errors[key]; render(true); }));
    add(r, errorBox(key), row);
    return r;
  }
  function giftForm(d, name) {
    var key = "g-" + d.id, form = state.forms[key], box = el("div", "rule");
    if (!form) {
      add(box, button("gift-" + d.id, t("gift_title"), "btn", function () { state.forms[key] = { kind: null }; render(true); }), el("p", "hint", t("gift_lead", { name: name })));
      return box;
    }
    add(box, el("h4", null, t("gift_title")), el("p", "hint", t("gift_lead", { name: name })),
      chips("gk-" + d.id, GIFT_KINDS.map(function (k) { return [k, t("gift_" + k)]; }), form.kind, function (k) { form.kind = k; delete state.errors[key]; render(true); }));
    var payload = null;
    if (form.kind === "recipe") {
      add(box, textField(key + "-title", t("gift_recipe_title"), { max: 80 }), textField(key + "-text", t("gift_recipe_text"), { area: true, tall: true, max: 2500, hint: t("gift_recipe_hint") }));
      payload = function () { return draft(key + "-title") && draft(key + "-text") ? { kind: "recipe", title: draft(key + "-title"), text: draft(key + "-text") } : null; };
    } else if (form.kind === "word") {
      add(box, textField(key + "-word", t("gift_word_word"), { max: 40 }), textField(key + "-meaning", t("gift_word_meaning"), { max: 160 }));
      payload = function () { return draft(key + "-word") && draft(key + "-meaning") ? { kind: "word", word: draft(key + "-word"), meaning: draft(key + "-meaning") } : null; };
    } else if (form.kind === "custom") {
      box.appendChild(textField(key + "-custom", t("gift_custom_text"), { area: true, max: 400 }));
      payload = function () { return draft(key + "-custom") ? { kind: "custom", text: draft(key + "-custom") } : null; };
    } else if (form.kind === "drawing") {
      add(box, photoPicker(key, t("gift_drawing_add"), false), el("p", "hint", t("gift_drawing_note")));
      payload = function () { return state.photos[key] ? { kind: "drawing", photo: state.photos[key] } : null; };
    } else if (form.kind === "wish") {
      var f = el("div", "field");
      add(f, el("p", "label", t("gift_wish_label")), chips("gw-" + d.id, WISHES.map(function (w) { return [w.key, t("wish_" + w.key)]; }), form.wish || null, function (w) { form.wish = w; render(true); }));
      box.appendChild(f);
      payload = function () { return form.wish ? { kind: "wish", wish: form.wish } : null; };
    }
    var row = el("div", "row"), busy = !!state.busy[key];
    if (form.kind) {
      var send = button("giftsend-" + d.id, busy ? t("sending") : t("gift_send"), "btn go", function () {
        var p = payload();
        if (!p) { state.errors[key] = form.kind === "drawing" ? "no_drawing" : form.kind === "wish" ? "pick_wish" : "empty"; render(true); return; }
        act(key, function () { return LTApi.gift(d.id, p); }, function () { clearDrafts(key); delete state.photos[key]; delete state.forms[key]; });
      });
      send.disabled = busy || !!state.photoBusy[key];
      row.appendChild(send);
    }
    row.appendChild(button("giftno-" + d.id, t("gift_cancel"), "link", function () { delete state.forms[key]; delete state.errors[key]; render(true); }));
    add(box, errorBox(key), row);
    return box;
  }
  // Either table can end an open dinner: after answering ("End this dinner") or before ("Skip this question").
  function endDinner(row, d, label) {
    if (state.confirm["x-" + d.id]) {
      add(row, button("cancelyes-" + d.id, t(label === "skip_question" ? "skip_yes" : "cancel_yes"), "btn stop", function () { act("x-" + d.id, function () { return LTApi.cancel(d.id); }, function () { delete state.confirm["x-" + d.id]; }); }),
        button("cancelno-" + d.id, t(label === "skip_question" ? "skip_no" : "cancel_no"), "link", function () { delete state.confirm["x-" + d.id]; render(true); }));
    } else row.appendChild(button("cancel-" + d.id, t(label), "link", function () { state.confirm["x-" + d.id] = true; render(true); }));
  }
  function openUntil(d) {
    if (!d.closes_at) return null;
    var day = "";
    try { day = new Intl.DateTimeFormat(ui(), { weekday: "long" }).format(new Date(d.closes_at)); } catch (e) { day = ""; }
    return day ? el("p", "hint", t("open_until", { day: day })) : null;
  }
  function keepBlock(link, name) {
    var box = el("div", "rule"), key = "k-" + link.id;
    if (link.kept) { box.appendChild(el("p", "warm", t("keep_mutual", { name: name }))); return box; }
    if (link.keep) {
      add(box, el("p", "warm", t("keep_yes_done")), button("unkeep-" + link.id, t("keep_undo"), "link", function () { act(key, function () { return LTApi.keep(link.id, false); }); }));
    } else {
      add(box, el("h4", null, t("keep_title", { name: name })), el("p", "hint", t("keep_lead")));
      var row = el("div", "row"), b = button("keep-" + link.id, t("keep_yes"), "btn", function () { act(key, function () { return LTApi.keep(link.id, true); }); });
      b.disabled = !!state.busy[key];
      add(row, b); box.appendChild(row);
    }
    box.appendChild(errorBox(key));
    return box;
  }
  // key: where on the screen this is. send(reason): the call. A report covers everything that table has sent.
  function reportBlock(key, name, send) {
    var box = el("div"), c = state.confirm[key];
    if (!c) { box.className = "quietrow"; box.appendChild(button("report-" + key, t("report_link"), "link", function () { state.confirm[key] = { reason: null }; render(true); })); return box; }
    box.className = "rule";
    add(box, el("h4", null, t("report_title")), el("p", "hint", t("report_lead", { name: name })),
      chips("rr-" + key, REPORT_REASONS.map(function (r) { return [r, t("report_" + r)]; }), c.reason, function (r) { c.reason = r; render(true); }), errorBox("r-" + key));
    var row = el("div", "row"), b = button("reportsend-" + key, t("report_send"), "btn stop", function () {
      if (!c.reason) return;
      act("r-" + key, function () { return send(c.reason); }, function () { delete state.confirm[key]; state.notes.reported = true; try { window.scrollTo(0, 0); } catch (e) { /* fine */ } });
    });
    b.disabled = !!state.busy["r-" + key] || !c.reason;
    add(row, b, button("reportno-" + key, t("report_cancel"), "link", function () { delete state.confirm[key]; render(true); }));
    box.appendChild(row);
    return box;
  }
  // The whole of one dinner. full: with the forms for answering, gifts and keeping. bare: inside a book row, which already shows the question.
  function dinnerCard(d, full, bare) {
    var card = el(bare ? "div" : "article", bare ? null : "card"), name = nameOf(d.other), link = linkOf(d), open = d.state === "open";
    card.id = "d-" + d.id;
    if (!bare) {
      var fresh = open && Date.now() - d.created_at < 18 * 3600000;
      var who = !d.other ? t("question_plain") : fresh ? t("question_for", { name: name }) : open ? t("question_with", { name: name }) : t("date_with", { date: dateText(d.done_at || d.created_at), name: name });
      add(card, el("p", "who", who), el("h3", "question", questionText(d.question)));
      // the two wordings sit right under the question they change
      if (open && !d.mine && full) card.appendChild(wordingSwitch(d.id));
    }
    // every dinner can be reported, open or finished, whether or not the two tables are still linked
    var canReport = !d.reported;
    var reportHere = function () { return reportBlock("d" + d.id, name, function (reason) { return LTApi.report(d.id, reason); }); };
    if (open) {
      if (!d.mine) {
        if (d.theirs_in) card.appendChild(el("p", "note warm", t("they_answered_first", { name: name })));
        if (full) {
          card.appendChild(answerForm(d));
          var skip = el("div", "quietrow"); endDinner(skip, d, "skip_question");
          add(card, openUntil(d), skip, errorBox("x-" + d.id));
        }
      } else {
        card.appendChild(mineSaid(d, true));
        card.appendChild(el("p", "note", t("waiting_for", { name: name })));
        if (full) add(card, openUntil(d), nudgeRow(d, name));
      }
      if (full) card.appendChild(reportHere());
      return card;
    }
    if (d.reported) {
      if (d.mine) card.appendChild(mineSaid(d, true));
      card.appendChild(el("p", "note", t("reported_note"))); return card;
    }
    if (d.state !== "done" || !d.theirs) {
      if (d.mine) card.appendChild(mineSaid(d, true));
      card.appendChild(el("p", "note", d.state === "done" ? t("dinner_gone") : !d.mine && d.theirs_in ? t("dinner_missed", { name: name }) : t("dinner_closed")));
      if (canReport && d.theirs_in) card.appendChild(reportHere());
      return card;
    }
    if (!shown(d.id)) {
      // their answer waits right under the question, where it cannot be missed
      var cover = el("div", "cover");
      add(cover, el("h4", null, t("adult_first_title", { name: name })), el("p", "hint", t("adult_first")));
      var row = el("div", "row");
      row.appendChild(button("read-" + d.id, t("read_it"), "btn go wide", function () { reveal(d.id); }));
      cover.appendChild(row); card.appendChild(cover);
      if (d.mine) card.appendChild(mineSaid(d, true));
      return card;
    }
    card.appendChild(setting(d, name));
    card.appendChild(saidBlock(t("they_said", { name: name }), d.theirs.text, { original: d.theirs.original, lang: d.theirs.original_lang, ate: d.theirs.ate, ateOriginal: d.theirs.ate_original, photo: bothPhotos(d) ? null : d.theirs.photo }));
    if (d.mine) card.appendChild(mineSaid(d, !bothPhotos(d)));
    if (!full) {
      // in the book: recipes that were opened are listed on their own, everything else stays with its dinner
      giftsOf(d).forEach(function (g) { if (g.incoming && g.kind === "recipe" && shown("g:" + g.id)) return; card.appendChild(giftBox(g, name)); });
      if (canReport) card.appendChild(reportHere());
      return card;
    }
    var mineGift = null;
    giftsOf(d).forEach(function (g) { if (g.incoming) card.appendChild(giftBox(g, name)); else mineGift = g; });
    if (mineGift) card.appendChild(giftBox(mineGift, name));
    else if (link) card.appendChild(giftForm(d, name));
    if (link && link.kind === "guest") card.appendChild(keepBlock(link, name));
    if (canReport) card.appendChild(reportHere());
    return card;
  }

  // ---------- tonight ----------
  // What belongs at the top of Tonight: anything waiting on this table, and a dinner finished in the last day.
  function isFresh(d, now) {
    if (d.state === "open") return true;
    if (d.state === "done") {
      if (d.reported) return false;
      if (d.theirs && !shown(d.id)) return true;
      if (giftsOf(d).some(function (g) { return g.incoming && !shown("g:" + g.id); })) return true;
      // a finished dinner stays laid out for a day, but only the latest one with that family: the next dinner puts it away
      if (state.data.dinners.some(function (x) { return x.link === d.link && x.created_at > d.created_at; })) return false;
      return now - (d.done_at || d.created_at) < 86400000;
    }
    return false;
  }
  function activeDinners() {
    var now = Date.now();
    return state.data.dinners.filter(function (d) { return isFresh(d, now); }).sort(function (a, b) {
      var ra = a.state === "open" && !a.mine ? 0 : a.state === "done" && !shown(a.id) ? 1 : a.state === "open" ? 2 : 3, rb = b.state === "open" && !b.mine ? 0 : b.state === "done" && !shown(b.id) ? 1 : b.state === "open" ? 2 : 3;
      return ra - rb || b.created_at - a.created_at;
    });
  }
  function recentDinners() {
    var now = Date.now();
    return state.data.dinners.filter(function (d) {
      if (isFresh(d, now) || d.reported) return false;
      if (d.state === "done") return now - (d.done_at || d.created_at) < 3 * 86400000;
      return d.state === "closed" && (!!d.mine || !!d.theirs_in) && now - d.created_at < 10 * 86400000;
    }).sort(function (a, b) { return (b.done_at || b.created_at) - (a.done_at || a.created_at); });
  }
  function needsMe() {
    if (!state.data) return false;
    return state.data.dinners.some(function (d) { return (d.state === "open" && !d.mine) || (d.state === "done" && d.theirs && !d.reported && !shown(d.id)); }) ||
      state.data.gifts.some(function (g) { return (g.incoming && !shown("g:" + g.id)) || (!g.incoming && g.cooked && !g.cooked.reaction); });
  }
  // "tomorrow", or "after 10:00 PM" when the wait ends later today
  function pacedWhen(l) {
    var until = typeof l.paced_until === "number" ? new Date(l.paced_until) : null, now = new Date();
    if (!until || until.getFullYear() !== now.getFullYear() || until.getMonth() !== now.getMonth() || until.getDate() !== now.getDate()) return t("when_tomorrow");
    var time = "";
    try { time = until.toLocaleTimeString(ui(), { hour: "numeric", minute: "2-digit" }); } catch (e) { time = until.getHours() + ":" + ("0" + until.getMinutes()).slice(-2); }
    return t("when_after", { time: time });
  }
  function startButton(l, idPrefix) {
    var key = "s-" + l.id, b = button(idPrefix + l.id, state.busy[key] ? t("starting") : t("start_dinner"), "btn go", function () {
      act(key, function () { return LTApi.startDinner(l.id); }, function () { state.view = "tonight"; try { window.location.hash = "tonight"; } catch (e) { /* fine */ } });
    });
    b.disabled = !!state.busy[key];
    return b;
  }
  // The question a table with nobody across from it can still talk about tonight. It changes with the calendar day.
  function soloQuestion() {
    var now = new Date(), day = Math.floor(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 86400000);
    return ((day + QUESTION_SHIFT) % QUESTION_TEXT.en.length + QUESTION_TEXT.en.length) % QUESTION_TEXT.en.length;
  }
  // The table that made an invitation says whether the table that used it is the one it invited. Until then nothing is shared.
  function pendingCard(l) {
    var box = el("div", "cover"), key = "c-" + l.id, name = nameOf(l.other);
    box.id = "pending-" + l.id;
    if (!l.confirm) { add(box, el("h4", null, t("pending_guest_title", { name: name })), el("p", "hint", t("pending_guest"))); return box; }
    add(box, el("h4", null, t("pending_host_title", { name: name })), el("p", "hint", t("pending_host_lead")), errorBox(key));
    var row = el("div", "row"), yes = button("confirm-" + l.id, t("pending_yes"), "btn go", function () { act(key, function () { return LTApi.confirm(l.id); }); });
    yes.disabled = !!state.busy[key];
    add(row, yes, button("decline-" + l.id, t("pending_no"), "link", function () { act(key, function () { return LTApi.leave(l.id); }); }));
    box.appendChild(row);
    return box;
  }
  // The key to a table lives on one device. Right after a table is set, and until the family acts, the app asks them to keep a copy.
  function keyCard() {
    var box = el("div", "cover"); box.id = "keepkey";
    add(box, el("h4", null, t("key_keep_title")), el("p", "hint", t("key_keep_lead")));
    var row = el("div", "row"), msg = t("key_message", { key: LTApi.key() }), done = function () { local.keyAsk = 0; saveLocal(); state.notes.keySaved = true; render(true); };
    row.appendChild(button("b-keepkey", t("key_keep_go"), "btn go", function () {
      try {
        if (window.navigator.share) { window.navigator.share({ text: msg }).then(done, function () { /* they closed the sheet: ask again next time */ }); return; }
        window.navigator.clipboard.writeText(msg).then(done, function () { state.keyShown = true; go("our-table"); });
      } catch (e) { state.keyShown = true; go("our-table"); }
    }));
    row.appendChild(button("b-keepkey-later", t("key_keep_later"), "link", function () { local.keyAsk = 0; saveLocal(); render(true); }));
    box.appendChild(row);
    return box;
  }
  function onIphone() { try { return /iPhone|iPad|iPod/.test(window.navigator.userAgent) || (window.navigator.platform === "MacIntel" && window.navigator.maxTouchPoints > 1); } catch (e) { return false; } }
  function viewTonight() {
    var v = el("div"), data = state.data, active = activeDinners(), recent = recentDinners(), seen = {};
    v.appendChild(el("h2", "visually-hidden", t("tonight_title")));
    if (state.notes.join) v.appendChild(el("p", "status", state.notes.join));
    if (state.notes.keySaved) v.appendChild(el("p", "status", t("key_saved")));
    data.links.forEach(function (l) { if (l.pending && l.confirm) v.appendChild(pendingCard(l)); });
    if (LTApi.live && local.keyAsk) v.appendChild(keyCard());
    else if (LTApi.live && !framed && onIphone() && !standalone() && !local.homeAsk) {
      // Safari can clear a site it has not seen for a week. On the Home Screen the table is kept.
      var hs = el("div", "cover"), hrow = el("div", "row"); hs.id = "iosHome";
      add(hrow, button("b-ios-home", t("ios_home_go"), "btn", function () { local.homeAsk = 1; saveLocal(); go("our-table"); state.folds.install = true; state.scrollTo = "install"; render(true); }),
        button("b-ios-later", t("key_keep_later"), "link", function () { local.homeAsk = 1; saveLocal(); render(true); }));
      add(hs, el("h4", null, t("ios_home_title")), el("p", "hint", t("ios_home_lead")), hrow); v.appendChild(hs);
    }
    // What needs this table comes first: a dinner still open, an answer or a gift not yet opened. A dinner that is finished and
    // read is laid out below the way to start the next one. A card never jumps while it is being read: once shown at the top
    // it stays there until the app is opened again.
    var settled = function (d) { return d.state === "done" && !(d.theirs && !shown(d.id)) && !giftsOf(d).some(function (g) { return g.incoming && !shown("g:" + g.id); }); };
    var atTop = function (d) { if (!settled(d)) state.top[d.id] = 1; return !!state.top[d.id]; };
    var laid = active.filter(function (d) { return !atTop(d); });
    active.forEach(function (d) { seen[d.id] = 1; if (atTop(d)) v.appendChild(dinnerCard(d, true)); });
    recent.forEach(function (d) { seen[d.id] = 1; });
    // a family cooked a recipe from an older dinner: show it here so it is not missed
    var news = data.gifts.filter(function (g) { return !seen[g.dinner] && g.cooked && ((!g.incoming && !g.cooked.reaction) || (Date.now() - g.cooked.at < 3 * 86400000)); });
    if (news.length) {
      var nb = el("div", "block"); nb.appendChild(el("h3", null, t("news_title")));
      news.forEach(function (g) { var d = data.dinners.filter(function (x) { return x.id === g.dinner; })[0]; nb.appendChild(giftBox(g, nameOf(d && d.other))); });
      v.appendChild(nb);
    }
    var ready = data.links.filter(function (l) { return l.can_dine && l.other; });
    var seats = data.links.filter(function (l) { return (l.can_dine || l.paced) && l.other; });
    if (!data.links.length) {
      // nobody across yet: there is still a question for this table's own dinner tonight
      var e = el("article", "card"); e.id = "solo";
      add(e, el("p", "who", t("question_plain")), el("p", "question", questionText(soloQuestion())), wordingSwitch("solo"),
        el("p", "note", t("tonight_empty")));
      var row = el("div", "row"); row.appendChild(button("b-invite", t("tonight_invite"), "btn go wide", function () { go("tables"); }));
      if (LTApi.live) row.appendChild(button("b-have-invite", t("tonight_have_invite"), "link", function () { go("tables"); state.scrollTo = "joinBlock"; render(true); }));
      e.appendChild(row); v.appendChild(e);
    } else if (seats.length) {
      var b = el("div", "block"); b.id = "nextDinner"; b.appendChild(el("h3", null, t(ready.length ? "tonight_sit_with" : "tonight_next")));
      var ul = el("ul", "seats");
      seats.forEach(function (l) {
        var li = el("li"), clock = clockThere(l.other.zone, true), row2 = el("div", "row");
        li.appendChild(el("h3", null, l.other.name));
        if (clock) li.appendChild(el("p", "quiet", thereLine(l.other, clock)));
        // the question is shown before anyone starts, so a family can pick its night for it
        if (typeof l.next_question === "number") li.appendChild(el("p", "quiet", t("next_question", { q: questionText(l.next_question) })));
        // one dinner a day with each family: today's is done, so the next one waits for tomorrow
        if (l.paced) { var pl = el("p", "note", t("paced_line", { name: l.other.name, when: pacedWhen(l) })); pl.id = "paced-" + l.id; add(li, pl, errorBox("s-" + l.id)); ul.appendChild(li); return; }
        add(row2, startButton(l, "start-")); add(li, errorBox("s-" + l.id), row2); ul.appendChild(li);
      });
      b.appendChild(ul); v.appendChild(b);
    } else if (!active.length) {
      // nothing can be started: say why, and put the way forward right here
      var asking = data.links.filter(function (l) { return l.pending && !l.confirm; }), once = data.links.filter(function (l) { return !l.pending && l.kind === "guest" && !l.kept && !l.can_dine && l.other && !l.other.gone; });
      if (asking.length) asking.forEach(function (l) { v.appendChild(pendingCard(l)); });
      else if (once.length) once.forEach(function (l) { var wk = el("div", "block"); add(wk, el("p", "note", t("waiting_keep", { name: l.other.name })), keepBlock(l, l.other.name)); v.appendChild(wk); });
      else if (!data.links.some(function (l) { return l.pending; })) v.appendChild(el("p", "note", t("nothing_waiting")));
    }
    laid.forEach(function (d) { v.appendChild(dinnerCard(d, true)); });
    if (recent.length) {
      // finished dinners step back into one line each, so tonight stays at the top
      var rb = el("div", "block"); rb.appendChild(el("h3", null, t("tonight_recent")));
      recent.forEach(function (d) {
        var det = el("details", "entry"), sum = el("summary"), body = el("div");
        det.id = "rd-" + d.id;
        add(sum, el("b", null, questionText(d.question)), el("span", null, t("date_with", { date: dateText(d.done_at || d.created_at), name: nameOf(d.other) })));
        add(det, sum, body); rb.appendChild(det);
        det.open = !!state.forms["open-" + det.id] || !!state.forms["g-" + d.id] || !!state.confirm["dd" + d.id];
        if (det.open) body.appendChild(dinnerCard(d, true, true));
        det.addEventListener("toggle", function () { if (det.open) { state.forms["open-" + det.id] = true; if (!body.firstChild) body.appendChild(dinnerCard(d, true, true)); } else delete state.forms["open-" + det.id]; });
      });
      v.appendChild(rb);
    }
    if (data.dinners.some(function (d) { return d.state === "done"; })) {
      var pastRow = el("div", "row"); pastRow.appendChild(button("b-all-past", t("tonight_all_past"), "link", function () { go("book"); }));
      v.appendChild(pastRow);
    }
    return v;
  }

  // ---------- our tables ----------
  // A code that has been used is remembered, so tapping the same invitation link again later does not bring it back.
  function usedCode(code) {
    var c = String(code || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (c && local.used.indexOf(c) < 0) { local.used.push(c); local.used = local.used.slice(-20); saveLocal(); }
    if (state.joinCode === c) state.joinCode = "";
    try { if (/^#join-/.test(window.location.hash)) window.history.replaceState(null, "", "#" + state.view); } catch (e) { /* fine */ }
  }
  function codeOnly(typed) { return String(typed || "").toUpperCase().replace(/[^A-Z0-9]/g, ""); }
  function prettyCode(code) { var c = codeOnly(code); return c.length === 8 ? c.slice(0, 4) + "-" + c.slice(4) : c; }
  function inviteMessage(code) {
    var url = "";
    try { url = window.location.href.split("#")[0] + "#join-" + code; } catch (e) { url = ""; }
    return t("invite_message", { url: url, code: code.slice(0, 4) + "-" + code.slice(4) });
  }
  function viewTables() {
    var v = el("div"), data = state.data;
    v.appendChild(el("h2", null, t("tables_title")));
    if (state.notes.join) v.appendChild(el("p", "status", state.notes.join));
    if (!data.links.length) v.appendChild(el("p", "note", t("tables_empty")));
    var ul = el("ul", "seats");
    data.links.forEach(function (l) {
      var li = el("li"), name = nameOf(l.other), h = el("h3", null, name), key = "l-" + l.id;
      h.appendChild(el("span", "tag", t(l.kind === "family" ? "tag_family" : l.kept ? "tag_kept" : "tag_guest")));
      li.appendChild(h);
      var clock = l.other && !l.other.gone ? clockThere(l.other.zone, true) : null;
      if (l.pending) { h.lastChild.textContent = t("tag_pending"); li.appendChild(pendingCard(l)); }
      else if (l.other && l.other.gone) li.appendChild(el("p", "note", t("dinner_gone")));
      if (clock && !l.pending) li.appendChild(el("p", "quiet", thereLine(l.other, clock)));
      var together = data.dinners.filter(function (d) { return d.link === l.id && d.state === "done"; }).length;
      if (together) li.appendChild(el("p", "quiet", together === 1 ? t("tables_together_one") : t("tables_together", { n: together })));
      li.appendChild(errorBox("s-" + l.id));
      if (l.can_dine) { var row = el("div", "row"); row.appendChild(startButton(l, "tstart-")); li.appendChild(row); }
      else if (l.paced) li.appendChild(el("p", "note", t("paced_line", { name: name, when: pacedWhen(l) })));
      if (l.kind === "guest" && l.other && !l.pending && !l.other.gone) li.appendChild(keepBlock(l, name));
      // the two ways out sit apart from everything else, at the end
      if (state.confirm[key]) {
        var lrow = el("div", "row");
        add(lrow, button("leaveyes-" + l.id, t("leave_yes"), "btn stop", function () { act(key, function () { return LTApi.leave(l.id); }, function () { delete state.confirm[key]; }); }),
          button("leaveno-" + l.id, t("leave_no"), "link", function () { delete state.confirm[key]; render(true); }));
        add(li, el("p", "note", t("leave_confirm", { name: name })), errorBox(key), lrow);
      } else if (state.confirm["l" + l.id]) {
        li.appendChild(reportBlock("l" + l.id, name, function (reason) { return LTApi.reportLink(l.id, reason); }));
      } else {
        var out = reportBlock("l" + l.id, name, function (reason) { return LTApi.reportLink(l.id, reason); });
        out.insertBefore(button("leave-" + l.id, t("leave_table"), "link", function () { state.confirm[key] = true; render(true); }), out.firstChild);
        add(li, errorBox(key), out);
      }
      ul.appendChild(li);
    });
    v.appendChild(ul);
    var inv = el("div", "block"); add(inv, el("h3", null, t("invite_title")), errorBox("invite"));
    [["family", "invite_family", "invite_family_note"], ["dinner", "invite_dinner", "invite_dinner_note"]].forEach(function (o) {
      var row = el("div", "row"), b = button("inv-" + o[0], t(o[1]), "btn", function () { act("invite", function () { return LTApi.invite(o[0]); }, function (r) { state.invite = r; delete state.notes.copied; }); });
      b.disabled = !!state.busy.invite;
      add(row, b); add(inv, row, el("p", "hint", t(o[2])));
    });
    if (state.invite && typeof state.invite.code === "string") {
      var code = state.invite.code, msg = inviteMessage(code), box = el("div", "cover");
      add(box, el("p", "label", t("invite_code_is")), el("p", "code", code.slice(0, 4) + "-" + code.slice(4)), el("p", "quiet", t(state.invite.sample ? "e_sample" : "invite_how")));
      if (!state.invite.sample) box.appendChild(el("p", "hint", t("invite_code_note")));
      var crow = el("div", "row");
      crow.appendChild(button("copy-invite", state.notes.copied ? t("invite_copied") : t("invite_copy"), "btn", function () {
        var done = function () { state.notes.copied = true; render(true); }, fallback = function () { state.notes.copyFallback = true; render(true); };
        try {
          // the phone's own share sheet first, so the invitation goes straight into the conversation the family already has
          if (window.navigator.share && !state.invite.sample) { window.navigator.share({ text: msg }).catch(function () { /* they closed the sheet */ }); return; }
          window.navigator.clipboard.writeText(msg).then(done, fallback);
        } catch (e) { fallback(); }
      }));
      box.appendChild(crow);
      if (state.notes.copyFallback) {
        var ta = el("textarea"); ta.readOnly = true; ta.value = msg; ta.id = "f-invite-text"; ta.setAttribute("aria-label", t("code_fallback"));
        add(box, el("p", "hint", t("code_fallback")), ta);
      }
      inv.appendChild(box);
    }
    v.appendChild(inv);
    var join = el("div", "block"); join.id = "joinBlock";
    add(join, el("h3", null, t("join_title")), textField("j-code", t("join_label"), { max: 12, hint: t("join_hint"), invalid: !!state.errors.join }), errorBox("join"));
    var jrow = el("div", "row"), jb = button("b-join", t("join_go"), "btn go", function () {
      if (!draft("j-code")) { state.errors.join = "bad_code"; state.scrollError = true; render(true); return; }
      var typed = draft("j-code");
      act("join", function () { return LTApi.accept(typed); }, function (r) { clearDrafts("j-"); usedCode(typed); state.notes.join = t("asked", { name: r && r.other ? r.other.name : "" }); });
    });
    jb.disabled = !!state.busy.join;
    add(jrow, jb); join.appendChild(jrow); v.appendChild(join);
    return v;
  }

  // ---------- our book ----------
  function viewBook() {
    var v = el("div"), data = state.data;
    v.appendChild(el("h2", null, t("book_title")));
    var done = data.dinners.filter(function (d) { return d.state === "done" || (d.state === "closed" && !!d.mine); }).sort(function (a, b) { return (b.done_at || b.created_at) - (a.done_at || a.created_at); });
    var finished = done.filter(function (d) { return d.state === "done"; }).length;
    if (!done.length) { v.appendChild(el("p", "note", t("book_empty"))); return v; }
    if (finished) v.appendChild(el("p", "note", finished === 1 ? t("book_one") : t("book_count", { n: finished })));
    v.appendChild(el("p", "quiet", t("book_lead")));
    var db = el("div", "stack"); db.id = "pastDinners"; db.appendChild(el("h3", "visually-hidden", t("book_dinners")));
    done.forEach(function (d) {
      var det = el("details", "entry"), sum = el("summary"), body = el("div");
      det.id = "bd-" + d.id;
      add(sum, el("b", null, questionText(d.question)), el("span", null, t("date_with", { date: dateText(d.done_at || d.created_at), name: nameOf(d.other) })));
      add(det, sum, body); db.appendChild(det);
      det.open = !!state.forms["open-" + det.id];
      if (det.open) body.appendChild(dinnerCard(d, false, true));
      det.addEventListener("toggle", function () { state.forms["open-" + det.id] = det.open; if (det.open && !body.firstChild) body.appendChild(dinnerCard(d, false, true)); });
    });
    v.appendChild(db);
    var places = reach();
    if (places.length) {
      var pt = el("div", "block"); pt.id = "reach";
      add(pt, el("h3", null, t("part_title")), el("p", "quiet", t("part_lead")), reachMap(places), el("p", "note", places.length === 1 ? t("part_one") : t("part_count", { n: places.length })), reachList(places, "h4"));
      v.appendChild(pt);
    }
    var recipes = data.gifts.filter(function (g) { return g.incoming && g.kind === "recipe" && shown("g:" + g.id); });
    var rb = el("div", "block"); rb.appendChild(el("h3", null, t("book_recipes")));
    if (!recipes.length) rb.appendChild(el("p", "note", t("book_no_recipes")));
    recipes.forEach(function (g) {
      var d = data.dinners.filter(function (x) { return x.id === g.dinner; })[0], det = el("details", "entry"), sum = el("summary"), body = el("div");
      det.id = "br-" + g.id;
      add(sum, el("b", null, str(g.body && g.body.title)), el("span", null, t("date_with", { date: dateText(g.at), name: nameOf(d && d.other) })));
      add(det, sum, body); rb.appendChild(det);
      det.open = !!state.forms["c-" + g.id] || !!state.forms["open-" + det.id];
      if (det.open) body.appendChild(giftBox(g, nameOf(d && d.other)));
      det.addEventListener("toggle", function () { if (det.open) { state.forms["open-" + det.id] = true; if (!body.firstChild) body.appendChild(giftBox(g, nameOf(d && d.other))); } else delete state.forms["open-" + det.id]; });
    });
    v.appendChild(rb);
    // printing comes last: the book is for reading first
    if (finished) {
      var pr = el("div", "block noprint"), prow = el("div", "row");
      var pp = state.busy.print, pb = button("b-print", pp ? (pp.total ? t("print_progress", { n: pp.n, total: pp.total }) : t("print_preparing")) : t("book_print"), "btn", printBook);
      pb.disabled = !!pp;
      prow.appendChild(pb);
      if (pp && pp.total && pp.go) prow.appendChild(button("b-print-now", t("print_now"), "link", pp.go));
      add(pr, el("h3", null, t("book_print_title")), el("p", "quiet", t("book_print_lead")), prow);
      if (standalone()) pr.appendChild(el("p", "hint", t("book_print_note")));
      v.appendChild(pr);
    }
    return v;
  }

  // ---------- a little part of us ----------
  // Every place this table has finished a dinner with, and what each table left with the other.
  function giftShort(g) {
    var b = g.body && typeof g.body === "object" ? g.body : {};
    if (g.kind === "recipe") return str(b.title);
    if (g.kind === "word") return str(b.word);
    if (g.kind === "custom") { var c = Array.from(str(b.text)); return c.length > 60 ? c.slice(0, 60).join("").trim() + "\u2026" : c.join(""); }
    if (g.kind === "wish") return t("wish_line", { wish: t("wish_" + str(b.wish)) });
    var what = t("what_" + g.kind);
    return what.charAt(0).toUpperCase() + what.slice(1);
  }
  function reach() {
    var data = state.data, byZone = Object.create(null), order = [];
    data.dinners.filter(function (d) { return d.state === "done" && !d.reported && d.other && LT.isKnownZone(d.other.zone); })
      .sort(function (a, b) { return (a.done_at || 0) - (b.done_at || 0); })
      .forEach(function (d) {
        var z = d.other.zone, p = byZone[z];
        if (!p) { var c = LT.zones()[z]; p = byZone[z] = { zone: z, place: placeName(z), at: LT.spot(c[0], c[1]), names: [], n: 0, theirs: [], ours: [] }; order.push(p); }
        p.n++;
        if (p.names.indexOf(d.other.name) < 0) p.names.push(d.other.name);
        giftsOf(d).slice().sort(function (a, b) { return a.at - b.at; }).forEach(function (g) {
          if (g.incoming && !(shown(d.id) && shown("g:" + g.id))) return;
          var line = giftShort(g);
          if (line) (g.incoming ? p.theirs : p.ours).push(line);
        });
      });
    return order;
  }
  var SVG = "http://www.w3.org/2000/svg", landPath = "";
  function svg(tag, className, attrs) {
    var n = document.createElementNS(SVG, tag);
    if (className) n.setAttribute("class", className);
    Object.keys(attrs || {}).forEach(function (k) { n.setAttribute(k, attrs[k]); });
    return n;
  }
  // The same dot Earth as the top of the page, drawn still, with a mark on home and on every place reached.
  function reachMap(places) {
    var H = MAP.rows * STRETCH, root = svg("svg", "reachmap", { viewBox: "0 0 " + MAP.cols + " " + H, role: "img" });
    root.setAttribute("aria-label", t("part_map_label"));
    if (!landPath) {
      var py = H / MAP.rows, r = 0.34, d = [];
      for (var row = 0; row < MAP.rows; row++) for (var c = 0; c < MAP.cols; c++) {
        if (LAND[row].charCodeAt(c) !== 35) continue;
        d.push("M" + (c + 0.5 - r).toFixed(2) + " " + ((row + 0.5) * py).toFixed(2) + "a" + r + " " + r + " 0 1 0 " + (2 * r) + " 0a" + r + " " + r + " 0 1 0 " + (-2 * r) + " 0");
      }
      landPath = d.join("");
    }
    root.appendChild(svg("path", "rm-land", { d: landPath }));
    var xy = function (at) { return { cx: (at.x * MAP.cols / 100).toFixed(2), cy: (at.y * H / 100).toFixed(2) }; };
    var home = state.data.me.zone;
    if (LT.isKnownZone(home)) { var hc = LT.zones()[home], h = xy(LT.spot(hc[0], hc[1])); root.appendChild(svg("circle", "rm-home", { cx: h.cx, cy: h.cy, r: 1.9 })); }
    places.forEach(function (p) { var q = xy(p.at); root.appendChild(svg("circle", "rm-halo", { cx: q.cx, cy: q.cy, r: 2.4 })); root.appendChild(svg("circle", "rm-place", { cx: q.cx, cy: q.cy, r: 1.1 })); });
    return root;
  }
  function reachList(places, headTag) {
    var ul = el("ul", places.length >= 4 ? "reach many" : "reach");
    places.forEach(function (p) {
      var li = el("li"), names = p.names.join(t("list_sep"));
      add(li, el(headTag, null, p.place), el("p", "quiet", p.n === 1 ? t("part_dinners_one", { names: names }) : t("part_dinners", { n: p.n, names: names })));
      [["part_theirs", p.theirs], ["part_ours", p.ours]].forEach(function (o) {
        if (!o[1].length) return;
        add(li, el("p", "label small", t(o[0])), listOf("ul", o[1]));
      });
      ul.appendChild(li);
    });
    return ul;
  }

  // ---------- the printed book ----------
  // Built fresh from the same data as the screen, laid out for paper: a cover, every dinner in order, then the recipes.
  function buildPrintBook() {
    var data = state.data, book = el("div"), waits = [];
    var pic = function (id, className) {
      var img = el("img", className); img.alt = "";
      waits.push(LTApi.photoUrl(id).then(function (url) { return new Promise(function (res) { img.onload = img.onerror = function () { res(); }; img.src = url; }); }, function () { img.hidden = true; }));
      return img;
    };
    var done = data.dinners.filter(function (d) { return d.state === "done" && !d.reported; }).sort(function (a, b) { return (a.done_at || 0) - (b.done_at || 0); });
    var tables = {}; done.forEach(function (d) { tables[d.link] = 1; });
    var cover = el("section", "pb-cover"), places = reach();
    add(cover, el("p", "brand", t("brand")), el("h1", null, data.me.name), el("p", "sub", t("print_sub")));
    if (places.length) cover.appendChild(reachMap(places));
    if (done.length) {
      var meta = el("div", "meta"), n = done.length, m = Object.keys(tables).length;
      var from = dateText(done[0].done_at || done[0].created_at), to = dateText(done[n - 1].done_at || done[n - 1].created_at);
      add(meta, el("p", null, from === to ? from : t("print_range", { from: from, to: to })),
        el("p", null, (n === 1 ? t("print_dinners_one") : t("print_dinners", { n: n })) + " " + (m === 1 ? t("print_tables_one") : t("print_tables", { m: m }))));
      cover.appendChild(meta);
    }
    book.appendChild(cover);
    if (places.length) {
      var rp = el("section", "pb-reach");
      add(rp, el("h1", null, t("part_title")), el("p", null, t("part_lead")), reachList(places, "h2"));
      book.appendChild(rp);
    }
    var giftLine = function (g, name) {
      var box = el("div", "pb-gift"), b = g.body && typeof g.body === "object" ? g.body : {}, what = t("what_" + g.kind);
      box.appendChild(el("p", "pb-label", g.incoming ? t("print_gift_from", { name: name, what: what }) : t("print_gift_left", { what: what, name: name })));
      if (g.kind === "recipe") {
        box.appendChild(el("p", "big", str(b.title)));
        if (!g.incoming && str(b.text)) box.appendChild(el("p", "pb-words", b.text));
        if (!g.incoming && g.cooked && shown("c:" + g.cooked.id)) {
          add(box, pic(g.cooked.photo, "pb-plate"), el("p", null, g.cooked.reaction ? t("print_they_cooked", { name: name, reaction: t("react_" + g.cooked.reaction) }) : t("print_they_cooked_plain", { name: name })));
        }
      } else if (g.kind === "word") {
        box.appendChild(el("p", "big", str(b.word)));
        if (str(b.say)) box.appendChild(el("p", null, t("word_say", { say: b.say })));
        box.appendChild(el("p", null, str(b.meaning)));
      } else if (g.kind === "custom") box.appendChild(el("p", "pb-words", str(b.text)));
      else if (g.kind === "drawing") { if (g.photo) box.appendChild(pic(g.photo, "pb-drawing")); }
      else if (g.kind === "wish") box.appendChild(el("p", null, t("wish_line", { wish: t("wish_" + str(b.wish)) })));
      return box;
    };
    done.forEach(function (d) {
      var sec = el("section", "pb-dinner"), name = nameOf(d.other), place = d.other ? placeName(d.other.zone) : "", head = el("div", "pb-head");
      add(head, el("p", "when", t("print_when", { date: dateText(d.done_at || d.created_at), who: d.other && place ? t("print_with", { name: name, place: place }) : name })), el("h2", null, questionText(d.question)));
      sec.appendChild(head);
      var pair = el("div", "pb-pair"), mine = el("div"), theirs = el("div"), open = !!d.theirs && shown(d.id);
      // the photos that were sent sit above the answers, each on its own side. A table that sent none has nothing drawn for it.
      var plates = el("div", "pb-plates"), gap = function () { return el("div", "pb-gap"); };
      add(plates, d.mine && d.mine.photo ? pic(d.mine.photo, "pb-plate") : gap(), open && d.theirs.photo ? pic(d.theirs.photo, "pb-plate") : gap());
      if ((d.mine && d.mine.photo) || (open && d.theirs.photo)) head.appendChild(plates);
      if (d.mine) {
        add(mine, el("h3", null, t("print_we_said")), el("p", "pb-words", d.mine.text));
        if (d.mine.ate) mine.appendChild(el("p", "pb-ate", t("ate_mine") + t("colon") + d.mine.ate));
      }
      if (open) {
        add(theirs, el("h3", null, t("they_said", { name: name })), el("p", "pb-words", d.theirs.text));
        if (d.theirs.ate) theirs.appendChild(el("p", "pb-ate", t("ate_theirs") + t("colon") + d.theirs.ate));
        if (d.theirs.original && d.theirs.original !== d.theirs.text) theirs.appendChild(el("p", "pb-original", t("in_their_words") + t("colon") + d.theirs.original));
      }
      add(pair, mine, theirs); sec.appendChild(pair);
      giftsOf(d).forEach(function (g) { if (g.incoming && !(open && shown("g:" + g.id))) return; sec.appendChild(giftLine(g, name)); });
      book.appendChild(sec);
    });
    var recipes = data.gifts.filter(function (g) { return g.incoming && g.kind === "recipe" && shown("g:" + g.id); }).sort(function (a, b) { return a.at - b.at; });
    if (recipes.length) {
      book.appendChild(el("h1", "pb-section", t("print_recipes")));
      recipes.forEach(function (g) {
        var d = data.dinners.filter(function (x) { return x.id === g.dinner; })[0], name = nameOf(d && d.other), b = g.body && typeof g.body === "object" ? g.body : {};
        if (d && !shown(d.id)) return;
        var sec = el("section", "pb-recipe"), cols = el("div", "pb-cols"), left = el("div"), right = el("div");
        add(sec, el("p", "when", t("print_recipe_from", { name: name, date: dateText(g.at) })), el("h2", null, str(b.title)));
        if (str(b.intro)) sec.appendChild(el("p", null, b.intro));
        if (Array.isArray(b.ingredients) && b.ingredients.length) add(left, el("h3", null, t("recipe_ingredients")), listOf("ul", b.ingredients));
        if (Array.isArray(b.steps) && b.steps.length) add(right, el("h3", null, t("recipe_steps")), listOf("ol", b.steps));
        if (Array.isArray(b.swaps) && b.swaps.length) add(right, el("h3", null, t("recipe_swaps")), listOf("ul", b.swaps));
        add(cols, left, right); sec.appendChild(cols);
        sec.appendChild(el("p", "pb-original", allergenLine(b.allergens)));
        if (g.cooked) add(sec, pic(g.cooked.photo, "pb-plate"), el("p", null, g.cooked.reaction ? t("print_cooked_reply", { name: name, reaction: t("react_" + g.cooked.reaction) }) : t("print_cooked")));
        book.appendChild(sec);
      });
    }
    book.appendChild(el("p", "pb-end", t("print_end")));
    return { node: book, waits: waits };
  }
  function printBook() {
    if (state.busy.print) return;
    state.busy.print = true; render(true);
    var host = $("printBook"), built;
    try { built = buildPrintBook(); } catch (e) { delete state.busy.print; render(true); return; }
    while (host.firstChild) host.removeChild(host.firstChild);
    host.appendChild(built.node);
    // every photo is waited for, with the count shown, and the family can print without the rest at any moment
    var gone = false, go = function () {
      if (gone) return; gone = true;
      delete state.busy.print; render(true);
      try { window.print(); } catch (e) { /* printing is not available in this window */ }
    };
    state.busy.print = { n: 0, total: built.waits.length, go: go };
    built.waits.forEach(function (w) { w.then(function () { if (gone) return; state.busy.print.n++; if (state.view === "book") render(false); }); });
    render(true);
    Promise.race([Promise.all(built.waits), new Promise(function (res) { window.setTimeout(res, 90000); })]).then(go);
  }

  // ---------- our table ----------
  function viewTable() {
    var v = el("div"), me = state.data.me, f = state.forms.table || (state.forms.table = { lang: me.lang, measures: me.measures });
    var fixed = me.can_rename === false;
    v.appendChild(el("h2", null, t("table_title")));
    if (local.drafts["t-name"] === undefined || fixed) local.drafts["t-name"] = me.name;
    v.appendChild(textField("t-name", t("table_name"), { max: 40, off: fixed, hint: fixed ? t("name_wait_hint") : t("name_hint"), invalid: !!state.errors.save && /name/.test(state.errors.save) }));
    var langWrap = el("div", "field"), langLabel = el("label", null, t("table_lang")), sel = el("select");
    langLabel.htmlFor = sel.id = "f-tlang";
    TABLE_LANGS.forEach(function (l) { var o = el("option", null, l[1]); o.value = l[0]; if (l[0] === f.lang) o.selected = true; sel.appendChild(o); });
    sel.addEventListener("change", function () { f.lang = sel.value; });
    // the other family sees a table's language, so it can change only now and then
    var langFixed = me.can_change_lang === false;
    if (langFixed) { sel.disabled = true; f.lang = me.lang; sel.value = me.lang; }
    add(langWrap, langLabel, sel, el("p", "hint", langFixed ? t("lang_wait_hint") : t("welcome_lang_note"))); v.appendChild(langWrap);
    var m = el("div", "field");
    add(m, el("p", "label", t("welcome_measures")), chips("t-measures", [["us", t("measures_us")], ["metric", t("measures_metric")]], f.measures, function (k) { f.measures = k; render(true); }));
    add(v, m, errorBox("save"));
    var row = el("div", "row"), sb = button("b-save", t("table_save"), "btn go", function () {
      // only what changed is sent, so a second device never quietly undoes the first
      var change = {}, name = draft("t-name");
      if (!fixed && name !== me.name) change.name = name;
      if (f.lang !== me.lang) change.lang = f.lang;
      if (f.measures !== me.measures) change.measures = f.measures;
      var after = function () {
        delete local.drafts["t-name"]; delete state.forms.table; state.notes.save = true;
        if (Object.prototype.hasOwnProperty.call(STRINGS, f.lang)) { local.ui = f.lang; } saveLocal();
        if (push.state === "on") pushWords();
      };
      if (!Object.keys(change).length) { after(); render(true); return; }
      act("save", function () { return LTApi.updateMe(change); }, after);
    });
    sb.disabled = !!state.busy.save;
    add(row, sb); v.appendChild(row);
    if (state.notes.save) v.appendChild(el("p", "status", t("table_saved")));
    if (me.zone !== zone && LT.isKnownZone(zone)) {
      // this device is somewhere else than the table says. Moving the table's clock is the family's call, never automatic.
      var zr = el("div", "field");
      add(zr, el("p", "hint", t("zone_differs", { here: placeName(zone), there: placeName(me.zone) })), errorBox("zone"));
      if (me.can_move_clock === false) zr.appendChild(el("p", "hint", t("zone_wait_hint")));
      else {
        var zrow = el("div", "row"), zb = button("b-zone", t("zone_move"), "btn", function () { act("zone", function () { return LTApi.updateMe({ zone: zone }); }); });
        zb.disabled = !!state.busy.zone;
        add(zrow, zb); zr.appendChild(zrow);
      }
      v.appendChild(zr);
    }
    if (LTApi.live) {
      var k = el("div", "block"); k.id = "move";
      add(k, el("h3", null, t("move_title")), el("p", "quiet", t("move_lead")), errorBox("move"));
      var mrow = el("div", "row"), mb = button("b-move", t("move_go"), "btn", function () { act("move", function () { return LTApi.moveCode(); }, function (r) { state.move = r; }); });
      mb.disabled = !!state.busy.move;
      add(mrow, mb); k.appendChild(mrow);
      if (state.move && typeof state.move.code === "string") add(k, el("p", "code", state.move.code.slice(0, 4) + "-" + state.move.code.slice(4)), el("p", "hint", t("move_note", { minutes: state.move.minutes || 10 })));
      add(k, el("p", "quiet", t("key_lead")));
      var krow = el("div", "row");
      krow.appendChild(button("b-key", state.keyShown ? t("key_hide") : t("key_show"), "link", function () { state.keyShown = !state.keyShown; render(true); }));
      k.appendChild(krow);
      if (state.keyShown) { var ta = el("textarea"); ta.readOnly = true; ta.value = LTApi.key(); ta.id = "f-key"; ta.setAttribute("aria-label", t("key_title")); k.appendChild(ta); }
      v.appendChild(fold(k, "move", !!state.move || state.keyShown || !!state.errors.move || !!state.busy.move));
      // a lost phone, or a key that went somewhere it should not have
      k = el("div", "block"); k.id = "signout";
      add(k, el("h3", null, t("signout_title")), el("p", "quiet", t("signout_lead")), errorBox("signout"));
      var srow = el("div", "row");
      if (!state.confirm.signout) srow.appendChild(button("b-signout", t("signout_go"), "btn", function () { state.confirm.signout = true; render(true); }));
      else add(srow, button("b-signout-yes", t("signout_yes"), "btn stop", function () { act("signout", function () { return LTApi.signOutOthers(); }, function () { delete state.confirm.signout; state.keyShown = false; state.move = null; state.notes.signout = true; local.keyAsk = 1; saveLocal(); }); }),
        button("b-signout-no", t("report_cancel"), "link", function () { delete state.confirm.signout; render(true); }));
      k.appendChild(srow);
      if (state.notes.signout) k.appendChild(el("p", "status", t("signout_done")));
      v.appendChild(fold(k, "signout", !!state.confirm.signout || !!state.notes.signout || !!state.errors.signout || !!state.busy.signout));
    }
    var s = el("div", "block");
    add(s, el("h3", null, t("safety_title")), listOf("ul", [t("safety_1"), t("safety_2"), t("safety_3"), t("safety_4")]));
    s.lastChild.className = "quiet stack"; s.lastChild.style.paddingLeft = "1.25rem"; s.lastChild.style.marginTop = "0.5rem";
    var nb = pushBlock(); if (nb) v.appendChild(fold(nb, "notify", !!state.errors.push || !!state.busy.push));
    if (!standalone()) {
      var ins = el("div", "block"); ins.id = "install";
      add(ins, el("h3", null, t("install_title")), el("p", "quiet", t("install_lead")));
      if (installPrompt) {
        var irow = el("div", "row"); irow.appendChild(button("b-install", t("install_go"), "btn", function () {
          var ask = installPrompt; installPrompt = null;
          try { ask.prompt(); } catch (e) { /* the browser shows its own menu instead */ }
          render(true);
        }));
        ins.appendChild(irow);
      }
      if (LTApi.live) ins.appendChild(el("p", "hint", t("install_key_note")));
      v.appendChild(fold(ins, "install", state.scrollTo === "install"));
    }
    v.appendChild(fold(s, "safety"));
    var st = el("div", "block"); add(st, el("h3", null, t("stored_title")), el("p", "quiet", t("stored"))); v.appendChild(fold(st, "stored"));
    var about = aboutBlock(); if (about) v.appendChild(fold(about, "about"));
    var tb = null;
    try { tb = troubleBlock(); } catch (e) { tb = null; }
    if (tb) v.appendChild(fold(tb, "trouble"));
    var d = el("div", "block");
    add(d, el("h3", null, LTApi.live ? t("delete_title") : t("sample_title")));
    if (LTApi.live) d.appendChild(el("p", "quiet", t("delete_lead")));
    d.appendChild(errorBox("delete"));
    var drow = el("div", "row"), wipe = function () { act("delete", function () { return LTApi.deleteMe(); }, function () { wipeLocal(); }); };
    if (!state.confirm.del) drow.appendChild(button(LTApi.live ? "b-delete" : "b-reset", LTApi.live ? t("delete_go") : t("sample_reset"), "btn", function () { state.confirm.del = true; render(true); }));
    else add(drow, button(LTApi.live ? "b-delete-yes" : "b-reset-yes", LTApi.live ? t("delete_confirm") : t("sample_reset_yes"), "btn stop", wipe),
      button("b-delete-no", LTApi.live ? t("delete_cancel") : t("report_cancel"), "link", function () { delete state.confirm.del; render(true); }));
    add(d, drow); v.appendChild(fold(d, "delete", !!state.confirm.del || !!state.errors["delete"] || !!state.busy["delete"]));
    v.appendChild(el("p", "hint version", t("version_line", { v: APP_VERSION })));
    return v;
  }
  // A part of Our table that stays folded until it is wanted. A block built the usual way (a heading, then what goes under it)
  // is turned into one: the heading becomes the line to tap. It opens by itself when something in it needs to be seen.
  function fold(block, id, open) {
    var det = el("details", "block fold"), sum = el("summary");
    det.id = block.id || id;
    sum.appendChild(block.firstChild); det.appendChild(sum);
    while (block.firstChild) det.appendChild(block.firstChild);
    det.open = !!open || !!state.folds[id];
    det.addEventListener("toggle", function () { if (det.open) state.folds[id] = true; else delete state.folds[id]; });
    return det;
  }
  function whenText(at) {
    try { return new Date(at).toLocaleString(ui(), { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }); } catch (e) { return new Date(at).toISOString().slice(0, 16).replace("T", " "); }
  }
  // What failed on this device lately, in words plain enough to photograph and send. Only shown when there is something.
  function troubleBlock() {
    var list = LTApi.live ? LTApi.troubles() : [];
    if (!list.length) return null;
    var b = el("div", "block"), ul = el("ul", "trouble"), lines = [];
    b.id = "trouble";
    add(b, el("h3", null, t("trouble_title")), el("p", "quiet", t("trouble_lead")));
    list.slice().reverse().forEach(function (x) {
      var li = el("li"), what = str(x.how) + (x.status ? " (" + x.status + ")" : "") + (x.more ? ": " + str(x.more) : "");
      add(li, el("b", null, whenText(x.at) + ", " + str(x.ask)), el("span", null, what)); ul.appendChild(li);
      lines.push(new Date(x.at).toISOString() + " " + str(x.ask) + " | " + what);
    });
    b.appendChild(ul);
    var row = el("div", "row");
    add(row, button("b-trouble-copy", state.notes.troubleCopied ? t("invite_copied") : t("trouble_copy"), "btn", function () {
      var text = "The Long Table " + APP_VERSION + "\n" + lines.join("\n");
      try { window.navigator.clipboard.writeText(text).then(function () { state.notes.troubleCopied = true; render(true); }, function () { /* a picture of the list does as well */ }); } catch (e) { /* a picture of the list does as well */ }
    }), button("b-trouble-clear", t("trouble_clear"), "link", function () { LTApi.clearTroubles(); delete state.folds.trouble; render(true); }));
    b.appendChild(row);
    return b;
  }
  function wipeLocal() {
    local.drafts = {}; local.revealed = {}; local.keyAsk = 0; saveLocal(); dropLast();
    state.forms = {}; state.confirm = {}; state.notes = {}; state.photos = {}; state.invite = null; state.move = null; state.data = null; state.sig = ""; state.view = "tonight"; state.welcome = { lang: "", measures: "" };
    state.lost = false; state.arrived = {}; state.lit = {};
  }

  // A table exists on this phone but the server has not answered yet, or cannot be reached.
  function viewWaiting() {
    var v = el("div");
    if (state.loading) { v.appendChild(el("p", "note", t("loading"))); return v; }
    add(v, el("h2", null, t("offline_title")), el("p", "quiet", t("offline_text")));
    var row = el("div", "row");
    row.appendChild(button("b-retry", t("offline_retry"), "btn go", function () { state.loading = true; render(true); refresh(true); }));
    v.appendChild(row);
    return v;
  }
  // The server says it does not know this device's key. The key stays on the device until the family chooses to let it go.
  function viewLost() {
    var v = el("div");
    add(v, el("h2", null, t("lost_title")), el("p", "quiet", t("lost_text")));
    var row = el("div", "row");
    row.appendChild(button("b-lost-retry", t("offline_retry"), "btn go", function () { state.lost = false; state.loading = !state.data; render(true); refresh(true); }));
    v.appendChild(row);
    var out = el("div", "block");
    add(out, el("h3", null, t("lost_forget_title")), el("p", "quiet", t("lost_forget_text")));
    var frow = el("div", "row");
    if (!state.confirm.forget) frow.appendChild(button("b-forget", t("lost_forget"), "btn", function () { state.confirm.forget = true; render(true); }));
    else add(frow, button("b-forget-yes", t("lost_forget_yes"), "btn stop", function () { wipeLocal(); leaveTable(); }), button("b-forget-no", t("report_cancel"), "link", function () { delete state.confirm.forget; render(true); }));
    out.appendChild(frow); v.appendChild(out);
    return v;
  }

  // ---------- drawing the screen ----------
  function fieldFocused() {
    var a = document.activeElement;
    return !!a && (a.tagName === "TEXTAREA" || a.tagName === "SELECT" || (a.tagName === "INPUT" && a.type === "text"));
  }
  var TABS = [["tonight", "nav_tonight"], ["tables", "nav_tables"], ["book", "nav_book"], ["our-table", "nav_table"]];
  function renderTabs() {
    var bar = $("tabs"), row = $("tabRow");
    bar.hidden = !state.data || state.lost;
    while (row.firstChild) row.removeChild(row.firstChild);
    if (!state.data || state.lost) return;
    TABS.forEach(function (tab) {
      var b = button("tab-" + tab[0], t(tab[1]), null, function () { go(tab[0]); });
      if (state.view === tab[0]) b.setAttribute("aria-current", "page");
      if (tab[0] === "tonight" && needsMe()) b.appendChild(el("i", "dot"));
      row.appendChild(b);
    });
  }
  function render(force) {
    if (!force && fieldFocused()) { state.dirty = true; return; }
    state.dirty = false;
    var active = document.activeElement, keepId = active && active.id ? active.id : "", selStart = null, selEnd = null, nearId = "";
    // the nearest part of the screen that will still be there if the control that was pressed is not
    try { var near = active && active.closest ? active.closest("article[id], details[id], .gift[id], .block[id], .cover[id], li[id]") : null; nearId = near ? near.id : ""; } catch (e) { nearId = ""; }
    if (active && (active.tagName === "TEXTAREA" || (active.tagName === "INPUT" && active.type === "text"))) { try { selStart = active.selectionStart; selEnd = active.selectionEnd; } catch (e) { selStart = null; } }
    var lang = ui();
    document.documentElement.lang = lang;
    document.body.setAttribute("data-view", state.lost && LTApi.hasKey() ? "lost" : !state.data ? "welcome" : state.view);
    $("brand").textContent = t("brand"); $("thesis").textContent = t("thesis");
    try { document.title = t("brand"); } catch (e) { /* fine */ }
    var banner = $("sampleBanner");
    banner.hidden = LTApi.live; if (!LTApi.live) banner.textContent = t("sample_banner");
    var view;
    try {
      if (state.lost && LTApi.hasKey()) view = viewLost();
      else if (!state.data && LTApi.hasKey()) view = viewWaiting();
      else if (!state.data) view = viewWelcome();
      else if (state.view === "tables") view = viewTables();
      else if (state.view === "book") view = viewBook();
      else if (state.view === "our-table") view = viewTable();
      else view = viewTonight();
    } catch (e) {
      if (window.console && console.error) console.error(e);
      view = el("p", "error", t("e_server"));
    }
    var host = $("view");
    while (host.firstChild) host.removeChild(host.firstChild);
    if (state.data && state.offline && !state.lost) { var off = el("p", "status", t(state.offWhy === "server" ? "server_note" : "offline_note") + (state.offWhy === "server" && state.offDetail ? " [" + state.offDetail + "]" : "")); off.id = "offlineNote"; off.setAttribute("role", "status"); host.appendChild(off); }
    if (state.data && state.notes.reported) { var done = el("p", "status", t("reported_done")); done.id = "reportedNote"; done.setAttribute("role", "status"); host.appendChild(done); }
    host.appendChild(view);
    renderTabs();
    try { drawLayer(); renderNow(new Date()); } catch (e) { /* the map is decoration */ }
    if (keepId) {
      var again = $(keepId) || (nearId ? $(nearId) : null) || host;
      if (again && again !== document.activeElement) {
        try {
          if (again.id !== keepId && !again.hasAttribute("tabindex")) again.setAttribute("tabindex", "-1");
          again.focus({ preventScroll: true }); if (again.id === keepId && selStart !== null && again.setSelectionRange) again.setSelectionRange(selStart, selEnd);
        } catch (e) { /* fine */ }
      }
    }
    // a refusal is brought into view, so it is never left hidden under the keyboard or the tab bar
    if (state.scrollError) {
      state.scrollError = false;
      var bad = null, all = host.querySelectorAll(".error");
      for (var i = 0; i < all.length; i++) if (all[i].textContent) { bad = all[i]; break; }
      try { if (bad) bad.scrollIntoView({ block: "center" }); } catch (e) { /* fine */ }
    } else if (state.scrollTo) {
      var target = $(state.scrollTo); state.scrollTo = "";
      var calm = false; try { calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) { calm = false; }
      try { if (target) target.scrollIntoView({ block: "start", behavior: calm ? "auto" : "smooth" }); } catch (e) { /* fine */ }
    }
  }

  var framed = true; try { framed = window.top !== window.self; } catch (e0) { framed = true; }

  // ---------- notifications ----------
  // A notification says only that something is waiting. The server sends no words with it; the words come from here, in this device's language.
  var push = { state: "unknown", endpoint: "", told: "" };     // unknown, none (cannot), off, on, denied
  function pushOffered() { return LTApi.live && !!state.data && typeof state.data.me.push === "string" && state.data.me.push.length > 40; }
  function pushCan() { return pushOffered() && !framed && "serviceWorker" in window.navigator && "PushManager" in window && "Notification" in window; }
  function keyBytes(text) {
    var raw = window.atob(text.replace(/-/g, "+").replace(/_/g, "/")), out = new Uint8Array(raw.length);
    for (var i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
    return out;
  }
  function pushWords() {
    try { window.navigator.serviceWorker.ready.then(function (reg) { if (reg.active) reg.active.postMessage({ type: "words", title: t("brand"), body: t("push_body") }); }, function () { /* fine */ }); } catch (e) { /* fine */ }
  }
  // Looks at what this device already has: a family that turned notifications on stays on, whatever table the device now holds.
  function pushCheck() {
    if (!pushOffered()) return;
    if (!pushCan()) { if (push.state !== "none") { push.state = "none"; render(false); } return; }
    var key = LTApi.key();
    if (push.told === key && push.state !== "unknown") return;
    push.told = key;
    window.navigator.serviceWorker.ready.then(function (reg) { return reg.pushManager.getSubscription(); }).then(function (sub) {
      var was = push.state;
      push.state = window.Notification.permission === "denied" ? "denied" : sub ? "on" : "off";
      push.endpoint = sub ? sub.endpoint : "";
      if (sub && push.state === "on") { pushWords(); LTApi.pushOn(sub.endpoint).catch(function () { /* it will be tried again next time the app opens */ }); }
      if (was !== push.state) render(false);
    }, function () { push.state = "none"; render(false); });
  }
  function pushEnable(key) {
    act(key, function () {
      var asked;
      try { asked = Promise.resolve(window.Notification.requestPermission()); } catch (e) { asked = Promise.reject({ code: "push_failed" }); }
      return asked.then(function (answer) {
        if (answer !== "granted") { push.state = answer === "denied" ? "denied" : "off"; return Promise.reject({ code: "push_denied" }); }
        return window.navigator.serviceWorker.ready;
      }).then(function (reg) { return reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(state.data.me.push) }); })
        .then(function (sub) { push.endpoint = sub.endpoint; return LTApi.pushOn(sub.endpoint); })
        .then(function () { push.state = "on"; pushWords(); }, function (e) { return Promise.reject(e && typeof e.code === "string" ? e : { code: "push_failed" }); });
    });
  }
  function pushDisable(key) {
    act(key, function () {
      return window.navigator.serviceWorker.ready.then(function (reg) { return reg.pushManager.getSubscription(); }).then(function (sub) {
        var where = sub ? sub.endpoint : push.endpoint;
        return Promise.resolve(sub ? sub.unsubscribe() : true).then(function () { return where ? LTApi.pushOff(where) : null; });
      }).then(function () { push.state = "off"; push.endpoint = ""; }, function (e) { return Promise.reject(e && typeof e.code === "string" ? e : { code: "push_failed" }); });
    });
  }
  function pushBlock() {
    if (!pushOffered() || framed) return null;
    var b = el("div", "block"); b.id = "notify";
    add(b, el("h3", null, t("push_title")), el("p", "quiet", t("push_lead")), errorBox("push"));
    var row = el("div", "row");
    if (push.state === "on") { b.appendChild(el("p", "status", t("push_is_on"))); row.appendChild(button("b-push-off", t("push_off"), "link", function () { pushDisable("push"); })); }
    else if (push.state === "denied") b.appendChild(el("p", "note", t("push_denied")));
    else if (push.state === "none") b.appendChild(el("p", "note", t("push_unsupported")));
    else { var on = button("b-push-on", t("push_on"), "btn", function () { pushEnable("push"); }); on.disabled = !!state.busy.push || push.state === "unknown"; row.appendChild(on); }
    if (row.firstChild) b.appendChild(row);
    return b;
  }

  // ---------- on the Home Screen ----------
  // Kept on the phone, the app opens with a weak signal or none. Where the browser offers its own install prompt, we hold it for the button.
  var installPrompt = null;
  function standalone() {
    try { return (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) || window.navigator.standalone === true; } catch (e) { return false; }
  }
  window.addEventListener("beforeinstallprompt", function (e) { e.preventDefault(); installPrompt = e; if (state.view === "our-table") render(false); });
  window.addEventListener("appinstalled", function () { installPrompt = null; if (state.view === "our-table") render(false); });
  try {
    // only when the app is the page itself. Shown inside another page (a preview, for instance) it runs without a kept copy.
    if (!framed && "serviceWorker" in window.navigator && /^https?:$/.test(window.location.protocol)) window.navigator.serviceWorker.register("sw.js").catch(function () { /* the app works without it */ });
  } catch (e) { /* the app works without it */ }

  // ask the browser to keep this site's storage, since the table key lives there. Browsers may say no, and that is fine.
  try { if (LTApi.live && window.navigator.storage && window.navigator.storage.persist) window.navigator.storage.persist().catch(function () { /* fine */ }); } catch (e) { /* fine */ }

  // ---------- starting up ----------
  function readHash() {
    var h = "";
    try { h = (window.location.hash || "").replace(/^#/, ""); } catch (e) { h = ""; }
    var join = /^join-([A-Za-z0-9]{8})$/.exec(h);
    if (join) {
      if (local.used.indexOf(join[1].toUpperCase()) >= 0) { state.view = "tonight"; return; }      // that invitation was already used here
      // The code in the link just opened is the one that counts. It replaces anything typed or opened before, so an
      // older link can never be the one that is used.
      state.joinCode = join[1].toUpperCase(); state.view = "tables";
      local.drafts["w-invite"] = local.drafts["j-code"] = prettyCode(state.joinCode); saveLocal();
      return true;
    }
    if (VIEWS.indexOf(h) >= 0) state.view = h;
  }
  // An invitation code is for this visit only. One left in a box on an earlier day is forgotten before anything is drawn.
  delete local.drafts["w-invite"]; delete local.drafts["j-code"];
  readHash();
  // a second invitation link opened in the same tab must show its own code at once, even though the screen stays the same
  window.addEventListener("hashchange", function () { var before = state.view, fresh = readHash() === true; if (fresh) { delete state.errors.join; delete state.errors.create; } if (fresh || state.view !== before) render(true); });
  document.addEventListener("focusout", function () { if (saveTimer) saveNow(); window.setTimeout(function () { if (state.dirty && !fieldFocused()) render(false); }, 60); });
  var lastMinute = 0;
  function tick() {
    var now = new Date(), minute = Math.floor(now.getTime() / 60000);
    if (minute !== lastMinute) { lastMinute = minute; try { drawMap(now); renderNow(now); } catch (e) { /* decoration */ } }
  }
  if (LTApi.hasKey()) { state.data = readLast(); state.loading = !state.data; if (state.data) state.sig = JSON.stringify([state.data.me, state.data.links, state.data.dinners, state.data.gifts]); }
  window.addEventListener("pagehide", saveNow);
  document.addEventListener("visibilitychange", function () { if (document.hidden) saveNow(); });
  render(true); tick();
  window.setInterval(tick, 5000);
  window.setInterval(function () { if (!document.hidden) refresh(false); }, LTApi.live ? 20000 : 2000);
  document.addEventListener("visibilitychange", function () { if (!document.hidden) { tick(); refresh(false); } });
  var redraw = function () { try { drawMap(new Date()); } catch (e) { /* decoration */ } };
  if (window.ResizeObserver) { try { new ResizeObserver(redraw).observe(mapEl); } catch (e) { window.addEventListener("resize", redraw); } } else window.addEventListener("resize", redraw);
  refresh(true);
})();
