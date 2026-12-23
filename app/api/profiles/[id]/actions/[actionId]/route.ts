import { NextResponse } from "next/server";
import { toggleActionItem } from "@/lib/db/repository";
import { handleRouteError, jsonError } from "@/lib/http";
import { actionToggleSchema } from "@/lib/validators";

export async function PATCH(
  request: Request,
  ctx: { params: Promise<{ id: string; actionId: string }> },
) {
  try {
    const { id, actionId } = await ctx.params;
    const body = await request.json();
    const { isCompleted } = actionToggleSchema.parse(body);
    const updated = await toggleActionItem(id, actionId, isCompleted);
    if (!updated) return jsonError("Profile or action item not found", 404);
    return NextResponse.json(updated);
  } catch (err) {
    return handleRouteError(err);
  }
}
