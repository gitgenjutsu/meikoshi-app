"use client";

import React, { useEffect, useState } from "react";

interface NoticePayload {
  title: string;
  date?: string;
  url: string;
  source: string;
}

export default function OfficialNoticeBanner() {
  const [notice, setNotice] = useState<NoticePayload | null>(null);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const hidden = sessionStorage.getItem("jlpt_bottom_notice_dismissed");
      if (hidden === "1") {
        setDismissed(true);
        return;
      }
    }

    let active = true;
    fetch("/api/jlpt-notice")
      .then((res) => res.json())
      .then((data) => {
        if (active && data?.notice?.title) {
          setNotice(data.notice);
        }
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, []);

  if (!notice || dismissed) return null;

  const handleDismiss = () => {
    setDismissed(true);
    if (typeof window !== "undefined") {
      sessionStorage.setItem("jlpt_bottom_notice_dismissed", "1");
    }
  };

  return (
    <div className="fixed bottom-3 inset-x-3 z-40 mx-auto max-w-4xl">
      <div className="bg-slate-900/95 backdrop-blur-md text-white border border-slate-700/80 rounded-2xl px-4 py-3 shadow-lg flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="px-2 py-0.5 bg-amber-400 text-slate-950 text-[10px] font-extrabold uppercase rounded-md shrink-0">
            {notice.source}
          </span>
          {notice.date && (
            <span className="text-[11px] font-mono text-slate-400 shrink-0 hidden sm:inline">
              {notice.date}
            </span>
          )}
          <p className="text-xs sm:text-sm font-medium text-slate-100 truncate">
            {notice.title}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <a
            href={notice.url}
            target="_blank"
            rel="noopener noreferrer"
            className="px-3 py-1.5 bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold rounded-lg transition whitespace-nowrap"
          >
            View &rarr;
          </a>
          <button
            type="button"
            onClick={handleDismiss}
            aria-label="Dismiss notification"
            className="p-1.5 text-slate-400 hover:text-white rounded-lg transition text-xs"
          >
            ✕
          </button>
        </div>
      </div>
    </div>
  );
}
