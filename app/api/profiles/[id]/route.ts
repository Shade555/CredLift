import { NextResponse } from "next/server";
import {
  deleteProfile,
  getProfileDetail,
  updateProfile,
} from "@/lib/db/repository";
import { handleRouteError, jsonError } from "@/lib/http";
import { patchProfileSchema } from "@/lib/validators";

export async function GET(
  _req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await ctx.params;
    const detail = await getProfileDetail(id);
    if (!detail) return jsonError("Profile not found", 404);
    return NextResponse.json(detail);
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function PATCH(
  request: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await ctx.params;
    const body = await request.json();
    const parsed = patchProfileSchema.parse(body);
    const updated = await updateProfile(id, parsed);
    if (!updated) return jsonError("Profile not found", 404);
    return NextResponse.json(updated);
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function DELETE(
  _req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await ctx.params;
    const deleted = await deleteProfile(id);
    if (!deleted) return jsonError("Custom profile not found (demo personas cannot be deleted)", 404);
    return NextResponse.json({ deleted: true, id });
  } catch (err) {
    return handleRouteError(err);
  }
}
