import { Link } from "react-router-dom";
import { Location, LogoMark, StatusBadge } from "../components/ui";

// The life of one ticket, in the words people actually use
const steps = [
  {
    no: "01",
    title: "Point at it",
    text: "Open the room, tap the exact fan, desk or projector on its map and say what's wrong. No forms about forms.",
    status: "pending",
  },
  {
    no: "02",
    title: "Someone picks it up",
    text: "Electricians see electrical issues, carpenters see furniture. Whoever starts on it is named on the ticket.",
    status: "looking",
  },
  {
    no: "03",
    title: "It gets fixed, on record",
    text: "The fix is logged with a note, so the next time that projector acts up there's a history to look at.",
    status: "resolved",
  },
];

// A static ticket, so visitors see what a report looks like before signing in
const SampleTicket = () => (
  <div className="ticket w-full max-w-sm rotate-[1.5deg] shadow-[0_18px_40px_-20px_rgb(28_25_23/0.35)]">
    <div className="flex flex-col gap-3 p-5 pb-4">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="plaque">#3F2A</span>
          <Location b={12} f={2} r={204} />
        </div>
        <StatusBadge status="looking" />
      </div>
      <div>
        <p className="font-display text-base font-semibold">Fan 2</p>
        <p className="mt-1 text-sm leading-relaxed text-stone-700">
          Wobbles badly on speed 3 and makes a clicking noise. Hard to hear the lecture from the back rows.
        </p>
      </div>
    </div>
    <div className="ticket-tear" />
    <div className="flex items-center justify-between p-5 pt-3 text-xs text-stone-500">
      <span>
        <span className="text-stone-700">R. Kumar</span> (electrician) is on it
      </span>
      <span>
        <span className="font-mono text-stone-700">7</span> people affected
      </span>
    </div>
  </div>
);

const Home = () => {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="border-b border-stone-300 bg-paper/90">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link to="/" className="flex items-center gap-2.5">
            <LogoMark />
            <span className="font-display text-lg font-semibold tracking-tight">ClassAid</span>
          </Link>
          <div className="flex items-center gap-2">
            <Link to="/login" className="btn-ghost">
              Sign in
            </Link>
            <Link to="/register" className="btn-primary">
              Create account
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1">
        <section className="mx-auto grid max-w-6xl items-center gap-12 px-4 pt-16 pb-20 sm:px-6 lg:grid-cols-[1.15fr_1fr] lg:pt-24">
          <div className="animate-fade-in-up">
            <p className="eyebrow">For every block, floor and classroom on campus</p>
            <h1 className="mt-4 text-4xl leading-[1.08] font-semibold tracking-tight sm:text-5xl lg:text-6xl">
              The projector's broken.
              <br />
              <span className="relative inline-block">
                <span className="relative z-10">Again.</span>
                <span className="absolute inset-x-[-4px] bottom-1 z-0 h-3 -rotate-1 bg-brand-300/70 sm:h-4" aria-hidden />
              </span>
            </h1>
            <p className="mt-6 max-w-lg text-lg leading-relaxed text-stone-600">
              ClassAid is where students and teachers report what's broken in a room, and where the maintenance team picks it up
              and closes it out. One ticket, everyone can see it.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Link to="/register" className="btn-primary btn-lg">
                Report something
              </Link>
              <Link to="/login" className="btn-secondary btn-lg">
                I have an account
              </Link>
            </div>
          </div>
          <div className="flex justify-center lg:justify-end">
            <SampleTicket />
          </div>
        </section>

        <section className="border-t border-stone-300">
          <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
            <p className="eyebrow">The life of a ticket</p>
            <ol className="mt-8 grid gap-10 md:grid-cols-3 md:gap-8">
              {steps.map((s) => (
                <li key={s.no} className="relative">
                  <div className="flex items-center gap-3">
                    <span className="font-mono text-sm font-semibold text-brand-600">{s.no}</span>
                    <span className="h-px flex-1 bg-stone-300" aria-hidden />
                    <StatusBadge status={s.status} />
                  </div>
                  <h3 className="mt-4 text-xl">{s.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-stone-600">{s.text}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>
      </main>

      <footer className="border-t border-stone-300">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-6 font-mono text-[11px] tracking-wide text-stone-500 sm:px-6">
          <span>CLASSAID</span>
          <span>COLLEGE ROOM MANAGEMENT</span>
        </div>
      </footer>
    </div>
  );
};

export default Home;
