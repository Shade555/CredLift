import { NextResponse } from "next/server";
import { ensureDbReady } from "@/lib/db/repository";
import { handleRouteError } from "@/lib/http";

export async function GET() {
  try {
    const dataSource = await ensureDbReady();
    return NextResponse.json({
      ok: true,
      service: "credlift-api",
      dataSource,
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    return handleRouteError(err);
  }
}
