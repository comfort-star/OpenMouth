"use client";

import { useState } from "react";

type Sentence = {
  id: string;
  meaning: string;
  main_expression: string | null;
  attempted_expression: string | null;
  interval_days: number;
  repetition_count: number;
  created_at: string;
};

function SpeakButton({ text }: { text: string }) {
  const [speaking, setSpeaking] = useState(false);
  const speak = () => {
    if (!text || typeof window === "undefined" || !("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = "en-US";
    utterance.rate = 0.88;
    utterance.onstart = () => setSpeaking(true);
    utterance.onend = () => setSpeaking(false);
    utterance.onerror = () => setSpeaking(false);
    window.speechSynthesis.speak(utterance);
  };
  return <button type="button" className="speak-button" onClick={speak} disabled={!text}>
    {speaking ? "正在朗读…" : "🔊 听发音"}
  </button>;
}

export default function SentenceList({ sentences }: { sentences: Sentence[] }) {
  if (!sentences.length) return <div className="empty">这个场景还没有英语表达。可以点击上方“添加一句表达”，逐步积累。</div>;
  return <div className="sentence-list">
    {sentences.map((sentence, index) => <article className="sentence-card" key={sentence.id}>
      <div className="sentence-card-top"><span className="sentence-number">表达 {index + 1}</span><span className="muted small">复习间隔：{sentence.interval_days} 天 · 已复习 {sentence.repetition_count} 次</span></div>
      <div className="sentence-english">{sentence.main_expression || "还没有填写英文表达"}</div>
      <div className="sentence-chinese">{sentence.meaning}</div>
      <div className="sentence-actions">
        <SpeakButton text={sentence.main_expression || ""}/>
        {sentence.attempted_expression && <span className="muted small">你当时说：{sentence.attempted_expression}</span>}
      </div>
    </article>)}
  </div>;
}
