import type { EmailMessage, EmailProvider } from "./email";

/** Sends via the Resend HTTP API. No SDK dependency. */
export class ResendEmailProvider implements EmailProvider {
  constructor(
    private readonly apiKey: string,
    private readonly from: string = "MotionKey <onboarding@resend.dev>",
  ) {}
  async send(msg: EmailMessage): Promise<void> {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: this.from,
        to: msg.to,
        subject: msg.subject,
        html: msg.html,
        text: msg.text,
      }),
    });
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      throw new Error(`Resend send failed: ${res.status} ${body}`);
    }
  }
}

import { ConsoleEmailProvider } from "./email";
export const emailProviderFromEnv = (
  env: NodeJS.ProcessEnv = process.env,
): EmailProvider => {
  const apiKey = env.RESEND_API_KEY;
  const from = env.EMAIL_FROM;
  if (apiKey) return new ResendEmailProvider(apiKey, from);
  return new ConsoleEmailProvider(from);
};
