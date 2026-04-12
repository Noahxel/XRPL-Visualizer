/* ═══════════════════════════════════════════════════════════════════════════
   LANDING PAGE — Auth bar + modal
   Bundled by Vite so the api import resolves correctly in production.
   ═══════════════════════════════════════════════════════════════════════════ */
import { api } from "./api.js";

/* ── Auth Modal ─────────────────────────────────────────────────────────── */
const overlay   = document.getElementById("auth-modal-overlay");
const closeBtn  = document.getElementById("auth-modal-close");
const titleEl   = document.getElementById("auth-modal-title");
const subtitleEl= document.getElementById("auth-modal-subtitle");
const usernameI = document.getElementById("auth-username");
const passwordI = document.getElementById("auth-password");
const errorEl   = document.getElementById("auth-error");
const submitBtn = document.getElementById("auth-submit-btn");
const switchTxt = document.getElementById("auth-switch-text");
const switchLnk = document.getElementById("auth-switch-link");

let _mode = "login";

export function openModal(mode) {
  _mode = mode || "login";
  titleEl.textContent    = _mode === "login" ? "Login" : "Register";
  subtitleEl.textContent = _mode === "login" ? "Welcome back, XRPL explorer" : "Join the XRPL community";
  submitBtn.textContent  = _mode === "login" ? "Login" : "Create Account";
  switchTxt.innerHTML    = _mode === "login"
    ? 'No account? <a id="auth-switch-link">Register here</a>'
    : 'Already have one? <a id="auth-switch-link">Login</a>';
  document.getElementById("auth-switch-link").addEventListener("click", () =>
    openModal(_mode === "login" ? "register" : "login")
  );
  errorEl.textContent = "";
  usernameI.value = "";
  passwordI.value = "";
  overlay.classList.add("open");
  usernameI.focus();
}

function closeModal() { overlay.classList.remove("open"); }

closeBtn.addEventListener("click", closeModal);
overlay.addEventListener("click", (e) => { if (e.target === overlay) closeModal(); });

submitBtn.addEventListener("click", async () => {
  const u = usernameI.value.trim();
  const p = passwordI.value.trim();
  if (!u || !p) { errorEl.textContent = "Please fill all fields"; return; }
  submitBtn.disabled = true;
  errorEl.textContent = "";
  try {
    _mode === "login" ? await api.login(u, p) : await api.register(u, p);
    closeModal();
    renderAuthBar();
  } catch (err) {
    errorEl.textContent = err.message;
  } finally {
    submitBtn.disabled = false;
  }
});

[usernameI, passwordI].forEach((el) =>
  el.addEventListener("keydown", (e) => { if (e.key === "Enter") submitBtn.click(); })
);

if (switchLnk) switchLnk.addEventListener("click", () => openModal("register"));

/* ── Auth Bar ───────────────────────────────────────────────────────────── */
export function renderAuthBar() {
  const bar = document.getElementById("landing-auth-bar");
  if (!bar) return;
  if (api.isLoggedIn) {
    bar.innerHTML = `
      <div class="auth-bar-user">
        <span>👤 ${esc(api.currentUser.username)}</span>
        <button class="auth-bar-logout" id="auth-logout-btn">Logout</button>
      </div>`;
    document.getElementById("auth-logout-btn").addEventListener("click", () => {
      api.logout();
      renderAuthBar();
    });
  } else {
    bar.innerHTML = `
      <button class="auth-bar-btn login"    id="auth-login-btn">Login</button>
      <button class="auth-bar-btn register" id="auth-register-btn">Register</button>`;
    document.getElementById("auth-login-btn").addEventListener("click", () => openModal("login"));
    document.getElementById("auth-register-btn").addEventListener("click", () => openModal("register"));
  }
}

function esc(s) {
  return String(s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");
}

/* ── Init ───────────────────────────────────────────────────────────────── */
renderAuthBar();
window.addEventListener("auth-change", renderAuthBar);
