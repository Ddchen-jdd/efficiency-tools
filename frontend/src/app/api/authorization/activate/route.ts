import { NextResponse } from "next/server";
import { IMAGE_TOOL_ID } from "@/lib/tools";

export async function POST(request: Request) {
  // No code is stored or logged. Replace this stub with server-side redemption, persistence,
  // rate limiting and authenticated entitlements before selling access.
  const body = await request.text();
  if (body.length > 2048) return NextResponse.json({ authorized: false, message: "请求过大。" }, { status: 413 });
  try {
    const data = JSON.parse(body);
    if (data?.toolId !== IMAGE_TOOL_ID || typeof data?.activationCode !== "string" || !data.activationCode.trim() || data.activationCode.length > 128)
      return NextResponse.json({ authorized: false, message: "工具或激活码格式无效。" }, { status: 400 });
  } catch { return NextResponse.json({ authorized: false, message: "请求格式无效。" }, { status: 400 }); }
  return NextResponse.json({ authorized: false, code: "AUTHORIZATION_NOT_CONFIGURED", message: "授权服务尚未接入，当前不能激活。MVP 图片工具可直接体验，请勿购买激活码。" }, { status: 501, headers: { "Cache-Control": "no-store" } });
}
