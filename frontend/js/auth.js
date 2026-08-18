/**
 * Login + signup form handling. Both pages include this file; each hooks
 * into whichever form actually exists on the page.
 */

function showAuthError(msg) {
  const el = document.getElementById("authError");
  if (!el) return;
  el.textContent = msg;
  el.classList.add("show");
}
function hideAuthError() {
  const el = document.getElementById("authError");
  if (el) el.classList.remove("show");
}
function setBtnLoading(btn, loading, label) {
  btn.disabled = loading;
  btn.innerHTML = loading ? `<span class="spinner"></span> Please wait…` : label;
}

document.addEventListener("DOMContentLoaded", () => {
  // If already logged in, skip straight to the right dashboard.
  if (typeof Auth !== "undefined" && Auth.isLoggedIn()) {
    const user = Auth.getUser();
    if (document.getElementById("loginForm") || document.getElementById("signupForm")) {
      window.location.href = user?.role === "team" ? "team.html" : "dashboard.html";
    }
  }

  // -------------------- Login --------------------
  const loginForm = document.getElementById("loginForm");
  if (loginForm) {
    loginForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      hideAuthError();
      const btn = loginForm.querySelector("button[type=submit]");
      setBtnLoading(btn, true, "Log In");
      try {
        const data = await apiRequest("/auth/login", {
          method: "POST",
          auth: false,
          body: {
            email: loginForm.email.value.trim(),
            password: loginForm.password.value,
          },
        });
        Auth.save(data.token, data.user);
        window.location.href = data.user.role === "team" ? "team.html" : "dashboard.html";
      } catch (err) {
        showAuthError(err.message);
        setBtnLoading(btn, false, "Log In");
      }
    });
  }

  // -------------------- Signup --------------------
  const signupForm = document.getElementById("signupForm");
  if (signupForm) {
    let role = "citizen";
    document.querySelectorAll(".role-toggle button").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.querySelectorAll(".role-toggle button").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        role = btn.dataset.role;
        document.getElementById("teamCodeField").classList.toggle("show", role === "team");
      });
    });

    // Populate ward/municipality dropdown from the backend.
    apiRequest("/wards", { auth: false })
      .then((data) => {
        const select = document.getElementById("wardSelect");
        if (!select) return;
        data.municipalities.forEach((m) => {
          for (let w = 1; w <= m.wardCount; w++) {
            const opt = document.createElement("option");
            opt.value = `${m.name} - Ward ${w}`;
            opt.textContent = `${m.name} — Ward ${w}`;
            select.appendChild(opt);
          }
        });
      })
      .catch(() => {}); // non-critical; form still works without it

    signupForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      hideAuthError();
      const btn = signupForm.querySelector("button[type=submit]");

      if (signupForm.password.value !== signupForm.confirmPassword.value) {
        showAuthError("Passwords do not match");
        return;
      }

      setBtnLoading(btn, true, "Create Account");
      try {
        const data = await apiRequest("/auth/signup", {
          method: "POST",
          auth: false,
          body: {
            name: signupForm.name.value.trim(),
            email: signupForm.email.value.trim(),
            password: signupForm.password.value,
            ward: signupForm.wardSelect ? signupForm.wardSelect.value : "",
            team_code: role === "team" ? signupForm.teamCode.value.trim() : "",
          },
        });
        Auth.save(data.token, data.user);
        window.location.href = data.user.role === "team" ? "team.html" : "dashboard.html";
      } catch (err) {
        showAuthError(err.message);
        setBtnLoading(btn, false, "Create Account");
      }
    });
  }
});
