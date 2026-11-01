import { NextResponse } from "next/server";
import { IMAGE_TOOL_ID } from "@/lib/tools";
export async function GET(request: Request) {
  if (new URL(request.url).searchParams.get("toolId") !== IMAGE_TOOL_ID)
    return NextResponse.json({ authorized: false, message: "未知工具。" }, { status: 404 });
  return NextResponse.json({ toolId: IMAGE_TOOL_ID, authorized: false, mode: "open-mvp", code: "AUTHORIZATION_NOT_CONFIGURED" }, { status: 501, headers: { "Cache-Control": "no-store" } });
}
