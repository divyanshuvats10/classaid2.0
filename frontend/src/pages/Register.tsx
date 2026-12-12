import { useEffect, useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import api from "../api/axios";
import AuthLayout from "../components/AuthLayout";
import { Spinner } from "../components/ui";

const Register = () => {
  const [formData, setFormData] = useState({
    registration_number: "",
    name: "",
    password: "",
    role: "student" as "student" | "worker" | "admin" | "teacher",
  });
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  // Worker and admin accounts can only be created by a logged-in admin
  const [isAdmin, setIsAdmin] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    api
      .get("/dashboard")
      .then((response) => setIsAdmin(response.data.user?.role === "admin"))
      .catch(() => setIsAdmin(false));
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      await api.post("/register", formData);
      setSuccess(true);
      setTimeout(() => {
        navigate(isAdmin ? "/admin/users" : "/login");
      }, 2000);
    } catch (err: any) {
      setError(err.response?.data?.message || "Registration failed");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout
      title={isAdmin ? "Add a user" : "Create your account"}
      subtitle={isAdmin ? "Create an account for a student, teacher, worker or admin." : "Students and teachers can sign up here."}
      footer={
        isAdmin ? (
          <Link to="/admin/users" className="link">
            Back to users
          </Link>
        ) : (
          <>
            Already have an account?{" "}
            <Link to="/login" className="link">
              Sign in
            </Link>
          </>
        )
      }
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        {error && <div className="alert-error" role="alert">{error}</div>}
        {success && (
          <div className="alert-success" role="status">
            {isAdmin ? "User created. Redirecting…" : "Account created. Redirecting to sign in…"}
          </div>
        )}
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
          <label htmlFor="name">Full name</label>
          <input
            id="name"
            type="text"
            autoComplete="name"
            value={formData.name}
            onChange={(e) => setFormData({ ...formData, name: e.target.value })}
            required
          />
        </div>
        <div className="field">
          <label htmlFor="password">Password</label>
          <input
            id="password"
            type="password"
            autoComplete="new-password"
            value={formData.password}
            onChange={(e) => setFormData({ ...formData, password: e.target.value })}
            required
          />
        </div>
        <div className="field">
          <label htmlFor="role">Role</label>
          <select
            id="role"
            value={formData.role}
            onChange={(e) => setFormData({ ...formData, role: e.target.value as "student" | "worker" | "admin" | "teacher" })}
          >
            <option value="student">Student</option>
            <option value="teacher">Teacher</option>
            {isAdmin && <option value="worker">Worker</option>}
            {isAdmin && <option value="admin">Admin</option>}
          </select>
        </div>
        <button type="submit" className="btn-primary w-full py-2.5" disabled={submitting || success}>
          {submitting && <Spinner className="h-4 w-4 text-white" />}
          {isAdmin ? "Create user" : "Create account"}
        </button>
      </form>
    </AuthLayout>
  );
};

export default Register;
