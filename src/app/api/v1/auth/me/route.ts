import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-response";
import { requireSession } from "@/lib/auth";

export async function GET() {
  try {
    const session = await requireSession();
    return NextResponse.json({
      user: {
        id: session.userId,
        username: session.username,
        display_name: session.displayName,
        role: session.role,
        default_entity: session.defaultEntity,
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
