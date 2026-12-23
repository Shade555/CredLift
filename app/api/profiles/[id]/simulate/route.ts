import { NextResponse } from "next/server";
import { getProfileDetail, saveSimulationSnapshot } from "@/lib/db/repository";
import { handleRouteError, jsonError } from "@/lib/http";
import { simulateProfile } from "@/lib/scoring/engine";
import { simulateSchema } from "@/lib/validators";

export async function POST(
  request: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await ctx.params;
    const detail = await getProfileDetail(id);
    if (!detail) return jsonError("Profile not found", 404);

    const body = await request.json();
    const parsed = simulateSchema.parse(body);

    const result = simulateProfile(detail.profile, detail.accounts, {
      paydownAmount: parsed.paydownAmount,
      onTimeMonths: parsed.onTimeMonths,
      limitIncreaseAmount: parsed.limitIncreaseAmount,
      avoidNewInquiries: parsed.avoidNewInquiries,
      addSecuredMix: parsed.addSecuredMix,
      closeOldestCard: parsed.closeOldestCard,
      clearNewInquiriesWait: parsed.clearNewInquiriesWait,
    });

    let savedSnapshot = null;
    if (parsed.save) {
      const label =
        parsed.label ||
        `Scenario ${result.delta >= 0 ? "+" : ""}${result.delta} pts`;
      savedSnapshot = await saveSimulationSnapshot(
        detail.profile.id,
        label,
        {
          paydownAmount: parsed.paydownAmount,
          onTimeMonths: parsed.onTimeMonths,
          limitIncreaseAmount: parsed.limitIncreaseAmount,
          avoidNewInquiries: parsed.avoidNewInquiries,
          addSecuredMix: parsed.addSecuredMix,
          closeOldestCard: parsed.closeOldestCard,
          clearNewInquiriesWait: parsed.clearNewInquiriesWait,
        },
        result.baseScore,
        result.projectedScore,
      );
    }

    return NextResponse.json({
      ...result,
      savedSnapshot,
    });
  } catch (err) {
    return handleRouteError(err);
  }
}
