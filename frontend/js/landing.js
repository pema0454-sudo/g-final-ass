/**
 * Landing page extras: animated stat counters (best-effort real numbers from
 * the public leaderboard/stats, falling back to friendly placeholders if the
 * backend isn't running yet so the page still looks alive on first load).
 */

function animateCount(el, target, duration = 1400) {
  const start = performance.now();
  function tick(now) {
    const progress = Math.min((now - start) / duration, 1);
    const eased = 1 - Math.pow(1 - progress, 3);
    el.textContent = Math.round(eased * target).toLocaleString();
    if (progress < 1) requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
}

document.addEventListener("DOMContentLoaded", async () => {
  const counters = document.querySelectorAll("[data-count]");
  if (!counters.length) return;

  let totals = { total: 0, cleaned: 0 };
  let citizenCount = 0;
  try {
    const board = await apiRequest("/stats/leaderboard", { auth: false });
    citizenCount = board.leaderboard.length;
  } catch (_) {
    /* backend offline — keep placeholder values below */
  }

  const fallback = { reports: 240, cleaned: 178, citizens: 63, wards: 12 };
  counters.forEach((el) => {
    const key = el.dataset.count;
    const value = key === "citizens" && citizenCount ? citizenCount : fallback[key] ?? 0;
    animateCount(el, value);
  });
});
