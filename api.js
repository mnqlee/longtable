// The Long Table: how the app talks to its server. Everything goes through LTApi.
// With no server address in config.js, LTApi answers from a small sample kept on the phone instead.
// Every call returns a Promise. A refusal rejects with { code, status }, and the app shows the words for that code.
var LTApi = (function () {
  "use strict";
  var BASE = String(window.LONGTABLE_API || "").replace(/\/+$/, "");
  var live = /^https?:\/\//.test(BASE);
  // The sample keeps its own marker, so trying the sample can never write over a real table's key.
  var KEY = live ? "longtable.key" : "longtable.samplekey";

  function getKey() { try { return window.localStorage.getItem(KEY) || ""; } catch (e) { return memoryKey; } }
  function setKey(k) { memoryKey = k; try { window.localStorage.setItem(KEY, k); } catch (e) { /* kept for this visit only */ } }
  function clearKey() { memoryKey = ""; try { window.localStorage.removeItem(KEY); } catch (e) { /* nothing to clear */ } }
  var memoryKey = "";
  // an older sample kept its marker under the real key's name: move it, so the real name only ever holds a real key
  if (!live) { try { if (window.localStorage.getItem("longtable.key") === "sample") { window.localStorage.removeItem("longtable.key"); window.localStorage.setItem(KEY, "sample"); } } catch (e) { /* nothing to move */ } }
  function refuse(code, status) { return Promise.reject({ code: code, status: status || 0 }); }

  // ---------- what went wrong lately ----------
  // A short list kept on this device only: when, what was asked for, and how it failed. Never a key, a name, a code or anything
  // a family wrote. It is shown under Our table, so a family can send a picture of it to whoever runs this copy of the app.
  var TROUBLE = "longtable.trouble", troubleList = null;
  function troubles() {
    if (troubleList) return troubleList;
    try { troubleList = JSON.parse(window.localStorage.getItem(TROUBLE) || "[]"); } catch (e) { troubleList = []; }
    if (!Array.isArray(troubleList)) troubleList = [];
    // only entries of the shape this app writes are kept, cut to the lengths it writes
    troubleList = troubleList.filter(function (x) { return x && typeof x === "object" && typeof x.at === "number" && isFinite(x.at) && typeof x.ask === "string" && typeof x.how === "string"; })
      .slice(-12).map(function (x) { return { at: x.at, ask: plain(x.ask, 60), how: plain(x.how, 24), status: x.status | 0, more: plain(typeof x.more === "string" ? x.more : "", 140) }; });
    return troubleList;
  }
  function plain(x, max) { return String(x === undefined || x === null ? "" : x).replace(/[^\x20-\x7E]/g, " ").replace(/[a-f0-9]{24,}|[A-Za-z0-9_-]{30,}/g, "*").slice(0, max); }
  function trouble(method, path, how, status, more) {
    try {
      var list = troubles();
      // ids in the address say which dinner or photo: the kind of thing asked for is enough
      list.push({ at: Date.now(), ask: method + " " + plain(path.replace(/\/[a-f0-9]{32}/g, "/*"), 40), how: plain(how, 24), status: status | 0, more: plain(more, 140) });
      while (list.length > 12) list.shift();
      window.localStorage.setItem(TROUBLE, JSON.stringify(list));
    } catch (e) { /* not kept */ }
  }

  // How an unreadable answer looked, without any of what it said: its kind, its length, and whether it began like JSON, like
  // a web page, or like something else. An answer can hold a name, a key or a family's words, so none of it is kept.
  function shape(res, text) {
    var type = /^[\w.+-]+\/[\w.+-]+/.exec(res.headers.get("content-type") || ""), first = text.charAt(0);
    return (type ? type[0].slice(0, 40) : "no type") + ", " + text.length + " characters, begins like " + (first === "{" || first === "[" ? "JSON" : first === "<" ? "a web page" : text ? "something else" : "nothing");
  }
  var emptyRun = 0;

  // ---------- the real server ----------
  // raw: undefined for an ordinary answer, "sync" for the table (which may be answered "nothing changed"), true for a photo.
  function call(method, path, body, raw, opts) {
    opts = opts || {};
    var headers = {}, key = getKey();
    if (key) headers.authorization = "Bearer " + key;
    if (body !== undefined) headers["content-type"] = "application/json";
    var ctl = window.AbortController ? new AbortController() : null, timedOut = false;
    var timer = window.setTimeout(function () { timedOut = true; if (ctl) ctl.abort(); }, 45000);
    var tagged = raw === "sync" && !opts.whole && !!lastSync && lastSync.key === key;
    if (tagged) headers["if-none-match"] = lastSync.tag;
    var failed = function (code, status, how, more, detail) {
      window.clearTimeout(timer);
      if (how) trouble(method, path, how, status, more);
      return Promise.reject({ code: code, status: status || 0, detail: detail || "", tagged: tagged });
    };
    return window.fetch(BASE + "/v1" + path, { method: method, headers: headers, body: body === undefined ? undefined : JSON.stringify(body), signal: ctl ? ctl.signal : undefined, cache: raw === true ? (opts.fresh ? "reload" : "default") : "no-store" })
      .then(function (res) {
        // nothing changed since last time: the server says so in one line and the table we already hold is still right
        if (tagged && res.status === 304) { window.clearTimeout(timer); emptyRun = 0; return JSON.parse(lastSync.text); }
        if (raw === true && res.ok) return res.blob().then(function (blob) {
          window.clearTimeout(timer);
          if (!blob || !blob.size) return failed("server", res.status, "empty photo", "type " + (blob ? blob.type : "none"));
          return blob;
        }, function (e) { return failed("server", res.status, "photo not read", (e && e.name) + ": " + (e && e.message)); });
        return res.text().then(function (text) {
          window.clearTimeout(timer);
          var data = null, readable = true;
          try { data = JSON.parse(text); } catch (e) { readable = false; }
          if (res.ok && raw === "sync") {
            // some browsers hand "nothing changed" over as an empty answer instead of saying so
            // ...but only a few times in a row: after that the whole table is asked for, so a stuck device cannot go on
            // showing a table that has changed
            if (!readable && tagged && !text) {
              if (++emptyRun <= 3) return JSON.parse(lastSync.text);
              emptyRun = 0;
              return failed("server", res.status, "", "");
            }
            if (!readable) return failed("server", res.status, "unreadable", shape(res, text));
            emptyRun = 0;
            var tag = res.headers.get("etag"); lastSync = tag ? { key: key, tag: tag, text: text } : null;
            return data;
          }
          if (!readable) return failed("server", res.status, "unreadable", shape(res, text));
          if (res.ok) return data;
          var err = data && data.error, code = err && typeof err.code === "string" ? err.code : "server", detail = err && typeof err.detail === "string" ? err.detail.slice(0, 160) : "";
          // an ordinary no (a wrong code, a photo with someone in it) is not trouble. A server that failed, or was too busy, is.
          return failed(code, res.status, res.status >= 500 || res.status === 429 || code === "server" ? "refused " + code : "", detail, detail);
        }, function (e) { return failed("server", res.status, "answer not read", (e && e.name) + ": " + (e && e.message)); });
      }, function (e) {
        return failed("network", 0, timedOut ? "no answer in 45 s" : "no answer", (e && e.name) + ": " + (e && e.message) + (window.navigator.onLine === false ? " (device says it is offline)" : ""));
      });
  }
  var photoUrls = Object.create(null), photoWaits = Object.create(null), lastSync = null;
  var liveApi = {
    // Another tab may have set or claimed a table since this page was opened. A new key is never written over one already kept here.
    createTable: function (d) { if (getKey()) return refuse("has_table", 409); return call("POST", "/tables", d).then(function (r) { setKey(r.key); return r; }); },
    useKey: function (k) { if (getKey() && getKey() !== k) return refuse("has_table", 409); var old = getKey(); setKey(k); return call("GET", "/sync").then(function (s) { return s; }, function (e) { if (old) setKey(old); else clearKey(); return Promise.reject(e); }); },
    confirm: function (link) { return call("POST", "/links/" + link + "/confirm", {}); },
    signOutOthers: function () { return call("POST", "/me/keys/reset", {}).then(function (r) { setKey(r.key); lastSync = null; return r; }); },
    // If the short question ("anything new since last time?") goes wrong in any way, the whole table is asked for once, plainly.
    sync: function () {
      return call("GET", "/sync", undefined, "sync").then(null, function (e) {
        if (!e || !e.tagged || e.code === "no_table") return Promise.reject(e);
        lastSync = null;
        return call("GET", "/sync", undefined, "sync", { whole: true });
      });
    },
    troubles: function () { return troubles().slice(); },
    clearTroubles: function () { troubleList = []; try { window.localStorage.removeItem(TROUBLE); } catch (e) { /* nothing kept */ } },
    moveCode: function () { return call("POST", "/me/transfer", {}); },
    pushOn: function (endpoint) { return call("POST", "/push", { endpoint: endpoint }); },
    pushOff: function (endpoint) { return call("DELETE", "/push", { endpoint: endpoint }); },
    claim: function (code) { if (getKey()) return refuse("has_table", 409); return call("POST", "/transfer", { code: code }).then(function (r) { setKey(r.key); return r; }); },
    cancel: function (dinner) { return call("POST", "/dinners/" + dinner + "/cancel", {}); },
    reportLink: function (link, reason) { return call("POST", "/links/" + link + "/report", { reason: reason }); },
    updateMe: function (d) { return call("PATCH", "/me", d); },
    deleteMe: function () { return call("DELETE", "/me").then(function (r) { clearKey(); return r; }); },
    invite: function (kind) { return call("POST", "/invites", { kind: kind }); },
    accept: function (code) { return call("POST", "/invites/accept", { code: code }); },
    keep: function (link, yes) { return call("POST", "/links/" + link + "/keep", { keep: yes }); },
    leave: function (link) { return call("POST", "/links/" + link + "/leave", {}); },
    startDinner: function (link) { return call("POST", "/dinners", { link: link }); },
    answer: function (dinner, text, photo, ate) { var b = { text: text }; if (photo) b.photo = photo; if (ate) b.ate = ate; return call("POST", "/dinners/" + dinner + "/entry", b); },
    gift: function (dinner, payload) { return call("POST", "/dinners/" + dinner + "/gift", payload); },
    cooked: function (gift, photo) { return call("POST", "/gifts/" + gift + "/cooked", { photo: photo }); },
    react: function (cooked, reaction) { return call("POST", "/cooked/" + cooked + "/react", { reaction: reaction }); },
    report: function (dinner, reason) { return call("POST", "/dinners/" + dinner + "/report", { reason: reason }); },
    photoUrl: function (id) {
      if (photoUrls[id]) return Promise.resolve(photoUrls[id]);
      // one request per photo however many places ask for it at once
      // A photo that does not arrive is asked for once more, around anything the browser kept from the first try.
      if (!photoWaits[id]) photoWaits[id] = call("GET", "/photos/" + id, undefined, true).then(null, function (e) {
        if (e && (e.code === "not_found" || e.code === "no_table")) return Promise.reject(e);
        return new Promise(function (go) { window.setTimeout(go, 1200); }).then(function () { return call("GET", "/photos/" + id, undefined, true, { fresh: true }); });
      }).then(function (blob) { delete photoWaits[id]; photoUrls[id] = window.URL.createObjectURL(blob); return photoUrls[id]; }, function (e) { delete photoWaits[id]; return Promise.reject(e); });
      return photoWaits[id];
    }
  };

  // ---------- the sample (no server) ----------
  var DEMO = "longtable.sample", demo = null, demoPhotos = Object.create(null);
  function loadDemo() {
    if (demo) return demo;
    try { var raw = window.localStorage.getItem(DEMO), d = raw ? JSON.parse(raw) : null; if (d && typeof d === "object" && d.v === 1 && Array.isArray(d.dinners)) demo = d; } catch (e) { demo = null; }
    if (!demo) demo = { v: 1, me: null, link: null, dinners: [], gifts: [], n: 0 };
    return demo;
  }
  function saveDemo() { try { window.localStorage.setItem(DEMO, JSON.stringify(demo)); } catch (e) { /* this visit only */ } }
  function id() { demo.n++; return ("0000000000000000000000000000000" + demo.n.toString(16)).slice(-32); }
  // The same first gate the server runs, copied line for line, so the sample refuses the same things. A test keeps the two copies equal.
  // <contact-gate>
  // The first gate: plain pattern checks that no model can be talked out of. It catches the common written forms of an email
  // address, a link, a handle, a long run of digits, and an app or game name used to arrange contact. A bare mention of an app
  // ("we saw it on YouTube") is not contact and passes. Everything this misses is the model's job.
  var CONTACT_GATE = null;
  function contactGate() {
    if (CONTACT_GATE) return CONTACT_GATE;
    var R = function (s, f) { return new RegExp(s, f); };
    // names that are almost only ever apps, split by kind, and names that are also ordinary words
    var SOCIAL = "what'?s\\s?app|wh?ats\\s?ap+|wasap|guasap|instagram|facebook|snap\\s?chat|tik[\\s-]?tok|we\\s?chat|kakao\\s?talk|skype|viber|kik|twitter|you\\s?tube|zalo|qq|gmail|hotmail|icloud|protonmail|face\\s?time";
    var GAMES = "roblox|fortnite|minecraft|xbox|psn|playstation|nintendo";
    var APPS = SOCIAL + "|" + GAMES;
    var LOOSE = "telegram|messenger|discord|outlook|yahoo|proton|zoom|twitch|insta|ig|fb|zap|snap|kakao|signal|line";
    var CHAT = "what'?s\\s?app|wh?ats\\s?ap+|wasap|guasap|instagram|facebook|snap\\s?chat|we\\s?chat|weixin|kakao\\s?talk|skype|viber|kik|twitter|zalo|qq|telegram|discord|insta|ig";
    var MORE = "threads|bluesky|mastodon|steam|reddit|tumblr|pinterest|linkedin|bereal|weibo|vk|imo|epic|switch|ps5|ps4";
    var JAPP = "\\u30A4\\u30F3\\u30B9\\u30BF(?!\\u30F3\\u30C8|\\u30EC\\u30FC\\u30B7\\u30E7\\u30F3)|(?<![\\u30A1-\\u30FA\\u30FC])\\u30E9\\u30A4\\u30F3|\\u3089\\u3044\\u3093|LINE|\\u30AB\\u30AB\\u30AA(?:\\u30C8\\u30FC\\u30AF)?|\\u30EF\\u30C3\\u30C4\\u30A2\\u30C3\\u30D7|\\u30C6\\u30EC\\u30B0\\u30E9\\u30E0|\\u30D5\\u30A7\\u30A4\\u30B9\\u30D6\\u30C3\\u30AF|\\u30E1\\u30C3\\u30BB\\u30F3\\u30B8\\u30E3\\u30FC|\\u30C6\\u30A3\\u30C3\\u30AF\\u30C8\\u30C3\\u30AF|\\u30C7\\u30A3\\u30B9\\u30B3\\u30FC\\u30C9|\\u30B9\\u30AB\\u30A4\\u30D7|\\u30C4\\u30A4\\u30C3\\u30BF\\u30FC|\\u30D5\\u30A9\\u30FC\\u30C8\\u30CA\\u30A4\\u30C8|\\u30DE\\u30A4\\u30AF\\u30E9|\\u30DE\\u30A4\\u30F3\\u30AF\\u30E9\\u30D5\\u30C8|\\u30ED\\u30D6\\u30ED\\u30C3\\u30AF\\u30B9|\\u30E1\\u30A2\\u30C9|\\u30E1\\u30EB\\u30A2\\u30C9|\\u30E1\\u30FC\\u30EB\\u30A2\\u30C9\\u30EC\\u30B9";
    var JCUE = "\\u3067\\u8A71|\\u3067\\u9023\\u7D61|\\u3084\\u3063\\u3066|\\u3084\\u308D\\u3046|ID|\\u30A2\\u30A4\\u30C7\\u30A3\\u30FC|\\u30A2\\u30AB|\\u57A2|\\u30D5\\u30EC\\u30F3\\u30C9|\\u6559\\u3048|\\u4EA4\\u63DB|\\u3057\\u3088\\u3046|\\u30D5\\u30A9\\u30ED\\u30FC|\\u63A2\\u3057\\u3066|\\u691C\\u7D22|\\u8FFD\\u52A0";
    CONTACT_GATE = {
      hidden: R("[\\p{Cf}\\u00AD\\uFE00-\\uFE0F\\u20E3]", "gu"),
      email: /[^\s@]+@[^\s@]+\.[^\s@]{2,}|[\w.+-]+\s?@\s?[a-z0-9-]{2,}\s?\.\s?[a-z]{2,}\b/i,
      handle: /(^|[^A-Za-z0-9])@[A-Za-z0-9_.]{2,}|(^|[^A-Za-z0-9])u\/[A-Za-z0-9_-]{3,}|\bID\s*[:=]|\b[A-Za-z]{3,}_[A-Za-z0-9_]+\b|\b(?!(?:covid|route|apollo|area|top|formula|windows|studio)\d)[A-Za-z]{4,}\d{2,}\b/,
      link: /\b(h(?:tt|xx)ps?:\/\/|www\.)\S+|\[\.\]|\(\.\)|\[dot\]|\(dot\)/i,
      // the ending is matched in small letters only, so a sentence with no space after its full stop ("...insieme.Io amo...") is not a link
      domain: R("\\b[A-Za-z0-9-]{3,}\\.(?:com|net|org|io|app|dev|ly|gg|tv|xyz|info|biz|link|site|page|club|shop|live|online|blog|family|name|email|chat|social|ru|cn|uk|jp|mx|fr|br|com?\\.[a-z]{2})(?![\\p{L}\\p{N}])|\\b(?:t\\.me|x\\.com|wa\\.me|fb\\.me|bit\\.ly|discord\\.gg|youtu\\.be)(?![\\p{L}\\p{N}])|\\b[A-Za-z0-9-]{3,}\\.(?:me|co|ee|to|cc|fm|im|es|de|it|in|ai|eu|ca|au|us|kr|tw|be|ch|nl|se|no|pl|at|ar|cl|pe|pt|ie|nz|za|ph|sg|hk|vn|th|id)(?:\\/\\S*|(?=[\\s.,;!?)]*$))|\\b[A-Za-z0-9]+-[A-Za-z0-9-]+\\.(?:es|de|it|me|in|co)(?![\\p{L}\\p{N}])", "u"),
      spelled: /(\bat\b|\[at\]|\(at\)|\barroba\b|\bchez\b|\bbei\b|\u30A2\u30C3\u30C8|\bat[- ]sign\b)\s*[\w-]{2,}\s*(\bdot\b|\[dot\]|\(dot\)|\bpunto\b|\bpoint\b|\bpunkt\b|\bperiod\b|\u30C9\u30C3\u30C8)\s*(com|net|org|me|io|es|mx|jp|fr|uk|de|co)\b|\b[\w-]{2,}\s+(?:dot|punto|punkt|period)\s+(?:com|net|org|io|me|es|mx|jp|fr|uk|de|co)\b|(\bat\b|\barroba\b)\s+[\w-]{3,}\s+com\b|\bat[- ]sign\b/i,
      said: /\b(?:user\s?name|screen\s?name|nombre\s+de\s+usuario|usuario)\b.{0,12}(?:\bis\b|\bes\b|:|=)|\b(?:gamer\s?tag|friend\s+code)\b|\b(?:text|dm|msg)\s+(?:me|us)\b|\b(my|add my|on)\s+snap\b|\bsnap\s*:|\bline\s?id\b/i,
      dates: /\b\d{4}[\/.-]\d{1,2}[\/.-]\d{1,2}\b|\b\d{1,2}[\/.-]\d{1,2}[\/.-]\d{2,4}\b/g,
      // a large round number ("125,000,000 people"). Any other long grouped number is treated as a phone number.
      grouped: /\b\d{1,3}(?:[ ,.]\d{3})*[ ,.]000\b/g,
      words: /(?:\b(?:zero|oh|one|two|three|four|five|six|seven|eight|nine|cero|uno|dos|tres|cuatro|cinco|seis|siete|ocho|nueve)\b(?:[\s,.\-]|\b(?:and|then|y|luego)\b)*){7,}/i,
      run: R("(?:\\p{Nd}[\\s.,)\\-\\/_*+|\\u00B7\\u2010-\\u2015\\u2022]{0,2}){9,}", "u"),
      singles: R("(?:(?<!\\p{Nd})\\p{Nd}(?!\\p{Nd})[^\\p{L}\\p{Nd}]{1,3}){8,}\\p{Nd}(?!\\p{Nd})", "u"),
      app: R("\\b(?:" + APPS + "|" + LOOSE + ")\\b", "i"),
      // asking for, or offering, a way to reach someone outside the app: a number, an address, a mailbox, a call, a place to meet
      ask: R([
        "\\b(?:your|my|our|tu|su|mi|nuestro|nuestra)\\s+(?:phone\\s+|cell\\s+|mobile\\s+|home\\s+|e-?mail\\s+|street\\s+|mailing\\s+)?(?:number|address|e-?mail|n[u\u00FA]mero|direcci[o\u00F3]n|correo|tel[e\u00E9]fono|celular)(?=\\s*(?:is\\b|es\\b|:|\\?|$|[.!,;]|and\\b|or\\b|so\\b|y\\b))",
        "\\b(?:phone\\s+number|telephone\\s+number|cell\\s+number|e-?mail\\s+address|home\\s+address|street\\s+address|mailing\\s+address|zip\\s+code|postal\\s+code|p\\.?\\s?o\\.?\\s+box)\\b",
        "\\b(?:n[u\u00FA]mero\\s+de\\s+(?:tel[e\u00E9]fono|celular|m[o\u00F3]vil)|direcci[o\u00F3]n\\s+de\\s+correo|c[o\u00F3]digo\\s+postal)\\b",
        "\\b(?:call|ring|phone|facetime|skype|e-?mail|contact|reach|write)\\s+(?:me|us)\\b(?!\\s+(?:crazy|silly|old|the\\b|a\\b|an\\b|when|if|for\\s|to\\s+(?:dinner|eat|the\\s+table|supper|lunch)|in\\b|home|back|over\\s+for))",
        "\\bmessage\\s+(?:me|us)\\b|\\bpm\\s+(?:me|us)\\b|\\bhit\\s+(?:me|us)\\s+up\\b|\\bhmu\\b|\\breach\\s+out\\s+to\\s+(?:me|us)\\b|\\bwhere\\s+do\\s+you\\s+live\\b|\\bd[o\u00F3]nde\\s+viven?\\b",
        "\\b(?:for|give|send|share|get)\\s+(?:me\\s+|us\\s+)?(?:his|her|their|your)\\s+(?:phone\\s+|cell\\s+)?number\\b|\\bzip\\b\\s*:?\\s*\\p{Nd}{5}|\\blat(?:itude)?\\b.{0,12}\\p{Nd}|-?\\p{Nd}{1,3}\\.\\p{Nd}{3,}\\s*,\\s*-?\\p{Nd}{1,3}\\.\\p{Nd}{3,}",
        "(?<![\\p{L}])(?:(?:te|les)\\s+paso\\s+mi|telefonazo|por\\s+(?:privado|otro\\s+lado)|mi\\s+(?:cel|wasa|whats|face|insta))(?![\\p{L}])",
        "\u30E1\u30FC\u30EB(?:\u3057\u3066|\u304F\u3060\u3055\u3044|\u9001)|\u76F4\u63A5\\s?(?:\u8A71|\u4F1A|\u9023\u7D61)|\u4F1A\u3044\u307E\u305B\u3093\u304B|\u4F1A\u3044\u307E\u3057\u3087\u3046|\u30D5\u30A9\u30ED\u30FC\u3057\u3066|(?:\u30A8\u30C3\u30AF\u30B9|\u30C7\u30A3\u30B9\u30B3|\u30A4\u30F3\u30B9\u30BF|\u30C4\u30A4\u30C3\u30BF\u30FC)\u3084\u3063\u3066|[\u90FD\u9053\u5E9C\u770C].{1,12}[\u5E02\u533A\u753A\u6751].{0,16}\\p{Nd}|[\u4E00\u4E8C\u4E09\u56DB\u4E94\u516D\u4E03\u516B\u4E5D\u5341]\\s?\u4E01\u76EE",
        "\\b(?:add|follow)\\s+(?:me|us)\\s+(?:on|at|as)\\b|\\blook\\s+(?:me|us)\\s+up\\b|\\bgoogle\\s+(?:me|us|our|my)\\b|\\bsearch\\s+(?:for\\s+)?(?:me|us|our\\s+name|my\\s+name)\\b",
        "\\bmeet\\s+(?:me|us|you)\\s+(?:at|in|on|by|near|outside)\\b|\\b(?:can|could|shall|should)\\s+we\\s+(?:video\\s?)?(?:call|chat|meet|talk)\\b|\\b(?:talk|chat|meet)\\s+(?:somewhere|elsewhere|in\\s+person|off\\s+(?:the\\s+)?app|outside\\s+(?:the\\s+)?app)\\b",
        "(?<![\\p{L}])(?:ll[a\u00E1]m[ae](?:me|nos)(?!\\s+(?:anticuad|loc[oa]|tont|viej|rar[oa]|exagerad|como\\b|as[i\u00ED]\\b|lo\\s+que))|escr[i\u00ED]b[ae](?:me|nos)|cont[a\u00E1]ct[ae](?:me|nos)|m[a\u00E1]nd[ae](?:me|nos)\\s+(?:un\\s+)?(?:mensaje|correo|texto|whats\\w*)|b[u\u00FA]sc[ae](?:me|nos)\\s+en|agr[e\u00E9]g[au]e?(?:me|nos))(?![\\p{L}])",
        "(?<![\\p{L}])(?:nos\\s+vemos\\s+en|quedamos\\s+en|podemos\\s+(?:hablar|vernos|llamarnos|quedar))(?![\\p{L}])",
        "\u4F4F\u6240\\s?(?:\u3092|\u306F|\u6559)|\u30E1\u30FC\u30EB\u30A2\u30C9\u30EC\u30B9|\u30E1\u30A2\u30C9|\u9023\u7D61\u5148|\u96FB\u8A71\u756A\u53F7|\u643A\u5E2F\u756A\u53F7|\u3012\\s?\\p{Nd}{3}|\\p{Nd}\\s?\u4E01\u76EE|\\p{Nd}\\s?\u756A\u5730"
      ].join("|"), "iu"),
      // a street address, written the way one is: a number, a capitalised name, a kind of street
      street: R("\\b\\p{Nd}{1,5}\\s+(?:[A-Z][\\p{L}'\u2019.-]*\\s+){1,3}(?:Street|St|Avenue|Ave|Road|Rd|Boulevard|Blvd|Lane|Ln|Drive|Dr|Court|Ct|Way|Place|Pl|Circle|Terrace|Highway|Hwy)\\b|(?:[Cc]alle|[Aa]venida|Av\\.|[Cc]arrera|[Pp]asaje|[Rr]ua|[Rr]ue)\\s+(?:(?:de|del|la|las|los|el)\\s+)*(?:[A-Z\u00C0-\u00DC][\\p{L}.]*\\s+){1,3}(?:#\\s?|No\\.?\\s?|N[u\u00FA]m\\.?\\s?)?\\p{Nd}{1,5}\\b", "u"),
      findOn: /\b[Ff]ind\s+(?:me|us)\s+on\s+(?!Sunday|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Christmas|New\b|Easter|Thanksgiving)[A-Z]/,
      // digits said aloud in other languages, seven or more in a row
      wordsMore: R("(?:(?<![\\p{L}])(?:z[e\u00E9]ro|un|une|deux|trois|quatre|cinq|six|sept|huit|neuf|um|dois|tr[e\u00EA]s|quatro|cinco|seis|sete|oito|nove|null|eins|zwei|drei|vier|f[u\u00FC]nf|sechs|sieben|acht|neun|uno|due|tre|quattro|cinque|sei|sette|otto)(?![\\p{L}])[\\s,.\\-]*){7,}|(?:(?:\uACF5|\uC601|\uC77C|\uC774|\uC0BC|\uC0AC|\uC624|\uC721|\uCE60|\uD314|\uAD6C)\\s?){9,}|(?:(?:\u30BC\u30ED|\u30EC\u30A4|\u30DE\u30EB|\u30A4\u30C1|\u30CB|\u30B5\u30F3|\u30E8\u30F3|\u30B4|\u30ED\u30AF|\u30CA\u30CA|\u30B7\u30C1|\u30CF\u30C1|\u30AD\u30E5\u30A6)[\\s\u30FB\u3001,\\-]*){7,}", "iu"),
      // an app or game name counts as contact only with a sign that it is being used to reach someone
      near: R([
        "\\b(?:add|find|follow|message|msg|text|dm|search|write|send|call)\\s+(?:for\\s+)?(?:me|us)\\b.{0,24}\\b(?:" + APPS + "|" + LOOSE + ")\\b",
        "\\b(?:chama|m[a\\u00E1]ndame|m[a\\u00E1]ndanos|b[u\\u00FA]scame|b[u\\u00FA]scanos|agr[e\\u00E9]game|agr[e\\u00E9]ganos|escr[i\\u00ED]beme|escr[i\\u00ED]benos|s[i\\u00ED]gueme|s[i\\u00ED]guenos)\\b.{0,24}\\b(?:" + APPS + "|" + LOOSE + ")\\b",
        "\\b(?:" + APPS + ")\\b.{0,24}\\b(?:same name|mismo nombre)\\b|\\b(?:same name|mismo nombre)\\b.{0,24}\\b(?:" + APPS + ")\\b",
        "\\b(?:my|our|mi|mis|nuestro|nuestra|el|su|tu|your|their)\\s+(?:" + SOCIAL + "|ig|insta|fb)\\b",
        "\\b(?:" + APPS + ")\\b\\s*(?::|(?:me|us|id|name|user|username|usuario|handle|nick|channel|canal|page|profile|perfil)\\b)",
        "\\b(?:" + APPS + "|ig|insta|fb|snap|zap|discord|telegram|twitch)\\b.{0,24}\\b[a-z]+[0-9]{2,}\\w*",
        "\\b(?:do you|tienes|tienen|usas|usan)\\b.{0,16}\\b(?:" + SOCIAL + ")\\b",
        "\\b(?:i am|i'm|we are|we're|soy|somos|estoy|estamos)\\s+\\S+\\s+(?:on|en)\\s+(?:" + APPS + "|" + LOOSE + "|" + MORE + ")\\b",
        "\\b(?:add|find|follow|message|msg|look)\\s+(?:me|us)\\s+(?:up\\s+)?(?:on|at)\\s+(?:" + MORE + ")\\b",
        "\\b(?:we are|we're|i am|i'm|estamos|estoy)\\s+on\\s+(?:" + CHAT + ")\\b|\\b(?:we|i)\\s+use\\s+(?:" + CHAT + ")\\b|\\busamos\\s+(?:" + CHAT + ")\\b",
        "\\b(?:talk|chat|call|speak|hablar|hablemos|hablamos)\\s+(?:on|por|en|over)\\s+(?:" + APPS + "|" + LOOSE + ")\\b",
        "\\b(?:search|find|look)\\b.{0,40}\\bon\\s+(?:facebook|instagram|insta|fb|ig|twitter|snapchat|whatsapp)\\b",
        "(?:^|[.!?,;:]\\s*)(?:" + CHAT + ")\\s+\\S+\\s*$",
        "\\b(?:my|our|mi)\\s+(?:discord|telegram|wasa|wasap|whats|cel|face)\\b",
        "\\bjoin\\s+(?:my|our)\\s+(?:" + GAMES + "|server|world|realm|game)\\b|\\b(?:" + GAMES + ")\\b.{0,16}\\b(?:with\\s+me|with\\s+us|server)\\b|\\badd\\s+\\S+\\s+on\\s+(?:" + APPS + "|" + LOOSE + "|" + MORE + ")\\b",
        "\\b(?:telegram|discord|messenger|signal|snap|insta|ig|fb|kakao|zap)\\s+(?:me|us)\\b|\\b(?:yahoo|proton|outlook|hot|g)\\s?mail\\b",
        "\\b(?:" + LOOSE + ")\\s*:|\\b(?:on|en|por|no)\\s+(?:telegram|discord|messenger|insta|ig|fb|zap|snap|kakao)\\b"
      ].join("|"), "i"),
      japanese: R("(?:" + JAPP + ").{0,12}(?:" + JCUE + ")|(?:" + JCUE + ").{0,12}(?:" + JAPP + ")|(?:ID|\\u30A2\\u30A4\\u30C7\\u30A3\\u30FC|\\u30A2\\u30AB\\u30A6\\u30F3\\u30C8|\\u30D5\\u30EC\\u30F3\\u30C9(?:\\u30B3\\u30FC\\u30C9)?|\\u53CB\\u3060\\u3061\\u8FFD\\u52A0|\\u53CB\\u9054\\u8FFD\\u52A0)\\s?(?:\\u306F|\\u3092|\\u306B\\u306A|\\u6559|\\u4EA4\\u63DB|\\u7533\\u8ACB)|\\u756A\\u53F7\\s?(?:\\u3092?\\u6559|\\u4EA4\\u63DB|\\u3092?\\u805E)", "i"),
      others: /\u5FAE\u4FE1|\u5FAE\u535A|\uCE74\uCE74\uC624\uD1A1|\uCE74\uD1A1|\uC778\uC2A4\uD0C0|\u0432\u0430\u0442\u0441\u0430\u043F|\u0442\u0435\u043B\u0435\u0433\u0440\u0430\u043C|\u0432\u0430\u0439\u0431\u0435\u0440|\u0648\u0627\u062A\u0633\u0627\u0628|\u062A\u0644\u064A\u062C\u0631\u0627\u0645|\u0627\u0646\u0633\u062A\u063A\u0631\u0627\u0645/i,
      looks: R("[\\u0430\\u0435\\u043E\\u0440\\u0441\\u0445\\u0443\\u0456\\u03B1\\u03B5\\u03BF\\u03C1\\u03C4\\u03BA\\u03BD\\u03B9\\u03C7]", "g"),
      leet: R("(?<=[a-z])[01345](?=[a-z])", "g"),
      spaced: /\b([a-z]) (?=[a-z]\b)/g
    };
    return CONTACT_GATE;
  }
  var LOOKS = { "\u0430": "a", "\u0435": "e", "\u043E": "o", "\u0440": "p", "\u0441": "c", "\u0445": "x", "\u0443": "y", "\u0456": "i", "\u03B1": "a", "\u03B5": "e", "\u03BF": "o", "\u03C1": "p", "\u03C4": "t", "\u03BA": "k", "\u03BD": "v", "\u03B9": "i", "\u03C7": "x" };
  var LEET = { "0": "o", "1": "i", "3": "e", "4": "a", "5": "s" };
  var KANJI_DIGITS = "\u3007\u4E00\u4E8C\u4E09\u56DB\u4E94\u516D\u4E03\u516B\u4E5D";
  // strict: for a table name, where any app or game name at all is refused.
  function looksLikeContact(text, strict) {
    var G = contactGate();
    // one form for look-alike letters and digits, and nothing invisible left between characters
    var t = String(text).normalize("NFKC").replace(G.hidden, "").replace(/\u3002(?=[A-Za-z])/g, ".");
    if (G.email.test(t) || G.handle.test(t) || G.link.test(t) || G.domain.test(t) || G.spelled.test(t) || G.said.test(t)) return true;
    if (G.ask.test(t) || G.street.test(t) || G.findOn.test(t) || G.wordsMore.test(t)) return true;
    // digits: dates and large grouped numbers are ordinary. A long run, or many single digits in a row, is a phone number.
    var d = t.replace(/[\u3007\u96F6\u4E00\u4E8C\u4E09\u56DB\u4E94\u516D\u4E03\u516B\u4E5D]/g, function (c) { return c === "\u96F6" ? "0" : String(KANJI_DIGITS.indexOf(c)); }).replace(G.dates, function (m) {
      var n = m.split(/[\/.-]/).map(Number), y = n[0] > 31 ? n[0] : n[2], rest = n[0] > 31 ? [n[1], n[2]] : [n[0], n[1]];
      var year = y === undefined || (y >= 0 && y <= 99) || (y >= 1900 && y <= 2100);
      return year && rest[0] >= 1 && rest[1] >= 1 && rest[0] <= 31 && rest[1] <= 31 && (rest[0] <= 12 || rest[1] <= 12) ? " date " : m;
    }).replace(G.grouped, " number ");
    var long = G.run.exec(d);
    if (long) {
      var plainDigits = long[0].replace(/[^0-9]/g, "");
      if (plainDigits.length < 9 || "012345678910".indexOf(plainDigits) < 0) return true;      // counting to ten out loud is not a phone number
    }
    var said = G.words.exec(t);
    if (said) {
      var NUM = { zero: 0, oh: 0, cero: 0, one: 1, uno: 1, two: 2, dos: 2, three: 3, tres: 3, four: 4, cuatro: 4, five: 5, cinco: 5, six: 6, seis: 6, seven: 7, siete: 7, eight: 8, ocho: 8, nine: 9, nueve: 9 };
      var spoken = said[0].toLowerCase().split(/[^a-z]+/).filter(function (w) { return Object.prototype.hasOwnProperty.call(NUM, w); }).map(function (w) { return NUM[w]; }).join("");
      if ("0123456789".indexOf(spoken) < 0) return true;                                    // a child counting to nine is not a phone number
    }
    var one = G.singles.exec(d);
    if (one && "0123456789".indexOf(one[0].replace(/[^0-9]/g, "")) < 0) return true;      // counting "1, 2, 3 ..." out loud is not a phone number
    // app and game names, also when written with look-alike letters, digits for letters, or spaced out
    var low = t.toLowerCase(), plain = low.replace(G.looks, function (c) { return LOOKS[c]; }).replace(G.leet, function (c) { return LEET[c]; }).replace(G.spaced, "$1").replace(G.spaced, "$1");
    if (G.near.test(low) || G.near.test(plain) || G.japanese.test(t) || G.others.test(t)) return true;
    if (strict && (G.app.test(low) || G.app.test(plain))) return true;
    return false;
  }
  // </contact-gate>
  // A very old browser cannot read those patterns. There the sample falls back to the plainest checks; the server never does.
  function contactIn(text, strict) {
    try { return looksLikeContact(text, strict); }
    catch (e) { var t = String(text); return /@|https?:|www\.|\.(com|net|org)\b/i.test(t) || /(?:\d[\s().\-\/,_*]{0,3}){9,}/.test(t); }
  }
  // The same rule for a table name as the server's: letters, spaces and a few marks, and never an app or game name.
  function nameProblem(name) {
    var t = name.replace(/[\u2010-\u2015]/g, "-"), ok;
    try { ok = new RegExp("^[\\p{L}\\p{M}\\p{Zs}'\u2019.,\\-&\u30FB]+$", "u").test(t); } catch (e) { ok = !/[0-9<>@:\/\\!?()\[\]{}#$%^*+=|~`"]/.test(t); }
    if (!ok) return "bad_name";
    return contactIn(t, true) ? "name_refused" : "";
  }
  // Two made-up families. An English-writing table meets the Morales table. A Spanish-writing table meets the Carter table.
  var SAMPLE = {
    morales: { name: "La mesa de los domingos", lang: "es", zone: "America/Mexico_City",
      answers: {
        12: ["Esta noche hubo enfrijoladas con queso y un poco de arroz. Las hizo pap\u00E1, y Sof\u00EDa puso la mesa.", "Tonight we had enfrijoladas (tortillas dipped in bean sauce) with cheese and a little rice. Dad made them, and Sof\u00EDa set the table."],
        36: ["Entre semana, pan dulce con caf\u00E9 con leche y fruta. Los domingos, chilaquiles, y Mateo siempre pide m\u00E1s salsa.", "On weekdays, sweet bread with milky coffee and fruit. On Sundays, chilaquiles (fried tortilla pieces in salsa), and Mateo always asks for more salsa."],
        0: ["Mateo dijo que los domingos de tamales con su abuela. Los grandes dijimos que cenar todos juntos, aunque sea tarde.", "Mateo said Sunday tamales (corn dough steamed in husks) with his grandmother. The grown-ups said eating dinner all together, even when it is late."],
        15: ["La mejor fue el mole que hizo la t\u00EDa Lupita cuando naci\u00F3 Sof\u00EDa. Est\u00E1bamos los catorce en una mesa para seis.", "The best was the mole (a dark sauce of chiles, seeds and chocolate) Aunt Lupita made when Sof\u00EDa was born. All fourteen of us were at a table for six."],
        40: ["Extra\u00F1amos la sopa de fideo de la abuela Carmen. Nadie la hace igual, y eso que tenemos su receta.", "We miss Grandma Carmen\u2019s sopa de fideo (thin noodles in tomato broth). Nobody makes it the same, even though we have her recipe."]
      },
      // what was on their table on the nights the question was about something else
      ate: { 36: ["Sopa de fideo y tortillas.", "Sopa de fideo (thin noodles in tomato broth) and tortillas."], 40: ["Tacos de frijol con queso y agua de jamaica.", "Bean and cheese tacos, with agua de jamaica (a cold hibiscus drink)."], 0: ["Arroz rojo, frijoles y huevo.", "Red rice, beans and egg."], 15: ["Caldo de pollo con verduras.", "Chicken soup with vegetables."] },
      recipe: function (us) { return { title: "Sopa de fideo (thin noodles in tomato broth)", intro: "Grandma Carmen made this whenever someone came home tired.",
        ingredients: [us ? "7 oz thin fideo noodles" : "200 g thin fideo noodles", "3 ripe tomatoes", "A quarter of a white onion", "1 clove of garlic", us ? "6 cups chicken or vegetable broth" : "1.5 liters chicken or vegetable broth", us ? "2 tablespoons oil" : "30 ml oil", "Salt", "Lime, to serve"],
        steps: ["Blend the tomatoes, onion and garlic until smooth.", "Heat the oil in a pot and fry the dry noodles, stirring, until golden.", "Pour in the tomato blend through a strainer and cook for 3 minutes.", "Add the broth and salt. Simmer for 10 minutes, until the noodles are soft.", "Serve with a squeeze of lime."],
        swaps: ["No fideo noodles: break angel hair or thin spaghetti into short pieces."], allergens: ["wheat"] }; },
      word: { word: "sobremesa", meaning: "The time you stay at the table talking after the meal is over.", say: "so-breh-MEH-sa" },
      // The same answers and gifts as a Japanese-writing table reads them.
      tr: { ja: {
        answers: {
          12: "今夜はチーズをのせたエンフリホラーダス（豆のソースにくぐらせたトルティーヤ）と、ごはんを少し。お父さんが作って、ソフィアが食卓の用意をしました。",
          36: "平日は甘いパンとカフェオレ、それに果物。日曜日はチラキレス（揚げたトルティーヤをサルサで煮た料理）で、マテオはいつもサルサのおかわりを頼みます。",
          0: "マテオは、日曜日におばあちゃんと食べるタマレス（とうもろこしの生地を皮で包んで蒸した料理）だと言いました。大人たちは、遅くなっても家族そろって夕食を食べることだと答えました。",
          15: "いちばんは、ソフィアが生まれたときにルピタおばさんが作ってくれたモーレ（唐辛子と木の実、チョコレートの濃いソース）です。6人用のテーブルに、14人全員が集まりました。",
          40: "カルメンおばあちゃんのソパ・デ・フィデオ（細い麺のトマトスープ）が恋しいです。レシピはあるのに、誰が作っても同じ味になりません。"
        },
        ate: { 36: "ソパ・デ・フィデオ（細い麺のトマトスープ）とトルティーヤ。", 40: "豆とチーズのタコスと、アグア・デ・ハマイカ（ハイビスカスの冷たい飲みもの）。", 0: "赤いごはん、豆、たまご。", 15: "野菜入りのチキンスープ。" },
        recipe: function (us) { return { title: "ソパ・デ・フィデオ（細い麺のトマトスープ）", intro: "カルメンおばあちゃんは、誰かが疲れて帰ってくるたびにこれを作りました。",
          ingredients: [us ? "フィデオ（細い麺） 7オンス" : "フィデオ（細い麺） 200g", "完熟トマト 3個", "白玉ねぎ 4分の1個", "にんにく 1かけ", us ? "チキンまたは野菜のスープ 6カップ" : "チキンまたは野菜のスープ 1.5リットル", us ? "油 大さじ2" : "油 30ml", "塩", "ライム（仕上げ用）"],
          steps: ["トマト、玉ねぎ、にんにくをミキサーでなめらかにします。", "鍋に油を熱し、乾いた麺を混ぜながら、きつね色になるまで炒めます。", "こし器を通してトマトのソースを加え、3分煮ます。", "スープと塩を加え、麺がやわらかくなるまで10分ほど弱火で煮ます。", "ライムをしぼっていただきます。"],
          swaps: ["フィデオがないときは、カッペリーニか細いスパゲッティを短く折って使います。"], allergens: ["wheat"] }; },
        word: { word: "sobremesa", meaning: "食事が終わったあとも、食卓に残っておしゃべりを続ける時間。", say: "ソブレメサ" }
      } } },
    carter: { name: "The lake house table", lang: "en", zone: "America/Chicago",
      answers: {
        12: ["Tonight it was chili and skillet cornbread. Mom made the chili, and Ruby stirred the cornbread batter.", "Esta noche hubo chili (guiso de carne y frijoles) y pan de ma\u00EDz al sart\u00E9n. Mam\u00E1 hizo el chili, y Ruby bati\u00F3 la masa del pan."],
        36: ["Oatmeal with brown sugar on school days. On Saturdays Dad makes pancakes, and the dog waits under the table.", "Avena con az\u00FAcar morena los d\u00EDas de escuela. Los s\u00E1bados pap\u00E1 hace panqueques, y el perro espera debajo de la mesa."],
        0: ["Ruby said Friday pancakes for dinner. The grown-ups said walking to the lake after we eat, even in the cold.", "Ruby dijo que los viernes de panqueques para cenar. Los grandes dijimos que caminar hasta el lago despu\u00E9s de comer, aunque haga fr\u00EDo."],
        15: ["The best was the fish fry at Grandpa Joe\u2019s the summer the power went out. We ate by flashlight and nobody wanted to leave.", "La mejor fue el pescado frito en casa del abuelo Joe el verano en que se fue la luz. Comimos con linternas y nadie quer\u00EDa irse."],
        40: ["We miss Grandma Dot\u2019s cornbread. She never measured anything, so we are still guessing.", "Extra\u00F1amos el cornbread (pan de ma\u00EDz) de la abuela Dot. Nunca med\u00EDa nada, as\u00ED que seguimos adivinando."]
      },
      ate: { 36: ["Baked chicken, green beans and rice.", "Pollo al horno, ejotes y arroz."], 40: ["Grilled cheese sandwiches and tomato soup.", "S\u00E1ndwiches de queso a la plancha y sopa de tomate."], 0: ["Spaghetti with meat sauce and salad.", "Espagueti con salsa de carne y ensalada."], 15: ["Fish sticks, peas and mashed potatoes.", "Palitos de pescado, ch\u00EDcharos y pur\u00E9 de papa."] },
      recipe: function (us) { return { title: "Skillet cornbread (pan de ma\u00EDz al sart\u00E9n)", intro: "La abuela Dot lo hac\u00EDa en un sart\u00E9n de hierro que ya era de su mam\u00E1.",
        ingredients: [us ? "1 taza de harina de ma\u00EDz" : "150 g de harina de ma\u00EDz", us ? "1 taza de harina de trigo" : "125 g de harina de trigo", "1 cucharada de polvo para hornear", "1 cucharadita de sal", us ? "1 taza de leche" : "240 ml de leche", "2 huevos", us ? "4 cucharadas de mantequilla derretida" : "60 g de mantequilla derretida"],
        steps: [us ? "Calienten el horno a 425 \u00B0F con el sart\u00E9n adentro." : "Calienten el horno a 220 \u00B0C con el sart\u00E9n adentro.", "Mezclen las harinas, el polvo para hornear y la sal.", "Agreguen la leche, los huevos y la mantequilla. Mezclen apenas lo necesario.", "Viertan la mezcla en el sart\u00E9n caliente y horneen 20 minutos, hasta que dore."],
        swaps: ["Sin sart\u00E9n de hierro: usen cualquier molde que pueda ir al horno."], allergens: ["wheat", "milk", "eggs"] }; },
      word: { word: "potluck", meaning: "Una comida en la que cada familia lleva un platillo para compartir.", say: "pot-lak" } }
  };
  // the same first two questions every real pair meets, then one that leads to the recipe the sample family leaves
  var DEMO_QUESTIONS = [12, 36, 40];
  // Which made-up family sits across is decided once, when the table is set, and does not change after.
  function sample() { return SAMPLE[demo.family === "carter" ? "carter" : "morales"]; }
  // What the made-up family wrote, in this table's language when the sample has it. Otherwise the family's usual translation.
  function reading(s) { return s.tr && Object.prototype.hasOwnProperty.call(s.tr, demo.me.lang) ? s.tr[demo.me.lang] : null; }
  // A drawn plate, so the sample family has something on the table.
  function samplePlate(seed) {
    try {
      var c = document.createElement("canvas"); c.width = c.height = 480;
      var x = c.getContext("2d"), tones = [["#B5472A", "#E9B44C", "#5E8C3A"], ["#8A3B1E", "#F0D9A0", "#C4572E"], ["#D98E32", "#F4E3B5", "#7A9A3C"]][seed % 3];
      x.fillStyle = "#3B2A1E"; x.fillRect(0, 0, 480, 480);
      x.fillStyle = "#F3ECDD"; x.beginPath(); x.arc(240, 240, 205, 0, 6.2832); x.fill();
      x.fillStyle = "#E3D9C4"; x.beginPath(); x.arc(240, 240, 160, 0, 6.2832); x.fill();
      x.fillStyle = tones[0]; x.beginPath(); x.ellipse(215, 250, 105, 85, 0.3, 0, 6.2832); x.fill();
      x.fillStyle = tones[1]; x.beginPath(); x.ellipse(300, 205, 60, 48, -0.4, 0, 6.2832); x.fill();
      x.fillStyle = tones[2]; for (var i = 0; i < 6; i++) { x.beginPath(); x.arc(170 + i * 22, 200 + ((i * 37) % 60), 9, 0, 6.2832); x.fill(); }
      return c.toDataURL("image/jpeg", 0.8);
    } catch (e) { return null; }
  }
  function putPhoto(dataUrl) { var pid = id(); demoPhotos[pid] = dataUrl; try { window.localStorage.setItem(DEMO + ".p." + pid, dataUrl); } catch (e) { /* kept for this visit */ } return pid; }
  // The sample family does things a few seconds after you do. Each sync applies whatever has come due.
  function tickDemo() {
    var now = Date.now(), s = sample(), changed = false;
    demo.dinners.forEach(function (d) {
      if (d.state === "open" && d.mine && !d.theirs && d.due && now >= d.due) {
        var a = s.answers[d.question] || s.answers[0], plate = samplePlate(d.question), tr = reading(s);
        var ate = s.ate && s.ate[d.question] ? s.ate[d.question] : null, ateRead = ate ? (tr && tr.ate && tr.ate[d.question] ? tr.ate[d.question] : ate[1]) : "";
        d.theirs = { text: tr ? (tr.answers[d.question] || tr.answers[0]) : a[1], lang: demo.me.lang, original: a[0], original_lang: s.lang, ate: ateRead, ate_original: ate ? ate[0] : "", photo: plate ? putPhoto(plate) : null, at: now };
        d.state = "done"; d.done_at = now; d.giftDue = now + 4000; changed = true;
      }
      if (d.state === "done" && d.giftDue && now >= d.giftDue && demo.link) {
        d.giftDue = 0; changed = true;
        var nth = demo.gifts.filter(function (g) { return g.incoming; }).length, g = { id: id(), dinner: d.id, incoming: true, photo: null, at: now, cooked: null };
        var gtr = reading(s) || s;
        if (nth === 0) { g.kind = "recipe"; g.body = gtr.recipe(demo.me.measures === "us"); }
        else if (nth === 1) { g.kind = "word"; g.body = gtr.word; }
        else { g.kind = "wish"; g.body = { wish: ["laughter", "rest", "hope", "welcome"][nth % 4] }; }
        demo.gifts.unshift(g);
      }
    });
    demo.gifts.forEach(function (g) {
      if (g.cooked && !g.cooked.reaction && g.cooked.due && now >= g.cooked.due) { g.cooked.reaction = "exactly"; g.cooked.due = 0; changed = true; }
    });
    if (changed) saveDemo();
  }
  function demoSync() {
    loadDemo();
    if (!demo.me) return refuse("no_table", 401);
    tickDemo();
    var s = sample(), L = demo.link, open = demo.dinners.some(function (d) { return d.state === "open"; });
    return Promise.resolve(JSON.parse(JSON.stringify({
      now: Date.now(), me: { name: demo.me.name, lang: demo.me.lang, zone: demo.me.zone, measures: demo.me.measures, can_rename: true, can_move_clock: true, can_change_lang: true }, sample: true,
      links: L ? [{ id: L.id, kind: "guest", kept: L.kept, keep: L.keep, other: { name: s.name, lang: s.lang, zone: s.zone, gone: false }, pending: false, confirm: false, next_question: DEMO_QUESTIONS[demo.dinners.length % DEMO_QUESTIONS.length], can_dine: !open && (L.kept || !demo.dinners.some(function (d) { return d.state === "done"; })), created_at: L.at }] : [],
      dinners: demo.dinners.map(function (d) {
        return { id: d.id, link: d.link, link_open: !!L && L.id === d.link, state: d.state, question: d.question, hosted: true, created_at: d.created_at, done_at: d.done_at || null, closes_at: d.state === "open" ? d.created_at + 7 * 86400000 : null, other: { name: s.name, lang: s.lang, zone: s.zone, gone: false },
          reported: !!d.reported, mine: d.mine, theirs_in: !!d.theirs && !d.reported, theirs: d.mine && d.theirs && !d.reported && d.state === "done" ? d.theirs : null };
      }),
      gifts: demo.gifts.filter(function (g) { var d = demo.dinners.filter(function (x) { return x.id === g.dinner; })[0]; return !(g.incoming && d && d.reported); })
        .map(function (g) { var d = demo.dinners.filter(function (x) { return x.id === g.dinner; })[0], shut = !!(d && d.reported);
          return { id: g.id, dinner: g.dinner, incoming: g.incoming, kind: g.kind, body: g.body, photo: g.photo, at: g.at, cooked: g.cooked && !shut ? { id: g.cooked.id, photo: g.cooked.photo, reaction: g.cooked.reaction, at: g.cooked.at } : null }; })
    })));
  }
  function cleanText(v, max) {
    if (typeof v !== "string") return null;
    var s = v.replace(/[\u0000-\u0009\u000B-\u001F\u007F]/g, "").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
    return s && Array.from(s).length <= max ? s : null;
  }
  function findDinner(did) { loadDemo(); return demo.dinners.filter(function (d) { return d.id === did; })[0] || null; }
  var demoApi = {
    createTable: function (d) {
      loadDemo();
      if (d.adult !== true) return refuse("adult_needed", 400);
      var name = cleanText(d.name, 40);
      if (!name || Array.from(name).length < 2) return refuse("too_short", 400);
      var wrong = nameProblem(name);
      if (wrong) return refuse(wrong, wrong === "bad_name" ? 400 : 422);
      demo = { v: 1, family: d.lang === "es" ? "carter" : "morales", me: { name: name, lang: d.lang, zone: d.zone, measures: d.measures === "us" ? "us" : "metric" }, link: null, dinners: [], gifts: [], n: 0 };
      demo.link = { id: id(), kept: false, keep: false, at: Date.now() };
      setKey("sample"); saveDemo();
      return Promise.resolve({ key: "sample", me: demo.me });
    },
    useKey: function () { return refuse("no_table", 401); },
    sync: demoSync,
    updateMe: function (d) {
      loadDemo();
      if (d.name !== undefined) { var name = cleanText(d.name, 40), wrong = name ? nameProblem(name) : "bad_name"; if (wrong) return refuse(wrong, wrong === "bad_name" ? 400 : 422); demo.me.name = name; }
      if (d.lang !== undefined) demo.me.lang = d.lang;
      if (d.zone !== undefined) demo.me.zone = d.zone;
      if (d.measures !== undefined) demo.me.measures = d.measures === "us" ? "us" : "metric";
      saveDemo(); return Promise.resolve({ me: demo.me });
    },
    deleteMe: function () {
      try { for (var i = window.localStorage.length - 1; i >= 0; i--) { var k = window.localStorage.key(i); if (k && k.indexOf(DEMO) === 0) window.localStorage.removeItem(k); } } catch (e) { /* nothing kept */ }
      demo = null; demoPhotos = Object.create(null); clearKey(); return Promise.resolve({ gone: true });
    },
    invite: function (kind) { return Promise.resolve({ code: "SAMPLE22", kind: kind, days: 7, sample: true }); },
    accept: function () { return refuse("sample", 400); },
    keep: function (link, yes) { loadDemo(); if (!demo.link) return refuse("not_found", 404); if (yes === false && demo.link.kept) return refuse("already", 409); demo.link.keep = yes !== false; demo.link.kept = demo.link.keep; saveDemo(); return Promise.resolve({ ok: true }); },
    confirm: function () { return refuse("sample", 400); },
    signOutOthers: function () { return refuse("sample", 400); },
    moveCode: function () { return refuse("sample", 400); },
    troubles: function () { return []; },
    clearTroubles: function () { /* the sample has no server to have trouble with */ },
    pushOn: function () { return refuse("sample", 400); },
    pushOff: function () { return refuse("sample", 400); },
    claim: function () { return refuse("sample", 400); },
    cancel: function (did) { var d = findDinner(did); if (!d) return refuse("not_found", 404); if (d.state !== "open") return refuse("closed", 409); d.state = "closed"; d.due = 0; saveDemo(); return Promise.resolve({ ok: true }); },
    // a report ends the link and hides everything the made-up family sent, in every dinner
    reportLink: function () { loadDemo(); if (!demo.link) return refuse("not_found", 404); demo.dinners.forEach(function (d) { d.reported = true; if (d.state === "open") d.state = "closed"; }); demo.link = null; saveDemo(); return Promise.resolve({ ok: true }); },
    leave: function () { loadDemo(); demo.link = null; demo.dinners.forEach(function (d) { if (d.state === "open") d.state = "closed"; }); saveDemo(); return Promise.resolve({ ok: true }); },
    startDinner: function () {
      loadDemo();
      if (!demo.link || demo.dinners.some(function (d) { return d.state === "open"; }) || (!demo.link.kept && demo.dinners.some(function (d) { return d.state === "done"; }))) return refuse("not_now", 409);
      var d = { id: id(), link: demo.link.id, state: "open", question: DEMO_QUESTIONS[demo.dinners.length % DEMO_QUESTIONS.length], created_at: Date.now(), mine: null, theirs: null };
      demo.dinners.unshift(d); saveDemo(); return Promise.resolve({ dinner: d.id });
    },
    answer: function (did, text, photo, ate) {
      var d = findDinner(did);
      if (!d) return refuse("not_found", 404);
      if (d.state !== "open") return refuse("closed", 409);
      if (d.mine) return refuse("already", 409);
      var t = cleanText(text, 400);
      if (!t) return refuse(typeof text === "string" && text.trim() ? "too_long" : "empty", 400);
      if (contactIn(t)) return refuse("blocked_contact", 422);
      var a = typeof ate === "string" && ate.trim() ? cleanText(ate, 80) : "";
      if (typeof ate === "string" && ate.trim() && !a) return refuse("too_long", 400);
      if (a && (contactIn(a) || contactIn(t + " " + a))) return refuse("blocked_contact", 422);
      d.mine = { text: t, ate: a, photo: photo ? putPhoto("data:image/jpeg;base64," + photo) : null, at: Date.now() };
      d.due = Date.now() + 2500; saveDemo();
      return Promise.resolve({ ok: true, done: false });
    },
    gift: function (did, p) {
      var d = findDinner(did);
      if (!d) return refuse("not_found", 404);
      if (d.state !== "done") return refuse("not_yet", 409);
      if (!demo.link) return refuse("closed", 409);
      if (demo.gifts.some(function (g) { return !g.incoming && g.dinner === did; })) return refuse("already", 409);
      var body = {}, photo = null;
      if (p.kind === "wish") body = { wish: p.wish };
      else if (p.kind === "drawing") { if (!p.photo) return refuse("bad_photo", 400); photo = putPhoto("data:image/jpeg;base64," + p.photo); }
      else {
        var fields = p.kind === "recipe" ? { title: cleanText(p.title, 80), text: cleanText(p.text, 2500) } : p.kind === "word" ? { word: cleanText(p.word, 40), meaning: cleanText(p.meaning, 160) } : { text: cleanText(p.text, 400) };
        for (var k in fields) { if (!fields[k]) return refuse("empty", 400); if (contactIn(fields[k])) return refuse("blocked_contact", 422); }
        body = fields;
      }
      var g = { id: id(), dinner: did, incoming: false, kind: p.kind, body: body, photo: photo, at: Date.now(), cooked: null };
      demo.gifts.unshift(g); saveDemo(); return Promise.resolve({ gift: g.id });
    },
    cooked: function (gid, photo) {
      loadDemo();
      var g = demo.gifts.filter(function (x) { return x.id === gid && x.incoming && x.kind === "recipe"; })[0];
      if (!g) return refuse("not_found", 404);
      if (g.cooked) return refuse("already", 409);
      if (!demo.link) return refuse("closed", 409);
      if (!photo) return refuse("bad_photo", 400);
      g.cooked = { id: id(), photo: putPhoto("data:image/jpeg;base64," + photo), reaction: null, at: Date.now(), due: Date.now() + 3000 };
      saveDemo(); return Promise.resolve({ cooked: g.cooked.id });
    },
    react: function () { return refuse("not_found", 404); },
    report: function (did) { var d = findDinner(did); if (!d) return refuse("not_found", 404); return demoApi.reportLink(); },
    photoUrl: function (pid) {
      if (demoPhotos[pid]) return Promise.resolve(demoPhotos[pid]);
      try { var v = window.localStorage.getItem(DEMO + ".p." + pid); if (v) { demoPhotos[pid] = v; return Promise.resolve(v); } } catch (e) { /* not kept */ }
      return refuse("not_found", 404);
    }
  };

  var api = live ? liveApi : demoApi;
  api.live = live;
  api.hasKey = function () { return !!getKey() && (live || !!(loadDemo().me)); };
  api.key = getKey;
  api.forget = clearKey;
  return api;
})();
