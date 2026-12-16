import axios from "axios";

const api = axios.create({
  // In production the frontend calls /api on its own domain and Vercel forwards
  // it to the backend (see vercel.json), so the login cookie is first-party.
  baseURL: import.meta.env.VITE_API_URL || (import.meta.env.PROD ? "/api" : "http://localhost:5000"),
  withCredentials: true,
});

export default api;

