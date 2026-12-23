import { NextResponse } from "next/server";
import { getProfileDetail } from "@/lib/db/repository";
import { handleRouteError, jsonError } from "@/lib/http";
import { optimizeCardPayoff } from "@/lib/scoring/payoff-optimizer";
import { payoffSchema } from "@/lib/validators";

export async function POST(
  request: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await ctx.params;
    const detail = await getProfileDetail(id);
    if (!detail) return jsonError("Profile not found", 404);

    const body = await request.json();
    const { budget } = payoffSchema.parse(body);
    const result = optimizeCardPayoff(detail.profile, detail.accounts, budget);
    return NextResponse.json(result);
  } catch (err) {
    return handleRouteError(err);
  }
}
