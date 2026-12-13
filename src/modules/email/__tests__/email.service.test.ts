import nodemailer from 'nodemailer';
import { emailService } from '../email.service';

jest.mock('nodemailer');
jest.mock('../../../config/logger', () => ({
  logger: { info: jest.fn(), error: jest.fn(), warn: jest.fn(), debug: jest.fn() },
}));

const mockSendMail = jest.fn();
(nodemailer.createTransport as jest.Mock).mockReturnValue({ sendMail: mockSendMail });

const envModule = require('../../../config/env');

describe('emailService', () => {
  let originalEnv: Record<string, unknown>;

  beforeEach(() => {
    jest.clearAllMocks();
    emailService._resetTransporter();
    originalEnv = { ...envModule.env };
  });

  afterEach(() => {
    Object.assign(envModule.env, originalEnv);
  });

  function configureSMTP(overrides: Record<string, unknown> = {}) {
    Object.assign(envModule.env, {
      SMTP_HOST: 'smtp.gmail.com',
      SMTP_PORT: 587,
      SMTP_USERNAME: 'user@gmail.com',
      SMTP_PASSWORD: 'pass',
      MAILER_SENDER_EMAIL: 'noreply@test.com',
      ...overrides,
    });
    emailService._resetTransporter();
  }

  describe('sendPasswordResetEmail', () => {
    it('returns false when SMTP is not configured', async () => {
      // env.SMTP_HOST defaults to '' in test
      const result = await emailService.sendPasswordResetEmail('a@b.com', 'https://app/reset?token=abc', 'TestFirm');
      expect(result).toBe(false);
      expect(mockSendMail).not.toHaveBeenCalled();
    });

    it('sends email when SMTP is configured', async () => {
      configureSMTP();
      mockSendMail.mockResolvedValue({ messageId: 'abc' });

      const result = await emailService.sendPasswordResetEmail('a@b.com', 'https://app/reset?token=abc', 'TestFirm');
      expect(result).toBe(true);
      expect(mockSendMail).toHaveBeenCalledWith(expect.objectContaining({
        to: 'a@b.com',
        subject: 'Password Reset — TestFirm',
      }));
    });

    it('returns false on sendMail failure', async () => {
      configureSMTP();
      mockSendMail.mockRejectedValue(new Error('SMTP error'));

      const result = await emailService.sendPasswordResetEmail('a@b.com', 'https://app/reset?token=abc', 'TestFirm');
      expect(result).toBe(false);
    });

    it('falls back to SMTP_USERNAME when MAILER_SENDER_EMAIL is not set', async () => {
      configureSMTP({ SMTP_USERNAME: 'sender@gmail.com', MAILER_SENDER_EMAIL: '' });
      mockSendMail.mockResolvedValue({ messageId: 'abc' });

      await emailService.sendPasswordResetEmail('a@b.com', 'https://app/reset?token=abc', 'TestFirm');

      expect(mockSendMail).toHaveBeenCalledWith(expect.objectContaining({
        from: '"TestFirm" <sender@gmail.com>',
      }));
    });

    it('includes resetUrl and firmName in HTML body', async () => {
      configureSMTP();
      mockSendMail.mockResolvedValue({ messageId: 'abc' });

      await emailService.sendPasswordResetEmail('a@b.com', 'https://app/reset?token=xyz123', 'Acme Corp');

      const html = mockSendMail.mock.calls[0][0].html;
      expect(html).toContain('https://app/reset?token=xyz123');
      expect(html).toContain('Acme Corp');
      expect(html).toContain('1 hour');
    });

    it('HTML-escapes firmName with special characters in body', async () => {
      configureSMTP();
      mockSendMail.mockResolvedValue({ messageId: 'abc' });

      await emailService.sendPasswordResetEmail('a@b.com', 'https://app/reset?token=abc', 'Firm <script>alert(1)</script>');

      const call = mockSendMail.mock.calls[0][0];
      // HTML body should contain escaped version
      expect(call.html).toContain('Firm &lt;script&gt;alert(1)&lt;/script&gt;');
      expect(call.html).not.toContain('<script>alert(1)</script>');
    });

    it('strips quotes from firmName in from header', async () => {
      configureSMTP();
      mockSendMail.mockResolvedValue({ messageId: 'abc' });

      await emailService.sendPasswordResetEmail('a@b.com', 'https://app/reset?token=abc', 'My "Firm"');

      const from = mockSendMail.mock.calls[0][0].from;
      expect(from).toBe('"My Firm" <noreply@test.com>');
    });

    it('creates secure transport when port is 465', async () => {
      configureSMTP({ SMTP_PORT: 465 });
      mockSendMail.mockResolvedValue({ messageId: 'abc' });

      await emailService.sendPasswordResetEmail('a@b.com', 'https://app/reset?token=abc', 'Firm');

      expect(nodemailer.createTransport).toHaveBeenCalledWith(expect.objectContaining({
        secure: true,
        port: 465,
      }));
    });

    it('HTML-escapes resetUrl in body', async () => {
      configureSMTP();
      mockSendMail.mockResolvedValue({ messageId: 'abc' });

      await emailService.sendPasswordResetEmail('a@b.com', 'https://app/reset?token=abc&slug=test">', 'Firm');

      const html = mockSendMail.mock.calls[0][0].html;
      expect(html).toContain('&amp;slug=test&quot;&gt;');
      expect(html).not.toContain('slug=test">');
    });

    it('strips CRLF from firmName in subject to prevent header injection', async () => {
      configureSMTP();
      mockSendMail.mockResolvedValue({ messageId: 'abc' });

      await emailService.sendPasswordResetEmail('a@b.com', 'https://app/reset?token=abc', 'Firm\r\nBcc: attacker@evil.com');

      const subject = mockSendMail.mock.calls[0][0].subject;
      expect(subject).not.toContain('\r');
      expect(subject).not.toContain('\n');
    });

    it('resets transporter cache after send failure', async () => {
      configureSMTP();
      mockSendMail.mockRejectedValueOnce(new Error('SMTP error'));
      mockSendMail.mockResolvedValueOnce({ messageId: 'abc' });

      // First call fails
      await emailService.sendPasswordResetEmail('a@b.com', 'url1', 'Firm');
      // Second call should create a new transporter
      await emailService.sendPasswordResetEmail('a@b.com', 'url2', 'Firm');

      expect(nodemailer.createTransport).toHaveBeenCalledTimes(2);
    });

    it('reuses cached transporter on subsequent calls', async () => {
      configureSMTP();
      mockSendMail.mockResolvedValue({ messageId: 'abc' });

      await emailService.sendPasswordResetEmail('a@b.com', 'url1', 'Firm');
      await emailService.sendPasswordResetEmail('b@c.com', 'url2', 'Firm');

      // createTransport should be called only once (cached)
      expect(nodemailer.createTransport).toHaveBeenCalledTimes(1);
      expect(mockSendMail).toHaveBeenCalledTimes(2);
    });
  });
});
