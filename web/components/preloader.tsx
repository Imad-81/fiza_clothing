"use client";

import { useRef, useState } from "react";
import { useGSAP } from "@gsap/react";
import { gsap, SplitText, prefersReducedMotion } from "@/lib/animations";

const PRELOADER_SESSION_KEY = "fiza:preloader-seen";

export default function Preloader() {
  const containerRef = useRef<HTMLDivElement>(null);
  const wordmarkRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLParagraphElement>(null);
  const subtitleRef = useRef<HTMLParagraphElement>(null);
  const ruleRef = useRef<HTMLDivElement>(null);
  const [hidden, setHidden] = useState(() => {
    if (typeof window === "undefined") return false;
    if (typeof navigator !== "undefined" && navigator.webdriver) return true;
    try {
      return sessionStorage.getItem(PRELOADER_SESSION_KEY) === "1";
    } catch {
      return false;
    }
  });

  const dismiss = () => {
    try {
      sessionStorage.setItem(PRELOADER_SESSION_KEY, "1");
    } catch {
      /* ignore */
    }
    setHidden(true);
  };

  useGSAP(
    () => {
      if (hidden) return;
      const container = containerRef.current;
      const wordmark = wordmarkRef.current;
      const title = titleRef.current;
      const subtitle = subtitleRef.current;
      const rule = ruleRef.current;

      if (!container || prefersReducedMotion()) {
        dismiss();
        return;
      }

      try {
        sessionStorage.setItem(PRELOADER_SESSION_KEY, "1");
      } catch {
        /* ignore */
      }

      const chars = title ? SplitText.create(title, { type: "chars" }) : null;

      const tl = gsap.timeline({
        onComplete: () => {
          setHidden(true);
          chars?.revert();
        },
      });

      if (chars) {
        gsap.set(chars.chars, { y: 40, opacity: 0 });
        tl.to(
          chars.chars,
          {
            y: 0,
            opacity: 1,
            duration: 0.45,
            stagger: 0.025,
            ease: "power3.out",
          },
          0,
        );
      }

      if (subtitle) {
        gsap.set(subtitle, { opacity: 0, y: 15 });
        tl.to(
          subtitle,
          {
            opacity: 1,
            y: 0,
            duration: 0.4,
            ease: "power2.out",
          },
          0.25,
        );
      }

      if (rule) {
        tl.to(
          rule,
          {
            scaleX: 1,
            duration: 0.35,
            ease: "power2.inOut",
          },
          0.3,
        );
      }

      const exitStartTime = 0.95;

      tl.set(container, { pointerEvents: "none" }, exitStartTime);

      if (wordmark) {
        tl.to(
          wordmark,
          {
            opacity: 0,
            y: -18,
            duration: 0.45,
            ease: "power2.inOut",
          },
          exitStartTime,
        );
      }

      tl.to(
        container,
        {
          scaleY: 0,
          duration: 0.65,
          ease: "power4.inOut",
        },
        exitStartTime + 0.1,
      );

      return () => {
        tl.kill();
        chars?.revert();
      };
    },
    [hidden],
  );

  if (hidden) return null;

  return (
    <div
      ref={containerRef}
      onClick={dismiss}
      className="fixed inset-0 z-[200] flex cursor-pointer items-center justify-center overflow-hidden bg-brand-espresso"
      style={{ transformOrigin: "bottom center" }}
      aria-hidden="true"
    >
      <div ref={wordmarkRef} className="px-4 text-center">
        <p
          ref={titleRef}
          className="font-hero text-[clamp(1.75rem,6vw,4.5rem)] font-bold leading-none tracking-[0.14em] text-brand-ivory whitespace-nowrap"
        >
          STYLE BY FIZA
        </p>
        <p
          ref={subtitleRef}
          className="mt-2 font-mono text-[10px] uppercase tracking-[0.35em] text-brand-gold-light/80"
        >
          Online Ready to Wear
        </p>
        <div
          ref={ruleRef}
          className="mx-auto mt-3 h-px w-16 origin-center scale-x-0 bg-brand-gold-light/60"
        />
      </div>
    </div>
  );
}
