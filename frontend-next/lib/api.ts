/* eslint-disable @typescript-eslint/no-explicit-any */

const BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001";

let _token: string | null = typeof window !== "undefined" ? localStorage.getItem("xrpl_token") : null;
let _user: any = typeof window !== "undefined" ? JSON.parse(localStorage.getItem("xrpl_user") || "null") : null;

function setSession(token: string, user: any) {
  _token = token;
  _user = user;
  localStorage.setItem("xrpl_token", token);
  localStorage.setItem("xrpl_user", JSON.stringify(user));
  window.dispatchEvent(new CustomEvent("auth-change", { detail: { user } }));
}

function clearSession() {
  _token = null;
  _user = null;
  localStorage.removeItem("xrpl_token");
  localStorage.removeItem("xrpl_user");
  window.dispatchEvent(new CustomEvent("auth-change", { detail: { user: null } }));
}

async function req(method: string, path: string, body?: any) {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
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

const get = (path: string) => req("GET", path);
const post = (path: string, body?: any) => req("POST", path, body);
const put = (path: string, body?: any) => req("PUT", path, body);

export const api = {
  get currentUser() { return _user; },
  get isLoggedIn() { return !!_token; },

  async register(username: string, password: string) {
    const { token, user } = await post("/api/auth/register", { username, password });
    setSession(token, user);
    return user;
  },

  async login(username: string, password: string) {
    const { token, user } = await post("/api/auth/login", { username, password });
    setSession(token, user);
    return user;
  },

  logout() { clearSession(); },

  async getMe() { return get("/api/me"); },

  async listClassrooms() { return get("/api/classrooms"); },
  async getClassroom(id: number) { return get(`/api/classrooms/${id}`); },
  async createClassroom(name: string) { return post("/api/classrooms", { name }); },
  async joinClassroom(code: string) { return post("/api/classrooms/join", { code }); },

  async getProgress() {
    if (!_token) return [];
    return get("/api/progress");
  },
  async markQuestComplete(questIndex: number) {
    if (!_token) return;
    return put(`/api/progress/${questIndex}`);
  },
  async syncProgress(completedIndices: number[]) {
    if (!_token || !completedIndices.length) return;
    const items = completedIndices.map((i) => ({ questIndex: i, completed: true }));
    return post("/api/progress/sync", items);
  },
};
