(function initTelemetry() {
  if (typeof window === "undefined") return;

  // PostHog bootstrap with privacy-first configuration:
  // autocapture disabled, session recording disabled, identified-only profiles.
  (function (t, e) {
    var o, n, p, r;
    if (!e.__SV) {
      window.posthog = e;
      e._i = [];
      e.init = function (i, s, a) {
        function g(target, fnName) {
          var parts = fnName.split(".");
          if (parts.length === 2) {
            target = target[parts[0]];
            fnName = parts[1];
          }
          target[fnName] = function () {
            target.push([fnName].concat(Array.prototype.slice.call(arguments, 0)));
          };
        }
        p = t.createElement("script");
        p.type = "text/javascript";
        p.crossOrigin = "anonymous";
        p.async = true;
        p.src = s.api_host.replace(".i.posthog.com", "-assets.i.posthog.com") + "/static/array.js";
        r = t.getElementsByTagName("script")[0];
        if (r && r.parentNode) {
          r.parentNode.insertBefore(p, r);
        }
        var u = e;
        if (typeof a !== "undefined") {
          u = e[a] = [];
        } else {
          a = "posthog";
        }
        u.people = u.people || [];
        u.toString = function (flag) {
          var str = "posthog";
          if (a !== "posthog") str += "." + a;
          if (!flag) str += " (stub)";
          return str;
        };
        u.people.toString = function () {
          return u.toString(1) + ".people (stub)";
        };
        o =
          "init capture register register_once register_for_session unregister unregister_for_session getFeatureFlag getFeatureFlagPayload isFeatureEnabled reloadFeatureFlags updateEarlyAccessFeatureEnrollment getEarlyAccessFeatures on onFeatureFlags onSessionId getSurveys getActiveMatchingSurveys renderSurvey canRenderSurvey getNextSurveyStep identify setPersonProperties group resetGroups setPersonPropertiesForFlags resetPersonPropertiesForFlags setGroupPropertiesForFlags resetGroupPropertiesForFlags reset get_distinct_id getGroups get_session_id get_session_replay_url alias set_config startSessionRecording stopSessionRecording sessionRecordingStarted captureException loadToolbar get_property getSessionProperty createPersonProfile opt_in_capturing opt_out_capturing has_opted_in_capturing has_opted_out_capturing clear_opt_in_out_capturing debug getPageViewId".split(
            " "
          );
        for (n = 0; n < o.length; n++) g(u, o[n]);
        e._i.push([i, s, a]);
      };
      e.__SV = 1;
    }
  })(document, window.posthog || []);

  window.posthog.init("phc_wj88tJxb7Yg3sLqSaCrjAjxJSiSyvGqt8oBpG6uRaUL8", {
    api_host: "https://us.i.posthog.com",
    person_profiles: "identified_only",
    capture_pageview: true,
    capture_pageleave: true,
    autocapture: false,
    disable_session_recording: true
  });

  // Track outbound partner & dispatch conversion links without capturing query-string PII
  document.addEventListener("click", function (e) {
    var target = e.target && e.target.closest ? e.target.closest("a") : null;
    if (!target || !target.href || !window.posthog) return;
    var href = target.href;
    if (href.indexOf("getyourguide.com") !== -1) {
      window.posthog.capture("affiliate_click", {
        partner: "getyourguide",
        url: href.split("?")[0],
        page: window.location.pathname
      });
    } else if (href.indexOf("wa.me") !== -1 || href.indexOf("whatsapp.com") !== -1) {
      window.posthog.capture("lead_click", {
        channel: "whatsapp",
        url: href.split("?")[0],
        page: window.location.pathname
      });
    } else if (href.indexOf("lankawayfinder.com") !== -1) {
      window.posthog.capture("lead_click", {
        channel: "lankawayfinder_com_transfer",
        url: href.split("?")[0],
        page: window.location.pathname
      });
    }
  });
})();
