// Shared building blocks so every page looks the same. Styles live in index.css.
import { Fragment, ReactNode, isValidElement } from "react";
import { Link } from "react-router-dom";
import { Complaint, User } from "../types";
import { objectLabel } from "../utils/typeColors";

export type Crumb = { label: string; to?: string };

export const PageHeader = ({
  title,
  subtitle,
  breadcrumbs,
  actions,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  breadcrumbs?: Crumb[];
  actions?: ReactNode;
}) => (
  <div className="mb-8">
    {breadcrumbs && breadcrumbs.length > 0 && (
      <nav className="breadcrumbs" aria-label="Breadcrumb">
        {breadcrumbs.map((c, i) => (
          <span key={i} className="flex items-center gap-1.5">
            {i > 0 && <ChevronRight className="h-3.5 w-3.5 text-stone-400" />}
            {c.to ? <Link to={c.to}>{c.label}</Link> : <span className="text-stone-700">{c.label}</span>}
          </span>
        ))}
      </nav>
    )}
    <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <h1 className="page-title">{title}</h1>
        {subtitle && <p className="page-subtitle">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  </div>
);

const STATUS: Record<string, { label: string; cls: string }> = {
  pending: { label: "Pending", cls: "badge-pending" },
  looking: { label: "In progress", cls: "badge-looking" },
  resolved: { label: "Resolved", cls: "badge-resolved" },
};

export const StatusBadge = ({ status }: { status: string }) => {
  const s = STATUS[status] || { label: status, cls: "badge-neutral" };
  return (
    <span className={`badge ${s.cls}`}>
      <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden />
      {s.label}
    </span>
  );
};

export const ROLE_BADGE: Record<string, string> = {
  admin: "badge-accent",
  worker: "badge-looking",
  teacher: "badge-resolved",
  student: "badge-neutral",
};

export const RoleBadge = ({ role }: { role: string }) => (
  <span className={`badge capitalize ${ROLE_BADGE[role] || "badge-neutral"}`}>{role}</span>
);

export const formatSubrole = (subrole?: string | null) =>
  !subrole ? "" : subrole === "ac_technician" ? "AC Technician" : subrole.charAt(0).toUpperCase() + subrole.slice(1);

export const EmptyState = ({ title, children, icon }: { title: string; children?: ReactNode; icon?: ReactNode }) => (
  <div className="empty-state">
    <span className="mb-3 text-stone-300">{icon ?? <InboxIcon className="h-8 w-8" />}</span>
    <p className="font-display text-base font-medium text-stone-800">{title}</p>
    {children && <div className="mt-1">{children}</div>}
  </div>
);

export const Spinner = ({ className = "h-5 w-5" }: { className?: string }) => (
  <svg className={`animate-spin text-brand-500 ${className}`} viewBox="0 0 24 24" fill="none" aria-hidden>
    <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" className="opacity-20" />
    <path d="M22 12a10 10 0 0 0-10-10" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
  </svg>
);

export const LoadingState = ({ label = "Loading…" }: { label?: string }) => (
  <div className="flex items-center justify-center gap-3 py-16 text-sm text-stone-500">
    <Spinner />
    {label}
  </div>
);

export const formatDate = (d?: string | Date) =>
  d ? new Date(d).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }) : "";

export const complaintPath = (c: Complaint) =>
  `/buildings/${c.buildingNumber}/floors/${c.floorNumber}/rooms/${c.roomNumber}/objects/${c.objectNumber}/complaints`;

// Upvotes: a toggle while the complaint is pending, a read-only count afterwards
export const LikeButton = ({
  complaint,
  user,
  onLike,
}: {
  complaint: Complaint;
  user: User | null;
  onLike?: (id: string) => void;
}) => {
  const count = complaint.likes.filter((l) => l.isActive).length;
  const liked = !!user && complaint.likes.some((l) => l.user.registrationNumber === user.registration_number && l.isActive);
  if (complaint.status !== "pending" || !onLike) {
    return count > 0 ? (
      <span className="text-xs text-stone-500">
        <span className="font-mono text-stone-700">{count}</span> {count === 1 ? "person" : "people"} affected
      </span>
    ) : null;
  }
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onLike(complaint._id);
      }}
      aria-pressed={liked}
      title={liked ? "Take back your \u201cme too\u201d" : "This affects me too"}
      className={`inline-flex items-center gap-1.5 rounded-[4px] px-2.5 py-1 text-xs font-medium ring-1 ring-inset transition ${
        liked ? "bg-brand-50 text-brand-700 ring-brand-200 hover:bg-brand-100" : "bg-white text-stone-600 ring-stone-300 hover:bg-stone-50"
      }`}
    >
      {liked ? <CheckIcon className="h-3.5 w-3.5" /> : <PlusIcon className="h-3.5 w-3.5" />}
      Me too
      {count > 0 && <span className="font-mono tabular-nums opacity-70">{count}</span>}
    </button>
  );
};

// A block drawn side-on: one bar per floor, ground floor at the bottom
export const Elevation = ({ floors, max = 10 }: { floors: number; max?: number }) => (
  <span className="flex flex-col-reverse items-center gap-[2px]" aria-hidden title={`${floors} floors`}>
    <span className="h-0.5 w-10 bg-stone-500" />
    {Array.from({ length: Math.min(floors, max) }).map((_, i) => (
      <span key={i} className="h-[5px] w-7 rounded-[1px] bg-stone-300 transition group-hover:bg-brand-300" />
    ))}
  </span>
);

// Short, human-sized ticket number: the last 4 characters of the id ("#3F2A")
export const ticketNo = (id: string) => `#${id.slice(-4).toUpperCase()}`;

// Mono location line, as you'd write it on a work order: "BLK 12 · FL 2 · RM 204"
export const Location = ({ b, f, r, className = "" }: { b: string | number; f?: string | number; r?: string | number; className?: string }) => (
  <span className={`font-mono text-[11px] tracking-wide text-stone-500 ${className}`}>
    BLK {b}
    {f !== undefined && <> · FL {f}</>}
    {r !== undefined && <> · RM {r}</>}
  </span>
);

// One complaint in a list, drawn as a repair ticket. Clicking it opens the object's history.
export const ComplaintCard = ({
  complaint,
  user,
  onOpen,
  onLike,
  actions,
  showHistory = true,
}: {
  complaint: Complaint;
  user: User | null;
  onOpen: () => void;
  onLike?: (id: string) => void;
  actions?: ReactNode;
  showHistory?: boolean;
}) => {
  const showFooter = hasActions(actions) || complaint.likes.some((l) => l.isActive) || (complaint.status === "pending" && !!onLike);
  return (
    <div
      role="link"
      tabIndex={0}
      onClick={onOpen}
      onKeyDown={(e) => {
        if (e.key === "Enter") onOpen();
      }}
      className="ticket card-interactive"
    >
      <div className="flex flex-1 flex-col gap-3 p-5 pb-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2">
            <span className="plaque" title="Ticket number">{ticketNo(complaint._id)}</span>
            <Location b={complaint.buildingNumber} f={complaint.floorNumber} r={complaint.roomNumber} className="truncate" />
          </div>
          <StatusBadge status={complaint.status} />
        </div>
        <div>
          <p className="font-display text-base font-semibold text-stone-900">{objectLabel(complaint.objectNumber)}</p>
          <p className="mt-1 line-clamp-3 text-sm leading-relaxed text-stone-700">{complaint.text}</p>
        </div>
        {complaint.status === "resolved" && complaint.resolvedRemark && (
          <p className="border-l-2 border-emerald-300 pl-3 text-sm text-stone-600 italic">“{complaint.resolvedRemark}”</p>
        )}
      </div>

      <div className="ticket-tear" aria-hidden />

      <div className="flex flex-col gap-3 p-5 pt-3">
        <div className="space-y-0.5 text-xs text-stone-500">
          <p>
            Reported by <span className="text-stone-700">{complaint.loggedBy.name}</span> · {formatDate(complaint.dateLogged)}
          </p>
          {showHistory && complaint.lookingInto && complaint.status === "looking" && (
            <p>
              <span className="text-stone-700">{complaint.lookingInto.name}</span> is on it
            </p>
          )}
          {showHistory && complaint.status === "resolved" && complaint.resolvedBy && (
            <p>
              Fixed by <span className="text-stone-700">{complaint.resolvedBy.name}</span> · {formatDate(complaint.dateResolved)}
            </p>
          )}
          {!showHistory && complaint.status === "resolved" && complaint.dateResolved && <p>Fixed · {formatDate(complaint.dateResolved)}</p>}
        </div>

        {showFooter && (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <LikeButton complaint={complaint} user={user} onLike={onLike} />
            {hasActions(actions) && (
              <div className="ml-auto flex flex-wrap gap-2" onClick={(e) => e.stopPropagation()}>
                {actions}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

// True if `actions` renders at least one element (a fragment of only `false` renders nothing)
const hasActions = (actions: ReactNode): boolean => {
  if (actions === null || actions === undefined || actions === false) return false;
  if (Array.isArray(actions)) return actions.some(hasActions);
  if (isValidElement(actions) && actions.type === Fragment) {
    return hasActions((actions.props as { children?: ReactNode }).children);
  }
  return true;
};

/* ---------- Icons (inline SVG, 24px grid, stroke) ---------- */
type IconProps = { className?: string };
const Svg = ({ className = "h-4 w-4", children }: IconProps & { children: ReactNode }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    {children}
  </svg>
);

export const ChevronRight = (p: IconProps) => <Svg {...p}><path d="m9 18 6-6-6-6" /></Svg>;
export const ArrowLeft = (p: IconProps) => <Svg {...p}><path d="M19 12H5M12 19l-7-7 7-7" /></Svg>;
export const PlusIcon = (p: IconProps) => <Svg {...p}><path d="M12 5v14M5 12h14" /></Svg>;
export const SearchIcon = (p: IconProps) => <Svg {...p}><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></Svg>;
export const XIcon = (p: IconProps) => <Svg {...p}><path d="M18 6 6 18M6 6l12 12" /></Svg>;
export const BuildingIcon = (p: IconProps) => <Svg {...p}><rect x="4" y="3" width="16" height="18" rx="2" /><path d="M9 7h.01M15 7h.01M9 11h.01M15 11h.01M9 15h.01M15 15h.01M10 21v-3h4v3" /></Svg>;
export const LayersIcon = (p: IconProps) => <Svg {...p}><path d="m12 3 9 5-9 5-9-5 9-5z" /><path d="m3 13 9 5 9-5" /></Svg>;
export const DoorIcon = (p: IconProps) => <Svg {...p}><path d="M5 21V4a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v17M3 21h18M14 12h.01" /></Svg>;
export const LogoutIcon = (p: IconProps) => <Svg {...p}><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" /></Svg>;
export const MenuIcon = (p: IconProps) => <Svg {...p}><path d="M4 6h16M4 12h16M4 18h16" /></Svg>;
export const InboxIcon = (p: IconProps) => <Svg {...p}><path d="M22 12h-6l-2 3h-4l-2-3H2" /><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z" /></Svg>;
export const EditIcon = (p: IconProps) => <Svg {...p}><path d="M12 20h9" /><path d="M16.5 3.5a2.12 2.12 0 1 1 3 3L7 19l-4 1 1-4 12.5-12.5z" /></Svg>;
export const TrashIcon = (p: IconProps) => <Svg {...p}><path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6" /></Svg>;
export const CheckIcon = (p: IconProps) => <Svg {...p}><path d="M20 6 9 17l-5-5" /></Svg>;
// Logo: a tiny floor plan (walls, a door swing) with one item flagged in orange
export const LogoMark = ({ className = "h-8 w-8" }: IconProps) => (
  <span className={`inline-flex flex-none items-center justify-center rounded-md bg-ink ${className}`}>
    <svg viewBox="0 0 24 24" className="h-[68%] w-[68%]" fill="none" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M9.5 20H4V4h16v16h-4.5M4 11.5h6.5" stroke="#f5f5f4" strokeWidth={1.8} />
      <path d="M15.5 20v-6M15.5 14a6 6 0 0 0-6 6" stroke="#a8a29e" strokeWidth={1.2} />
      <circle cx="15.5" cy="8.5" r="2.3" fill="#f76516" />
    </svg>
  </span>
);
export const HeartIcon = ({ className = "h-4 w-4", filled }: IconProps & { filled?: boolean }) => (
  <svg className={className} viewBox="0 0 24 24" fill={filled ? "currentColor" : "none"} stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1 1.1L12 21l7.8-7.5 1-1.1a5.5 5.5 0 0 0 0-7.8z" />
  </svg>
);
