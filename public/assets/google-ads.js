(function initGoogleAds() {
  if (typeof window === "undefined") return;

  var ADS_TAG_ID = "AW-18596402212";
  var SEND_TO = {
    purchase: "AW-18596402212/QL3MCOOG2b8dEKSouqNF",
    beginCheckout: "AW-18596402212/xlsPCOaG2b8dEKSouqNF",
    whatsappLead: "AW-18596402212/prcgCOmG2b8dEKSouqNF",
    quoteFormSubmit: "AW-18596402212/BjBlCJf30s4dEKSouqNF"
  };

  window.dataLayer = window.dataLayer || [];
  if (typeof window.gtag !== "function") {
    window.gtag = function gtag() {
      window.dataLayer.push(arguments);
    };
  }

  function getSanitizedLocation() {
    try {
      var u = new URL(window.location.href);
      if (u.pathname.indexOf("/booking-confirmation") === 0) {
        u.searchParams.delete("sig");
        u.searchParams.delete("inv");
        u.searchParams.delete("id");
        u.searchParams.delete("mail");
      }
      return u.toString();
    } catch (e) {
      return window.location.origin + window.location.pathname;
    }
  }

  window.gtag("js", new Date());
  var isConfirmationRoute = window.location.pathname.indexOf("/booking-confirmation") === 0;
  if (isConfirmationRoute) {
    // Disable automatic page_view ping on /booking-confirmation/ so private HMAC `sig` query
    // parameters are never transmitted in Google's config URL; verified Purchase events still fire cleanly.
    window.gtag("config", ADS_TAG_ID, {
      send_page_view: false,
      page_location: getSanitizedLocation(),
      page_path: window.location.pathname
    });
  } else {
    window.gtag("config", ADS_TAG_ID);
  }

  var sentPurchases = {};
  var sentCheckouts = {};
  var sentWhatsApp = false;
  var lastQuoteFormTs = 0;

  function hasSentFlag(storage, key) {
    try {
      return storage && storage.getItem(key) === "1";
    } catch (e) {
      return false;
    }
  }

  function markSentFlag(storage, key) {
    try {
      if (storage) storage.setItem(key, "1");
    } catch (e) {}
  }

  function trackPurchase(opts) {
    if (!opts || !opts.bookingId) return false;
    var bookingId = String(opts.bookingId).trim();
    if (!bookingId || bookingId === "—") return false;

    var dedupeKey = "lwf_gads_purchase_sent_" + bookingId;
    if (sentPurchases[bookingId] || hasSentFlag(window.localStorage, dedupeKey) || hasSentFlag(window.sessionStorage, dedupeKey)) {
      return false;
    }

    var rawVal = Number(opts.valueUsd);
    var value = Number.isFinite(rawVal) && rawVal > 0 ? Number(rawVal.toFixed(2)) : 59.0;
    var currency = opts.currency ? String(opts.currency).toUpperCase().trim() : "USD";

    sentPurchases[bookingId] = true;
    markSentFlag(window.localStorage, dedupeKey);
    markSentFlag(window.sessionStorage, dedupeKey);

    try {
      window.gtag("event", "conversion", {
        send_to: SEND_TO.purchase,
        value: value,
        currency: currency,
        transaction_id: bookingId,
        transport_type: "beacon"
      });
    } catch (e) {}

    try {
      if (window.posthog && typeof window.posthog.capture === "function") {
        window.posthog.capture("booking_purchase", {
          booking_id: bookingId,
          value_usd: value,
          currency: currency
        });
      }
    } catch (e) {}

    return true;
  }

  function trackBeginCheckout(opts) {
    var doneCalled = false;
    var onDone = opts && typeof opts.onDone === "function" ? opts.onDone : null;
    function finishOnce() {
      if (doneCalled) return;
      doneCalled = true;
      if (onDone) onDone();
    }

    var bookingId = opts && opts.bookingId ? String(opts.bookingId).trim() : "";
    if (bookingId && sentCheckouts[bookingId]) {
      finishOnce();
      return false;
    }
    if (bookingId) {
      sentCheckouts[bookingId] = true;
    }

    var rawVal = Number(opts && opts.valueUsd);
    var value = Number.isFinite(rawVal) && rawVal > 0 ? Number(rawVal.toFixed(2)) : 59.0;
    var currency = opts && opts.currency ? String(opts.currency).toUpperCase().trim() : "USD";

    var fallbackTimer = onDone ? window.setTimeout(finishOnce, 450) : null;
    try {
      window.gtag("event", "conversion", {
        send_to: SEND_TO.beginCheckout,
        value: value,
        currency: currency,
        transport_type: "beacon",
        event_callback: function () {
          if (fallbackTimer !== null) window.clearTimeout(fallbackTimer);
          finishOnce();
        }
      });
    } catch (e) {
      if (fallbackTimer !== null) window.clearTimeout(fallbackTimer);
      finishOnce();
    }

    try {
      if (window.posthog && typeof window.posthog.capture === "function") {
        window.posthog.capture("begin_checkout", {
          booking_id: bookingId || undefined,
          value_usd: value,
          currency: currency,
          page: window.location.pathname
        });
      }
    } catch (e) {}

    return true;
  }

  function trackWhatsAppLead() {
    // Secondary observation-only conversion (not used for automated bidding).
    var dedupeKey = "lwf_gads_wa_sent";
    if (sentWhatsApp || hasSentFlag(window.sessionStorage, dedupeKey)) {
      return false;
    }
    sentWhatsApp = true;
    markSentFlag(window.sessionStorage, dedupeKey);

    try {
      window.gtag("event", "conversion", {
        send_to: SEND_TO.whatsappLead,
        transport_type: "beacon"
      });
    } catch (e) {}

    return true;
  }

  function trackQuoteFormSubmit(opts) {
    // Secondary observation-only conversion; call only after a verified /api/contact success.
    var now = Date.now();
    if (now - lastQuoteFormTs < 5000) {
      return false;
    }
    lastQuoteFormTs = now;

    try {
      window.gtag("event", "conversion", {
        send_to: SEND_TO.quoteFormSubmit,
        transport_type: "beacon"
      });
    } catch (e) {}

    try {
      if (window.posthog && typeof window.posthog.capture === "function") {
        window.posthog.capture("quote_form_submitted", {
          topic: opts && opts.topic ? String(opts.topic).slice(0, 80) : undefined,
          page: window.location.pathname
        });
      }
    } catch (e) {}

    return true;
  }

  var LWF_WHATSAPP_DIGITS = "94774052202";

  function isLwfWhatsAppUrl(rawHref) {
    try {
      var u = new URL(rawHref, window.location.origin);
      var host = u.hostname.toLowerCase();
      var isWaHost =
        host === "wa.me" || host === "whatsapp.com" || host === "api.whatsapp.com" || host.slice(-13) === ".whatsapp.com";
      if (!isWaHost) return false;
      var pathDigits = u.pathname.replace(/[^\d]/g, "");
      var phoneParamDigits = (u.searchParams.get("phone") || "").replace(/[^\d]/g, "");
      return pathDigits === LWF_WHATSAPP_DIGITS || phoneParamDigits === LWF_WHATSAPP_DIGITS;
    } catch (e) {
      return false;
    }
  }

  if (typeof document !== "undefined") {
    document.addEventListener("click", function (e) {
      var target = e.target && e.target.closest ? e.target.closest("a[href]") : null;
      if (!target || !target.href) return;
      if (isLwfWhatsAppUrl(target.href)) {
        trackWhatsAppLead();
      }
    });
  }

  window.lwfTrackAds = {
    tagId: ADS_TAG_ID,
    sendTo: SEND_TO,
    trackPurchase: trackPurchase,
    trackBeginCheckout: trackBeginCheckout,
    trackWhatsAppLead: trackWhatsAppLead,
    trackQuoteFormSubmit: trackQuoteFormSubmit
  };
})();
