const FALLBACK_APP_URL = "http://localhost:3000";

export function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function absoluteUrl(appUrl: string | undefined, path: string) {
  try {
    const base = new URL(appUrl || FALLBACK_APP_URL);
    const target = new URL(path, base);
    if (target.origin !== base.origin) return base.toString();
    return target.toString();
  } catch {
    return path;
  }
}

export function renderNotificationEmail({
  appUrl,
  recipientName,
  title,
  body,
  url,
}: {
  appUrl?: string;
  recipientName?: string | null;
  title: string;
  body?: string | null;
  url: string;
}) {
  const safeTitle = title.replace(/[\r\n]+/g, " ").slice(0, 140);
  const link = absoluteUrl(appUrl, url);
  const settingsLink = absoluteUrl(appUrl, "/settings/notifications");
  const greeting = recipientName ? `Hi ${recipientName},` : "Hi,";
  const snippet = body?.trim().slice(0, 280);

  const text = [
    greeting,
    "",
    safeTitle,
    ...(snippet ? ["", snippet] : []),
    "",
    `Open in Orbitask: ${link}`,
    "",
    `Manage notifications: ${settingsLink}`,
  ].join("\n");

  const html = `<!doctype html>
<html lang="en">
  <body style="margin:0;background:#f6f7f9;padding:24px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;color:#111827;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #e5e7eb;border-radius:12px;">
      <tr>
        <td style="padding:24px;">
          <p style="margin:0 0 16px;font-size:13px;font-weight:600;letter-spacing:0.02em;color:#6b7280;">ORBITASK</p>
          <p style="margin:0 0 12px;font-size:14px;">${escapeHtml(greeting)}</p>
          <p style="margin:0 0 12px;font-size:16px;font-weight:600;line-height:1.5;">${escapeHtml(safeTitle)}</p>
          ${
            snippet
              ? `<p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#4b5563;">${escapeHtml(snippet)}</p>`
              : ""
          }
          <p style="margin:0 0 24px;">
            <a href="${escapeHtml(link)}" style="display:inline-block;background:#111827;color:#ffffff;text-decoration:none;font-size:14px;font-weight:600;padding:10px 16px;border-radius:8px;">Open in Orbitask</a>
          </p>
          <p style="margin:0;font-size:12px;line-height:1.6;color:#6b7280;">You received this because of your notification settings. <a href="${escapeHtml(settingsLink)}" style="color:#4b5563;">Manage notifications</a>.</p>
        </td>
      </tr>
    </table>
  </body>
</html>`;

  return {
    subject: `[Orbitask] ${safeTitle}`,
    text,
    html,
  };
}
