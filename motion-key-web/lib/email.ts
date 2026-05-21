// Email sending via Resend (https://resend.com). Falls back to console.log
// when RESEND_API_KEY is unset, so local dev works without an account.

export type EmailMessage = {
  to: string;
  subject: string;
  html: string;
  text: string;
};

export const sendEmail = async (msg: EmailMessage): Promise<void> => {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM ?? "MotionKey <onboarding@resend.dev>";

  if (!apiKey) {
    console.log("\n========== EMAIL (console transport) ==========");
    console.log("From:    ", from);
    console.log("To:      ", msg.to);
    console.log("Subject: ", msg.subject);
    console.log("---- text ----");
    console.log(msg.text);
    console.log("===============================================\n");
    return;
  }

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from,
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
};

export const renderEnrollmentEmail = (params: {
  email: string;
  enrollmentURL: string;
  expiresAt: Date;
}): { html: string; text: string; subject: string } => {
  const expires = params.expiresAt.toLocaleString("ja-JP");
  return {
    subject: "Motion Key 2FA 登録リンク",
    text: [
      `${params.email} 様`,
      "",
      "Motion Key の2段階認証を登録するには、iPhone でこのリンクを開いてください。",
      "",
      params.enrollmentURL,
      "",
      `このリンクは ${expires} まで有効です。`,
      "",
      "心当たりがない場合はこのメールを無視してください。",
    ].join("\n"),
    html: `
<!doctype html>
<html><body style="font-family: -apple-system, system-ui, sans-serif; max-width: 480px; margin: 0 auto; padding: 32px;">
  <h1 style="font-size: 20px;">Motion Key 2FA 登録</h1>
  <p>${escapeHtml(params.email)} 様</p>
  <p>iPhone で下のボタンをタップすると Motion Key アプリが開いて登録できます。</p>
  <p style="margin: 24px 0;">
    <a href="${escapeAttr(params.enrollmentURL)}" style="display: inline-block; background: #ffd479; color: #2b1d00; padding: 12px 20px; border-radius: 8px; text-decoration: none; font-weight: 600;">
      iPhone で登録する
    </a>
  </p>
  <p style="color: #666; font-size: 13px;">このリンクは ${escapeHtml(expires)} まで有効です。</p>
  <p style="color: #666; font-size: 13px;">心当たりがない場合はこのメールを無視してください。</p>
</body></html>`.trim(),
  };
};

const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) =>
    c === "&" ? "&amp;" : c === "<" ? "&lt;" : c === ">" ? "&gt;" : c === '"' ? "&quot;" : "&#39;",
  );

const escapeAttr = (s: string) => escapeHtml(s);
