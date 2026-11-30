// ============================================================
// EMAIL
//
// Railway's Free/Trial/Hobby plans block outbound SMTP (ports 25/465/587),
// so on Railway mail must go through an HTTPS email API. Configure ONE of:
//
//   BREVO_API_KEY    Brevo (free 300 emails/day; verify a single sender
//                    email such as your Gmail -- no domain needed)
//   RESEND_API_KEY   Resend (needs a verified domain to email anyone
//                    other than yourself)
//   SMTP_HOST ...    Plain SMTP via nodemailer -- works locally and on
//                    Railway Pro, NOT on Railway Hobby
//
// plus MAIL_FROM_EMAIL (and optionally MAIL_FROM_NAME).
//
// With none configured, the message is printed to the server console, so
// the flow can still be demonstrated on a laptop.
// ============================================================

const FROM_EMAIL = () => process.env.MAIL_FROM_EMAIL || 'no-reply@silong.ph';
const FROM_NAME = () => process.env.MAIL_FROM_NAME || 'SILONG';

const sendViaBrevo = async ({ to, subject, html, text }) => {
  const r = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: { 'api-key': process.env.BREVO_API_KEY, 'Content-Type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({
      sender: { name: FROM_NAME(), email: FROM_EMAIL() },
      to: [{ email: to }],
      subject, htmlContent: html, textContent: text
    })
  });
  if (!r.ok) throw new Error(`Brevo ${r.status}: ${await r.text()}`);
};

const sendViaResend = async ({ to, subject, html, text }) => {
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: `${FROM_NAME()} <${FROM_EMAIL()}>`, to: [to], subject, html, text })
  });
  if (!r.ok) throw new Error(`Resend ${r.status}: ${await r.text()}`);
};

let smtpTransport = null;
const sendViaSmtp = async ({ to, subject, html, text }) => {
  if (!smtpTransport) {
    const nodemailer = require('nodemailer');
    const port = parseInt(process.env.SMTP_PORT || '587', 10);
    smtpTransport = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port,
      secure: port === 465,
      auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined
    });
  }
  await smtpTransport.sendMail({ from: `"${FROM_NAME()}" <${FROM_EMAIL()}>`, to, subject, html, text });
};

/**
 * Sends one email. Returns { delivered, provider }.
 * Throws only if a provider IS configured and it failed.
 */
const send = async (msg) => {
  if (process.env.BREVO_API_KEY) { await sendViaBrevo(msg); return { delivered: true, provider: 'brevo' }; }
  if (process.env.RESEND_API_KEY) { await sendViaResend(msg); return { delivered: true, provider: 'resend' }; }
  if (process.env.SMTP_HOST) { await sendViaSmtp(msg); return { delivered: true, provider: 'smtp' }; }

  console.log('\n[mail] No email provider configured; printing instead.');
  console.log(`[mail] To: ${msg.to}\n[mail] Subject: ${msg.subject}\n[mail] ${msg.text}\n`);
  return { delivered: false, provider: 'console' };
};

const isConfigured = () => !!(process.env.BREVO_API_KEY || process.env.RESEND_API_KEY || process.env.SMTP_HOST);

module.exports = { send, isConfigured };
