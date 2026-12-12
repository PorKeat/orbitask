import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";

import { hashInviteToken, isInviteUsable } from "@/lib/invites";
import { getInviteByTokenHash } from "@/lib/queries";

export const alt = "You're invited to TaskFlow";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const dynamic = "force-dynamic";

const mark = `data:image/png;base64,${(
  await readFile(join(process.cwd(), "public/brand/taskflow-mark.png"))
).toString("base64")}`;

export default async function Image({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const invite = await getInviteByTokenHash(hashInviteToken(token));
  const valid = invite ? isInviteUsable(invite) : false;
  const workspaceName = valid ? invite!.workspace.name : "TaskFlow";
  const color =
    valid && /^#[0-9a-f]{6}$/i.test(invite!.workspace.color)
      ? invite!.workspace.color
      : "#2840FF";
  const inviter = valid
    ? (invite!.createdBy.name ?? "A workspace admin")
    : "TaskFlow";
  const role = valid ? invite!.role.toLowerCase() : "team";

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          position: "relative",
          overflow: "hidden",
          background: "#0B0C10",
          color: "#F5F5F7",
          padding: "64px",
        }}
      >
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
            position: "absolute",
            inset: 0,
            background: `linear-gradient(135deg, ${color}33 0%, transparent 48%)`,
          }}
        />

        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 18,
            zIndex: 1,
          }}
        >
          <img src={mark} width={56} height={56} alt="" />
          <div style={{ fontSize: 30, fontWeight: 700 }}>TaskFlow</div>
          <div
            style={{
              marginLeft: "auto",
              display: "flex",
              alignItems: "center",
              border: "1px solid #2A2C36",
              borderRadius: 999,
              padding: "8px 18px",
              color: "#B9BBC5",
              fontSize: 18,
            }}
          >
            {valid ? "Workspace invitation" : "Invite unavailable"}
          </div>
        </div>

        <div
          style={{
            display: "flex",
            flexDirection: "column",
            marginTop: "auto",
            zIndex: 1,
          }}
        >
          <div style={{ fontSize: 24, color: "#A7A9B4" }}>
            {valid ? "You're invited to join" : "Open TaskFlow to continue"}
          </div>
          <div
            style={{
              display: "flex",
              marginTop: 10,
              fontSize: 78,
              lineHeight: 1.05,
              fontWeight: 700,
              letterSpacing: "-2px",
            }}
          >
            {workspaceName}
          </div>
          <div style={{ marginTop: 16, fontSize: 24, color: "#A7A9B4" }}>
            {valid
              ? `${inviter} · ${role} access`
              : "Secure team boards · Real-time collaboration"}
          </div>
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            marginTop: 48,
            paddingTop: 24,
            borderTop: "1px solid #262833",
            zIndex: 1,
            fontSize: 19,
            color: "#8E919C",
          }}
        >
          <div>Plans, cards, checklists, and files in one calm place.</div>
          <div style={{ color }}>taskflow</div>
        </div>
      </div>
    ),
    { ...size },
  );
}
