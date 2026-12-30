"use client";

import { X } from "@phosphor-icons/react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { lockBodyScroll, unlockBodyScroll } from "@/lib/body-scroll-lock";
import { useStore } from "../store";
import styles from "./welcome.module.css";

// Seconds from the start of the animation, synchronized with the heart and petals.
const script: [number, string][] = [
  [0, "// i love you, in every language"],
  [0.42, "const words = {"],
  [0.72, '  en: "i love you",'],
  [1.02, '  fa: "دوستت دارم",'],
  [1.32, '  fr: "je t’aime",'],
  [1.62, '  ja: "愛してる",'],
  [1.88, '  ar: "أحبك",'],
  [2.08, "  // and 90 more"],
  [2.32, "}"],
  [2.4, ""],
  [2.45, "const heart = new Heart(words)"],
  [3.07, "heart.turn(360)"],
  [3.47, "heart.beat()"],
  [3.83, ""],
  [4, "// she likes flowers"],
  [4.6, "const flower = heart.fold()"],
  [5.55, "flower.stem.grow()"],
  [6.77, "flower.bloom()"],
  [7.88, ""],
  [8, "for (const petal of flower) {"],
  [9.05, '  petal.open("slowly")'],
  [9.96, "}"],
  [10.15, ""],
  [10.35, "send(flower, her)"],
];

function highlight(line: string) {
  if (line.trim().startsWith("//")) return <span className={styles.comment}>{line}</span>;
  return line.split(/("[^"]*"?|\b(?:const|new|for|of|turn|beat|fold|grow|bloom|open|send|Heart|360)\b)/g)
    .map((token, i) => {
      if (!(i % 2)) return token;
      const color = token.startsWith('"') ? "#ffbbce" : /^(const|new|for|of)$/.test(token) ? "#ff62ae" : "#ffdfa3";
      return <span key={i} style={{ color }}>{token}</span>;
    });
}

function Terminal({ time }: { time: number }) {
  const active = script.findLastIndex(([start]) => time >= start);
  const [start, line] = script[active];
  const end = script[active + 1]?.[0] ?? 11.6;
  const count = Math.ceil(line.length * (time - start) / (end - start));
  return (
    <div className={styles.code} style={{ opacity: Math.min(1, (12.5 - time) * 2) }}>
      {script.slice(0, active + 1).map(([at, text], index) => (
        <div key={at}>
          <span className={styles.number}>{index + 1}</span>
          {highlight(index === active ? text.slice(0, count) : text)}
          {index === active && <i />}
        </div>
      ))}
    </div>
  );
}

export function WelcomeDialog({ message, onDismiss }: { message: string; onDismiss: () => void }) {
  const { t } = useStore();
  const dialog = useRef<HTMLDialogElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [time, setTime] = useState(0);
  const [fallback, setFallback] = useState(false);

  useLayoutEffect(() => {
    const element = dialog.current!;
    element.showModal();
    lockBodyScroll();
    return () => {
      element.close();
      unlockBodyScroll();
    };
  }, []);

  useEffect(() => {
    const surface = canvas.current!;
    let disposed = false;
    let stop: (() => void) | undefined;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    function showStatic() {
      if (disposed) return;
      setFallback(true);
      setTime(18);
    }
    surface.addEventListener("webglcontextlost", showStatic);
    import("./rose-scene").then(({ playRose }) => {
      if (!disposed) stop = playRose(surface, reduced, setTime);
    }).catch(showStatic);
    return () => {
      disposed = true;
      surface.removeEventListener("webglcontextlost", showStatic);
      stop?.();
    };
  }, []);

  const letters = Math.max(0, Math.floor((time - 12.6) * message.length / 1.8));
  const folding = Math.max(0, Math.min(1, (time - 5) / 2));
  const bloom = Math.max(0, Math.min(1, (time - 8) / 4));
  return (
    <dialog ref={dialog} className={styles.dialog} dir="ltr" aria-label={message} onCancel={onDismiss}>
      <button className={styles.close} type="button" aria-label={t.close} onClick={onDismiss}>
        <X size={20} />
      </button>
      <div className={styles.stage} aria-hidden>
        <canvas ref={canvas} style={{
          background: `radial-gradient(ellipse ${53 - 29 * folding + 29 * bloom}% ${26 - 8 * folding + 6 * bloom}% at 50% ${34 - 11 * folding + 12 * bloom}%, rgba(245, 0, 155, ${0.15 + 0.36 * folding}), transparent 95%)`,
        }} />
        {fallback && <div className={styles.fallback}>♥</div>}
        {time < 5.5 && (
          <div className={styles.caption} style={{ opacity: Math.min(1, (5.5 - time) * 2) }}>
            i learned to say it<br />{"in 90+ languages".slice(0, Math.floor(time * 12))}
          </div>
        )}
        {time < 12.5 ? <Terminal time={time} /> : (
          <div className={styles.message}>
            {message.slice(0, letters)}
            {letters < message.length ? <i /> : <span>♥</span>}
          </div>
        )}
      </div>
    </dialog>
  );
}
