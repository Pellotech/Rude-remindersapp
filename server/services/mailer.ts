// One place that sends email for the whole server.
//
// Railway's Hobby plan blocks the normal email ports (SMTP), so Gmail via
// nodemailer cannot work there. When RESEND_API_KEY is set we send through
// Resend's web API (plain HTTPS, never blocked). When it is not set we fall
// back to Gmail SMTP exactly as before, which still works on hosts that allow it.
//
//   RESEND_API_KEY  – API key from resend.com
//   MAIL_FROM       – e.g. "Rude Box Reminders <hello@rudeboxreminders.com>"
//                     (the domain must be verified in Resend)
import nodemailer from "nodemailer";

export interface MailMessage {
  to: string;
  subject: string;
  html: string;
  text?: string;
  /** Files to attach (e.g. a voice note). */
  attachments?: { filename: string; content: Buffer }[];
}

const DEFAULT_NAME = "Rude Box Reminders";

function fromAddress(): string {
  if (process.env.MAIL_FROM) return process.env.MAIL_FROM;
  if (process.env.RESEND_API_KEY) return `${DEFAULT_NAME} <noreply@rudeboxreminders.com>`;
  return `"${DEFAULT_NAME}" <${process.env.EMAIL_USER || "ruderemindersinfo@gmail.com"}>`;
}

/** True when some way of sending mail is configured. */
export function mailConfigured(): boolean {
  return !!(process.env.RESEND_API_KEY || process.env.EMAIL_APP_PASSWORD);
}

/** Sends one email. Throws if it could not be sent. Returns the provider's message id. */
export async function sendMail(msg: MailMessage): Promise<string> {
  if (process.env.RESEND_API_KEY) {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: fromAddress(),
        to: [msg.to],
        subject: msg.subject,
        html: msg.html,
        ...(msg.text ? { text: msg.text } : {}),
        ...(msg.attachments?.length ? { attachments: msg.attachments.map((a) => ({ filename: a.filename, content: a.content.toString("base64") })) } : {}),
      }),
    });
    const body: any = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(`Resend ${res.status}: ${body?.message || body?.name || "send failed"}`);
    }
    return String(body?.id ?? "");
  }

  const transporter = nodemailer.createTransport({
    service: "gmail",
    auth: {
      user: process.env.EMAIL_USER || "ruderemindersinfo@gmail.com",
      pass: process.env.EMAIL_APP_PASSWORD,
    },
  });
  const info = await transporter.sendMail({
    from: fromAddress(),
    to: msg.to,
    subject: msg.subject,
    html: msg.html,
    ...(msg.text ? { text: msg.text } : {}),
    ...(msg.attachments?.length ? { attachments: msg.attachments } : {}),
  });
  return String(info.messageId ?? "");
}
