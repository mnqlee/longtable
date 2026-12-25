// The Long Table: the arithmetic. No DOM in this file, so every function here can be tested alone.
// Needs world.js (MAP, LAND, ZONES) and content.js loaded first.
var LT = (function () {
  "use strict";
  var RAD = Math.PI / 180, DAY_MS = 86400000;

  // ---------- time zones ----------
  var zoneTable = null;
  function zones() {
    if (zoneTable) return zoneTable;
    zoneTable = Object.create(null);
    ZONES.split("|").forEach(function (item) {
      var i = item.lastIndexOf(":"), ll = item.slice(i + 1).split(",");
      zoneTable[item.slice(0, i)] = [parseFloat(ll[0]), parseFloat(ll[1])];
    });
    return zoneTable;
  }
  function isKnownZone(zone) {
    return typeof zone === "string" && zone.length <= 64 && Object.prototype.hasOwnProperty.call(zones(), zone);
  }
  // Where on the map a time zone sits. Unknown zones fall back to the longitude their clock implies.
  function zoneCoord(zone, date) {
    if (isKnownZone(zone)) return zones()[zone].slice();
    var off = -(date || new Date()).getTimezoneOffset() / 60;
    if (!isFinite(off)) off = 0;
    return [15, Math.max(-180, Math.min(180, off * 15))];
  }
  function viewerZone() {
    try { return Intl.DateTimeFormat().resolvedOptions().timeZone || ""; } catch (e) { return ""; }
  }

  var fmtCache = Object.create(null);
  // Clock in another time zone, as numbers. Returns null if this browser does not know the zone.
  function clockIn(zone, date) {
    var f = fmtCache[zone];
    if (f === undefined) {
      try {
        f = new Intl.DateTimeFormat("en-US", { timeZone: zone, hourCycle: "h23", hour: "2-digit", minute: "2-digit" });
      } catch (e) { f = null; }
      fmtCache[zone] = f;
    }
    if (!f) return null;
    var h = NaN, m = NaN;
    try {
      f.formatToParts(date).forEach(function (p) {
        if (p.type === "hour") h = parseInt(p.value, 10);
        if (p.type === "minute") m = parseInt(p.value, 10);
      });
    } catch (e) { return null; }
    if (!isFinite(h) || !isFinite(m)) return null;
    h = h % 24;
    return { h: h, m: m, hours: h + m / 60 };
  }

  // ---------- the day's moments ----------
  function momentAt(hours) {
    for (var i = 0; i < MOMENTS.length; i++) {
      var mo = MOMENTS[i];
      if (mo.from < mo.to ? (hours >= mo.from && hours < mo.to) : (hours >= mo.from || hours < mo.to)) return mo;
    }
    return MOMENTS[MOMENTS.length - 1];
  }
  // Every city grouped by what its households are probably doing this minute.
  function cityMoments(date) {
    var groups = Object.create(null);
    MOMENTS.forEach(function (mo) { groups[mo.key] = []; });
    CITIES.forEach(function (c) {
      var zone = c[1], clock = clockIn(zone, date);
      if (!clock && c[2]) { zone = c[2]; clock = clockIn(zone, date); }
      if (!clock) return;
      groups[momentAt(clock.hours).key].push({ name: c[0], zone: zone, clock: clock });
    });
    // within a moment, the city furthest into it comes first
    Object.keys(groups).forEach(function (k) {
      groups[k].sort(function (a, b) {
        var mo = MOMENTS.filter(function (x) { return x.key === k; })[0];
        var pa = (a.clock.hours - mo.from + 24) % 24, pb = (b.clock.hours - mo.from + 24) % 24;
        return pb - pa || (a.name < b.name ? -1 : 1);
      });
    });
    return groups;
  }
  // "Lagos, Algiers and Paris", "Lagos, Algiers, Paris and 4 more"
  function nameList(names, max) {
    if (!names.length) return "";
    if (names.length === 1) return names[0];
    if (names.length <= max) return names.slice(0, -1).join(", ") + " and " + names[names.length - 1];
    return names.slice(0, max).join(", ") + " and " + (names.length - max) + " more";
  }

  // ---------- the sun ----------
  function toDays(date) { return date.getTime() / DAY_MS - 0.5 + 2440588 - 2451545; }
  var OBLIQ = RAD * 23.4397;
  function eclToEq(l, b) {
    return {
      dec: Math.asin(Math.sin(b) * Math.cos(OBLIQ) + Math.cos(b) * Math.sin(OBLIQ) * Math.sin(l)),
      ra: Math.atan2(Math.sin(l) * Math.cos(OBLIQ) - Math.tan(b) * Math.sin(OBLIQ), Math.cos(l))
    };
  }
  function sunAt(date) {
    var d = toDays(date);
    var M = RAD * (357.5291 + 0.98560028 * d);
    var C = RAD * (1.9148 * Math.sin(M) + 0.02 * Math.sin(2 * M) + 0.0003 * Math.sin(3 * M));
    // 102.9372 is where Earth's closest approach to the sun pointed in 2000. It drifts about 1.7 degrees a century.
    var L = M + C + RAD * (102.9372 + 0.0000471 * d) + Math.PI;
    var eq = eclToEq(L, 0);
    var theta0 = RAD * (280.16 + 360.9856235 * d);   // sidereal time at Greenwich
    return { dec: eq.dec, ra: eq.ra, theta0: theta0 };
  }
  // Sine of the sun's height above the horizon. Above 0 is day, below 0 is night.
  function sunHeight(lat, lon, sun) {
    var H = sun.theta0 + lon * RAD - sun.ra, phi = lat * RAD;
    return Math.sin(phi) * Math.sin(sun.dec) + Math.cos(phi) * Math.cos(sun.dec) * Math.cos(H);
  }
  // Where the sun is straight overhead.
  function subsolar(date) {
    var s = sunAt(date);
    var lon = ((s.ra - s.theta0) / RAD) % 360;
    if (lon > 180) lon -= 360;
    if (lon < -180) lon += 360;
    return { lat: s.dec / RAD, lon: lon };
  }
  // Clock time by longitude alone, ignoring borders. The dinner band on the map follows this.
  function longitudeHour(lon, date) {
    var utc = date.getUTCHours() + date.getUTCMinutes() / 60 + date.getUTCSeconds() / 3600;
    return ((utc + lon / 15) % 24 + 24) % 24;
  }
  // 1 in the middle of the 6-to-8 band, fading to 0 over half an hour either side.
  function tableGlow(hour) {
    var from = 18, to = 20, soft = 0.5;
    if (hour >= from && hour < to) return 1;
    if (hour >= from - soft && hour < from) return (hour - (from - soft)) / soft;
    if (hour >= to && hour < to + soft) return 1 - (hour - to) / soft;
    return 0;
  }

  // ---------- the moon ----------
  function moonAt(date) {
    var d = toDays(date), s = sunAt(date);
    var L = RAD * (218.316 + 13.176396 * d), M = RAD * (134.963 + 13.064993 * d), F = RAD * (93.272 + 13.229350 * d);
    var m = eclToEq(L + RAD * 6.289 * Math.sin(M), RAD * 5.128 * Math.sin(F));
    var dist = 385001 - 20905 * Math.cos(M), sdist = 149598000;
    var phi = Math.acos(Math.max(-1, Math.min(1,
      Math.sin(s.dec) * Math.sin(m.dec) + Math.cos(s.dec) * Math.cos(m.dec) * Math.cos(s.ra - m.ra))));
    var inc = Math.atan2(sdist * Math.sin(phi), dist - sdist * Math.cos(phi));
    var angle = Math.atan2(Math.cos(s.dec) * Math.sin(s.ra - m.ra),
      Math.sin(s.dec) * Math.cos(m.dec) - Math.cos(s.dec) * Math.sin(m.dec) * Math.cos(s.ra - m.ra));
    var fraction = (1 + Math.cos(inc)) / 2;
    var phase = 0.5 + 0.5 * inc * (angle < 0 ? -1 : 1) / Math.PI;   // 0 new, 0.25 first quarter, 0.5 full
    return { fraction: fraction, phase: phase, name: moonName(phase, fraction) };
  }
  function moonName(phase, fraction) {
    if (fraction >= 0.985) return "Full moon";
    if (fraction <= 0.015) return "New moon";
    var waxing = phase < 0.5;
    if (Math.abs(fraction - 0.5) <= 0.06) return waxing ? "First quarter" : "Last quarter";
    if (fraction < 0.5) return waxing ? "Waxing crescent" : "Waning crescent";
    return waxing ? "Waxing gibbous" : "Waning gibbous";
  }

  // ---------- the question ----------
  // Counts calendar days on the viewer's own calendar, so the question changes at their midnight.
  function dayNumber(date) {
    return Math.round(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / DAY_MS);
  }
  function mod(n, m) { return ((n % m) + m) % m; }
  function questionFor(day) { return QUESTIONS[mod(day + QUESTION_SHIFT, QUESTIONS.length)]; }
  function secondHelpingFor(day) { return QUESTIONS[mod(day + QUESTION_SHIFT + 19, QUESTIONS.length)]; }
  function languageFor(day) { return LANGS[mod(day * 7 + 3, LANGS.length)]; }

  // ---------- lanterns ----------
  var WISH_KEYS = null;
  function isWish(key) {
    if (!WISH_KEYS) { WISH_KEYS = Object.create(null); WISHES.forEach(function (w) { WISH_KEYS[w.key] = w.label; }); }
    return typeof key === "string" && Object.prototype.hasOwnProperty.call(WISH_KEYS, key);
  }
  function wishLabel(key) { return isWish(key) ? WISH_KEYS[key] : ""; }
  var TONIGHT_MS = DAY_MS, KEEP_MS = 7 * DAY_MS, SKEW_MS = 2 * 3600000;
  // Shared data comes from other people. Anything that is not exactly a lantern is dropped.
  function readLantern(id, data, now) {
    if (!data || typeof data !== "object") return null;
    if (!isKnownZone(data.zone) || !isWish(data.wish)) return null;
    var at = data.at;
    if (typeof at !== "number" || !isFinite(at)) return null;
    if (at > now + SKEW_MS || at < now - KEEP_MS) return null;
    return { id: String(id), zone: data.zone, wish: data.wish, at: at, tonight: at >= now - TONIGHT_MS };
  }
  function hash(str) {
    var h = 2166136261;
    for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  // Map position in percent. Lanterns from one zone spread out a little so they do not stack.
  function lanternSpot(lantern) {
    var c = zones()[lantern.zone], h = hash(lantern.id + "|" + lantern.zone);
    var jx = ((h & 0xffff) / 0xffff - 0.5) * 5, jy = (((h >>> 16) & 0xffff) / 0xffff - 0.5) * 4;
    return spot(c[0] + jy, c[1] + jx);
  }
  function spot(lat, lon) {
    lat = Math.max(MAP.latBot + 1, Math.min(MAP.latTop - 1, lat));
    lon = ((lon + 180) % 360 + 360) % 360 - 180;
    return { x: (lon + 180) / 360 * 100, y: (MAP.latTop - lat) / (MAP.latTop - MAP.latBot) * 100 };
  }
  function tally(lanterns) {
    var counts = Object.create(null), zonesSeen = Object.create(null), n = 0;
    lanterns.forEach(function (l) {
      if (!l.tonight) return;
      n++; counts[l.wish] = (counts[l.wish] || 0) + 1; zonesSeen[l.zone] = 1;
    });
    var rows = WISHES.map(function (w) { return { key: w.key, label: w.label, count: counts[w.key] || 0 }; })
      .filter(function (r) { return r.count > 0; })
      .sort(function (a, b) { return b.count - a.count; });
    return { total: n, zones: Object.keys(zonesSeen).length, rows: rows };
  }

  // ---- other tables ----
  // A readable place for a time zone: the city on our list if there is one, otherwise the zone's own city name.
  var labelCache = null;
  function zoneLabel(zone) {
    if (!isKnownZone(zone)) return "";
    if (!labelCache) {
      labelCache = Object.create(null);
      CITIES.forEach(function (c) { if (!labelCache[c[1]]) labelCache[c[1]] = c[0]; if (c[2] && !labelCache[c[2]]) labelCache[c[2]] = c[0]; });
    }
    return labelCache[zone] || zone.slice(zone.lastIndexOf("/") + 1).replace(/_/g, " ");
  }
  // Where a live table says it is. Anything that is not a real zone name is ignored.
  function placeOf(obj) {
    if (!obj || typeof obj !== "object") return null;
    return isKnownZone(obj.zone) ? obj.zone : null;
  }

  // ---- how it went ----
  var MOOD_KEYS = null;
  function moodInfo(key) {
    if (!MOOD_KEYS) { MOOD_KEYS = Object.create(null); MOODS.forEach(function (m) { MOOD_KEYS[m.key] = m; }); }
    return typeof key === "string" && Object.prototype.hasOwnProperty.call(MOOD_KEYS, key) ? MOOD_KEYS[key] : null;
  }
  // A mark is kept for the question of one calendar day. today is the reader's own day number.
  function readAnswer(id, data, now, today) {
    if (!data || typeof data !== "object") return null;
    if (!isKnownZone(data.zone) || !moodInfo(data.mood)) return null;
    var at = data.at, day = data.day;
    if (typeof at !== "number" || !isFinite(at) || at > now + SKEW_MS || at < now - 3 * DAY_MS) return null;
    if (typeof day !== "number" || Math.floor(day) !== day || Math.abs(day - today) > 2) return null;
    return { id: String(id), zone: data.zone, mood: data.mood, day: day, at: at };
  }
  function answerTally(answers, day) {
    var counts = Object.create(null), n = 0;
    answers.forEach(function (a) { if (a.day === day) { n++; counts[a.mood] = (counts[a.mood] || 0) + 1; } });
    var rows = MOODS.map(function (m) { return { key: m.key, tally: m.tally, count: counts[m.key] || 0 }; })
      .filter(function (r) { return r.count > 0; })
      .sort(function (a, b) { return b.count - a.count; });
    return { total: n, rows: rows };
  }

  return {
    zoneLabel: zoneLabel, placeOf: placeOf, moodInfo: moodInfo, readAnswer: readAnswer, answerTally: answerTally,
    zones: zones, isKnownZone: isKnownZone, zoneCoord: zoneCoord, viewerZone: viewerZone, clockIn: clockIn,
    momentAt: momentAt, cityMoments: cityMoments, nameList: nameList,
    sunAt: sunAt, sunHeight: sunHeight, subsolar: subsolar, longitudeHour: longitudeHour, tableGlow: tableGlow,
    moonAt: moonAt, moonName: moonName,
    dayNumber: dayNumber, questionFor: questionFor, secondHelpingFor: secondHelpingFor, languageFor: languageFor,
    isWish: isWish, wishLabel: wishLabel, readLantern: readLantern, lanternSpot: lanternSpot, spot: spot, tally: tally,
    hash: hash
  };
})();
