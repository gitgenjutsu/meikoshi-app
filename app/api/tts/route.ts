import { NextResponse } from "next/server";
import { EdgeTTS } from "edge-tts-universal";

export const runtime = "nodejs";

function cleanJapaneseForSpeech(raw: string): string {
  return raw
    .replace(/\[[^\]]*\]/g, "")
    .replace(/\([^)]*\)/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function formatRatePercent(rate: number): string {
  const clamped = Math.min(Math.max(rate, 0.5), 1.5);
  const deltaPercent = Math.round((clamped - 1) * 100);
  return deltaPercent >= 0 ? `+${deltaPercent}%` : `${deltaPercent}%`;
}

function synthesizeWithTimeout(
  text: string,
  voice: string,
  rate: string,
  timeoutMs = 10000,
) {
  return Promise.race([
    (async () => {
      const tts = new EdgeTTS(text, voice, { rate });
      return tts.synthesize();
    })(),
    new Promise<never>((_, reject) =>
      setTimeout(
        () => reject(new Error("Edge TTS synthesis timed out")),
        timeoutMs,
      ),
    ),
  ]);
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const text = cleanJapaneseForSpeech(String(body?.text || ""));
    const gender = String(body?.gender || "female").toLowerCase();
    const rate = Number(body?.rate ?? 1.0);

    if (!text) {
      return NextResponse.json({ error: "Text is required" }, { status: 400 });
    }

    const voice =
      gender === "male" ? "ja-JP-KeitaNeural" : "ja-JP-NanamiNeural";

    const result = await synthesizeWithTimeout(
      text,
      voice,
      formatRatePercent(rate),
      10000,
    );
    const arrayBuffer = await result.audio.arrayBuffer();

    if (!arrayBuffer.byteLength) {
      return NextResponse.json(
        { error: "Empty audio returned from TTS service" },
        { status: 502 },
      );
    }

    return new NextResponse(Buffer.from(arrayBuffer), {
      status: 200,
      headers: {
        "Content-Type": "audio/mpeg",
        "Cache-Control": "no-store",
      },
    });
  } catch (error: any) {
    const message = error?.message || "Failed to synthesize Japanese speech";
    const status = message.includes("timed out") ? 504 : 500;
    console.error("Server TTS error:", error);
    return NextResponse.json({ error: message }, { status });
  }
}
