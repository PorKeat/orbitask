import { describe, expect, it } from "vitest";

import {
  escapeHtml,
  renderNotificationEmail,
} from "@/lib/email-template";

describe("renderNotificationEmail", () => {
  it("escapes untrusted names, titles, and bodies", () => {
    const email = renderNotificationEmail({
      appUrl: "https://orbitask.example",
      recipientName: "<script>alert(1)</script>",
      title: 'Alice mentioned you on "<b>Launch</b>"',
      body: "<img src=x onerror=alert(1)>",
      url: "/b/board-1?card=card-1",
    });

    expect(email.html).not.toContain("<script>");
    expect(email.html).not.toContain("<img");
    expect(email.html).toContain("&lt;script&gt;");
    expect(email.text).toContain("<img src=x onerror=alert(1)>");
  });

  it("strips line breaks from the subject", () => {
    const email = renderNotificationEmail({
      title: "Hello\r\nBcc: victim@example.com",
      url: "/",
    });
    expect(email.subject).toBe("[Orbitask] Hello Bcc: victim@example.com");
  });

  it("refuses to turn the link into an external redirect", () => {
    const email = renderNotificationEmail({
      appUrl: "https://orbitask.example",
      title: "Assigned to you",
      url: "https://evil.example/phish",
    });
    expect(email.html).toContain('href="https://orbitask.example/"');
    expect(email.html).not.toContain("evil.example");
  });
});

describe("escapeHtml", () => {
  it("escapes the five HTML-sensitive characters", () => {
    expect(escapeHtml(`& < > " '`)).toBe("&amp; &lt; &gt; &quot; &#39;");
  });
});
