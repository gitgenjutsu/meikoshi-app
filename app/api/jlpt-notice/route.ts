import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabaseClient";

export const runtime = "nodejs";
export const revalidate = 21600; // 6 hours

interface OfficialNoticeItem {
  title: string;
  date?: string;
  summary?: string;
  url: string;
  source: "JEES" | "JLPT" | "Supabase";
}

function stripTags(html: string) {
  return html
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

async function fetchLatestJeesNotice(): Promise<OfficialNoticeItem | null> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 6000);

  try {
    const res = await fetch("https://info.jees-jlpt.jp/news/", {
      signal: controller.signal,
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; MeikoshiJLPTBot/1.0)",
      },
      next: { revalidate: 21600 },
    });

    if (!res.ok) return null;
    const html = await res.text();

    // Look for a date + notice link/title pattern on the news page
    const itemMatch = html.match(
      /(\d{4}\.\d{2}\.\d{2})[\s\S]*?<a[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/i,
    );

    if (itemMatch) {
      const date = itemMatch[1];
      const rawHref = itemMatch[2];
      const title = stripTags(itemMatch[3]);
      const url = rawHref.startsWith("http")
        ? rawHref
        : new URL(rawHref, "https://info.jees-jlpt.jp/news/").toString();

      if (title) {
        return {
          title,
          date,
          url,
          source: "JEES",
        };
      }
    }

    return null;
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

export async function GET() {
  try {
    const liveNotice = await fetchLatestJeesNotice();
    if (liveNotice) {
      return NextResponse.json({ notice: liveNotice });
    }

    // Fallback to active Supabase notice row if external fetch fails
    const { data } = await supabase
      .from("jlpt_notices")
      .select("session_title, results_window, is_active")
      .eq("is_active", true)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (data) {
      return NextResponse.json({
        notice: {
          title: `${data.session_title} — Results: ${data.results_window}`,
          url: "https://info.jees-jlpt.jp/",
          source: "Supabase",
        } satisfies OfficialNoticeItem,
      });
    }

    return NextResponse.json({
      notice: {
        title: "Check JEES / JLPT for official exam and results updates",
        url: "https://info.jees-jlpt.jp/",
        source: "JEES",
      } satisfies OfficialNoticeItem,
    });
  } catch {
    return NextResponse.json({ notice: null }, { status: 200 });
  }
}
