"use client";

import React, { useState, useEffect, useRef } from "react";
import PeekableRuby, { FuriganaMode } from "@/lib/PeekableRuby";

export interface DialogueTurn {
  speaker: string;
  gender: "male" | "female" | string;
  text_ja: string;
  text_en: string;
}

export interface ListeningDrill {
  id?: string;
  level: string;
  situation_en: string;
  dialogue: DialogueTurn[];
  question_ja: string;
  question_en: string;
  options: string[];
  correct_option_index: number;
  explanation: string;
  vocabulary_breakdown: {
    word: string;
    reading: string;
    meaning: string;
  }[];
}

// Strip bracketed/parenthetical furigana for display when script is hidden
function stripFuriganaText(text: string): string {
  return text
    .replace(/\[[^\]]*\]/g, "")
    .replace(/\([^)]*\)/g, "")
    .trim();
}

function renderTextWithRuby(text?: string, mode: FuriganaMode = "PEEK") {
  if (!text) return null;
  const regex = /([\u4e00-\u9faf\u3400-\u4dbf]+)[\[\(](.*?)[\]\)]/g;
  const parts: React.ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(text.substring(lastIndex, match.index));
    }
    parts.push(
      <PeekableRuby
        key={`${match.index}-${match[1]}`}
        kanji={match[1]}
        reading={match[2]}
        mode={mode}
      />,
    );
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < text.length) {
    parts.push(text.substring(lastIndex));
  }
  return <>{parts}</>;
}

export default function ListeningPracticeViewer({
  selectedLevel,
  onClose,
}: {
  selectedLevel: string;
  onClose: () => void;
}) {
  const [drill, setDrill] = useState<ListeningDrill | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [submitted, setSubmitted] = useState<boolean>(false);

  // Script & Furigana state
  const [scriptRevealed, setScriptRevealed] = useState<boolean>(false);
  const [showEnglishLines, setShowEnglishLines] = useState<boolean>(false);
  const [furiganaMode, setFuriganaMode] = useState<FuriganaMode>("PEEK");

  // Audio playback state
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [activeTurnIndex, setActiveTurnIndex] = useState<
    number | "QUESTION" | null
  >(null);
  const [speechRate, setSpeechRate] = useState<number>(1.0);
  const [playCount, setPlayCount] = useState<number>(0);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const activeUrlRef = useRef<string | null>(null);
  const cancelPlaybackRef = useRef<boolean>(false);

  const stopAudio = () => {
    cancelPlaybackRef.current = true;
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current = null;
    }
    if (activeUrlRef.current) {
      URL.revokeObjectURL(activeUrlRef.current);
      activeUrlRef.current = null;
    }
    setIsPlaying(false);
    setActiveTurnIndex(null);
  };

  const fetchDrill = async (forceNew: boolean = false) => {
    stopAudio();
    setLoading(true);
    setSubmitted(false);
    setSelectedOption(null);
    setScriptRevealed(false);
    setShowEnglishLines(false);
    setPlayCount(0);

    try {
      const res = await fetch("/api/generate-listening", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ level: selectedLevel, forceNew }),
      });
      const payload = await res.json();
      if (payload.data) {
        setDrill(payload.data);
      }
    } catch (err) {
      console.error("Failed to load listening drill:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDrill(false);
    return () => stopAudio();
  }, [selectedLevel]);

  // Synthesize via /api/tts and play resulting audio stream
  const speakUtterance = async (
    rawText: string,
    gender: string,
    rateMultiplier: number = 1,
  ): Promise<void> => {
    if (cancelPlaybackRef.current) return;

    const effectiveRate = Math.min(
      Math.max(speechRate * rateMultiplier, 0.5),
      1.5,
    );

    try {
      const res = await fetch("/api/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: rawText,
          gender,
          rate: effectiveRate,
        }),
      });

      if (!res.ok || cancelPlaybackRef.current) return;

      const blob = await res.blob();
      if (cancelPlaybackRef.current) return;

      const objectUrl = URL.createObjectURL(blob);
      activeUrlRef.current = objectUrl;

      await new Promise<void>((resolve) => {
        if (cancelPlaybackRef.current) {
          URL.revokeObjectURL(objectUrl);
          resolve();
          return;
        }

        const audio = new Audio(objectUrl);
        audioRef.current = audio;

        const finishTurn = () => {
          if (activeUrlRef.current === objectUrl) {
            URL.revokeObjectURL(objectUrl);
            activeUrlRef.current = null;
          }
          if (audioRef.current === audio) {
            audioRef.current = null;
          }
          setTimeout(resolve, 300);
        };

        audio.onended = finishTurn;
        audio.onerror = finishTurn;

        audio.play().catch(finishTurn);
      });
    } catch (err) {
      console.error("TTS playback failed:", err);
    }
  };

  // Play complete dialogue + final question sequentially
  const playFullScenario = async () => {
    if (!drill) return;
    stopAudio();
    cancelPlaybackRef.current = false;
    setIsPlaying(true);
    setPlayCount((c) => c + 1);

    for (let i = 0; i < drill.dialogue.length; i++) {
      if (cancelPlaybackRef.current) break;
      const turn = drill.dialogue[i];
      setActiveTurnIndex(i);
      await speakUtterance(turn.text_ja, turn.gender || "female");
    }

    if (!cancelPlaybackRef.current) {
      setActiveTurnIndex("QUESTION");
      await new Promise((r) => setTimeout(r, 400));
      await speakUtterance(`質問です。${drill.question_ja}`, "female", 0.95);
    }

    setIsPlaying(false);
    setActiveTurnIndex(null);
  };

  // Replay just the question
  const playQuestionOnly = async () => {
    if (!drill) return;
    stopAudio();
    cancelPlaybackRef.current = false;
    setIsPlaying(true);
    setActiveTurnIndex("QUESTION");
    await speakUtterance(drill.question_ja, "female", 0.95);
    setIsPlaying(false);
    setActiveTurnIndex(null);
  };

  const handleSubmit = () => {
    if (selectedOption === null) return;
    setSubmitted(true);
    setScriptRevealed(true);
  };

  return (
    <div className="w-full max-w-4xl mx-auto space-y-6 pb-12">
      {/* HEADER */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-gray-200 shadow-sm">
        <div>
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 bg-amber-100 text-amber-800 text-xs font-extrabold rounded-full">
              Level {selectedLevel} 聴解
            </span>
            <h2 className="text-xl font-bold text-gray-900">
              Audio Listening Comprehension
            </h2>
          </div>
          <p className="text-xs text-gray-500 mt-0.5">
            Listen to the dialogue first, answer the question, then inspect the
            script
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => fetchDrill(true)}
            disabled={loading}
            className="px-3 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-800 text-xs font-semibold rounded-lg transition disabled:opacity-50"
          >
            🔄 New Audio
          </button>
          <button
            onClick={() => {
              stopAudio();
              onClose();
            }}
            className="px-4 py-1.5 bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-semibold rounded-lg transition"
          >
            ✕ Close
          </button>
        </div>
      </div>

      {loading ? (
        <div className="text-center py-20 bg-white rounded-2xl border border-gray-200 shadow-sm space-y-3">
          <div className="inline-block animate-spin rounded-full h-8 w-8 border-4 border-amber-500 border-t-transparent"></div>
          <p className="text-sm font-medium text-gray-600">
            Preparing {selectedLevel} listening scenario...
          </p>
        </div>
      ) : drill ? (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* LEFT / MAIN COLUMN: AUDIO PLAYER + QUESTION + SCRIPT */}
          <div className="lg:col-span-2 space-y-6">
            {/* AUDIO PLAYER CARD */}
            <div className="bg-gradient-to-br from-slate-900 via-slate-800 to-indigo-950 text-white rounded-2xl p-6 shadow-md space-y-5">
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
                    Situation Context
                  </span>
                  <p className="text-sm font-medium text-slate-100">
                    {drill.situation_en}
                  </p>
                </div>

                <span className="px-2.5 py-1 bg-white/10 rounded-full text-[11px] font-semibold text-slate-200 shrink-0">
                  Listens: {playCount}
                </span>
              </div>

              {/* LIVE STATUS INDICATOR */}
              <div className="bg-white/10 border border-white/15 rounded-xl p-4 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div
                    className={`w-10 h-10 rounded-full flex items-center justify-center text-lg ${
                      isPlaying
                        ? "bg-amber-400 text-slate-950 animate-pulse"
                        : "bg-white/15 text-white"
                    }`}
                  >
                    {isPlaying ? "🔊" : "🎧"}
                  </div>
                  <div>
                    <p className="text-xs font-bold text-white">
                      {isPlaying
                        ? activeTurnIndex === "QUESTION"
                          ? "Narrator asking question..."
                          : typeof activeTurnIndex === "number"
                            ? `${drill.dialogue[activeTurnIndex]?.speaker} is speaking...`
                            : "Playing audio..."
                        : playCount === 0
                          ? "Ready to play dialogue"
                          : "Audio finished — select your answer below"}
                    </p>
                    <p className="text-[11px] text-slate-300">
                      {drill.dialogue.length} dialogue turns + comprehension
                      question
                    </p>
                  </div>
                </div>

                {/* SPEED SELECTOR */}
                <div className="flex items-center gap-1 bg-black/25 p-1 rounded-lg">
                  {[0.8, 1.0, 1.2].map((rate) => (
                    <button
                      key={rate}
                      onClick={() => setSpeechRate(rate)}
                      className={`px-2 py-1 rounded text-[11px] font-bold transition ${
                        speechRate === rate
                          ? "bg-amber-400 text-slate-950"
                          : "text-slate-300 hover:text-white"
                      }`}
                    >
                      {rate}x
                    </button>
                  ))}
                </div>
              </div>

              {/* PLAYBACK CONTROLS */}
              <div className="flex flex-wrap gap-2.5">
                {!isPlaying ? (
                  <button
                    onClick={playFullScenario}
                    className="flex-1 py-3 px-4 bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold text-xs rounded-xl shadow transition flex items-center justify-center gap-2"
                  >
                    <span>▶</span>
                    <span>
                      {playCount === 0
                        ? "Play Listening Audio"
                        : "Replay Full Audio"}
                    </span>
                  </button>
                ) : (
                  <button
                    onClick={stopAudio}
                    className="flex-1 py-3 px-4 bg-rose-500 hover:bg-rose-600 text-white font-extrabold text-xs rounded-xl shadow transition flex items-center justify-center gap-2"
                  >
                    <span>⏹</span>
                    <span>Stop Audio</span>
                  </button>
                )}

                <button
                  onClick={playQuestionOnly}
                  disabled={isPlaying}
                  className="py-3 px-4 bg-white/10 hover:bg-white/20 text-white font-semibold text-xs rounded-xl transition disabled:opacity-40"
                >
                  🔁 Question Only
                </button>
              </div>
            </div>

            {/* COMPREHENSION QUESTION & OPTIONS */}
            <div className="bg-white border border-gray-200 rounded-2xl p-6 shadow-sm space-y-5">
              <div className="border-b border-gray-100 pb-3">
                <span className="text-[11px] font-bold text-amber-600 uppercase tracking-wider">
                  Comprehension Question
                </span>
                <h3 className="text-base font-bold text-gray-900 mt-1 leading-[2]">
                  {scriptRevealed
                    ? renderTextWithRuby(drill.question_ja, furiganaMode)
                    : stripFuriganaText(drill.question_ja)}
                </h3>
                {submitted && (
                  <p className="text-xs text-gray-500 mt-0.5">
                    {drill.question_en}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-1 gap-2.5">
                {drill.options.map((opt, optIdx) => {
                  const isSelected = selectedOption === optIdx;
                  const isCorrect = optIdx === drill.correct_option_index;

                  let btnStyle =
                    "bg-gray-50 border-gray-200 text-gray-800 hover:border-amber-400";
                  if (isSelected) {
                    btnStyle =
                      "bg-amber-50 border-amber-500 text-amber-950 font-bold";
                  }
                  if (submitted) {
                    if (isCorrect) {
                      btnStyle =
                        "bg-emerald-50 border-emerald-500 text-emerald-950 font-bold";
                    } else if (isSelected && !isCorrect) {
                      btnStyle = "bg-rose-50 border-rose-500 text-rose-950";
                    }
                  }

                  return (
                    <button
                      key={optIdx}
                      onClick={() => !submitted && setSelectedOption(optIdx)}
                      className={`p-3.5 rounded-xl border text-left text-sm transition leading-[2] ${btnStyle}`}
                    >
                      <span className="font-bold mr-2.5">{optIdx + 1}.</span>
                      {scriptRevealed
                        ? renderTextWithRuby(opt, furiganaMode)
                        : stripFuriganaText(opt)}
                    </button>
                  );
                })}
              </div>

              {!submitted ? (
                <button
                  onClick={handleSubmit}
                  disabled={selectedOption === null}
                  className="w-full py-3 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-xl shadow-md transition disabled:opacity-40"
                >
                  Submit Answer & Reveal Script
                </button>
              ) : (
                <div className="p-4 bg-indigo-50/80 border border-indigo-200 rounded-xl text-xs text-indigo-950 space-y-1">
                  <p className="font-extrabold">
                    {selectedOption === drill.correct_option_index
                      ? "🎉 Correct!"
                      : `❌ Incorrect — Correct answer is #${
                          drill.correct_option_index + 1
                        }`}
                  </p>
                  <p className="text-gray-700 leading-relaxed">
                    {drill.explanation}
                  </p>
                </div>
              )}
            </div>

            {/* SPOILER-FREE SCRIPT REVEAL CARD */}
            <div className="bg-white border border-gray-200 rounded-2xl p-6 shadow-sm space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 pb-3">
                <div className="flex items-center gap-2">
                  <h4 className="font-bold text-gray-900 text-sm">
                    📜 Audio Transcript
                  </h4>
                  {!scriptRevealed && (
                    <span className="px-2 py-0.5 bg-gray-100 text-gray-600 text-[10px] font-bold rounded-full">
                      Hidden to train listening
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  {scriptRevealed && (
                    <>
                      <button
                        onClick={() =>
                          setFuriganaMode((prev) =>
                            prev === "PEEK"
                              ? "ON"
                              : prev === "ON"
                                ? "OFF"
                                : "PEEK",
                          )
                        }
                        className="px-2.5 py-1 bg-indigo-50 text-indigo-700 text-xs font-semibold rounded-lg"
                      >
                        {furiganaMode === "PEEK"
                          ? "👀 Peek Kana"
                          : furiganaMode === "ON"
                            ? "👁️ Kana On"
                            : "🙈 Kana Off"}
                      </button>

                      <button
                        onClick={() => setShowEnglishLines(!showEnglishLines)}
                        className="px-2.5 py-1 bg-gray-100 text-gray-700 text-xs font-semibold rounded-lg"
                      >
                        {showEnglishLines ? "Hide English" : "Show English"}
                      </button>
                    </>
                  )}

                  <button
                    onClick={() => setScriptRevealed(!scriptRevealed)}
                    className="px-3 py-1 bg-slate-900 text-white text-xs font-semibold rounded-lg hover:bg-slate-800 transition"
                  >
                    {scriptRevealed ? "Hide Script" : "Reveal Script"}
                  </button>
                </div>
              </div>

              {!scriptRevealed ? (
                <div className="py-10 text-center bg-slate-50 rounded-xl border border-dashed border-slate-300 space-y-2">
                  <p className="text-sm font-semibold text-gray-700">
                    🙈 Script is hidden while you listen
                  </p>
                  <p className="text-xs text-gray-500 max-w-md mx-auto">
                    Submit your answer above to unlock the full Japanese
                    dialogue with tap-to-peek furigana, or click &ldquo;Reveal
                    Script&rdquo; anytime.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {drill.dialogue.map((turn, idx) => {
                    const isCurrentSpeaker = activeTurnIndex === idx;
                    return (
                      <div
                        key={idx}
                        className={`p-3.5 rounded-xl border transition ${
                          isCurrentSpeaker
                            ? "bg-amber-50 border-amber-400 shadow-2xs"
                            : "bg-slate-50 border-slate-200"
                        }`}
                      >
                        <div className="flex items-center justify-between mb-1">
                          <span
                            className={`text-xs font-extrabold ${
                              turn.gender === "female"
                                ? "text-pink-700"
                                : "text-blue-700"
                            }`}
                          >
                            {turn.speaker}
                          </span>
                          <button
                            onClick={() =>
                              speakUtterance(
                                turn.text_ja,
                                turn.gender || "female",
                              )
                            }
                            className="text-[11px] text-gray-500 hover:text-gray-900 font-semibold"
                            title="Replay this line"
                          >
                            🔊 Replay line
                          </button>
                        </div>

                        <p className="text-sm text-gray-900 leading-[2.3]">
                          {renderTextWithRuby(turn.text_ja, furiganaMode)}
                        </p>

                        {showEnglishLines && (
                          <p className="text-xs text-gray-500 mt-1 border-t border-slate-200/70 pt-1">
                            {turn.text_en}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* RIGHT SIDEBAR: KEY LISTENING VOCABULARY */}
          <div className="space-y-4">
            <div className="bg-white border border-gray-200 rounded-2xl p-5 shadow-sm space-y-3 sticky top-6">
              <div className="flex items-center justify-between">
                <h4 className="font-bold text-gray-900 text-xs uppercase tracking-wider">
                  🎧 Key Audio Vocabulary
                </h4>
                {!scriptRevealed && (
                  <span className="text-[10px] text-gray-400 font-semibold">
                    Spoiler-protected
                  </span>
                )}
              </div>

              {!scriptRevealed ? (
                <p className="text-xs text-gray-500 py-6 text-center bg-gray-50 rounded-xl border border-dashed border-gray-200">
                  Vocabulary unlocks after you answer or reveal the script.
                </p>
              ) : (
                <div className="divide-y divide-gray-100">
                  {drill.vocabulary_breakdown?.map((item, idx) => (
                    <div key={idx} className="py-2.5 first:pt-0 last:pb-0">
                      <div className="flex justify-between items-baseline">
                        <span className="font-bold text-gray-900 text-sm">
                          {item.word}
                        </span>
                        <span className="text-[11px] text-amber-700 font-medium">
                          {item.reading}
                        </span>
                      </div>
                      <p className="text-xs text-gray-500 mt-0.5">
                        {item.meaning}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
