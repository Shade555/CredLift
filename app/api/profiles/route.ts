import { NextResponse } from "next/server";
import { createProfile, listProfileSummaries } from "@/lib/db/repository";
import { handleRouteError } from "@/lib/http";
import { createProfileSchema } from "@/lib/validators";

export async function GET() {
  try {
    const result = await listProfileSummaries();
    return NextResponse.json(result);
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = createProfileSchema.parse(body);
    const created = await createProfile({
      ...parsed,
      accounts: parsed.accounts?.map((a) => ({
        ...a,
        statementDay: a.statementDay ?? 15,
      })),
    });
    return NextResponse.json(created, { status: 201 });
  } catch (err) {
    return handleRouteError(err);
  }
}
