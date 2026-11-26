import nodemailer, { type Transporter } from 'nodemailer';
import { env } from '../config/env.js';
import { logger } from '../utils/logger.js';

let transporter: Transporter | null = null;

if (env.smtpEnabled) {
  transporter = nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT ?? 587,
    secure: env.SMTP_SECURE,
    auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASS } : undefined,
  });
}

export type DeliveryResult = { delivered: true } | { delivered: false; reason: 'smtp_not_configured' | 'send_failed' };

export async function sendInvitationEmail(input: {
  to: string;
  workspaceName: string;
  inviterName: string;
  link: string;
  expiresAt: Date;
}): Promise<DeliveryResult> {
  if (!transporter) {
    // Development fallback: the link is logged and returned to managers in the API response.
    // It is never reported as "sent".
    logger.info({ to: input.to, link: input.link }, 'SMTP not configured — invitation email NOT sent. Use this link:');
    return { delivered: false, reason: 'smtp_not_configured' };
  }
  try {
    await transporter.sendMail({
      from: env.SMTP_FROM,
      to: input.to,
      subject: `${input.inviterName} invited you to ${input.workspaceName} on ProjectTemplate`,
      text: `${input.inviterName} invited you to join the "${input.workspaceName}" workspace on ProjectTemplate.\n\nAccept the invitation: ${input.link}\n\nThis link expires on ${input.expiresAt.toUTCString()}.`,
      html: `<p><strong>${escapeHtml(input.inviterName)}</strong> invited you to join the <strong>${escapeHtml(input.workspaceName)}</strong> workspace on ProjectTemplate.</p><p><a href="${input.link}">Accept the invitation</a></p><p style="color:#666">This link expires on ${input.expiresAt.toUTCString()}.</p>`,
    });
    return { delivered: true };
  } catch (err) {
    logger.error({ err, to: input.to }, 'Failed to send invitation email');
    return { delivered: false, reason: 'send_failed' };
  }
}

function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}
