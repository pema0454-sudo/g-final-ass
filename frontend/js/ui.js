/**
 * Shared UI behaviour reused on every page: toast notifications, a tiny
 * confetti burst, 3D tilt-on-hover cards, scroll-reveal, mobile nav, and
 * navbar auth state. No external libraries — plain DOM + Canvas.
 */

// ---------------------------------- Toasts ----------------------------------
function ensureToastStack() {
  let stack = document.querySelector(".toast-stack");
  if (!stack) {
    stack = document.createElement("div");
    stack.className = "toast-stack";
    document.body.appendChild(stack);
  }
  return stack;
}

function showToast(message, type = "success", timeout = 4000) {
  const stack = ensureToastStack();
  const el = document.createElement("div");
  el.className = `toast ${type}`;
  el.innerHTML = `<span>${type === "success" ? "✅" : "⚠️"}</span><span>${message}</span>`;
  stack.appendChild(el);
  setTimeout(() => {
    el.style.opacity = "0";
    el.style.transform = "translateX(30px)";
    el.style.transition = "all 0.25s ease";
    setTimeout(() => el.remove(), 250);
  }, timeout);
}

// ---------------------------------- Confetti burst ----------------------------------
function celebrate() {
  let canvas = document.getElementById("confettiCanvas");
  if (!canvas) {
    canvas = document.createElement("canvas");
    canvas.id = "confettiCanvas";
    document.body.appendChild(canvas);
  }
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
  const ctx = canvas.getContext("2d");
  const colors = ["#dc143c", "#003893", "#16a34a", "#f5a623", "#22c55e"];
  const particles = Array.from({ length: 90 }, () => ({
    x: canvas.width / 2,
    y: canvas.height / 3,
    vx: (Math.random() - 0.5) * 14,
    vy: Math.random() * -12 - 4,
    size: Math.random() * 6 + 4,
    color: colors[Math.floor(Math.random() * colors.length)],
    rot: Math.random() * Math.PI,
    vrot: (Math.random() - 0.5) * 0.3,
    life: 0,
  }));

  let frame = 0;
  function tick() {
    frame++;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    let alive = false;
    for (const p of particles) {
      p.vy += 0.35; // gravity
      p.x += p.vx;
      p.y += p.vy;
      p.rot += p.vrot;
      p.life++;
      if (p.y < canvas.height + 20) alive = true;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      ctx.globalAlpha = Math.max(0, 1 - p.life / 90);
      ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.6);
      ctx.restore();
    }
    if (alive && frame < 120) requestAnimationFrame(tick);
    else ctx.clearRect(0, 0, canvas.width, canvas.height);
  }
  tick();
}

// ---------------------------------- 3D tilt cards ----------------------------------
function initTiltCards() {
  document.querySelectorAll(".tilt-card").forEach((card) => {
    card.addEventListener("mousemove", (e) => {
      const rect = card.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      const rotateX = ((y / rect.height) - 0.5) * -10;
      const rotateY = ((x / rect.width) - 0.5) * 10;
      card.style.transform = `perspective(700px) rotateX(${rotateX}deg) rotateY(${rotateY}deg) translateY(-4px)`;
    });
    card.addEventListener("mouseleave", () => {
      card.style.transform = "perspective(700px) rotateX(0) rotateY(0) translateY(0)";
    });
  });
}

// ---------------------------------- Scroll reveal ----------------------------------
function initScrollReveal() {
  const items = document.querySelectorAll(".reveal");
  if (!items.length) return;
  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add("visible");
          observer.unobserve(entry.target);
        }
      });
    },
    { threshold: 0.15 }
  );
  items.forEach((el) => observer.observe(el));
}

// ---------------------------------- Mobile nav toggle ----------------------------------
function initMobileNav() {
  const btn = document.querySelector(".hamburger");
  const links = document.querySelector(".nav-links");
  if (btn && links) {
    btn.addEventListener("click", () => links.classList.toggle("open"));
  }
}

// ---------------------------------- Navbar auth state ----------------------------------
function renderNavAuthState() {
  const user = typeof Auth !== "undefined" ? Auth.getUser() : null;
  const guestEls = document.querySelectorAll("[data-nav-guest]");
  const userEls = document.querySelectorAll("[data-nav-user]");
  const pointsEls = document.querySelectorAll("[data-nav-points]");
  const nameEls = document.querySelectorAll("[data-nav-name]");

  if (user) {
    guestEls.forEach((el) => (el.style.display = "none"));
    userEls.forEach((el) => (el.style.display = ""));
    pointsEls.forEach((el) => (el.textContent = `⭐ ${user.points ?? 0} pts`));
    nameEls.forEach((el) => (el.textContent = user.name.split(" ")[0]));
  } else {
    guestEls.forEach((el) => (el.style.display = ""));
    userEls.forEach((el) => (el.style.display = "none"));
  }

  document.querySelectorAll("[data-signout]").forEach((el) => {
    el.addEventListener("click", (e) => {
      e.preventDefault();
      Auth.signOut();
    });
  });
}

document.addEventListener("DOMContentLoaded", () => {
  initTiltCards();
  initScrollReveal();
  initMobileNav();
  renderNavAuthState();
});
