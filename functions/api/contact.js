/**
 * Cloudflare Pages Function: POST /api/contact
 * Validates contact form submissions and dispatches them to ADMIN_EMAIL
 * via Resend (primary + onboarding/owner fallback) or FormSubmit AJAX fallback.
 */

import {
  ADMIN_EMAIL_DEFAULT,
  SENDER_EMAIL_DEFAULT,
  escapeHtml,
  isValidEmail,
  sendAdminEmailWithResendFallback,
  sendFormSubmitAjax
} from "./_lib/dispatch.js";
import { buildCorsHeaders, evaluateRequestCors } from "./_lib/google-maps.js";

const TOPIC_LABELS = {
  "gate-correction": "On-the-ground gate / price correction",
  "chauffeur-booking": "Private chauffeur road transfer inquiry",
  "safari-advice": "Wildlife safari route question",
  partnership: "Press, media or partnership inquiry",
  other: "Other general dispatch query"
};

function jsonResponse(data, status = 200, allowedOrigin = null) {
  return new Response(JSON.stringify(data), {
    status,
    headers: buildCorsHeaders(allowedOrigin, {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      "X-Robots-Tag": "noindex, nofollow"
    })
  });
}

function buildContactEmailHtml({ name, email, topicLabel, message, siteOrigin }) {
  return `
  <div style="font-family:system-ui,-apple-system,sans-serif;max-width:600px;margin:0 auto;border:2px solid #16252B;border-radius:12px;overflow:hidden;background:#FFFFFF;color:#16252B;">
    <div style="background:#16252B;color:#FFFFFF;padding:18px 22px;">
      <div style="font-size:12px;font-weight:800;color:#F3B755;text-transform:uppercase;letter-spacing:0.06em;">
        LankaWayfinder Contact Desk
      </div>
      <h2 style="margin:6px 0 0 0;font-size:20px;color:#FFFFFF;">
        ${escapeHtml(topicLabel)}
      </h2>
    </div>
    <div style="padding:22px;font-size:14px;line-height:1.6;">
      <table style="width:100%;border-collapse:collapse;margin-bottom:16px;">
        <tr><td style="padding:5px 0;color:#5C6B73;width:120px;">From:</td><td style="padding:5px 0;font-weight:700;">${escapeHtml(name)}</td></tr>
        <tr><td style="padding:5px 0;color:#5C6B73;">Reply Email:</td><td style="padding:5px 0;"><a href="mailto:${escapeHtml(email)}" style="color:#0B57D0;font-weight:600;">${escapeHtml(email)}</a></td></tr>
        <tr><td style="padding:5px 0;color:#5C6B73;">Subject:</td><td style="padding:5px 0;font-weight:600;">${escapeHtml(topicLabel)}</td></tr>
        <tr><td style="padding:5px 0;color:#5C6B73;">Origin:</td><td style="padding:5px 0;">${escapeHtml(siteOrigin)}</td></tr>
      </table>
      <div style="background:#FAF8F5;border:1px solid #E2DFD9;border-radius:8px;padding:14px 16px;white-space:pre-wrap;">${escapeHtml(
        message
      )}</div>
    </div>
  </div>`;
}

export async function onRequestPost(context) {
  const { request, env } = context;
  const cors = evaluateRequestCors(request);
  if (!cors.ok) {
    return jsonResponse({ ok: false, error: "Forbidden origin" }, 403);
  }
  const { allowedOrigin } = cors;

  const url = new URL(request.url);
  const siteOrigin = url.origin || "https://lankawayfinder.tours";

  let body = {};
  const contentType = request.headers.get("content-type") || "";
  try {
    if (contentType.includes("form")) {
      const formData = await request.formData();
      body = Object.fromEntries(formData.entries());
    } else {
      body = await request.json();
    }
  } catch {
    return jsonResponse({ ok: false, error: "Invalid request payload." }, 400, allowedOrigin);
  }

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return jsonResponse({ ok: false, error: "Invalid request payload." }, 400, allowedOrigin);
  }

  const name = String(body.name || "").replace(/[\r\n]+/g, " ").trim().slice(0, 120);
  const email = String(body.email || "").trim().slice(0, 254);
  const topic = String(body.topic || "").replace(/[\r\n]+/g, " ").trim().slice(0, 120);
  const message = String(body.message || "").trim().slice(0, 5000);

  if (!name || !email || !topic || !message) {
    return jsonResponse({ ok: false, error: "Please fill in your name, email, topic, and message." }, 400, allowedOrigin);
  }

  if (!isValidEmail(email)) {
    return jsonResponse({ ok: false, error: "Please enter a valid email address." }, 400, allowedOrigin);
  }

  const topicLabel = Object.hasOwn(TOPIC_LABELS, topic) ? TOPIC_LABELS[topic] : topic;
  const adminEmail = (env && env.ADMIN_EMAIL) || ADMIN_EMAIL_DEFAULT;
  const senderEmail = (env && env.SENDER_EMAIL) || SENDER_EMAIL_DEFAULT;
  const subject = `[LankaWayfinder Contact] ${topicLabel} — ${name}`.replace(/[\r\n]+/g, " ");

  let lastError = "";

  if (env?.RESEND_API_KEY) {
    const resendResult = await sendAdminEmailWithResendFallback({
      apiKey: env.RESEND_API_KEY,
      senderEmail,
      adminEmail,
      replyTo: email,
      subject,
      html: buildContactEmailHtml({ name, email, topicLabel, message, siteOrigin })
    });

    if (resendResult.ok) {
      return jsonResponse({ ok: true, channel: resendResult.channel }, 200, allowedOrigin);
    }
    lastError = resendResult.error || "Resend email delivery failed.";
  }

  const fsResult = await sendFormSubmitAjax({
    adminEmail,
    formSubmitEndpoint: env?.FORMSUBMIT_ENDPOINT,
    siteOrigin,
    refererPath: "/contact/",
    payload: {
      _subject: subject,
      _replyto: email,
      _template: "table",
      sender_name: name,
      sender_email: email,
      topic: topicLabel,
      message
    }
  });

  if (fsResult.ok) {
    return jsonResponse({ ok: true, channel: fsResult.channel }, 200, allowedOrigin);
  }

  console.error("Contact dispatch delivery failed:", { lastError, fsError: fsResult.error });
  return jsonResponse(
    {
      ok: false,
      error: "Unable to send dispatch message right now. Please try again or contact WhatsApp dispatch."
    },
    502,
    allowedOrigin
  );
}
