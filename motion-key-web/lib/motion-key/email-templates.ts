// Rendered HTML+text for the enrollment link email.

const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) =>
    c === "&" ? "&amp;" :
    c === "<" ? "&lt;" :
    c === ">" ? "&gt;" :
    c === '"' ? "&quot;" : "&#39;",
  );

export const renderEnrollmentEmail = (params: {
  email: string;
  serviceName: string;
  enrollmentURL: string;
  expiresAt: Date;
}): { html: string; text: string; subject: string } => {
  const expires = params.expiresAt.toLocaleString("ja-JP");
  return {
    subject: `${params.serviceName} の Motion Key 2FA 登録`,
    text: [
      `${params.email} 様`,
      "",
      `${params.serviceName} の Motion Key 2段階認証を登録するには、iPhone でこのリンクを開いてください。`,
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
  <h1 style="font-size: 20px;">${escapeHtml(params.serviceName)} 2FA 登録</h1>
  <p>${escapeHtml(params.email)} 様</p>
  <p>iPhone で下のボタンをタップすると Motion Key アプリが開いて登録できます。</p>
  <p style="margin: 24px 0;">
    <a href="${escapeHtml(params.enrollmentURL)}" style="display: inline-block; background: #ffd479; color: #2b1d00; padding: 12px 20px; border-radius: 8px; text-decoration: none; font-weight: 600;">
      iPhone で登録する
    </a>
  </p>
  <p style="color: #666; font-size: 13px;">このリンクは ${escapeHtml(expires)} まで有効です。</p>
  <p style="color: #666; font-size: 13px;">心当たりがない場合はこのメールを無視してください。</p>
</body></html>`.trim(),
  };
};
