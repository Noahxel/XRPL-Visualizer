/* ═══════════════════════════════════════════════════════════════════════════
   API CLIENT — talks to the XRPL Visualizer backend
   ═══════════════════════════════════════════════════════════════════════════ */

const BASE = import.meta.env.VITE_API_URL || "http://localhost:3001";

// ── Auth state ───────────────────────────────────────────────────────────────

let _token = localStorage.getItem("xrpl_token") || null;
let _user  = JSON.parse(localStorage.getItem("xrpl_user") || "null");

function setSession(token, user) {
  _token = token;
  _user  = user;
  localStorage.setItem("xrpl_token", token);
  localStorage.setItem("xrpl_user", JSON.stringify(user));
  window.dispatchEvent(new CustomEvent("auth-change", { detail: { user } }));
}

function clearSession() {
  _token = null;
  _user  = null;
  localStorage.removeItem("xrpl_token");
  localStorage.removeItem("xrpl_user");
  window.dispatchEvent(new CustomEvent("auth-change", { detail: { user: null } }));
}

// ── HTTP helpers ─────────────────────────────────────────────────────────────

async function req(method, path, body) {
  const headers = { "Content-Type": "application/json" };
  if (_token) headers["Authorization"] = `Bearer ${_token}`;

  const res = await fetch(`${BASE}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data;
}

const get    = (path)        => req("GET",  path);
const post   = (path, body)  => req("POST", path, body);
const put    = (path, body)  => req("PUT",  path, body);

// ── Exported API ─────────────────────────────────────────────────────────────

export const api = {
  // ── Auth ──────────────────────────────────────────────────────────────────
  get currentUser() { return _user; },
  get isLoggedIn()  { return !!_token; },

  async register(username, password) {
    const { token, user } = await post("/api/auth/register", { username, password });
    setSession(token, user);
    return user;
  },

  async login(username, password) {
    const { token, user } = await post("/api/auth/login", { username, password });
    setSession(token, user);
    return user;
  },

  logout() {
    clearSession();
  },

  async getMe() {
    return get("/api/me");
  },

  // ── Classrooms ────────────────────────────────────────────────────────────
  async listClassrooms() {
    return get("/api/classrooms");
  },

  async getClassroom(id) {
    return get(`/api/classrooms/${id}`);
  },

  async createClassroom(name) {
    return post("/api/classrooms", { name });
  },

  async joinClassroom(code) {
    return post("/api/classrooms/join", { code });
  },

  // ── Quest Progress ────────────────────────────────────────────────────────
  async getProgress() {
    if (!_token) return [];
    return get("/api/progress");
  },

  async markQuestComplete(questIndex) {
    if (!_token) return;
    return put(`/api/progress/${questIndex}`);
  },

  async syncProgress(completedIndices) {
    if (!_token || !completedIndices.length) return;
    const items = completedIndices.map((i) => ({ questIndex: i, completed: true }));
    return post("/api/progress/sync", items);
  },
};
