import { NextResponse } from "next/server";
import { addAccount } from "@/lib/db/repository";
import { handleRouteError, jsonError } from "@/lib/http";
import { accountInputSchema } from "@/lib/validators";

export async function POST(
  request: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await ctx.params;
    const body = await request.json();
    const parsed = accountInputSchema.parse(body);
    const updated = await addAccount(id, {
      ...parsed,
      statementDay: parsed.statementDay ?? 15,
    });
    if (!updated) return jsonError("Profile not found", 404);
    return NextResponse.json(updated, { status: 201 });
  } catch (err) {
    return handleRouteError(err);
  }
}
