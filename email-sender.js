// ─── Purety Email Sender (SendGrid only) ────────────────────
const path = require('path');

let sgMail = null;
let sgDisabled = false;

function getDbSettings() {
  try {
    const db = require('./db');
    const key = db.prepare("SELECT value FROM settings WHERE key='sendgrid_api_key'").get()?.value;
    const from = db.prepare("SELECT value FROM settings WHERE key='sendgrid_from_email'").get()?.value;
    return { key, from };
  } catch (e) { return { key: null, from: null }; }
}

function initSendGrid() {
  if (sgMail) return sgMail;
  let key = process.env.SENDGRID_API_KEY;
  if (!key) {
    const dbSettings = getDbSettings();
    key = dbSettings.key;
  }
  if (!key) return null;
  sgMail = require('@sendgrid/mail');
  sgMail.setApiKey(key);
  return sgMail;
}

function getVerifiedFrom() {
  const { from } = getDbSettings();
  return from || process.env.FROM_EMAIL || 'puretyclinicshop@gmail.com';
}

// CAN-SPAM footer for commercial emails
const CAN_SPAM_HTML = '<hr style="border:none;border-top:1px solid #e8e4de;margin:24px 0 12px;"><p style="font-size:11px;color:#999;line-height:1.5;">Purety Clinic Shop | Santa Barbara, CA<br>To opt out, reply "unsubscribe"<br><a href="https://purety.com">purety.com</a></p>';

async function sendEmail({ to, subject, text, html, from, skipFooter }) {
  if (!skipFooter) {
    if (html) html += CAN_SPAM_HTML;
  }

  const sg = !sgDisabled ? initSendGrid() : null;
  if (sg) {
    try {
      await sg.send({
        to,
        from: from || getVerifiedFrom(),
        subject,
        text: text || undefined,
        html: html || undefined,
      });
      return { ok: true, provider: 'sendgrid' };
    } catch (e) {
      const msg = e.message || '';
      if (msg.includes('credits') || e.code === 403 || msg.includes('Sender Identity')) {
        console.error('[purety-email] SendGrid unavailable:', msg.substring(0, 80));
        sgDisabled = true;
      } else {
        console.error('[purety-email] SendGrid error:', msg);
      }
    }
  }

  console.error('[purety-email] No email provider available');
  return { ok: false, error: 'No email provider available' };
}

module.exports = { sendEmail };
