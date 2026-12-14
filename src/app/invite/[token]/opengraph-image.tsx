import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";

import { inviteLogoDataUrl } from "@/lib/invite-logo";
import { hashInviteToken, isInviteUsable } from "@/lib/invites";
import { getInviteByTokenHash } from "@/lib/queries";

export const alt = "You're invited to Orbitask";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const dynamic = "force-dynamic";

const mark = `data:image/png;base64,${(
  await readFile(join(process.cwd(), "public/brand/orbitask-mark.png"))
).toString("base64")}`;

export default async function Image({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const invite = await getInviteByTokenHash(hashInviteToken(token));
  const valid = invite ? isInviteUsable(invite) : false;
  const workspaceName = valid ? invite!.workspace.name : "Orbitask";
  const color =
    valid && /^#[0-9a-f]{6}$/i.test(invite!.workspace.color)
      ? invite!.workspace.color
      : "#7C3AED";
  const inviter = valid
    ? (invite!.createdBy.name ?? "A workspace admin")
    : "Orbitask";
  const role = valid ? invite!.role.toLowerCase() : "team";
  const logo = valid
    ? await inviteLogoDataUrl(invite!.workspace.logoImagePath)
    : null;
  const initial = workspaceName.trim().charAt(0).toUpperCase() || "O";

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          padding: 42,
          background:
            "linear-gradient(135deg, #F7F8FC 0%, #EEF0F7 48%, #F8F6FC 100%)",
        }}
      >
        <div
          style={{
            position: "relative",
            display: "flex",
            flexDirection: "column",
            width: "100%",
            height: "100%",
            overflow: "hidden",
            borderRadius: 36,
            border: "1px solid #E3E6F0",
            background: "#FFFFFF",
            padding: 54,
            boxShadow: "0 24px 70px rgba(23, 24, 38, 0.12)",
          }}
        >
          <div
            style={{
              position: "absolute",
              top: -190,
              right: -120,
              width: 560,
              height: 560,
              borderRadius: "50%",
              backgroundColor: color,
              opacity: 0.1,
            }}
          />
          <div
            style={{
              position: "absolute",
              bottom: -260,
              left: -120,
              width: 560,
              height: 560,
              borderRadius: "50%",
              backgroundColor: color,
              opacity: 0.06,
            }}
          />
          <div
            style={{
              position: "absolute",
              top: 0,
              left: 0,
              right: 0,
              height: 10,
              background: color,
            }}
          />

          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 16,
            }}
          >
            <img src={mark} width={44} height={44} alt="" />
            <div
              style={{
                display: "flex",
                fontSize: 26,
                fontWeight: 700,
                letterSpacing: "-0.5px",
                color: "#111321",
              }}
            >
              Orbitask
            </div>
            <div
              style={{
                marginLeft: "auto",
                display: "flex",
                alignItems: "center",
                borderRadius: 999,
                border: "1px solid #E1E4EE",
                background: "#F8F9FC",
                padding: "9px 18px",
                color: "#6B7080",
                fontSize: 17,
                fontWeight: 600,
              }}
            >
              {valid ? "Workspace invitation" : "Invite unavailable"}
            </div>
          </div>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 38,
              marginTop: 48,
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                width: 156,
                height: 156,
                flexShrink: 0,
                overflow: "hidden",
                borderRadius: 34,
                border: "1px solid #E4E7F0",
                background: "#F6F7FB",
                boxShadow: "0 18px 44px rgba(23, 24, 38, 0.16)",
              }}
            >
              {logo ? (
                <img
                  src={logo}
                  width={156}
                  height={156}
                  alt=""
                  style={{ objectFit: "contain" }}
                />
              ) : (
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    width: "100%",
                    height: "100%",
                    background: color,
                    color: "#FFFFFF",
                    fontSize: 76,
                    fontWeight: 700,
                  }}
                >
                  {initial}
                </div>
              )}
            </div>

            <div
              style={{
                display: "flex",
                flexDirection: "column",
                minWidth: 0,
                maxWidth: 760,
              }}
            >
              <div
                style={{
                  display: "flex",
                  fontSize: 21,
                  fontWeight: 600,
                  color: "#717687",
                }}
              >
                {valid ? "You're invited to join" : "This invitation is unavailable"}
              </div>
              <div
                style={{
                  display: "flex",
                  marginTop: 10,
                  fontSize: 68,
                  lineHeight: 1.04,
                  fontWeight: 700,
                  letterSpacing: "-2.4px",
                  color: "#10121F",
                }}
              >
                {workspaceName}
              </div>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 12,
                  marginTop: 20,
                  fontSize: 23,
                  color: "#656A7A",
                }}
              >
                <div style={{ display: "flex" }}>
                  {valid
                    ? `${inviter} invited you`
                    : "Ask an admin for a new link"}
                </div>
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    borderRadius: 999,
                    background: `${color}14`,
                    color,
                    padding: "5px 13px",
                    fontSize: 18,
                    fontWeight: 600,
                  }}
                >
                  {valid ? `${role} access` : "expired"}
                </div>
              </div>
            </div>
          </div>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              marginTop: "auto",
              paddingTop: 26,
              borderTop: "1px solid #E8EAF1",
              fontSize: 18,
              color: "#8A8E9C",
            }}
          >
            <div style={{ display: "flex" }}>
              Plans, cards, checklists, and files in one calm place.
            </div>
            <div style={{ display: "flex", color, fontWeight: 700 }}>
              orbitask
            </div>
          </div>
        </div>
      </div>
    ),
    { ...size },
  );
}
