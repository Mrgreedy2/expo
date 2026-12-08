import nodemailer from 'nodemailer';

function smtpSettings() {
  const host = process.env.SMTP_HOST;
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  if (!host || !user || !pass) {
    return null;
  }
  const port = Number(process.env.SMTP_PORT ?? 587);
  return {
    host,
    port,
    secure: process.env.SMTP_SECURE ? process.env.SMTP_SECURE === 'true' : port === 465,
    auth: { user, pass },
  };
}

let transport = null;

function mailTransport() {
  const settings = smtpSettings();
  if (!settings) {
    return null;
  }
  if (!transport) {
    transport = nodemailer.createTransport(settings);
  }
  return transport;
}

export function isEmailDeliveryEnabled() {
  return smtpSettings() !== null;
}

export function senderAddress() {
  return process.env.MAIL_FROM ?? process.env.SMTP_FROM ?? process.env.SMTP_USER;
}

export async function sendMail({ to, subject, text, html }) {
  const active = mailTransport();
  if (!active) {
    return { sent: false };
  }
  await active.sendMail({ from: senderAddress(), to, subject, text, html });
  return { sent: true };
}
