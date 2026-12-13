import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  const headers = {
    "Cache-Control": "no-store",
    "Content-Type": "application/json",
  };

  try {
    await prisma.$queryRaw`SELECT 1`;
    return new Response(
      JSON.stringify({ status: "ok", database: "ok", timestamp: new Date().toISOString() }),
      { status: 200, headers },
    );
  } catch (error) {
    console.error("Health check failed", error);
    return new Response(
      JSON.stringify({
        status: "error",
        database: "unavailable",
        timestamp: new Date().toISOString(),
      }),
      { status: 503, headers },
    );
  }
}
