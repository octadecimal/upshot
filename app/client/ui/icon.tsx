const PATHS = {
  back: <path d="M15 5l-7 7 7 7" />,
  forward: <path d="M9 5l7 7-7 7" />,
  down: <path d="M6 9.5l6 6 6-6" />,
  more: <path d="M5.5 12h.01M12 12h.01M18.5 12h.01" strokeWidth="2.6" />,
  close: <path d="M6 6l12 12M18 6L6 18" />,
  check: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  inbox: <path d="M4 13l2.2-7h11.6L20 13v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1zM4 13h4.5l1 2.5h5l1-2.5H20" />,
  pulse: <path d="M3 12h4l2.5-6 4 12 2.5-6h5" />,
  document: <path d="M7 3.5h7l4 4V20a.5.5 0 0 1-.5.5h-10A.5.5 0 0 1 6 20V4.5a1 1 0 0 1 1-1zM14 3.5v4h4M9.5 12h5M9.5 15.5h5" />,
  gauge: <path d="M4.6 17a8.5 8.5 0 1 1 14.8 0M12 14.5l3.6-5" />,
  message: <path d="M5 5h14a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1h-7l-4 3.5V16H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z" />,
  list: <path d="M9 7h10M9 12h10M9 17h10M5 7h.01M5 12h.01M5 17h.01" />,
  clock: <path d="M4 12a8 8 0 1 0 16 0 8 8 0 1 0-16 0M12 7.5V12l3 2" />,
  computer: <path d="M5 5h14a1.5 1.5 0 0 1 1.5 1.5v8A1.5 1.5 0 0 1 19 16H5a1.5 1.5 0 0 1-1.5-1.5v-8A1.5 1.5 0 0 1 5 5zM9 19.5h6M12 16v3.5" />,
  offline: <path d="M5 5h14a1.5 1.5 0 0 1 1.5 1.5v8A1.5 1.5 0 0 1 19 16H5a1.5 1.5 0 0 1-1.5-1.5v-8A1.5 1.5 0 0 1 5 5zM9 19.5h6M12 16v3.5M9.5 8.5l5 4M14.5 8.5l-5 4" />,
  lock: <path d="M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3M12 14v3" />,
  build: <path d="M8 6l-6 6 6 6M16 6l6 6-6 6M14 4l-4 16" />,
  review: <path d="M17 10a7 7 0 1 0-14 0 7 7 0 1 0 14 0M15 15l6 6M7 10l2 2 4-4" />,
  pencil: <path d="M4 20l5-1L21 7l-4-4L5 15zM14 6l4 4" />,
  retry: <path d="M5.5 12a6.5 6.5 0 1 1 2 4.7M5 18.5v-4.2h4.2" />,
  insights: (
    <>
      <rect height="7" rx="1.5" width="7" x="4" y="4" />
      <rect height="7" rx="1.5" width="7" x="13" y="4" />
      <rect height="7" rx="1.5" width="7" x="4" y="13" />
      <rect height="7" rx="1.5" width="7" x="13" y="13" />
    </>
  ),
  settings: (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M12 3.5V6M12 18v2.5M3.5 12H6M18 12h2.5M6 6l1.8 1.8M16.2 16.2 18 18M18 6l-1.8 1.8M7.8 16.2 6 18" />
    </>
  ),
  warning: <path d="M12 4.5l8.5 15h-17zM12 10.5v4M12 17h.01" />,
} as const;
export type IconName = keyof typeof PATHS;

/** A drawing beside words that say the same. A control with only an icon needs its own label. */
export function Icon({ name, className = "size-4" }: { name: IconName; className?: string }) {
  return (
    <svg aria-hidden="true" className={`flex-none fill-none stroke-current stroke-[1.7] ${className}`} strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24">
      {PATHS[name]}
    </svg>
  );
}
