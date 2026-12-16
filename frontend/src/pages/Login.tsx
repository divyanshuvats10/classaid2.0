import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import api from "../api/axios";
import AuthLayout from "../components/AuthLayout";
import { ChevronRight, Spinner } from "../components/ui";

const GUEST_ROLES = [
  { role: "student", label: "Student", does: "Report a broken fan or desk" },
  { role: "teacher", label: "Teacher", does: "Flag issues in your classroom" },
  { role: "worker", label: "Worker", does: "Pick up and fix electrical jobs" },
  { role: "admin", label: "Admin", does: "Manage blocks and see team stats" },
];

const Login = () => {
  const [formData, setFormData] = useState({
    registration_number: "",
    password: "",
  });
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [guestRole, setGuestRole] = useState<string | null>(null);
  const navigate = useNavigate();

  const tryAs = async (role: string) => {
    setError("");
    setGuestRole(role);
    try {
      await api.post("/guest-login", { role });
      navigate("/dashboard");
    } catch (err: any) {
      setError(err.response?.data?.message || "Guest sign-in failed");
    } finally {
      setGuestRole(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const response = await api.post("/login", formData);
      if (response.data.message === "Login successful") {
        navigate("/dashboard");
      }
    } catch (err: any) {
      setError(err.response?.data?.message || "Login failed");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout
      title="Welcome back"
      subtitle="Try any role in one click, or sign in with your registration number."
      footer={
        <>
          New to ClassAid?{" "}
          <Link to="/register" className="link">
            Create an account
          </Link>
        </>
      }
    >
      {error && <div className="alert-error mb-5" role="alert">{error}</div>}
      <section aria-labelledby="guest-heading">
        <h2 id="guest-heading" className="font-mono text-[11px] font-semibold tracking-[0.14em] text-stone-500 uppercase">
          Try it as a guest
        </h2>
        <div className="mt-3 grid grid-cols-2 gap-2">
          {GUEST_ROLES.map((g) => (
            <button
              key={g.role}
              type="button"
              onClick={() => tryAs(g.role)}
              disabled={guestRole !== null || submitting}
              className="group flex flex-col items-start rounded-md border border-stone-300 bg-paper px-3 py-2.5 text-left transition hover:border-brand-400 hover:bg-brand-50 focus-visible:outline-2 focus-visible:outline-brand-500 disabled:opacity-60"
            >
              <span className="flex w-full items-center justify-between text-sm font-semibold text-stone-900">
                {g.label}
                {guestRole === g.role ? (
                  <Spinner className="h-3.5 w-3.5 text-brand-600" />
                ) : (
                  <ChevronRight className="h-3.5 w-3.5 text-stone-400 transition group-hover:translate-x-0.5 group-hover:text-brand-600" />
                )}
              </span>
              <span className="mt-0.5 text-xs leading-snug text-stone-500">{g.does}</span>
            </button>
          ))}
        </div>
      </section>
      <div className="my-6 flex items-center gap-3 font-mono text-[11px] tracking-[0.14em] text-stone-400 uppercase">
        <span className="h-px flex-1 bg-stone-200" />
        or sign in
        <span className="h-px flex-1 bg-stone-200" />
      </div>
      <form onSubmit={handleSubmit} className="space-y-5">
        <div className="field">
          <label htmlFor="registration_number">Registration number</label>
          <input
            id="registration_number"
            type="text"
            autoComplete="username"
            value={formData.registration_number}
            onChange={(e) => setFormData({ ...formData, registration_number: e.target.value })}
            required
          />
        </div>
        <div className="field">
          <label htmlFor="password">Password</label>
          <input
            id="password"
            type="password"
            autoComplete="current-password"
            value={formData.password}
            onChange={(e) => setFormData({ ...formData, password: e.target.value })}
            required
          />
        </div>
        <button type="submit" className="btn-primary w-full py-2.5" disabled={submitting || guestRole !== null}>
          {submitting && <Spinner className="h-4 w-4 text-white" />}
          Sign in
        </button>
      </form>
    </AuthLayout>
  );
};

export default Login;
