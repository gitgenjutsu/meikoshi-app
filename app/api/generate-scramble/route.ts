import { NextResponse } from "next/server";
import { GoogleGenerativeAI, SchemaType } from "@google/generative-ai";
import { supabase } from "@/lib/supabaseClient";
import {
  generateContentWithSpikeCheck,
  GeminiServiceSpikeError,
} from "@/lib/gemini";

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY || "");

const LEVEL_GUIDELINES: Record<string, string> = {
  N5: "Basic N5 Japanese: fundamental particles (は, が, を, に, で, へ, と, も), basic verb/adjective conjugations, simple time/location order.",
  N4: "Elementary N4 Japanese: te-form/ta-form connections, potential/volitional/passive forms, giving/receiving (あげる, くれる, もらう), ～ために, ～そうに, ～てしまう, ～と思う.",
  N3: "Intermediate N3 Japanese: nuanced clause connectors and compound expressions like ～おかげで, ～せいで, ～くせに, ～ことになる, ～ことにする, ～によって, ～ばかりでなく, ～わけではない.",
  N2: "Upper-Intermediate N2 Japanese: formal written/business structures, ～に違いない, ～ざるを得ない, ～を問わず, ～にもかかわらず, ～に先立って, ～かねない, multi-clause modifiers.",
  N1: "Advanced N1 Japanese: literary, journalistic, and highly idiomatic structures like ～を余儀なくされる, ～に堪えない, ～んばかりに, ～ともなると, ～を皮切りに, complex nested clauses.",
};

export async function POST(req: Request) {
  try {
    const { level = "N3", forceNew = false } = await req.json();
    const normalizedLevel = level.toUpperCase();

    // 1. CHECK SUPABASE CACHE FIRST (Pull 5 random questions if at least 5 exist)
    if (!forceNew) {
      const { data: cachedQuestions, error: dbSelectError } = await supabase
        .from("jlpt_scramble_questions")
        .select("*")
        .eq("level", normalizedLevel);

      if (!dbSelectError && cachedQuestions && cachedQuestions.length >= 5) {
        const shuffled = [...cachedQuestions]
          .sort(() => Math.random() - 0.5)
          .slice(0, 5);
        return NextResponse.json({ source: "CACHE", questions: shuffled });
      }
    }

    // 2. GENERATE DYNAMIC SCRAMBLE SET WITH GEMINI
    if (!process.env.GEMINI_API_KEY) {
      return NextResponse.json(
        { error: "GEMINI_API_KEY environment variable is missing." },
        { status: 500 },
      );
    }

    const model = genAI.getGenerativeModel({
      model: "gemini-3.6-flash",
      generationConfig: {
        responseMimeType: "application/json",
        responseSchema: {
          type: SchemaType.OBJECT,
          properties: {
            questions: {
              type: SchemaType.ARRAY,
              items: {
                type: SchemaType.OBJECT,
                properties: {
                  prefix: { type: SchemaType.STRING },
                  suffix: { type: SchemaType.STRING },
                  correct_order: {
                    type: SchemaType.ARRAY,
                    items: { type: SchemaType.STRING },
                  },
                  star_index: { type: SchemaType.INTEGER },
                  translation: { type: SchemaType.STRING },
                  grammar_point: { type: SchemaType.STRING },
                  explanation: { type: SchemaType.STRING },
                },
                required: [
                  "prefix",
                  "suffix",
                  "correct_order",
                  "star_index",
                  "translation",
                  "grammar_point",
                  "explanation",
                ],
              },
            },
          },
          required: ["questions"],
        },
      },
    });

    const guideline =
      LEVEL_GUIDELINES[normalizedLevel] || LEVEL_GUIDELINES["N3"];

    const prompt = `
      Create 5 authentic JLPT ${normalizedLevel} "Star Question" (文の組み立て) sentence scramble puzzles.

      DIFFICULTY & GRAMMAR SCOPE:
      ${guideline}

      CRITICAL INSTRUCTIONS:
      - Each sentence must split cleanly into: [prefix] + [4 ordered chunks in 'correct_order'] + [suffix].
      - There must be ONLY ONE grammatically valid order for the 4 chunks.
      - Format furigana strictly using bracket notation immediately following Kanji characters e.g. "映画[えいが]を見[み]に行[い]く". Do NOT wrap hiragana or okurigana inside brackets.
      - 'star_index' must be an integer between 0 and 3, varied across the 5 questions.
    `;

    const result = await generateContentWithSpikeCheck(model, [prompt]);
    const payload = JSON.parse(result.response.text());

    const rowsToInsert = (payload.questions || []).map((q: any) => ({
      level: normalizedLevel,
      prefix: q.prefix,
      suffix: q.suffix,
      correct_order: q.correct_order,
      star_index: q.star_index,
      translation: q.translation,
      grammar_point: q.grammar_point,
      explanation: q.explanation,
    }));

    // 3. PERSIST GENERATED QUESTIONS TO SUPABASE
    const { data: insertedData, error: insertError } = await supabase
      .from("jlpt_scramble_questions")
      .insert(rowsToInsert)
      .select();

    if (insertError) {
      console.error("Supabase Scramble Insert Error:", insertError);
      return NextResponse.json({ error: insertError.message }, { status: 500 });
    }

    return NextResponse.json({
      source: "GENERATED",
      questions: insertedData,
    });
  } catch (error: any) {
    console.error("Scramble Generation API Error:", error);

    if (error instanceof GeminiServiceSpikeError) {
      return NextResponse.json(
        { success: false, error: error.message },
        { status: 503 },
      );
    }

    return NextResponse.json(
      {
        success: false,
        error: error.message || "Failed to generate scramble questions.",
      },
      { status: 500 },
    );
  }
}
