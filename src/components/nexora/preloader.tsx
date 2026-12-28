import { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { NexoraMark } from "./logo";

const minMs = 700;
const maxMs = 1400;
const ease = [0.22, 1, 0.36, 1] as const;

export function InitialPreloader() {
  const reduced = Boolean(useReducedMotion());
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    if (reduced) {
      setVisible(false);
      return;
    }

    const started = Date.now();
    let hideTimer = 0;
    const hide = () => {
      const wait = Math.max(0, minMs - (Date.now() - started));
      hideTimer = window.setTimeout(() => setVisible(false), wait);
    };

    if (document.readyState === "complete") hide();
    else window.addEventListener("load", hide, { once: true });

    const maxTimer = window.setTimeout(() => setVisible(false), maxMs);
    return () => {
      window.removeEventListener("load", hide);
      window.clearTimeout(hideTimer);
      window.clearTimeout(maxTimer);
    };
  }, [reduced]);

  useEffect(() => {
    if (!visible) return;
    const previousBody = document.body.style.overflow;
    const previousHtml = document.documentElement.style.overflow;
    document.body.style.overflow = "hidden";
    document.documentElement.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousBody;
      document.documentElement.style.overflow = previousHtml;
    };
  }, [visible]);

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          data-testid="initial-preloader"
          role="status"
          aria-live="polite"
          aria-label="Loading Nexora Institute"
          aria-busy="true"
          exit={{ opacity: 0 }}
          transition={{ duration: reduced ? 0 : 0.35, ease }}
          className="preloader-stage fixed inset-0 z-[100] flex items-center justify-center"
        >
          <div className="relative flex w-[min(20rem,calc(100vw-3rem))] flex-col items-center text-center">
            <div className="relative flex size-40 items-center justify-center">
              <span className="absolute inset-0 rounded-full border border-white/15" />
              <span className="preloader-arc absolute inset-0 rounded-full" />
              <span className="absolute inset-5 rounded-full border border-cyan/25" />
              <span className="preloader-plate absolute inset-8 flex items-center justify-center rounded-full border border-white/10">
                <NexoraMark className="size-16 text-cyan" />
              </span>
            </div>
            <p className="mt-8 font-display text-[1.35rem] font-bold tracking-[0.28em] text-foreground">
              NEXORA
            </p>
            <p className="mt-1.5 text-[0.68rem] font-medium tracking-[0.46em] text-foreground/55">
              INSTITUTE
            </p>
            <div className="preloader-meter mt-8" aria-hidden>
              <motion.span
                initial={{ scaleX: 0 }}
                animate={{ scaleX: 1 }}
                transition={{ duration: reduced ? 0 : 0.9, ease }}
              />
            </div>
            <p className="mt-4 text-[0.8rem] tracking-wide text-foreground/60">
              Preparing your learning space
            </p>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
