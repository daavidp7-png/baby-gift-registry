"use client";

import Image from "next/image";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { Language, translations } from "./i18n/translations";

type PhotoCopy = (typeof translations)[Language]["home"]["photos"];

const slides = [
  { src: "/images/alina-newborn-01.webp", alt: "landscape", label: "first" },
  { src: "/images/alina-newborn-02.webp", alt: "portrait", label: "second" },
] as const;
const motionQuery = "(prefers-reduced-motion: reduce)";

function subscribeToMotion(onChange: () => void) {
  const media = window.matchMedia(motionQuery);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}

function prefersReducedMotion() {
  return window.matchMedia(motionQuery).matches;
}

export default function NewbornCarousel({ copy }: { copy: PhotoCopy }) {
  const [active, setActive] = useState(0);
  const [autoplay, setAutoplay] = useState<boolean | null>(null);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [swiping, setSwiping] = useState(false);
  const touchStart = useRef<{ x: number; y: number } | null>(null);
  const reducedMotion = useSyncExternalStore(subscribeToMotion, prefersReducedMotion, () => true);
  const autoplayEnabled = autoplay ?? !reducedMotion;
  const rotating = autoplayEnabled && !hovered && !focused && !swiping;

  useEffect(() => {
    if (!rotating) return;
    const timer = window.setTimeout(() => {
      setActive((current) => (current + 1) % slides.length);
    }, 6000);
    return () => window.clearTimeout(timer);
  }, [active, rotating]);

  return (
    <section
      aria-label={copy.label}
      className="mt-6 w-full max-w-[600px] sm:mt-8"
      onPointerEnter={(event) => { if (event.pointerType === "mouse") setHovered(true); }}
      onPointerLeave={(event) => { if (event.pointerType === "mouse") setHovered(false); }}
      onFocusCapture={(event) => { if (event.target.matches(":focus-visible")) setFocused(true); }}
      onBlurCapture={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false); }}
    >
      <div
        aria-live={rotating ? "off" : "polite"}
        className="relative aspect-[3/2] touch-pan-y overflow-hidden rounded-2xl bg-[#f8f4ef]"
        onTouchStart={(event) => {
          const touch = event.touches[0];
          if (event.touches.length !== 1 || !touch) {
            touchStart.current = null;
            return;
          }
          touchStart.current = { x: touch.clientX, y: touch.clientY };
          setSwiping(true);
        }}
        onTouchEnd={(event) => {
          const start = touchStart.current;
          const touch = event.changedTouches[0];
          touchStart.current = null;
          setSwiping(false);
          if (!start || !touch) return;
          const dx = touch.clientX - start.x;
          const dy = touch.clientY - start.y;
          if (Math.abs(dx) >= 40 && Math.abs(dx) > Math.abs(dy)) {
            setActive((current) => (current + 1) % slides.length);
          }
        }}
        onTouchCancel={() => { touchStart.current = null; setSwiping(false); }}
      >
        {slides.map((slide, index) => (
          <div
            key={slide.src}
            aria-hidden={active !== index}
            className={`absolute inset-0 transition-opacity duration-500 ease-in-out motion-reduce:transition-none ${
              active === index ? "opacity-100" : "opacity-0"
            }`}
          >
            <Image
              src={slide.src}
              alt={copy[slide.alt]}
              fill
              sizes="(max-width: 647px) calc(100vw - 48px), 600px"
              preload={index === 0}
              draggable={false}
              className="object-contain"
            />
          </div>
        ))}
      </div>

      <div className="flex items-center justify-center">
        {slides.map((slide, index) => (
          <button
            key={slide.src}
            type="button"
            aria-label={copy[slide.label]}
            aria-current={active === index ? "true" : undefined}
            onClick={() => setActive(index)}
            className="flex size-11 items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-[#8f6d62]"
          >
            <span aria-hidden="true" className={`size-2 rounded-full ${active === index ? "bg-[#8f6d62]" : "bg-[#ddcec6]"}`} />
          </button>
        ))}
        <button
          type="button"
          aria-label={autoplayEnabled ? copy.pause : copy.resume}
          onClick={() => setAutoplay(!autoplayEnabled)}
          className="flex size-11 items-center justify-center rounded-full text-[#8f6d62] focus-visible:outline-2 focus-visible:outline-[#8f6d62]"
        >
          <svg aria-hidden="true" className="size-4" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
            <path d={autoplayEnabled ? "M6 4v8m4-8v8" : "m6 4 6 4-6 4Z"} />
          </svg>
        </button>
      </div>
    </section>
  );
}
