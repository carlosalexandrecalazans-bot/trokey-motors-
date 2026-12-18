(function () {
  var ENDPOINT = "https://n8n-m0f9.srv1897613.hstgr.cloud/webhook/trokey-lead-capture?k=KyljmHLcoHSgnx4DoNIa7WEt3gQifRJG";
  var STORAGE_KEY = "vmais_trokey_attr_v1";
  var TTL_MS = 30 * 24 * 60 * 60 * 1000;

  function getUrlParams() {
    var params = new URLSearchParams(window.location.search);
    var keys = [
      "gclid", "gbraid", "wbraid", "gad_source", "fbclid", "msclkid", "ttclid",
      "utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content"
    ];
    var data = {};
    var hasAny = false;
    keys.forEach(function (k) {
      var v = params.get(k);
      if (v) {
        data[k] = v.trim();
        hasAny = true;
      }
    });
    return hasAny ? data : null;
  }

  function getCookie(name) {
    var m = document.cookie.match(new RegExp("(?:^|; )" + name + "=([^;]*)"));
    return m ? decodeURIComponent(m[1]) : "";
  }

  function inferChannel(attr) {
    if (attr.gclid || attr.gbraid || attr.wbraid || (attr.utm_source && /google/i.test(attr.utm_source) && /cpc|ppc|paid/i.test(attr.utm_medium || ""))) {
      return "Google Ads";
    }
    if (attr.fbclid || (attr.utm_source && /facebook|instagram|meta|fb|ig/i.test(attr.utm_source))) {
      return "Meta Ads";
    }
    if (attr.utm_source) {
      return attr.utm_source + (attr.utm_medium ? " / " + attr.utm_medium : "");
    }
    if (attr.referrer && /google\./i.test(attr.referrer)) return "Google Orgânico";
    if (attr.referrer && /instagram\.|facebook\./i.test(attr.referrer)) return "Social Orgânico";
    if (attr.referrer && attr.referrer.indexOf(window.location.hostname) === -1) return "Referência";
    return "Direto";
  }

  function loadAttribution() {
    var now = Date.now();
    var saved = null;
    try {
      saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
    } catch (e) {}

    if (saved && saved.expires_at && saved.expires_at < now) {
      saved = null;
    }

    var fresh = getUrlParams();
    var ext = document.referrer && document.referrer.indexOf(window.location.hostname) === -1 ? document.referrer : "";
    var result;

    if (fresh) {
      result = Object.assign({}, saved || {}, fresh, {
        referrer: ext || (saved && saved.referrer) || "",
        landing_page: window.location.href,
        updated_at: new Date().toISOString(),
        expires_at: now + TTL_MS
      });
    } else if (saved && !(saved.channel === "Direto" && ext)) {
      result = saved;
    } else {
      result = Object.assign({}, saved || {}, {
        referrer: ext,
        landing_page: (saved && saved.landing_page) || window.location.href,
        updated_at: new Date().toISOString(),
        expires_at: now + TTL_MS
      });
    }
    result.channel = inferChannel(result);
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(result)); } catch (e) {}
    return result;
  }

  function genRefCode() {
    return "TK-" + Math.random().toString(36).substring(2, 6).toUpperCase();
  }

  function sendPayload(payload) {
    var body = JSON.stringify(payload);
    try {
      fetch(ENDPOINT, {
        method: "POST",
        mode: "cors",
        credentials: "omit",
        headers: { "Content-Type": "application/json" },
        body: body,
        keepalive: true
      }).catch(function () {});
    } catch (e) {}
  }

  function serializeForm(form) {
    var fields = {};
    var elements = form.querySelectorAll("input, select, textarea");
    elements.forEach(function (el) {
      if (!el.name && !el.id) return;
      if (el.type === "password" || el.type === "file") return;
      if (el.type === "hidden" && /token|csrf/i.test(el.name || "")) return;
      if ((el.type === "checkbox" || el.type === "radio") && !el.checked) return;
      var key = (el.name || el.id).trim();
      var val = (el.value || "").trim();
      if (val) fields[key] = val;
    });
    return fields;
  }

  var attribution = loadAttribution();

  function browserIds() {
    return { fbp: getCookie("_fbp"), fbc: getCookie("_fbc"), ga: getCookie("_ga") };
  }

  document.addEventListener("submit", function (e) {
    var form = e.target;
    if (!form || form.tagName !== "FORM") return;

    sendPayload({
      event_type: "form_submit",
      client_slug: "trokey-motors",
      page_url: window.location.href,
      page_title: document.title,
      form_id: form.id || form.getAttribute("name") || "form_site",
      form_data: serializeForm(form),
      attribution: attribution,
      browser_ids: browserIds(),
      timestamp: new Date().toISOString()
    });
  }, true);

  document.addEventListener("click", function (e) {
    var link = e.target.closest("a[href*='wa.me'], a[href*='whatsapp.com'], [data-whatsapp], .btn-whatsapp, .whatsapp");
    if (!link) return;

    var href = link.getAttribute("href") || "";
    var refCode = "";

    if (href.indexOf("wa.me") !== -1 || href.indexOf("whatsapp.com") !== -1) {
      try {
        var existing = href.match(/(?:\[|%5B)(TK-[A-Z0-9]{4})(?:\]|%5D)/i);
        if (existing) {
          refCode = existing[1].toUpperCase();
        } else {
          refCode = genRefCode();
          var tag = "%20%5B" + refCode + "%5D";
          var hashAt = href.indexOf("#");
          var base = hashAt === -1 ? href : href.slice(0, hashAt);
          var hash = hashAt === -1 ? "" : href.slice(hashAt);
          var m = base.match(/([?&])text=([^&]*)/);
          if (m) {
            var end = m.index + m[0].length;
            base = base.slice(0, end) + tag + base.slice(end);
          } else {
            base = base + (base.indexOf("?") === -1 ? "?" : "&") + "text=" + encodeURIComponent("Olá! Vim pelo site da Trokey Motors.") + tag;
          }
          link.setAttribute("href", base + hash);
        }
      } catch (err) {}
    }
    if (!refCode) refCode = genRefCode();

    sendPayload({
      event_type: "whatsapp_click",
      client_slug: "trokey-motors",
      ref_code: refCode,
      page_url: window.location.href,
      page_title: document.title,
      button_text: (link.innerText || link.getAttribute("aria-label") || "WhatsApp").trim().slice(0, 80),
      target_href: link.getAttribute("href") || "",
      attribution: attribution,
      browser_ids: browserIds(),
      timestamp: new Date().toISOString()
    });
  }, true);
})();
