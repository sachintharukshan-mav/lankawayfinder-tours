(function initGoogleAds() {
  if (typeof window === "undefined") return;

  var ADS_TAG_ID = "AW-18596402212";
  var SEND_TO = {
    purchase: "AW-18596402212/QL3MCOOG2b8dEKSouqNF",
    beginCheckout: "AW-18596402212/xlsPCOaG2b8dEKSouqNF",
    whatsappLead: "AW-18596402212/prcgCOmG2b8dEKSouqNF"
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
    try {
      window.gtag("event", "conversion", {
        send_to: SEND_TO.whatsappLead,
        transport_type: "beacon"
      });
    } catch (e) {}
  }

  document.addEventListener("click", function (e) {
    var target = e.target && e.target.closest ? e.target.closest("a") : null;
    if (!target || !target.href) return;
    var href = target.href;
    if (href.indexOf("wa.me") !== -1 || href.indexOf("whatsapp.com") !== -1) {
      trackWhatsAppLead();
    }
  });

  window.lwfTrackAds = {
    tagId: ADS_TAG_ID,
    sendTo: SEND_TO,
    trackPurchase: trackPurchase,
    trackBeginCheckout: trackBeginCheckout,
    trackWhatsAppLead: trackWhatsAppLead
  };
})();
