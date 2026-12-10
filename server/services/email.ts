import { config } from '../config.js';

interface EmailInput {
  to: string;
  subject: string;
  html: string;
  text?: string;
}

/**
 * Transactional email. When no provider key is configured the message is
 * logged (development) so flows stay testable without an external service.
 */
export async function sendEmail(input: EmailInput): Promise<{ delivered: boolean; reason?: string }> {
  if (!config.email.resendKey) {
    console.info('[email:dry-run]', { to: input.to, subject: input.subject });
    return { delivered: false, reason: 'email_provider_not_configured' };
  }

  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${config.email.resendKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: config.email.from,
        to: [input.to],
        subject: input.subject,
        html: input.html,
        text: input.text,
      }),
    });
    if (!response.ok) {
      console.warn('[email] provider rejected message', response.status);
      return { delivered: false, reason: `provider_status_${response.status}` };
    }
    return { delivered: true };
  } catch (error) {
    console.warn('[email] delivery failed', (error as Error).message);
    return { delivered: false, reason: 'network_error' };
  }
}

export function contributionReceiptEmail(params: {
  guestName: string;
  couple: string;
  itemTitle: string;
  amount: string;
  receiptCode: string;
  weddingUrl: string;
}): EmailInput['html'] {
  return `
  <div style="font-family:Georgia,serif;background:#F5EFE7;padding:32px;color:#292522">
    <h1 style="font-size:22px;margin:0 0 12px">Thank you, ${params.guestName}</h1>
    <p style="font-family:Helvetica,Arial,sans-serif;font-size:15px;line-height:1.6">
      Your contribution of <strong>${params.amount}</strong> towards
      <strong>${params.itemTitle}</strong> for ${params.couple} has been received and verified.
    </p>
    <p style="font-family:Helvetica,Arial,sans-serif;font-size:13px;color:#967B68">
      Receipt ${params.receiptCode} · <a href="${params.weddingUrl}" style="color:#344238">View the wedding page</a>
    </p>
  </div>`;
}
