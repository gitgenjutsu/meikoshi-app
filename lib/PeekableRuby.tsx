"use client";

import { useEffect, useState } from "react";

export type FuriganaMode = "PEEK" | "ON" | "OFF";

function PeekableRuby({
  kanji,
  reading,
  mode,
}: {
  kanji: string;
  reading: string;
  mode: FuriganaMode;
}) {
  const [isPeeking, setIsPeeking] = useState(false);

  // Reset individual peek state if user switches global modes
  useEffect(() => {
    setIsPeeking(false);
  }, [mode]);

  if (mode === "OFF") {
    return <span>{kanji}</span>;
  }

  const showReading = mode === "ON" || isPeeking;

  return (
    <ruby
      onClick={() => mode === "PEEK" && setIsPeeking((prev) => !prev)}
      onMouseEnter={() => mode === "PEEK" && setIsPeeking(true)}
      onMouseLeave={() => mode === "PEEK" && setIsPeeking(false)}
      style={{ rubyPosition: "over", rubyAlign: "center" }}
      title={mode === "PEEK" ? "Tap or hover to peek reading" : undefined}
      className={`mx-[1px] rounded px-0.5 transition-colors ${
        mode === "PEEK"
          ? "cursor-pointer border-b border-dashed border-blue-400 hover:bg-blue-100/70"
          : ""
      }`}
    >
      {kanji}
      <rt
        className={`text-[10px] text-blue-600 font-semibold select-none transition-opacity duration-150 ${
          showReading ? "opacity-100" : "opacity-0"
        }`}
      >
        {reading}
      </rt>
    </ruby>
  );
}

export default PeekableRuby;
