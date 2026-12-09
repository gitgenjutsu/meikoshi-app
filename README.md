# Meikoshi JLPT Practice Platform

A full-stack, AI-powered Japanese Language Proficiency Test (JLPT) study and practice web application built with **Next.js**, **Supabase**, and **Google Gemini**. Designed to scale dynamically across all five JLPT levels (**N5 through N1**) with interactive drills, smart furigana controls, and database-backed content caching.

---
Link: https://meikoshi-app.vercel.app/

## Key Features

- **All-Level Calibration (N5 – N1):** Every practice module dynamically adapts vocabulary, kanji complexity, and grammar structures to the selected JLPT level.
- **Dynamic Notice Board:** Displays upcoming JLPT exam schedules, registration windows, and live countdown statuses.
- **Classroom Drills & Timed Quizzes:**
  - Textbook chapter drills, conjugation dashboards, and multiple-choice vocabulary, kanji, and grammar quizzes.
  - 15-second per-question auto-advance timer with instant score breakdown and answer review modal.
- **Reading Comprehension (`📖`):**
  - AI-generated realistic Japanese notices, chats, flyers, and emails cached in Supabase.
  - Interactive comprehension questions with detailed explanations and key vocabulary breakdowns.
- **Sentence Scramble (`🧩 文の組み立て / ★`):**
  - Tap-to-place and tap-to-remove word block puzzles testing exact Japanese particle dependencies and clause boundaries.
  - Highlights the target **★** slot just like the official JLPT exam.
- **Mobile-Friendly "Peek" Furigana (`<PeekableRuby>`):**
  - 3-way toggle (**Peek Kana** / **Kana On** / **Kana Off**).
  - Tap individual kanji compounds to reveal readings without triggering mobile text-selection callouts.

---

## Tech Stack

- **Framework:** Next.js (App Router), React, TypeScript
- **Styling:** Tailwind CSS
- **Database & Caching:** Supabase (PostgreSQL)
- **AI Content Generation:** Google Generative AI (`gemini-3.6-flash`) with structured JSON schemas and spike-protection wrappers

---

## Project Structure

```text
├── app/
│   ├── api/
│   │   ├── generate-reading/     # Gemini + Supabase cached reading passages
│   │   └── generate-scramble/    # Gemini + Supabase cached ★ grammar puzzles
│   ├── practice/
│   │   └── page.tsx              # Main JLPT level & practice mode hub
│   └── page.tsx                  # Landing page & JLPT Notice Board
├── components/
│   ├── jlpt/
│   │   ├── QuizEngine.tsx
│   │   └── ScoreReviewModal.tsx
│   ├── ClassroomDrillsHub.tsx
│   ├── FormPracticeDashboard.tsx
│   ├── ReadingPracticeViewer.tsx
│   └── SentenceScrambleDrill.tsx
└── lib/
    ├── gemini.ts                 # Rate-limit / spike check wrapper
    ├── PeekableRuby.tsx          # Tap-to-peek furigana renderer
    └── supabaseClient.ts         # Supabase client initialization
