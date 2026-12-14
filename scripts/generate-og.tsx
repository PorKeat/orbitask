/* eslint-disable @next/next/no-img-element -- The OpenGraph renderer uses a raw image, not a DOM image. */
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { ImageResponse } from "next/og";

const width = 1200;
const height = 630;

const foreground = "#F3F7FE";
const muted = "#A2B2C7";
const line = "rgba(255,255,255,0.1)";

const columns = [
  {
    name: "Backlog",
    count: "4",
    tone: "#60A5FA",
    cards: ["82%", "58%"],
  },
  {
    name: "In progress",
    count: "3",
    tone: "#A78BFA",
    cards: ["74%", "52%"],
  },
  {
    name: "Done",
    count: "5",
    tone: "#34D399",
    cards: ["68%", "48%"],
  },
];

function toArrayBuffer(buffer: Buffer): ArrayBuffer {
  return buffer.buffer.slice(
    buffer.byteOffset,
    buffer.byteOffset + buffer.byteLength,
  ) as ArrayBuffer;
}

async function main() {
  const [logo, font500, font700] = await Promise.all([
    readFile(join(process.cwd(), "public/brand/orbitask-logo-dark.png")),
    readFile(join(process.cwd(), "scripts/fonts/plus-jakarta-sans-500.woff")),
    readFile(join(process.cwd(), "scripts/fonts/plus-jakarta-sans-700.woff")),
  ]);

  const logoData = `data:image/png;base64,${logo.toString("base64")}`;

  const image = new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          position: "relative",
          overflow: "hidden",
          backgroundColor: "#090D16",
          color: foreground,
          fontFamily: "Plus Jakarta Sans",
        }}
      >
        <div
          style={{
            position: "absolute",
            inset: 0,
            backgroundImage:
              "radial-gradient(900px 620px at 0% -12%, rgba(47,123,255,0.24), transparent 62%)",
          }}
        />
        <div
          style={{
            position: "absolute",
            inset: 0,
            backgroundImage:
              "radial-gradient(780px 540px at 104% -6%, rgba(155,28,255,0.2), transparent 64%)",
          }}
        />
        <div
          style={{
            position: "absolute",
            inset: 0,
            backgroundImage:
              "radial-gradient(720px 500px at 74% 116%, rgba(34,211,238,0.08), transparent 66%)",
          }}
        />
        <div
          style={{
            position: "absolute",
            inset: 0,
            backgroundImage:
              "linear-gradient(180deg, rgba(0,0,0,0) 52%, rgba(0,0,0,0.4) 100%)",
          }}
        />
        <div
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            right: 0,
            height: 4,
            backgroundImage:
              "linear-gradient(90deg, #22A6FF 0%, #5B3BFF 34%, #9B1CFF 68%, #F05CFF 100%)",
          }}
        />

        <div
          style={{
            position: "relative",
            display: "flex",
            flexDirection: "column",
            width: "100%",
            height: "100%",
            padding: "52px 64px 40px",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
            }}
          >
            <img src={logoData} width={300} height={104} alt="" />
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 9,
                border: `1px solid ${line}`,
                backgroundColor: "rgba(255,255,255,0.05)",
                borderRadius: 999,
                padding: "10px 17px",
                fontSize: 14,
                fontWeight: 500,
                color: muted,
              }}
            >
              <span
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: 999,
                  backgroundColor: "#34D399",
                }}
              />
              Live collaboration
            </div>
          </div>

          <div
            style={{
              display: "flex",
              flex: 1,
              alignItems: "center",
              gap: 40,
              paddingTop: 8,
            }}
          >
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                width: 548,
              }}
            >
              <div
                style={{
                  display: "flex",
                  fontSize: 16,
                  fontWeight: 700,
                  letterSpacing: -0.2,
                  color: "#60A5FA",
                  marginBottom: 16,
                }}
              >
                Real-time work, without the noise
              </div>
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  fontSize: 66,
                  fontWeight: 700,
                  lineHeight: 1.04,
                  letterSpacing: -3,
                }}
              >
                <span>Boards that</span>
                <span>move with you.</span>
              </div>
              <div
                style={{
                  display: "flex",
                  marginTop: 20,
                  width: 470,
                  fontSize: 21,
                  lineHeight: 1.5,
                  color: muted,
                }}
              >
                Plan, track, and ship together with kanban, sprints, and
                effortless file sharing.
              </div>
              <div style={{ display: "flex", gap: 9, marginTop: 26 }}>
                {["Realtime sync", "Every view", "Files"].map((label) => (
                  <div
                    key={label}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      border: `1px solid ${line}`,
                      backgroundColor: "rgba(255,255,255,0.05)",
                      borderRadius: 999,
                      padding: "9px 15px",
                      fontSize: 14,
                      fontWeight: 500,
                      color: "#C7D3E5",
                    }}
                  >
                    {label}
                  </div>
                ))}
              </div>
            </div>

            <div
              style={{
                display: "flex",
                flex: 1,
                position: "relative",
                justifyContent: "flex-end",
                alignItems: "center",
              }}
            >
              <div
                style={{
                  position: "absolute",
                  width: 460,
                  height: 360,
                  top: 0,
                  right: -10,
                  backgroundImage:
                    "radial-gradient(closest-side, rgba(91,59,255,0.34), transparent 78%)",
                }}
              />
              <div
                style={{
                  position: "relative",
                  display: "flex",
                  flexDirection: "column",
                  width: 480,
                  padding: 14,
                  borderRadius: 22,
                  border: `1px solid ${line}`,
                  backgroundColor: "rgba(17,26,42,0.78)",
                  boxShadow:
                    "0 42px 90px -32px rgba(0,0,0,0.9), inset 0 1px 0 rgba(255,255,255,0.1)",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    padding: "2px 4px 12px",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 9,
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        width: 18,
                        height: 18,
                        borderRadius: 6,
                        backgroundImage:
                          "linear-gradient(135deg, #22A6FF, #7C3AED, #F05CFF)",
                      }}
                    />
                    <span style={{ fontSize: 13, fontWeight: 700 }}>
                      Product launch
                    </span>
                  </div>
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 6,
                      fontSize: 10,
                      fontWeight: 700,
                      color: "#6EE7B7",
                    }}
                  >
                    <span
                      style={{
                        width: 6,
                        height: 6,
                        borderRadius: 999,
                        backgroundColor: "#34D399",
                      }}
                    />
                    Live
                  </div>
                </div>

                <div style={{ display: "flex", gap: 9 }}>
                  {columns.map((column) => (
                    <div
                      key={column.name}
                      style={{
                        display: "flex",
                        flexDirection: "column",
                        flex: 1,
                        padding: 9,
                        borderRadius: 13,
                        border: "1px solid rgba(255,255,255,0.06)",
                        backgroundColor: "rgba(13,20,33,0.86)",
                      }}
                    >
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          padding: "1px 2px 9px",
                        }}
                      >
                        <span
                          style={{
                            fontSize: 10,
                            fontWeight: 700,
                            color: "#9FB0C7",
                          }}
                        >
                          {column.name}
                        </span>
                        <span
                          style={{
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            minWidth: 17,
                            height: 17,
                            padding: "0 5px",
                            borderRadius: 999,
                            backgroundColor: "rgba(255,255,255,0.06)",
                            fontSize: 9,
                            fontWeight: 700,
                            color: "#7F90A8",
                          }}
                        >
                          {column.count}
                        </span>
                      </div>

                      {column.cards.map((cardWidth, index) => (
                        <div
                          key={index}
                          style={{
                            display: "flex",
                            flexDirection: "column",
                            gap: 7,
                            padding: "9px 9px 8px",
                            marginBottom: 8,
                            borderRadius: 10,
                            border: "1px solid rgba(255,255,255,0.07)",
                            backgroundColor: "#141E2F",
                            opacity: column.name === "Done" ? 0.72 : 1,
                          }}
                        >
                          <div
                            style={{
                              width: 26,
                              height: 4,
                              borderRadius: 2,
                              backgroundColor: column.tone,
                            }}
                          />
                          <div
                            style={{
                              width: cardWidth,
                              height: 5,
                              borderRadius: 999,
                              backgroundColor: "rgba(255,255,255,0.2)",
                            }}
                          />
                          <div
                            style={{
                              width: "52%",
                              height: 5,
                              borderRadius: 999,
                              backgroundColor: "rgba(255,255,255,0.1)",
                            }}
                          />
                          <div
                            style={{
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "space-between",
                              marginTop: 1,
                            }}
                          >
                            <div
                              style={{
                                display: "flex",
                                width: 13,
                                height: 13,
                                borderRadius: 999,
                                backgroundImage:
                                  "linear-gradient(135deg, #60A5FA, #A78BFA)",
                              }}
                            />
                            <div
                              style={{
                                width: 24,
                                height: 4,
                                borderRadius: 999,
                                backgroundColor: "rgba(255,255,255,0.1)",
                              }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              borderTop: "1px solid rgba(255,255,255,0.08)",
              paddingTop: 16,
              fontSize: 13,
              fontWeight: 500,
              color: "#7F90A8",
            }}
          >
            <span>orbitask.unity-workspace.com</span>
            <span>Kanban · Sprints · Files</span>
          </div>
        </div>
      </div>
    ),
    {
      width,
      height,
      fonts: [
        {
          name: "Plus Jakarta Sans",
          data: toArrayBuffer(font500),
          weight: 500,
          style: "normal",
        },
        {
          name: "Plus Jakarta Sans",
          data: toArrayBuffer(font700),
          weight: 700,
          style: "normal",
        },
      ],
    },
  );

  const buffer = Buffer.from(await image.arrayBuffer());
  await writeFile(
    join(process.cwd(), "public/brand/orbitask-og.png"),
    buffer,
  );
  console.log(`Generated public/brand/orbitask-og.png (${buffer.length} bytes)`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
