// Email provider abstraction.

export type EmailMessage = {
  to: string;
  subject: string;
  html: string;
  text: string;
};

export interface EmailProvider {
  send(msg: EmailMessage): Promise<void>;
}

/** Logs to stdout — useful when the host wants dev-only enrollment links. */
export class ConsoleEmailProvider implements EmailProvider {
  constructor(private readonly from: string = "MotionKey <noreply@motionkey.dev>") {}
  async send(msg: EmailMessage): Promise<void> {
    console.log("\n========== EMAIL (console transport) ==========");
    console.log("From:    ", this.from);
    console.log("To:      ", msg.to);
    console.log("Subject: ", msg.subject);
    console.log("---- text ----");
    console.log(msg.text);
    console.log("===============================================\n");
  }
}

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

/**
 * Convenience: return ResendEmailProvider if RESEND_API_KEY is set,
 * else ConsoleEmailProvider.
 */
export const emailProviderFromEnv = (
  env: NodeJS.ProcessEnv = process.env,
): EmailProvider => {
  const apiKey = env.RESEND_API_KEY;
  const from = env.EMAIL_FROM;
  if (apiKey) return new ResendEmailProvider(apiKey, from);
  return new ConsoleEmailProvider(from);
};
