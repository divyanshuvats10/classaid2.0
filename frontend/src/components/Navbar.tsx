import { Link, NavLink, useNavigate } from "react-router-dom";
import { useEffect, useState } from "react";
import api from "../api/axios";
import { User } from "../types";
import { LogoMark, LogoutIcon, MenuIcon, RoleBadge, XIcon } from "./ui";

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");

const Navbar = () => {
  const [user, setUser] = useState<User | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    const fetchUser = async () => {
      try {
        const response = await api.get("/dashboard");
        setUser(response.data.user);
      } catch (error) {
        console.error("Error fetching user:", error);
      }
    };
    fetchUser();
  }, []);

  const handleLogout = async () => {
    try {
      await api.post("/logout");
      navigate("/login");
    } catch (error) {
      console.error("Error logging out:", error);
    }
  };

  const links = [
    { to: "/dashboard", label: "Dashboard" },
    { to: "/buildings", label: "Blocks" },
    ...(user?.role === "admin"
      ? [
          { to: "/admin/users", label: "Users" },
          { to: "/admin/performance", label: "Performance" },
        ]
      : []),
  ];

  const linkClass = ({ isActive }: { isActive: boolean }) => `nav-link ${isActive ? "active" : ""}`;
  // The underline marker only lines up with the desktop bar; the mobile menu uses a tint instead
  const mobileLinkClass = ({ isActive }: { isActive: boolean }) =>
    `nav-link after:hidden ${isActive ? "active bg-brand-50" : ""}`;

  return (
    <header className="sticky top-0 z-40 border-b border-stone-300 bg-paper/90 backdrop-blur supports-[backdrop-filter]:bg-paper/80">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <div className="flex items-center gap-8">
          <Link to="/dashboard" className="flex items-center gap-2.5" onClick={() => setMenuOpen(false)}>
            <LogoMark />
            <span className="font-display text-lg font-semibold tracking-tight text-stone-900">ClassAid</span>
          </Link>
          <nav className="hidden items-center gap-1 md:flex" aria-label="Main">
            {links.map((l) => (
              <NavLink key={l.to} to={l.to} className={linkClass}>
                {l.label}
              </NavLink>
            ))}
          </nav>
        </div>

        {user && (
          <div className="hidden items-center gap-3 md:flex">
            <Link
              to={`/profile/${user.registration_number}`}
              className="flex items-center gap-3 rounded-md px-2 py-1.5 transition hover:bg-stone-900/5"
              title="Your profile"
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-[4px] bg-ink font-mono text-xs font-semibold text-stone-50">
                {initials(user.name)}
              </span>
              <span className="flex flex-col leading-tight">
                <span className="text-sm font-medium text-stone-900">{user.name}</span>
                <span className="font-mono text-[11px] text-stone-500">{user.registration_number}</span>
              </span>
              <RoleBadge role={user.role} />
              {user.guest && <span className="badge badge-pending">Guest</span>}
            </Link>
            <button onClick={handleLogout} className="btn-ghost" title="Log out">
              <LogoutIcon />
              <span className="sr-only lg:not-sr-only">Log out</span>
            </button>
          </div>
        )}

        <button
          className="btn-ghost md:hidden"
          onClick={() => setMenuOpen((o) => !o)}
          aria-expanded={menuOpen}
          aria-label={menuOpen ? "Close menu" : "Open menu"}
        >
          {menuOpen ? <XIcon className="h-5 w-5" /> : <MenuIcon className="h-5 w-5" />}
        </button>
      </div>

      {menuOpen && (
        <div className="border-t border-stone-300 bg-paper px-4 py-3 md:hidden">
          <nav className="flex flex-col gap-1" aria-label="Main">
            {links.map((l) => (
              <NavLink key={l.to} to={l.to} className={mobileLinkClass} onClick={() => setMenuOpen(false)}>
                {l.label}
              </NavLink>
            ))}
            {user && (
              <NavLink to={`/profile/${user.registration_number}`} className={mobileLinkClass} onClick={() => setMenuOpen(false)}>
                Profile
              </NavLink>
            )}
          </nav>
          {user && (
            <div className="mt-3 flex items-center justify-between border-t border-stone-100 pt-3">
              <div className="flex items-center gap-2">
                <span className="text-sm font-medium text-stone-900">{user.name}</span>
                <RoleBadge role={user.role} />
                {user.guest && <span className="badge badge-pending">Guest</span>}
              </div>
              <button onClick={handleLogout} className="btn-secondary btn-sm">
                <LogoutIcon className="h-3.5 w-3.5" /> Log out
              </button>
            </div>
          )}
        </div>
      )}
    </header>
  );
};

export default Navbar;
