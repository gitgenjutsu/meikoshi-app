"use client";

import React, { useState, useEffect } from "react";
import PeekableRuby, { FuriganaMode } from "@/lib/PeekableRuby";

export interface ScrambleQuestion {
  id: string;
  level: string;
  prefix: string;
  suffix: string;
  correct_order: string[];
  star_index: number;
  translation: string;
  grammar_point: string;
  explanation: string;
}

function renderTextWithRuby(text: string, mode: FuriganaMode) {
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

export default function SentenceScrambleDrill({
  selectedLevel,
  onClose,
}: {
  selectedLevel: string;
  onClose: () => void;
}) {
  const [questions, setQuestions] = useState<ScrambleQuestion[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [slots, setSlots] = useState<(string | null)[]>([
    null,
    null,
    null,
    null,
  ]);
  const [bank, setBank] = useState<string[]>([]);
  const [checked, setChecked] = useState(false);
  const [score, setScore] = useState(0);
  const [furiganaMode, setFuriganaMode] = useState<FuriganaMode>("PEEK");
  const [loading, setLoading] = useState<boolean>(true);

  const fetchScrambleSet = async (forceNew: boolean = false) => {
    setLoading(true);
    setChecked(false);
    setScore(0);
    setCurrentIndex(0);
    try {
      const res = await fetch("/api/generate-scramble", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ level: selectedLevel, forceNew }),
      });
      const payload = await res.json();
      if (payload.questions && payload.questions.length > 0) {
        setQuestions(payload.questions);
      }
    } catch (err) {
      console.error("Failed to fetch scramble questions:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchScrambleSet(false);
  }, [selectedLevel]);

  const currentQ = questions[currentIndex];

  useEffect(() => {
    if (!currentQ) return;
    setSlots([null, null, null, null]);
    setChecked(false);
    const shuffled = [...currentQ.correct_order].sort(
      () => Math.random() - 0.5,
    );
    setBank(shuffled);
  }, [currentIndex, questions]);

  const handleSelectFromBank = (word: string, bankIdx: number) => {
    if (checked) return;
    const firstEmptyIndex = slots.findIndex((s) => s === null);
    if (firstEmptyIndex === -1) return;

    const newSlots = [...slots];
    newSlots[firstEmptyIndex] = word;
    setSlots(newSlots);

    const newBank = [...bank];
    newBank.splice(bankIdx, 1);
    setBank(newBank);
  };

  const handleRemoveFromSlot = (slotIdx: number) => {
    if (checked) return;
    const word = slots[slotIdx];
    if (!word) return;

    const newSlots = [...slots];
    newSlots[slotIdx] = null;
    setSlots(newSlots);
    setBank((prev) => [...prev, word]);
  };

  const handleCheckAnswer = () => {
    if (slots.includes(null) || !currentQ) return;
    setChecked(true);

    const isExactMatch = slots.every(
      (val, idx) => val === currentQ.correct_order[idx],
    );
    if (isExactMatch) {
      setScore((prev) => prev + 1);
    }
  };

  const handleNext = () => {
    if (currentIndex + 1 < questions.length) {
      setCurrentIndex((prev) => prev + 1);
    } else {
      fetchScrambleSet(false);
    }
  };

  return (
    <div className="w-full max-w-3xl mx-auto space-y-6 pb-12">
      {/* HEADER */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-gray-200 shadow-sm">
        <div>
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 bg-purple-100 text-purple-800 text-xs font-extrabold rounded-full">
              Level {selectedLevel} ★
            </span>
            <h2 className="text-xl font-bold text-gray-900">
              Sentence Scramble (文の組み立て)
            </h2>
          </div>
          <p className="text-xs text-gray-500 mt-0.5">
            Tap blocks in order to build the {selectedLevel} sentence and fill ★
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() =>
              setFuriganaMode((prev) =>
                prev === "PEEK" ? "ON" : prev === "ON" ? "OFF" : "PEEK",
              )
            }
            className="px-3 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-semibold rounded-lg transition"
          >
            {furiganaMode === "PEEK"
              ? "👀 Peek Kana"
              : furiganaMode === "ON"
                ? "👁️ Kana On"
                : "🙈 Kana Off"}
          </button>

          <button
            onClick={() => fetchScrambleSet(true)}
            disabled={loading}
            className="px-3 py-1.5 bg-purple-50 hover:bg-purple-100 text-purple-700 text-xs font-semibold rounded-lg transition disabled:opacity-50"
          >
            🔄 New Set
          </button>

          <button
            onClick={onClose}
            className="px-3.5 py-1.5 bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-semibold rounded-lg transition"
          >
            ✕ Close
          </button>
        </div>
      </div>

      {loading ? (
        <div className="text-center py-20 bg-white rounded-2xl border border-gray-200 shadow-sm space-y-3">
          <div className="inline-block animate-spin rounded-full h-8 w-8 border-4 border-purple-600 border-t-transparent"></div>
          <p className="text-sm font-medium text-gray-600">
            Generating {selectedLevel} grammar puzzles...
          </p>
        </div>
      ) : currentQ ? (
        <>
          <div className="flex justify-between items-center px-2 text-xs font-bold text-gray-500">
            <span>
              Question {currentIndex + 1} of {questions.length}
            </span>
            <span className="text-emerald-600">Score: {score}</span>
          </div>

          <div className="bg-white border border-gray-200 rounded-2xl p-6 sm:p-8 shadow-sm space-y-8">
            <div className="bg-slate-50 border border-slate-200 rounded-2xl p-6 leading-[2.8] text-lg font-medium text-gray-900 flex flex-wrap items-center gap-2">
              <span>{renderTextWithRuby(currentQ.prefix, furiganaMode)}</span>

              <div className="inline-flex flex-wrap items-center gap-2 my-1">
                {slots.map((word, idx) => {
                  const isStarSlot = idx === currentQ.star_index;

                  let slotStyle =
                    "border-dashed border-gray-300 bg-white text-gray-400";
                  if (word) {
                    slotStyle =
                      "border-solid border-blue-500 bg-blue-50 text-blue-950 shadow-sm cursor-pointer hover:bg-blue-100";
                  }
                  if (isStarSlot && !word) {
                    slotStyle =
                      "border-dashed border-amber-400 bg-amber-50/70 text-amber-600";
                  }
                  if (checked) {
                    const isSlotRight = word === currentQ.correct_order[idx];
                    slotStyle = isSlotRight
                      ? "border-solid border-emerald-500 bg-emerald-50 text-emerald-900"
                      : "border-solid border-rose-500 bg-rose-50 text-rose-900";
                  }

                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => handleRemoveFromSlot(idx)}
                      className={`min-w-[88px] h-11 px-3 rounded-xl border-2 text-sm font-bold flex items-center justify-center transition relative ${slotStyle}`}
                    >
                      {isStarSlot && (
                        <span className="absolute -top-2.5 -right-2 bg-amber-400 text-amber-950 text-[10px] font-black px-1.5 py-0.2 rounded-full shadow-xs">
                          ★
                        </span>
                      )}
                      {word ? (
                        renderTextWithRuby(word, furiganaMode)
                      ) : (
                        <span className="text-xs font-normal">
                          {isStarSlot ? "★" : idx + 1}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              <span>{renderTextWithRuby(currentQ.suffix, furiganaMode)}</span>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-bold text-gray-400 uppercase tracking-wider">
                Tap blocks to fill the sentence:
              </p>
              <div className="flex flex-wrap gap-3 min-h-[52px]">
                {bank.map((word, idx) => (
                  <button
                    key={`${word}-${idx}`}
                    type="button"
                    onClick={() => handleSelectFromBank(word, idx)}
                    className="px-4 py-2.5 bg-white hover:bg-blue-50 border-2 border-gray-200 hover:border-blue-400 rounded-xl text-sm font-bold text-gray-800 shadow-xs transition transform active:scale-95 leading-[2]"
                  >
                    {renderTextWithRuby(word, furiganaMode)}
                  </button>
                ))}
              </div>
            </div>

            {!checked ? (
              <button
                onClick={handleCheckAnswer}
                disabled={slots.includes(null)}
                className="w-full py-3.5 bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm rounded-xl shadow-md transition disabled:opacity-40 disabled:cursor-not-allowed"
              >
                Check Sentence Order
              </button>
            ) : (
              <div className="space-y-4">
                {(() => {
                  const isAllCorrect = slots.every(
                    (val, idx) => val === currentQ.correct_order[idx],
                  );
                  const isStarCorrect =
                    slots[currentQ.star_index] ===
                    currentQ.correct_order[currentQ.star_index];

                  return (
                    <div
                      className={`p-5 rounded-2xl border space-y-2 ${
                        isAllCorrect
                          ? "bg-emerald-50 border-emerald-200 text-emerald-950"
                          : "bg-rose-50 border-rose-200 text-rose-950"
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-extrabold text-sm">
                          {isAllCorrect
                            ? "🎉 Perfect Sentence Order!"
                            : isStarCorrect
                              ? "⚠️ You got ★ right, but check the other blocks!"
                              : "❌ Not quite right"}
                        </span>
                        <span className="px-2.5 py-0.5 bg-white/80 rounded-full text-xs font-bold text-indigo-700">
                          {currentQ.grammar_point}
                        </span>
                      </div>

                      {!isAllCorrect && (
                        <div className="text-xs font-bold pt-1">
                          Correct Order:{" "}
                          <span className="text-emerald-700">
                            {currentQ.correct_order
                              .map((w, i) =>
                                i === currentQ.star_index ? `[★ ${w}]` : w,
                              )
                              .join(" → ")}
                          </span>
                        </div>
                      )}

                      <p className="text-xs text-gray-700 pt-1">
                        <strong>Meaning:</strong> {currentQ.translation}
                      </p>
                      <p className="text-xs text-gray-600">
                        {currentQ.explanation}
                      </p>
                    </div>
                  );
                })()}

                <button
                  onClick={handleNext}
                  className="w-full py-3.5 bg-gray-900 hover:bg-gray-800 text-white font-bold text-sm rounded-xl shadow transition"
                >
                  {currentIndex + 1 < questions.length
                    ? "Next Sentence →"
                    : "Load Next Set 🔄"}
                </button>
              </div>
            )}
          </div>
        </>
      ) : null}
    </div>
  );
}
