"use strict";
/* Away alerts: send trade whispers (and a few other alerts) to your own Discord channel or phone.
   Discord: a channel webhook you create (Server settings → Integrations → Webhooks).
   Phone: an ntfy topic (ntfy.sh or your own ntfy server); the ntfy app shows it as a notification.
   Only text the game already wrote to its log goes out, and only to the address you pasted. */

const MAX_TEXT = 1800;

// Which service an address belongs to, or null when it isn't one we send to.
function targetOf(url) {
  let u;
  try { u = new URL(String(url || "").trim()); } catch (e) { return null; }
  if (u.protocol !== "https:" || u.username || u.password) return null;
  const host = u.hostname.toLowerCase();
  if (/^(?:(?:canary|ptb)\.)?discord(?:app)?\.com$/.test(host)) {
    return /^\/api\/webhooks\/\d{5,30}\/[\w-]{20,120}\/?$/.test(u.pathname) ? { kind: "discord", url: u.origin + u.pathname.replace(/\/$/, "") } : null;
  }
  const m = u.pathname.match(/^\/([A-Za-z0-9_-]{1,64})\/?$/);
  if (m && !u.search) return { kind: "ntfy", url: u.origin + "/", topic: m[1] };
  return null;
}

const clip = (s, n) => { s = String(s == null ? "" : s).replace(/\s+/g, " ").trim(); return s.length > n ? s.slice(0, n - 1) + "…" : s; };

// The request for one alert. Discord pings nobody (no @everyone, no role or user mentions).
function requestFor(target, { title, body, tag }) {
  const t = clip(title || "Exile Companion", 200), b = clip(body, MAX_TEXT);
  if (target.kind === "discord") {
    return { url: target.url, method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: "Exile Companion", content: clip(`**${t.replace(/[*_`~|]/g, "")}**\n${b}`, 1990), allowed_mentions: { parse: [] } }) };
  }
  return { url: target.url, method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ topic: target.topic, title: t, message: b || t, tags: [tag === "trades" ? "moneybag" : tag === "whispers" ? "speech_balloon" : "bell"], priority: tag === "trades" ? 4 : 3 }) };
}

// Should this alert go out now? "always", or "away": the game hasn't had your attention for a while.
function shouldSend(mode, awayMs, awayMin) {
  if (mode === "always") return true;
  if (mode !== "away") return false;
  return awayMs >= Math.max(0, +awayMin || 0) * 60e3;
}

// At most one alert every few seconds and a cap per hour; what's held back is counted into the next one.
function createLimiter({ gapMs = 4000, perHour = 30, now = () => Date.now() } = {}) {
  const sent = []; let held = 0;
  return {
    take() {
      const t = now();
      while (sent.length && t - sent[0] > 3600e3) sent.shift();
      if ((sent.length && t - sent[sent.length - 1] < gapMs) || sent.length >= perHour) { held++; return null; }
      sent.push(t); const h = held; held = 0; return { held: h };
    },
    get held() { return held; },
  };
}

module.exports = { targetOf, requestFor, shouldSend, createLimiter, MAX_TEXT };
