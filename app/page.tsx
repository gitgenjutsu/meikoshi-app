"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabaseClient";
import OfficialNoticeBanner from "@/components/OfficialNoticeBanner";

interface JLPTNotice {
  id: string;
  session_title: string;
  target_session: string;
  registration_open: string;
  registration_close: string;
  exam_date: string;
  results_window: string;
  scorecard_url?: string | null;
  is_active: boolean;
}

const LEVELS = [
  { level: "N5", label: "Foundational", badge: "Beginner" },
  { level: "N4", label: "Daily Grammar", badge: "Elementary" },
  { level: "N3", label: "Intermediate", badge: "Core Shift" },
  { level: "N2", label: "Upper-Int", badge: "Workplace" },
  { level: "N1", label: "Advanced", badge: "Fluent" },
] as const;

const STUDY_MODES = [
  {
    icon: "🏫",
    title: "Classroom Drills",
    desc: "Chapter reviews, conjugation dashboards & timed multiple-choice quizzes.",
  },
  {
    icon: "📖",
    title: "Reading Comprehension",
    desc: "Notices, chats & flyers with tap-to-peek furigana and vocabulary notes.",
  },
  {
    icon: "🧩",
    title: "Sentence Scramble (★)",
    desc: "Arrange grammar blocks and pinpoint the target ★ slot by level.",
  },
] as const;

function formatDateShort(dateStr?: string) {
  if (!dateStr) return "TBD";
  const parsed = new Date(dateStr);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return parsed.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function getCountdownParts(targetDateStr?: string) {
  if (!targetDateStr) return { days: 0, hours: 0, minutes: 0, isPast: false };
  const target = new Date(targetDateStr).getTime();
  if (Number.isNaN(target)) {
    return { days: 0, hours: 0, minutes: 0, isPast: false };
  }
  const diff = target - Date.now();
  if (diff <= 0) {
    return { days: 0, hours: 0, minutes: 0, isPast: true };
  }
  return {
    days: Math.floor(diff / (1000 * 60 * 60 * 24)),
    hours: Math.floor((diff / (1000 * 60 * 60)) % 24),
    minutes: Math.floor((diff / (1000 * 60)) % 60),
    isPast: false,
  };
}

export default function HomePage() {
  const router = useRouter();
  const [notice, setNotice] = useState<JLPTNotice | null>(null);
  const [countdown, setCountdown] = useState({
    days: 0,
    hours: 0,
    minutes: 0,
    isPast: false,
  });

  useEffect(() => {
    let mounted = true;

    async function loadNotice() {
      const { data, error } = await supabase
        .from("jlpt_notices")
        .select("*")
        .eq("is_active", true)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (!mounted) return;

      if (!error && data) {
        setNotice(data);
        setCountdown(getCountdownParts(data.exam_date));
      } else {
        // Fallback when no active row is returned
        const fallbackDate = "2026-12-06T09:00:00+09:00";
        setNotice({
          id: "fallback",
          session_title: "December 2026 JLPT",
          target_session: "December 2026",
          registration_open: "2026-08-01",
          registration_close: "2026-09-21",
          exam_date: fallbackDate,
          results_window: "Late Jan / Early Feb",
          scorecard_url: null,
          is_active: true,
        });
        setCountdown(getCountdownParts(fallbackDate));
      }
    }

    loadNotice();
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (!notice?.exam_date) return;
    const timer = setInterval(() => {
      setCountdown(getCountdownParts(notice.exam_date));
    }, 60000);
    return () => clearInterval(timer);
  }, [notice?.exam_date]);

  const regClosed = notice?.registration_close
    ? new Date(notice.registration_close).getTime() < Date.now()
    : true;

  return (
    <main className="min-h-screen bg-slate-50 text-slate-900 px-4 py-8">
      <div className="max-w-5xl mx-auto space-y-6">
        {/* TOP BAR */}
        <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
              Meikoshi Practice Platform
            </h1>
            <p className="text-sm text-slate-500">
              Official JLPT Information Hub &amp; Interactive Study Drills
            </p>
          </div>

          <Link
            href="/practice"
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold rounded-xl shadow-sm transition self-start sm:self-auto"
          >
            <span>Launch Practice Mode</span>
            <span aria-hidden="true">&rarr;</span>
          </Link>
        </header>

        {/* HERO BANNER */}
        <section className="rounded-2xl bg-gradient-to-r from-indigo-600 via-blue-600 to-violet-600 text-white p-6 sm:p-7 shadow-md flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-1.5">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-indigo-100">
              <span aria-hidden="true">&#9654;</span> Official JLPT Notice
            </span>
            <h2 className="text-2xl sm:text-3xl font-extrabold">
              {notice?.session_title || "December 2026 JLPT"}
            </h2>
            <p className="text-sm text-indigo-100">
              Target Session: {notice?.target_session || "December 2026"}
            </p>
          </div>

          {countdown.isPast ? (
            <div className="bg-white/15 backdrop-blur-xs border border-white/20 rounded-xl px-5 py-3.5 text-left md:text-right shrink-0">
              <p className="text-xs font-bold uppercase tracking-wider text-amber-200">
                Exam Session Concluded
              </p>
              <p className="text-sm font-semibold text-white mt-0.5">
                Results expected:{" "}
                {notice?.results_window || "Late Jan / Early Feb"}
              </p>
            </div>
          ) : (
            <div className="flex items-center gap-3 shrink-0">
              {[
                { label: "DAYS", value: countdown.days },
                { label: "HRS", value: countdown.hours },
                { label: "MIN", value: countdown.minutes },
              ].map((unit, idx) => (
                <React.Fragment key={unit.label}>
                  {idx > 0 && (
                    <span className="text-2xl font-bold text-white/60 -mt-4">
                      :
                    </span>
                  )}
                  <div className="bg-white/15 border border-white/20 rounded-xl px-3.5 py-2.5 text-center min-w-[64px]">
                    <div className="text-2xl font-extrabold leading-tight">
                      {unit.value}
                    </div>
                    <div className="text-[10px] font-semibold tracking-wider text-indigo-100 mt-0.5">
                      {unit.label}
                    </div>
                  </div>
                </React.Fragment>
              ))}
            </div>
          )}
        </section>

        {/* 4-CARD TIMELINE & SCORECARD ROW */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* REGISTRATION */}
          <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-2xs flex flex-col justify-between">
            <div className="flex items-center justify-between gap-2 mb-3">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Registration
              </span>
              <span
                className={`px-2.5 py-0.5 text-[11px] font-bold rounded-full ${
                  regClosed
                    ? "bg-rose-50 text-rose-600"
                    : "bg-emerald-50 text-emerald-700"
                }`}
              >
                {regClosed ? "Closed" : "Open"}
              </span>
            </div>
            <div>
              <p className="font-bold text-slate-900 text-sm">
                {formatDateShort(notice?.registration_open)} &ndash;{" "}
                {formatDateShort(notice?.registration_close)}
              </p>
              <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">
                Verify deadlines with your local registration host portal.
              </p>
            </div>
          </div>

          {/* EXAM DATE */}
          <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-2xs flex flex-col justify-between">
            <div className="flex items-center justify-between gap-2 mb-3">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Exam Date
              </span>
              <span
                className={`px-2.5 py-0.5 text-[11px] font-bold rounded-full ${
                  countdown.isPast
                    ? "bg-slate-100 text-slate-600"
                    : "bg-blue-50 text-blue-700"
                }`}
              >
                {countdown.isPast ? "Completed" : "Upcoming"}
              </span>
            </div>
            <div>
              <p className="font-bold text-slate-900 text-sm">
                {formatDateShort(notice?.exam_date)}
              </p>
              <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">
                Report with printed voucher &amp; valid photo ID.
              </p>
            </div>
          </div>

          {/* RESULTS SCHEDULE */}
          <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-2xs flex flex-col justify-between">
            <div className="flex items-center justify-between gap-2 mb-3">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Results Schedule
              </span>
              <span className="px-2.5 py-0.5 text-[11px] font-bold rounded-full bg-amber-50 text-amber-700">
                Pending
              </span>
            </div>
            <div>
              <p className="font-bold text-slate-900 text-sm">
                {notice?.results_window || "Late Jan / Early Feb"}
              </p>
              <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">
                Scorecards released online via JEES / MyJLPT.
              </p>
            </div>
          </div>

          {/* EXAM SCORECARD */}
          <div className="bg-indigo-50/60 border border-indigo-100 rounded-2xl p-5 shadow-2xs flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between gap-2 mb-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-500">
                  Exam Scorecard
                </span>
                <span className="text-base" aria-hidden="true">
                  &#127891;
                </span>
              </div>
              <p className="font-bold text-slate-900 text-sm">
                View Official Results
              </p>
              <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                Access online score lookup portal with registration passcode.
              </p>
            </div>

            {notice?.scorecard_url ? (
              <a
                href={notice.scorecard_url}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-4 inline-flex items-center justify-center gap-1.5 w-full py-2 px-3 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-xl transition"
              >
                <span>Check Scores</span>
                <span aria-hidden="true">&rarr;</span>
              </a>
            ) : (
              <button
                type="button"
                disabled
                className="mt-4 inline-flex items-center justify-center gap-1.5 w-full py-2 px-3 bg-indigo-400/80 text-white text-xs font-bold rounded-xl cursor-not-allowed"
                title="Official results link activates once scores are released"
              >
                <span>Results Not Yet Out</span>
              </button>
            )}
          </div>
        </section>

        {/* LEVEL SELECTOR */}
        {/* <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-2xs space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-800">
              Select Level to Begin Practice
            </h2>
            <span className="text-xs text-slate-400">
              Click a level to jump straight in
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
            {LEVELS.map((item) => (
              <button
                key={item.level}
                type="button"
                onClick={() => router.push(`/practice?level=${item.level}`)}
                className="group p-4 rounded-xl border border-slate-200 bg-slate-50/50 hover:bg-blue-50/60 hover:border-blue-400 transition text-center flex flex-col items-center justify-center gap-1"
              >
                <span className="text-xl font-extrabold text-slate-900 group-hover:text-blue-600 transition">
                  {item.level}
                </span>
                <span className="text-xs font-semibold text-slate-700">
                  {item.label}
                </span>
                <span className="text-[11px] text-slate-400">
                  Practice Drills
                </span>
              </button>
            ))}
          </div>
        </section> */}

        {/* STUDY MODES PREVIEW */}
        <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {STUDY_MODES.map((mode) => (
            <Link
              key={mode.title}
              href="/practice"
              className="bg-white border border-slate-200 hover:border-slate-300 rounded-2xl p-4 shadow-2xs transition flex items-start gap-3.5"
            >
              <span className="text-xl leading-none mt-0.5" aria-hidden="true">
                {mode.icon}
              </span>
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  {mode.title}
                </h3>
                <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                  {mode.desc}
                </p>
              </div>
            </Link>
          ))}
        </section>
        <OfficialNoticeBanner />
      </div>
    </main>
  );
}
