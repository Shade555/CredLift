import { NextResponse } from "next/server";
import { resetDemoData } from "@/lib/db/repository";
import { handleRouteError } from "@/lib/http";

export async function POST() {
  try {
    const dataSource = await resetDemoData();
    return NextResponse.json({ ok: true, dataSource });
  } catch (err) {
    return handleRouteError(err);
  }
}
