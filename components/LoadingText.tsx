"use client";
import { useEffect, useState } from "react";

/** Cycles through progress messages while a long AI call runs, with elapsed seconds. */
export default function LoadingText({ steps, every = 6000 }: { steps: string[]; every?: number }) {
  const [i, setI] = useState(0);
  const [secs, setSecs] = useState(0);
  useEffect(() => {
    const start = Date.now();
    const t = setInterval(() => {
      const s = Math.floor((Date.now() - start) / 1000);
      setSecs(s);
      setI(Math.min(steps.length - 1, Math.floor((s * 1000) / every)));
    }, 500);
    return () => clearInterval(t);
  }, [steps.length, every]);
  return (
    <span aria-live="polite">
      {steps[i]}
      {secs >= 5 && <span className="ml-1 font-normal opacity-70">({secs}s)</span>}
    </span>
  );
}
