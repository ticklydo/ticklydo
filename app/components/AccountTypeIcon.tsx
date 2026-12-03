// Čiarové ikony typov účtu (osobný / študent / firma). Farbu berú z `color` rodiča (currentColor).

type Props = { type: string; size?: number; strokeWidth?: number };

export default function AccountTypeIcon({ type, size = 22, strokeWidth = 1.8 }: Props) {
  const common = {
    width: size, height: size, viewBox: "0 0 24 24", fill: "none",
    stroke: "currentColor", strokeWidth, strokeLinecap: "round" as const, strokeLinejoin: "round" as const,
    "aria-hidden": true,
  };

  if (type === "student") {
    return (
      <svg {...common}>
        <path d="M2 9.5 12 5l10 4.5-10 4.5L2 9.5Z" />
        <path d="M6 11.5v4.2c0 1.3 2.7 2.8 6 2.8s6-1.5 6-2.8v-4.2" />
        <path d="M22 9.5v5" />
      </svg>
    );
  }

  if (type === "company") {
    return (
      <svg {...common}>
        <path d="M4 21V5.5A1.5 1.5 0 0 1 5.5 4h7A1.5 1.5 0 0 1 14 5.5V21" />
        <path d="M14 10h4.5A1.5 1.5 0 0 1 20 11.5V21" />
        <path d="M2.5 21h19" />
        <path d="M7.5 8h3M7.5 12h3M7.5 16h3M17 14v.01M17 17.5v.01" />
      </svg>
    );
  }

  // osobný
  return (
    <svg {...common}>
      <circle cx="12" cy="8" r="4" />
      <path d="M4.5 20c0-3.9 3.4-6.5 7.5-6.5s7.5 2.6 7.5 6.5" />
    </svg>
  );
}
