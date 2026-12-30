"use client";

import { useReducedMotion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { dialogue, type CatLine } from "@/lib/cat-dialogue";
import { todayKey } from "@/lib/dates";
import { expenseLine, spendingStatus } from "@/lib/spending";
import type { AssistantCat, SpendingPlan, Transaction } from "@/lib/types";
import { useLivePrices } from "@/lib/use-live-prices";
import { useStore } from "./store";
import styles from "./spending-assistant.module.css";

// The atlas has two rows per cat. The upper row contains the matching mouth
// shapes and a blink, the lower row has sad, crouching, jumping and waving poses.
export function CatSprite({ cat, pose, className = "" }: { cat: AssistantCat; pose: number; className?: string }) {
  const row = (cat === "katayoun" ? 0 : 2) + Math.floor(pose / 4);
  return (
    <span aria-hidden className={`block ${styles.sprite} ${className}`}
      style={{ backgroundPosition: `${(pose % 4) * 100 / 3}% ${row * 100 / 3}%` }} />
  );
}

let context: AudioContext | undefined;

// Resume during the actual gesture, before async IndexedDB writes and the jump.
export function unlockCatAudio() {
  try {
    context ??= new AudioContext();
    if (context.state !== "running") void context.resume().catch(() => {});
  } catch { /* The bubble also works without audio support. */ }
}

type ReactionProps = {
  cat: AssistantCat;
  line: CatLine;
  sound: boolean;
  finish: () => void;
};

function Reaction({ cat, line, sound, finish }: ReactionProps) {
  // One selection per mounted reaction, including Strict Mode effect replays.
  const [take] = useState(() => {
    const key = `dakhl:assistant:${cat}:${line}`;
    let alternate = false;
    try { alternate = sessionStorage.getItem(key) === "2"; } catch { /* Optional tab memory. */ }
    return { ...dialogue(cat, line, alternate), key, alternate };
  });
  useEffect(() => {
    try { sessionStorage.setItem(take.key, take.alternate ? "1" : "2"); } catch { /* Storage disabled. */ }
  }, [take]);
  const reduce = useReducedMotion();
  const [pose, setPose] = useState(line === "bye" ? 4 : reduce ? 0 : 6);
  const [leaving, setLeaving] = useState(false);
  const done = useRef(finish);
  useEffect(() => { done.current = finish; }, [finish]);
  const sad = line === "bye" || line === "over";
  const greeting = line === "hello" || line === "back";

  useEffect(() => {
    let source: AudioBufferSourceNode | undefined;
    let volume: GainNode | undefined;
    let audioStart = 0;
    let samples: Float32Array | undefined;
    let sampleRate = 0;
    const controller = new AbortController();
    const audio = context;
    const landing = reduce ? 0 : line === "bye" ? 270 : 670;
    const start = performance.now();
    const talkStart = start + landing;
    let duration = Math.max(2800, take.text.length * 82);
    if (sound && audio) {
      void fetch(take.src, { signal: controller.signal })
        .then((response) => response.arrayBuffer())
        .then((data) => audio.decodeAudioData(data))
        .then((buffer) => {
          const delay = talkStart - performance.now();
          if (controller.signal.aborted || audio.state !== "running" || delay < -duration) return;
          source = audio.createBufferSource();
          source.buffer = buffer;
          volume = audio.createGain();
          source.connect(volume).connect(audio.destination);
          source.onended = () => {
            source?.disconnect();
            volume?.disconnect();
          };
          audioStart = audio.currentTime + Math.max(0, delay) / 1000;
          duration = buffer.duration * 1000;
          samples = buffer.getChannelData(0).slice();
          sampleRate = buffer.sampleRate;
          source.start(audioStart);
        }).catch(() => { /* A missing clip must never interrupt expense entry. */ });
    }

    function mouth(ms: number) {
      if (!samples) return [1, 2, 1, 0, 1, 0][Math.floor(ms / 100) % 6];
      const from = Math.floor(ms * sampleRate / 1000);
      const end = Math.min(samples.length, from + Math.floor(sampleRate * 0.085));
      let peak = 0;
      for (let i = from; i < end; i += 4) peak = Math.max(peak, Math.abs(samples[i]));
      return peak > 0.32 ? 2 : peak > 0.025 ? 1 : 0;
    }

    const timer = setInterval(() => {
      const now = performance.now();
      const elapsed = now - start;
      // Let the audio clock drive the mouth and exit, even with a busy UI.
      const speech = source && audio && audio.state === "running"
        ? (audio.currentTime - audioStart) * 1000 : now - talkStart;
      const exit = speech - duration - 650;
      if (exit >= 0) {
        setLeaving(true);
        if (exit > (reduce ? 160 : 600)) {
          clearInterval(timer);
          done.current();
        } else if (!reduce) {
          setPose(exit < 150 ? (sad ? 4 : 5) : sad ? 5 : 6);
        }
      } else if (reduce || line === "bye") setPose(sad ? 4 : greeting ? 7 : 0);
      else if (elapsed < 410) setPose(6);
      else if (elapsed < 540) setPose(5);
      else if (greeting && speech < 240) setPose(7);
      else if (speech < 0 || speech >= duration) setPose(sad ? 4 : greeting ? 7 : 0);
      else if (speech > 1180 && speech < 1310) setPose(sad ? 4 : 3);
      else setPose(mouth(speech));
    }, 65);
    return () => {
      controller.abort();
      if (audio && source && volume) {
        // Switching cats or opening an editor should never click mid-syllable.
        volume.gain.setTargetAtTime(0, audio.currentTime, 0.014);
        source.stop(audio.currentTime + 0.08);
      }
      clearInterval(timer);
    };
  }, [greeting, line, reduce, sad, sound, take]);

  return (
    <div className={styles.stage} data-leaving={leaving} data-bye={line === "bye"} data-cat={cat}>
      <div className={styles.shadow} />
      <div className={styles.jump}>
        <CatSprite cat={cat} pose={pose} className={styles.body} />
      </div>
      <div className={styles.bubble} role="status" dir="rtl" lang="fa">{take.text}</div>
    </div>
  );
}

function ExpenseReaction({ tx, plan }: { tx: Transaction; plan: SpendingPlan }) {
  const { transactions, finishExpense, newExpenses } = useStore();
  const { irrPerUsd } = useLivePrices(plan.currency);
  // Snapshot once per transaction. Live rate updates must not restart speech.
  const [line] = useState<CatLine | null>(() => {
    // Multiple voice/SMS confirmations can share a sheet. Announce each
    // intermediate total in order when the sheet clears the navigation.
    const later = new Set(newExpenses.slice(1).map((item) => item.id));
    const rows = later.size ? transactions.filter((item) => !later.has(item.id)) : transactions;
    return expenseLine(plan, tx, spendingStatus(plan, rows, todayKey(), irrPerUsd), irrPerUsd);
  });
  return line && <Reaction key={plan.cat} cat={plan.cat} sound={plan.sound} line={line} finish={() => finishExpense(tx.id)} />;
}

export function SpendingAssistant() {
  const { settings: { spendingPlan: plan }, newExpenses, finishExpense, sheet, preview, hideCat } = useStore();
  const active = plan?.enabled && plan.assistant;
  useEffect(() => {
    if (!active || !plan.sound) return;
    window.addEventListener("click", unlockCatAudio, true);
    window.addEventListener("keydown", unlockCatAudio, true);
    return () => {
      window.removeEventListener("click", unlockCatAudio, true);
      window.removeEventListener("keydown", unlockCatAudio, true);
    };
  }, [active, plan?.sound]);
  const tx = newExpenses[0];
  const playing = useRef<string | null>(null);
  useEffect(() => {
    if (sheet && preview) hideCat();
    // Opening another editor interrupts the current reaction. Do not replay
    // it on close or discard the subsequent unplayed confirmations.
    if (playing.current && (sheet || preview || !active)) finishExpense(playing.current);
    playing.current = !sheet && !preview && active && tx ? tx.id : null;
  }, [active, sheet, preview, hideCat, tx, finishExpense]);

  if (sheet || !plan) return null;
  if (preview && (active || preview.line === "bye")) return <Reaction key={preview.id} {...preview} sound={plan.sound} finish={hideCat} />;
  return active && tx ? <ExpenseReaction key={tx.id} plan={plan} tx={tx} /> : null;
}
