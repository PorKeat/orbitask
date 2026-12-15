export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export function GET() {
  const version =
    typeof process.env.NEXT_DEPLOYMENT_ID === "string"
      ? process.env.NEXT_DEPLOYMENT_ID
      : "";
  return new Response(JSON.stringify({ version }), {
    status: 200,
    headers: {
      "Cache-Control": "no-store",
      "Content-Type": "application/json",
    },
  });
}
