import { NextResponse } from "next/server";
import { handleRouteError } from "@/lib/http";
import { calculateLoanRefinanceSavings } from "@/lib/scoring/loan-savings";
import { loanSavingsSchema } from "@/lib/validators";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = loanSavingsSchema.parse(body);
    const result = calculateLoanRefinanceSavings(parsed);
    return NextResponse.json(result);
  } catch (err) {
    return handleRouteError(err);
  }
}
