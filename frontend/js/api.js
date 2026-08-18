/**
 * Thin fetch wrapper shared by every page: attaches the JWT, centralizes the
 * API base URL, and normalizes error handling.
 */
const API_BASE = window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1"
  ? "http://localhost:5000/api"
  : "/api"; // adjust if the Flask API is deployed behind a reverse proxy path

const UPLOADS_BASE = API_BASE.replace(/\/api$/, "");

const Auth = {
  TOKEN_KEY: "gpsfohor_token",
  USER_KEY: "gpsfohor_user",

  getToken() { return localStorage.getItem(this.TOKEN_KEY); },
  getUser() {
    const raw = localStorage.getItem(this.USER_KEY);
    return raw ? JSON.parse(raw) : null;
  },
  save(token, user) {
    localStorage.setItem(this.TOKEN_KEY, token);
    localStorage.setItem(this.USER_KEY, JSON.stringify(user));
  },
  updateUser(user) { localStorage.setItem(this.USER_KEY, JSON.stringify(user)); },
  clear() {
    localStorage.removeItem(this.TOKEN_KEY);
    localStorage.removeItem(this.USER_KEY);
  },
  isLoggedIn() { return !!this.getToken(); },

  /** Redirects to login if there is no token. Call at the top of protected pages. */
  requireAuth() {
    if (!this.isLoggedIn()) {
      window.location.href = "login.html";
    }
  },

  /** Redirects team-only pages away from citizens, and vice versa. */
  requireRole(role) {
    this.requireAuth();
    const user = this.getUser();
    if (!user || user.role !== role) {
      window.location.href = user && user.role === "team" ? "team.html" : "dashboard.html";
    }
  },

  signOut() {
    this.clear();
    window.location.href = "index.html";
  },
};

async function apiRequest(path, { method = "GET", body, isForm = false, auth = true } = {}) {
  const headers = {};
  if (auth && Auth.getToken()) {
    headers["Authorization"] = `Bearer ${Auth.getToken()}`;
  }
  if (!isForm && body) headers["Content-Type"] = "application/json";

  let res;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      method,
      headers,
      body: isForm ? body : body ? JSON.stringify(body) : undefined,
    });
  } catch (networkErr) {
    throw new Error("Could not reach the GPS Fohor server. Is the backend running?");
  }

  let data = {};
  try { data = await res.json(); } catch (_) { /* empty body */ }

  if (res.status === 401 && auth) {
    Auth.clear();
    window.location.href = "login.html";
    return;
  }

  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

function photoUrl(path) {
  if (!path) return "assets/placeholder.svg";
  return path.startsWith("http") ? path : `${UPLOADS_BASE}${path}`;
}
