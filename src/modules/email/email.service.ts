import nodemailer, { Transporter } from 'nodemailer';
import { env } from '../../config/env';
import { logger } from '../../config/logger';

let transporter: Transporter | null = null;

function getTransporter(): Transporter | null {
  if (transporter) return transporter;

  if (!env.SMTP_HOST || !env.SMTP_USERNAME || !env.SMTP_PASSWORD) {
    logger.warn('SMTP not configured — email sending disabled');
    return null;
  }

  const isImplicitTLS = env.SMTP_PORT === 465;
  transporter = nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: isImplicitTLS,
    ...(isImplicitTLS ? {} : { requireTLS: true }),
    auth: {
      user: env.SMTP_USERNAME,
      pass: env.SMTP_PASSWORD,
    },
    tls: { rejectUnauthorized: true },
  });

  return transporter;
}

export const emailService = {
  async sendPasswordResetEmail(to: string, resetUrl: string, firmName: string): Promise<boolean> {
    const transport = getTransporter();
    if (!transport) {
      logger.warn(`Cannot send password reset email to ${to} — SMTP not configured`);
      return false;
    }

    const sender = env.MAILER_SENDER_EMAIL || env.SMTP_USERNAME;
    const safeFromName = firmName.replace(/["\\]/g, '').replace(/[\r\n]/g, '');
    const escHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const safeFirmName = escHtml(firmName);
    const safeResetUrl = escHtml(resetUrl);

    try {
      await transport.sendMail({
        from: `"${safeFromName}" <${sender}>`,
        to,
        subject: `Password Reset — ${safeFromName}`,
        html: `
          <div style="font-family: Arial, sans-serif; max-width: 480px; margin: 0 auto;">
            <h2 style="color: #333;">Password Reset</h2>
            <p>You requested a password reset for your <strong>${safeFirmName}</strong> portal account.</p>
            <p>Click the button below to set a new password. This link expires in <strong>1 hour</strong>.</p>
            <p style="text-align: center; margin: 32px 0;">
              <a href="${safeResetUrl}"
                 style="background: #ff4081; color: #fff; padding: 12px 32px; border-radius: 4px; text-decoration: none; font-weight: bold;">
                Reset Password
              </a>
            </p>
            <p style="font-size: 13px; color: #666;">If you didn't request this, you can safely ignore this email.</p>
            <hr style="border: none; border-top: 1px solid #eee; margin: 24px 0;">
            <p style="font-size: 12px; color: #999;">If the button doesn't work, copy this link:<br>${safeResetUrl}</p>
          </div>
        `,
      });

      logger.info(`Password reset email sent to ${to}`);
      return true;
    } catch (err) {
      logger.error(`Failed to send password reset email to ${to}: ${(err as Error).message}`);
      transporter = null; // Reset so next attempt creates a fresh connection
      return false;
    }
  },

  /** Reset transporter (for testing) */
  _resetTransporter(): void {
    transporter = null;
  },
};
