import { NextResponse } from "next/server"

export async function GET() {
  return NextResponse.json({ status: "OTP Auth Service active" })
}
