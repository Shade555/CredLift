import { NextResponse } from "next/server";
import { deleteSimulationSnapshot } from "@/lib/db/repository";
import { handleRouteError, jsonError } from "@/lib/http";

export async function DELETE(
  _req: Request,
  ctx: { params: Promise<{ id: string; simId: string }> },
) {
  try {
    const { id, simId } = await ctx.params;
    const ok = await deleteSimulationSnapshot(id, simId);
    if (!ok) return jsonError("Simulation snapshot not found", 404);
    return NextResponse.json({ deleted: true, id: simId });
  } catch (err) {
    return handleRouteError(err);
  }
}
