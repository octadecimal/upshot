import { useEffect, useRef } from "react";

/** How much of the plan is above, as a line along the lower edge of a phone's bar, which is the box it is placed in. */
export function ReadingLine() {
  const line = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const draw = () => {
      const { scrollHeight, clientHeight } = document.documentElement;
      const part = scrollHeight <= clientHeight ? 1 : Math.min(1, Math.max(0, scrollY / (scrollHeight - clientHeight)));
      line.current?.style.setProperty("transform", `scaleX(${String(part)})`);
    };
    draw();
    addEventListener("scroll", draw, { passive: true });
    return () => { removeEventListener("scroll", draw); };
  }, []);
  return <span ref={line} aria-hidden="true" className="absolute inset-x-0 -bottom-px h-0.5 origin-left bg-mint" />;
}
