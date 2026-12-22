import { createContext, type CSSProperties, type ReactNode, type Ref, use, useCallback, useLayoutEffect, useMemo, useState, useSyncExternalStore } from "react";

import { type Choice, DAY, MINUTE, type Span, type Starts, type TimeWindow, windowOf } from "../../shared/timeline/index.ts";
import { useDataTime, useIsConnected, useNow } from "../data/index.ts";

/** What `timeline.css` places and colors a mark by. The times are in minutes. */
declare module "react" {
  interface CSSProperties {
    "--from"?: number;
    "--span"?: number;
    "--now"?: number;
    "--data"?: number;
    "--a"?: number;
    "--b"?: number;
    "--c"?: string;
    "--lane"?: number;
  }
}

/** Everything on the chart that changes while time passes. */
export interface Moment {
  window: TimeWindow;
  now: number;
  /** The last moment that the data is known for. Open bars end here. */
  at: number;
  paused: boolean;
}

/**
 * Holds the moment outside React's own state, so that a tick renders only the words that it changes. A bar moves
 * without being rendered: it stands in minutes from `origin`, and the panel's style holds the window.
 */
class Moving {
  readonly #origin: number;
  readonly #listeners = new Set<() => void>();
  #moment: Moment;

  constructor(moment: Moment) {
    this.#moment = moment;
    // Near the present, because a browser may round a large number in a style.
    this.#origin = Math.floor(moment.now / DAY) * DAY;
  }

  readonly get = (): Moment => this.#moment;

  readonly subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => { this.#listeners.delete(listener); };
  };

  set(moment: Moment): void {
    this.#moment = moment;
    for (const listener of this.#listeners) listener();
  }

  minute(time: number): number {
    return (time - this.#origin) / MINUTE;
  }
}

const MovingContext = createContext<Moving | null>(null);

function useMovingStore(): Moving {
  const moving = use(MovingContext);
  if (moving === null) throw new Error("This part of the Timeline is outside its window.");
  return moving;
}

/** The only part of the chart that follows the clock. Its children stay as they are while time passes. */
export function MovingWindow({ choice, starts, className = "", ref, children, confirmedThrough }: {
  choice: Choice; starts: Starts; className?: string; ref?: Ref<HTMLDivElement>; children: ReactNode; confirmedThrough?: number | undefined;
}) {
  const now = useNow();
  const at = Math.min(useDataTime(), confirmedThrough ?? Infinity);
  const isConnected = useIsConnected();
  const paused = !isConnected || confirmedThrough !== undefined;
  const moment = useMemo(() => ({ window: windowOf(choice, now, starts), now, at, paused }), [choice, starts, now, at, paused]);
  const [moving] = useState(() => new Moving(moment));
  useLayoutEffect(() => { moving.set(moment); }, [moving, moment]);
  const { from, to } = moment.window;
  const style: CSSProperties = { "--from": moving.minute(from), "--span": (to - from) / MINUTE, "--now": moving.minute(now), "--data": moving.minute(at) };
  return <MovingContext value={moving}><div ref={ref} className={`tl ${className}`} data-paused={paused} style={style}>{children}</div></MovingContext>;
}

/** The whole moment, for a part that changes with each tick anyway. */
export function useMoment(): Moment {
  const moving = useMovingStore();
  return useSyncExternalStore(moving.subscribe, moving.get);
}

/** Reads the moment outside of rendering, such as under the pointer. `minute` is a time as the styles have it. */
export function useMomentNow(): () => Moment & { minute: (time: number) => number } {
  const moving = useMovingStore();
  return useCallback(() => ({ ...moving.get(), minute: (time) => moving.minute(time) }), [moving]);
}

/** One plain value of the moment. The component renders again only when that value changes. */
export function useMoving<Value extends string | number | boolean | null>(select: (moment: Moment) => Value): Value {
  const moving = useMovingStore();
  return useSyncExternalStore(moving.subscribe, () => select(moving.get()));
}

/** Where a span or a moment stands, for the style of a mark. An open end follows the data. */
export function usePlace(): { span: (span: Span) => CSSProperties; point: (time: number) => CSSProperties } {
  const moving = useMovingStore();
  return {
    span: ({ from, to }) => ({ "--a": moving.minute(from), ...to === Infinity ? {} : { "--b": moving.minute(to) } }),
    point: (time) => ({ "--a": moving.minute(time) }),
  };
}
