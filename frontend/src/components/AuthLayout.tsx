import { ReactNode } from "react";
import { Link } from "react-router-dom";
import { LogoMark } from "./ui";

// A classroom drawn as a plan: board at the front, rows of desks, two fans,
// a door, and one fan flagged with a repair ticket. It shows what the app does.
const RoomSketch = () => {
  const desks: { x: number; y: number }[] = [];
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 3; col++) desks.push({ x: 52 + col * 78, y: 104 + row * 50 });
  }
  return (
    <svg viewBox="0 0 380 340" className="w-full max-w-md" fill="none" aria-hidden>
      {/* walls with a door gap at the bottom right */}
      <path d="M224 310H20V30h280v280h-46" stroke="#e7e5e4" strokeWidth="3" strokeLinecap="square" />
      <path d="M254 310v-30M254 280a30 30 0 0 0-30 30" stroke="#78716c" strokeWidth="1.2" strokeDasharray="3 3" />
      {/* board */}
      <rect x="90" y="40" width="140" height="10" rx="1" fill="#57534e" />
      <text x="160" y="68" textAnchor="middle" fill="#78716c" fontSize="9" fontFamily="JetBrains Mono Variable, monospace" letterSpacing="2">
        FRONT
      </text>
      {/* desks */}
      {desks.map((d, i) => (
        <rect key={i} x={d.x} y={d.y} width="58" height="24" rx="2" stroke="#78716c" strokeWidth="1.2" />
      ))}
      {/* fans: one fine, one flagged */}
      <circle cx="120" cy="191" r="10" stroke="#78716c" strokeWidth="1.2" strokeDasharray="2 3" />
      <circle cx="198" cy="141" r="10" stroke="#f76516" strokeWidth="2" />
      <circle cx="198" cy="141" r="16" stroke="#f76516" strokeOpacity="0.35" strokeWidth="1">
        <animate attributeName="r" values="12;20;12" dur="2.4s" repeatCount="indefinite" />
        <animate attributeName="stroke-opacity" values="0.5;0;0.5" dur="2.4s" repeatCount="indefinite" />
      </circle>
      {/* callout */}
      <path d="M198 131V85h52" stroke="#f76516" strokeWidth="1.2" />
      <g transform="translate(250 70)">
        <rect width="116" height="32" rx="3" fill="#f76516" />
        <text x="8" y="14" fill="#1c1917" fontSize="9" fontWeight="700" fontFamily="JetBrains Mono Variable, monospace">
          #3F2A · FAN 2
        </text>
        <text x="8" y="26" fill="#1c1917" fontSize="9" fontFamily="JetBrains Mono Variable, monospace">
          wobbling, loud
        </text>
      </g>
      <text x="20" y="330" fill="#78716c" fontSize="9" fontFamily="JetBrains Mono Variable, monospace" letterSpacing="1">
        BLK 12 · FL 2 · RM 204
      </text>
    </svg>
  );
};

// Split layout for the login and register pages: drafting-sheet panel + form
const AuthLayout = ({ title, subtitle, children, footer }: { title: string; subtitle: string; children: ReactNode; footer: ReactNode }) => (
  <div className="grid min-h-screen lg:grid-cols-[5fr_6fr]">
    <aside
      className="relative hidden overflow-hidden bg-ink lg:flex lg:flex-col lg:justify-between lg:p-12"
      style={{
        backgroundImage:
          "linear-gradient(to right, rgb(255 255 255 / 0.04) 1px, transparent 1px), linear-gradient(to bottom, rgb(255 255 255 / 0.04) 1px, transparent 1px)",
        backgroundSize: "24px 24px",
      }}
    >
      <Link to="/" className="flex items-center gap-2.5 text-stone-50">
        <LogoMark className="h-9 w-9 ring-1 ring-stone-700" />
        <span className="font-display text-xl font-semibold tracking-tight">ClassAid</span>
      </Link>

      <div className="flex justify-center py-8">
        <RoomSketch />
      </div>

      <div className="max-w-sm">
        <p className="font-display text-2xl leading-snug font-medium text-stone-100">
          “The fan in 204 has been wobbling since Monday.”
        </p>
        <p className="mt-3 text-sm leading-relaxed text-stone-400">
          Say it once, on the room's map. ClassAid gets it to the person whose job is to fix it, and tells you when it's done.
        </p>
      </div>
    </aside>

    <main className="flex items-center justify-center px-4 py-12 sm:px-6">
      <div className="w-full max-w-sm animate-fade-in-up">
        <Link to="/" className="mb-10 flex items-center gap-2.5 lg:hidden">
          <LogoMark />
          <span className="font-display text-lg font-semibold tracking-tight text-stone-900">ClassAid</span>
        </Link>
        <h1 className="font-display text-3xl font-semibold tracking-tight">{title}</h1>
        <p className="mt-1.5 text-sm text-stone-500">{subtitle}</p>
        <div className="mt-8 rounded-md border border-stone-300/80 bg-white p-6 shadow-[0_1px_0_rgb(28_25_23/0.04)]">{children}</div>
        <p className="mt-6 text-center text-sm text-stone-500">{footer}</p>
      </div>
    </main>
  </div>
);

export default AuthLayout;
