import { NextResponse } from "next/server";
import { GoogleGenerativeAI, SchemaType } from "@google/generative-ai";
import { supabase } from "@/lib/supabaseClient";
import {
  generateContentWithSpikeCheck,
  GeminiServiceSpikeError,
} from "@/lib/gemini";

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY || "");

const LISTENING_GUIDELINES: Record<string, string> = {
  N5: "Basic N5 Japanese: 4–6 short turns. Simple everyday situations (shopping, time, directions, weekend plans). Polite desu/masu form, clear direct answer.",
  N4: "Elementary N4 Japanese: 5–7 turns. Casual or polite conversation with 1 simple change of plan (e.g. 'Let's meet at 3... actually 3:30 is better').",
  N3: "Intermediate N3 Japanese: 6–8 turns. Natural spoken contractions (〜ちゃう, 〜ておく, 〜んだ), mid-conversation corrections/distractors, and implied intent (JLPT Task-Based / Point Comprehension style).",
  N2: "Upper-Intermediate N2 Japanese: 7–9 turns. Workplace/campus discussions, polite keigo mixed with casual coworker speech, subtle refusals, and multi-condition decisions.",
  N1: "Advanced N1 Japanese: 8–10 turns. Fast-paced nuanced debate, idiomatic expressions, indirect suggestions, and complex logical conclusions.",
};

export async function POST(req: Request) {
  try {
    const { level = "N3", forceNew = false } = await req.json();
    const normalizedLevel = level.toUpperCase();

    // 1. CHECK SUPABASE CACHE FIRST
    if (!forceNew) {
      const { data: cachedDrills, error: dbSelectError } = await supabase
        .from("jlpt_listening_drills")
        .select("*")
        .eq("level", normalizedLevel);

      if (!dbSelectError && cachedDrills && cachedDrills.length > 0) {
        const randomDrill =
          cachedDrills[Math.floor(Math.random() * cachedDrills.length)];
        return NextResponse.json({ source: "CACHE", data: randomDrill });
      }
    }

    // 2. GENERATE LISTENING SCENARIO WITH GEMINI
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
            situation_en: {
              type: SchemaType.STRING,
              description:
                "Brief 1-sentence context in English before audio starts (e.g., 'A man and a woman are talking at a train station.')",
            },
            dialogue: {
              type: SchemaType.ARRAY,
              items: {
                type: SchemaType.OBJECT,
                properties: {
                  speaker: {
                    type: SchemaType.STRING,
                    description: "Speaker role, e.g., '男の人' or '女の人'",
                  },
                  gender: {
                    type: SchemaType.STRING,
                    description: "'male' or 'female' (used to vary TTS pitch)",
                  },
                  text_ja: {
                    type: SchemaType.STRING,
                    description:
                      "Japanese line with furigana in brackets after kanji, e.g., '明日[あした]の会議[かいぎ]'",
                  },
                  text_en: {
                    type: SchemaType.STRING,
                    description: "Natural English translation of this line",
                  },
                },
                required: ["speaker", "gender", "text_ja", "text_en"],
              },
            },
            question_ja: {
              type: SchemaType.STRING,
              description:
                "The final comprehension question asked after the dialogue in Japanese",
            },
            question_en: {
              type: SchemaType.STRING,
              description: "English translation of the question",
            },
            options: {
              type: SchemaType.ARRAY,
              items: { type: SchemaType.STRING },
              description:
                "4 concise Japanese answer choices (with furigana brackets on kanji)",
            },
            correct_option_index: { type: SchemaType.INTEGER },
            explanation: {
              type: SchemaType.STRING,
              description:
                "Clear explanation of why the correct option is right and how distractors in the audio were ruled out.",
            },
            vocabulary_breakdown: {
              type: SchemaType.ARRAY,
              items: {
                type: SchemaType.OBJECT,
                properties: {
                  word: { type: SchemaType.STRING },
                  reading: { type: SchemaType.STRING },
                  meaning: { type: SchemaType.STRING },
                },
                required: ["word", "reading", "meaning"],
              },
            },
          },
          required: [
            "situation_en",
            "dialogue",
            "question_ja",
            "question_en",
            "options",
            "correct_option_index",
            "explanation",
            "vocabulary_breakdown",
          ],
        },
      },
    });

    const guideline =
      LISTENING_GUIDELINES[normalizedLevel] || LISTENING_GUIDELINES["N3"];

    const prompt = `
      Create an authentic JLPT ${normalizedLevel} Listening Comprehension (聴解) dialogue exercise.

      LEVEL DIFFICULTY & STYLE:
      ${guideline}

      CRITICAL INSTRUCTIONS:
      - Include 2 distinct speakers (e.g., 男の人 and 女の人) having a realistic spoken conversation.
      - Include realistic JLPT distractors (mentioning an option early, then changing plans or ruling it out later).
      - Format furigana strictly using bracket notation immediately following Kanji characters e.g. "電車[でんしゃ]に乗[の]る". Do NOT wrap hiragana inside brackets.
      - Provide 4 concise options in 'options' and set 'correct_option_index' (0-3).
    `;

    const result = await generateContentWithSpikeCheck(model, [prompt]);
    const drillPayload = JSON.parse(result.response.text());

    // 3. PERSIST GENERATED DRILL TO SUPABASE
    const { data: insertedData, error: insertError } = await supabase
      .from("jlpt_listening_drills")
      .insert({
        level: normalizedLevel,
        situation_en: drillPayload.situation_en,
        dialogue: drillPayload.dialogue,
        question_ja: drillPayload.question_ja,
        question_en: drillPayload.question_en,
        options: drillPayload.options,
        correct_option_index: drillPayload.correct_option_index,
        explanation: drillPayload.explanation,
        vocabulary_breakdown: drillPayload.vocabulary_breakdown,
      })
      .select()
      .single();

    if (insertError) {
      console.error("Supabase Listening Insert Error:", insertError);
      return NextResponse.json({ error: insertError.message }, { status: 500 });
    }

    return NextResponse.json({
      source: "GENERATED",
      data: insertedData,
    });
  } catch (error: any) {
    console.error("Listening Generation API Error:", error);

    if (error instanceof GeminiServiceSpikeError) {
      return NextResponse.json(
        { success: false, error: error.message },
        { status: 503 },
      );
    }

    return NextResponse.json(
      {
        success: false,
        error: error.message || "Failed to generate listening drill.",
      },
      { status: 500 },
    );
  }
}
