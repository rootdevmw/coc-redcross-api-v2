import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { PrayerRequest } from '../../generated/prisma/client';
import {
  createMailDelivery,
  type EmailMessage,
  type MailDelivery,
} from './mail-delivery';

type PrayerEmail = Pick<PrayerRequest, 'prayerFor' | 'request' | 'isUrgent'>;

@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);

  private readonly delivery: MailDelivery;

  constructor(private config: ConfigService) {
    this.delivery = createMailDelivery((name) => this.config.get<string>(name));
    if (!this.delivery.configured)
      this.logger.warn(this.delivery.configurationError);
    else
      this.logger.log(`Email transport initialized: ${this.delivery.provider}`);
  }

  getProvider() {
    return this.delivery.provider;
  }

  private async sendEmailSafely(payload: EmailMessage, context: string) {
    const result = await this.delivery.send(payload);
    if (result.status === 'accepted')
      this.logger.log(`${context} accepted by ${this.delivery.provider}`);
    else if (result.status === 'not_configured')
      this.logger.warn(`${context} not sent: ${result.code}`);
    else
      this.logger.error(
        `${context} failed via ${this.delivery.provider}: ${result.code}`,
      );
    return result;
  }

  private getExpiryText(ttl: number): string {
    const minutes = Math.floor(ttl / (1000 * 60));

    if (minutes < 60) {
      return `${minutes} minute${minutes === 1 ? '' : 's'}`;
    }

    const hours = Math.floor(minutes / 60);

    if (hours < 24) {
      return `${hours} hour${hours === 1 ? '' : 's'}`;
    }

    const days = Math.floor(hours / 24);
    return `${days} day${days === 1 ? '' : 's'}`;
  }

  // --------------------------------------------------
  // SET PASSWORD (NEW USER INVITE)
  // --------------------------------------------------
  async sendSetPassword(email: string, token: string) {
    const link = `${process.env.FRONTEND_URL}/set-password?token=${token}`;
    const ttl =
      Number(this.config.get<string>('PASSWORD_SET_TOKEN_TTL')) ||
      1000 * 60 * 60 * 24; // default 24h
    const expiry = this.getExpiryText(ttl);
    this.logger.log(`Sending set password email → ${email}`);

    return await this.sendEmailSafely(
      {
        to: email,
        subject: 'Set Your Password — Church of Christ at Redcross',
        html: this.wrapEmail(`
        <p style="
          margin:0 0 8px;
          font-size:11px;
          text-transform:uppercase;
          letter-spacing:2px;
          color:#9ca3af;
        ">
          Account Setup
        </p>

        <h2 style="
          margin:0 0 12px;
          font-size:20px;
          color:#ffffff;
        ">
          Set your password
        </h2>

        <p style="
          margin:0 0 20px;
          font-size:14px;
          line-height:1.6;
          color:#9ca3af;
        ">
          Your account has been created. Click below to set your password and access the system.
        </p>

        <a href="${link}" style="
          display:block;
          background:#d4af37;
          color:#000;
          padding:12px;
          border-radius:8px;
          text-align:center;
          text-decoration:none;
          font-weight:600;
        ">
          Set Password →
        </a>

        <div style="
          margin-top:20px;
          padding:14px;
          border-radius:8px;
          background:#0f172a;
          border:1px solid #1f2937;
          font-size:12px;
          color:#9ca3af;
          word-break:break-all;
        ">
          ${link}
        </div>

        <p style="
          margin-top:20px;
          font-size:12px;
          color:#6b7280;
        ">
          This link expires in ${expiry}. If you did not expect this email, you can ignore it.
        </p>
      `),
      },
      'Set password email',
    );
  }

  // --------------------------------------------------
  // RESET PASSWORD
  // --------------------------------------------------
  async sendResetPassword(email: string, token: string) {
    const link = `${process.env.FRONTEND_URL}/reset-password?token=${token}`;
    const ttl =
      Number(this.config.get<string>('PASSWORD_RESET_TOKEN_TTL')) ||
      1000 * 60 * 15; // default 15 mins
    const expiry = this.getExpiryText(ttl);

    this.logger.log(`Sending reset password email → ${email}`);

    return await this.sendEmailSafely(
      {
        to: email,
        subject: 'Reset Your Password — Church of Christ at Redcross',
        html: this.wrapEmail(`
        <p style="
          margin:0 0 8px;
          font-size:11px;
          text-transform:uppercase;
          letter-spacing:2px;
          color:#9ca3af;
        ">
          Password Reset
        </p>

        <h2 style="
          margin:0 0 12px;
          font-size:20px;
          color:#ffffff;
        ">
          Reset your password
        </h2>

        <p style="
          margin:0 0 20px;
          font-size:14px;
          line-height:1.6;
          color:#9ca3af;
        ">
          We received a request to reset your password. Click below to choose a new one.
        </p>

        <a href="${link}" style="
          display:block;
          background:#d4af37;
          color:#000;
          padding:12px;
          border-radius:8px;
          text-align:center;
          text-decoration:none;
          font-weight:600;
        ">
          Reset Password →
        </a>

        <div style="
          margin-top:20px;
          padding:14px;
          border-radius:8px;
          background:#0f172a;
          border:1px solid #1f2937;
          font-size:12px;
          color:#9ca3af;
          word-break:break-all;
        ">
          ${link}
        </div>

        <p style="
          margin-top:20px;
          font-size:12px;
          color:#6b7280;
        ">
          This link expires in ${expiry}. If you did not request this, you can ignore this email.
        </p>
      `),
      },
      'Reset password email',
    );
  }

  async sendDeliveryTest(email: string) {
    this.logger.log(`Sending email delivery test → ${email}`);
    return this.sendEmailSafely(
      {
        to: email,
        subject: 'Email delivery test - Church of Christ at Redcross',
        html: this.wrapEmail(`
          <p style="margin:0 0 8px;font-size:11px;text-transform:uppercase;letter-spacing:2px;color:#9ca3af;">Email delivery test</p>
          <h2 style="margin:0 0 12px;font-size:20px;color:#ffffff;">The app sent a test email</h2>
          <p style="margin:0;font-size:14px;line-height:1.6;color:#9ca3af;">This message was sent by the Church of Christ at Redcross app using its configured email transport.</p>
        `),
      },
      'Email delivery test',
    );
  }

  // --------------------------------------------------
  // SHARED EMAIL LAYOUT (ALIGNED WITH UI)
  // --------------------------------------------------
  private wrapEmail(content: string) {
    return `
    <!DOCTYPE html>
    <html lang="en">
    <head>
      <meta charset="UTF-8" />
      <meta name="viewport" content="width=device-width, initial-scale=1.0"/>
    </head>

    <body style="
      margin:0;
      padding:0;
      background:#0f172a;
      font-family:system-ui,-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;
      color:#e5e7eb;
    ">

      <table width="100%" cellpadding="0" cellspacing="0">
        <tr>
          <td align="center" style="padding:60px 16px;">

            <table width="100%" style="
              max-width:520px;
              background:#111827;
              border-radius:16px;
              overflow:hidden;
              border:1px solid #1f2937;
            ">

              <!-- Accent -->
              <tr>
                <td style="
                  height:3px;
                  background:linear-gradient(to right,#d4af37,#facc15,#d4af37);
                "></td>
              </tr>

              <!-- Header -->
              <tr>
                <td style="padding:28px 32px 20px;text-align:center;">
                  <h1 style="
                    margin:0;
                    font-size:18px;
                    font-weight:600;
                    color:#ffffff;
                  ">
                    Church of Christ at Redcross
                  </h1>

                  <p style="
                    margin:6px 0 0;
                    font-size:12px;
                    color:#9ca3af;
                  ">
                    Internal Management System
                  </p>
                </td>
              </tr>

              <!-- Divider -->
              <tr>
                <td style="border-top:1px solid #1f2937;"></td>
              </tr>

              <!-- Body -->
              <tr>
                <td style="padding:28px 32px;">
                  ${content}
                </td>
              </tr>

              <!-- Footer -->
              <tr>
                <td style="
                  border-top:1px solid #1f2937;
                  padding:16px 32px;
                  text-align:center;
                  font-size:11px;
                  color:#6b7280;
                ">
                  Church of Christ at Redcross • Malawi
                </td>
              </tr>

            </table>

          </td>
        </tr>
      </table>

    </body>
    </html>
    `;
  }

  // PRAYER REQUEST NOTIFICATION
  async sendPrayerRequestNotification(email: string, prayer: PrayerEmail) {
    this.logger.log(`Sending prayer request notification → ${email}`);

    return await this.sendEmailSafely(
      {
        to: email,
        subject: `New Prayer Request - ${prayer.prayerFor}`,
        html: this.wrapEmail(`
      <h2 style="color:#fff;">New Prayer Request</h2>

      <p style="color:#9ca3af;">
        A new prayer request has been submitted and needs intercession.
      </p>

      <div style="padding:12px;background:#0f172a;border-radius:8px;margin:12px 0;">
        <p><strong>For:</strong> ${prayer.prayerFor}</p>
        <p><strong>Request:</strong> ${prayer.request}</p>
        <p><strong>Urgent:</strong> ${prayer.isUrgent ? 'Yes' : 'No'}</p>
      </div>

      <p style="color:#9ca3af;">
        Please remember to mark it as <strong>prayed for</strong> in the system once you have prayed.
      </p>
    `),
      },
      'Prayer request notification',
    );
  }

  // PRAYER COMPLETED NOTIFICATION
  async sendPrayerCompletedNotification(email: string, prayer: PrayerEmail) {
    this.logger.log(`Sending prayer completed notification → ${email}`);

    return await this.sendEmailSafely(
      {
        to: email,
        subject: `Prayer Answered - ${prayer.prayerFor}`,
        html: this.wrapEmail(`
      <h2 style="color:#fff;">Prayer Marked as Prayed For</h2>

      <p style="color:#9ca3af;">
        A prayer request has been marked as prayed for.
      </p>

      <div style="padding:12px;background:#0f172a;border-radius:8px;margin:12px 0;">
        <p><strong>For:</strong> ${prayer.prayerFor}</p>
        <p><strong>Request:</strong> ${prayer.request}</p>
      </div>

      <p style="color:#9ca3af;">
        Thank you for your faithful intercession.
      </p>
    `),
      },
      'Prayer completed notification',
    );
  }
}
