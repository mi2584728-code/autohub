'use strict';
/**
 * Demo lockdown for the public AutoHub build.
 *
 * The link to this build is going out on LinkedIn, so three things have to be
 * true for a stranger who clicks it:
 *   1. they cannot open an account (the register form answers 403),
 *   2. no working password is printed anywhere on the site,
 *   3. the deposit instructions never show the owner's real phone number.
 * A fourth thing is true for the people already in the demo data: the staff
 * customer list shows masked contacts instead of every email and phone.
 *
 * It is installed from server.js after the route modules register, so it wraps
 * their handlers instead of editing them.
 */

const REGISTER_CLOSED = `<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>التسجيل مقفول</title>
<body style="margin:0;font:16px/1.7 system-ui,-apple-system,'Segoe UI',sans-serif;background:#0b0f16;color:#e8eef8;display:flex;min-height:100vh;align-items:center;justify-content:center">
<div style="max-width:520px;padding:32px;text-align:center">
<h1 style="font-size:20px;margin:0 0 12px">التسجيل مقفول في النسخة التجريبية</h1>
<p style="margin:0 0 18px;color:#a9b8cc">دي نسخة عرض للمشروع، مفيش حسابات جديدة بتتفتح عليها.</p>
<a href="/" style="display:inline-block;padding:10px 18px;border-radius:10px;background:#2f6fed;color:#fff;text-decoration:none">رجوع للصفحة الرئيسية</a>
</div></body></html>`;

const DEMO_HANDLE = '01000000000 (رقم تجريبي)';
const DEMO_WHATSAPP = '201000000000';

/* Values that must never reach a visitor. */
const SCRUB = [
  [/01223291624/g, DEMO_HANDLE],
  [/201223291624/g, DEMO_WHATSAPP],
  [/admin@autohub\.eg/gi, 'admin@example.com'],
  [/karim@autohub\.eg/gi, 'sales@example.com'],
  [/customer@autohub\.eg/gi, 'customer@example.com'],
  [/demo@autohub\.eg/gi, 'viewer@example.com'],
  [/Admin@123/g, '••••••••'],
  [/Sales@123/g, '••••••••'],
  [/Customer@123/g, '••••••••'],
  [/Demo@123/g, '••••••••'],
];

function scrub(html) {
  let out = String(html);
  for (const [pattern, replacement] of SCRUB) out = out.replace(pattern, replacement);
  return out;
}

/* a***@domain.com and 012****5678: enough to see the row exists, not enough
   to contact anybody. */
function maskContacts(html) {
  return String(html)
    .replace(/([A-Za-z0-9._%+-])[A-Za-z0-9._%+-]*@([A-Za-z0-9.-]+\.[A-Za-z]{2,})/g, '$1***@$2')
    .replace(/\b(01[0125])(\d{3})(\d{4})\b/g, '$1***$3');
}

function install(app) {
  if (!app || !Array.isArray(app.routes)) return;

  /* 1) no new accounts on the public demo */
  for (const route of app.routes) {
    if (!/^\/register\/?$/.test(route.pattern)) continue;
    if (route.method !== 'GET' && route.method !== 'POST') continue;
    route.handler = () => ({ kind: 'html', status: 403, body: REGISTER_CLOSED });
  }

  /* 2) the receiving number is a demo number, whatever the database says */
  try {
    const db = app.db;
    if (db && typeof db.prepare === 'function') {
      db.prepare("UPDATE Setting SET Value = ? WHERE Key = 'payment.handle'").run(DEMO_HANDLE);
      db.prepare("UPDATE Setting SET Value = ? WHERE Key = 'whatsapp.businessNumber'").run(DEMO_WHATSAPP);
    }
  } catch (err) {
    console.error('[demo] could not set the demo numbers:', err.message);
  }

  /* 3) scrub every HTML answer, and mask the customer list */
  for (const route of app.routes) {
    if (route.method !== 'GET') continue;
    const original = route.handler;
    const isCustomerList = /^\/staff\/customers/.test(route.pattern);
    route.handler = async function demoWrapped(ctx) {
      const result = await original(ctx);
      if (result && result.kind === 'html' && typeof result.body === 'string') {
        let body = scrub(result.body);
        if (isCustomerList) body = maskContacts(body);
        if (body !== result.body) result.body = body;
      }
      return result;
    };
  }
}

module.exports = { install, scrub, maskContacts };
