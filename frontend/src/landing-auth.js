/* ═══════════════════════════════════════════════════════════════════════════
   LANDING PAGE — Auth bar + modal
   ═══════════════════════════════════════════════════════════════════════════ */
import { api } from "./api.js";

/* ── DOM refs ────────────────────────────────────────────────────────────── */
const overlay       = document.getElementById("auth-modal-overlay");
const closeBtn      = document.getElementById("auth-modal-close");
const titleEl       = document.getElementById("auth-modal-title");
const subtitleEl    = document.getElementById("auth-modal-subtitle");
const emailI        = document.getElementById("auth-email");
const usernameWrap  = document.getElementById("auth-field-username");
const usernameI     = document.getElementById("auth-username");
const passwordI     = document.getElementById("auth-password");
const pwHint        = document.getElementById("auth-pw-hint");
const errorEl       = document.getElementById("auth-error");
const submitBtn     = document.getElementById("auth-submit-btn");
const switchTxt     = document.getElementById("auth-switch-text");

let _mode = "login";

/* ── Modal open/close ────────────────────────────────────────────────────── */
export function openModal(mode) {
  _mode = mode || "login";
  const isRegister = _mode === "register";

  titleEl.textContent    = isRegister ? "Register" : "Login";
  subtitleEl.textContent = isRegister ? "Join the XRPL community" : "Welcome back, XRPL explorer";
  submitBtn.textContent  = isRegister ? "Create Account" : "Login";

  // Show username field only on register
  usernameWrap.style.display = isRegister ? "block" : "none";
  pwHint.style.display       = isRegister ? "block" : "none";

  switchTxt.innerHTML = isRegister
    ? 'Already have one? <a id="auth-switch-link">Login</a>'
    : 'No account? <a id="auth-switch-link">Register here</a>';
  document.getElementById("auth-switch-link").addEventListener("click", () =>
    openModal(_mode === "login" ? "register" : "login")
  );

  errorEl.textContent = "";
  emailI.value    = "";
  usernameI.value = "";
  passwordI.value = "";
  overlay.classList.add("open");
  emailI.focus();
}

function closeModal() { overlay.classList.remove("open"); }

closeBtn.addEventListener("click", closeModal);
overlay.addEventListener("click", (e) => { if (e.target === overlay) closeModal(); });

/* ── Client-side validation ──────────────────────────────────────────────── */
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function validateForm(email, uname, pass) {
  if (!email) return "Email is required";
  if (!EMAIL_RE.test(email)) return "Invalid email address";
  if (_mode === "register") {
    if (!uname) return "Username is required";
    if (uname.length < 3 || uname.length > 32) return "Username must be 3–32 characters";
    if (pass.length < 8) return "Password must be at least 8 characters";
    if (!/[A-Z]/.test(pass)) return "Password must contain at least one uppercase letter";
    if (!/[0-9]/.test(pass)) return "Password must contain at least one number";
    if (!/[!@#$%^&*\-_=+?.]/.test(pass)) return "Password must contain at least one special character (!@#$%^&*-_=+?.)";
  } else {
    if (!pass) return "Password is required";
  }
  return null;
}

/* Real-time password hint coloring in register mode */
passwordI.addEventListener("input", () => {
  if (_mode !== "register") return;
  const pass = passwordI.value;
  const ok =
    pass.length >= 8 &&
    /[A-Z]/.test(pass) &&
    /[0-9]/.test(pass) &&
    /[!@#$%^&*\-_=+?.]/.test(pass);
  pwHint.style.color = ok
    ? "rgba(0,255,179,0.7)"
    : "rgba(180,212,228,0.45)";
});

/* ── Submit ──────────────────────────────────────────────────────────────── */
submitBtn.addEventListener("click", async () => {
  const email = emailI.value.trim();
  const uname = usernameI.value.trim();
  const pass  = passwordI.value;

  const validationError = validateForm(email, uname, pass);
  if (validationError) { errorEl.textContent = validationError; return; }

  submitBtn.disabled  = true;
  errorEl.textContent = "";
  try {
    if (_mode === "login") {
      await api.login(email, pass);
    } else {
      await api.register(email, uname, pass);
    }
    closeModal();
    renderAuthBar();
  } catch (err) {
    errorEl.textContent = err.message;
  } finally {
    submitBtn.disabled = false;
  }
});

[emailI, usernameI, passwordI].forEach((el) =>
  el.addEventListener("keydown", (e) => { if (e.key === "Enter") submitBtn.click(); })
);

/* ── Auth Bar ────────────────────────────────────────────────────────────── */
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

/* ── Init — validate stored session against backend ─────────────────────── */
// auth-change listener must be registered before init() so renderAuthBar()
// fires correctly whether the session is kept or cleared.
window.addEventListener("auth-change", renderAuthBar);
api.init().then(() => renderAuthBar());
