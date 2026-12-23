import { NextResponse } from "next/server";
import { deleteAccount, updateAccount } from "@/lib/db/repository";
import { handleRouteError, jsonError } from "@/lib/http";
import { accountPatchSchema } from "@/lib/validators";

export async function PATCH(
  request: Request,
  ctx: { params: Promise<{ id: string; accountId: string }> },
) {
  try {
    const { id, accountId } = await ctx.params;
    const body = await request.json();
    const parsed = accountPatchSchema.parse(body);
    const updated = await updateAccount(id, accountId, parsed);
    if (!updated) return jsonError("Profile or account not found", 404);
    return NextResponse.json(updated);
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function DELETE(
  _req: Request,
  ctx: { params: Promise<{ id: string; accountId: string }> },
) {
  try {
    const { id, accountId } = await ctx.params;
    const updated = await deleteAccount(id, accountId);
    if (!updated) return jsonError("Profile or account not found", 404);
    return NextResponse.json(updated);
  } catch (err) {
    return handleRouteError(err);
  }
}
