/**
 * Public credit/recognition board — top contributing citizens by points.
 */

function initialOf(name) {
  return name.trim().charAt(0).toUpperCase();
}

async function loadLeaderboard() {
  const podiumEl = document.getElementById("podium");
  const listEl = document.getElementById("leaderList");
  try {
    const { leaderboard } = await apiRequest("/stats/leaderboard");
    if (!leaderboard.length) {
      listEl.innerHTML = `<div class="empty-state"><div class="em">🌱</div><p>No contributions yet — be the first!</p></div>`;
      return;
    }

    const [first, second, third, ...rest] = leaderboard;
    const podiumOrder = [second, first, third].filter(Boolean);
    podiumEl.innerHTML = podiumOrder
      .map((u, i) => {
        const place = u === first ? 1 : u === second ? 2 : 3;
        return `
        <div class="podium-place place-${place}">
          <div class="podium-avatar">${initialOf(u.name)}</div>
          <div style="font-weight:700;font-size:0.85rem;">${u.name}</div>
          <div style="font-size:0.75rem;color:var(--muted);">${u.points} pts</div>
          <div class="podium-block">#${place}</div>
        </div>`;
      })
      .join("");

    const rankedRest = leaderboard.slice(3);
    listEl.innerHTML = rankedRest.length
      ? rankedRest
          .map(
            (u, i) => `
      <div class="leader-row">
        <div class="leader-rank">#${i + 4}</div>
        <div class="podium-avatar" style="width:40px;height:40px;font-size:1rem;">${initialOf(u.name)}</div>
        <div style="flex:1;">
          <div style="font-weight:700;font-size:0.9rem;">${u.name}</div>
          <div style="font-size:0.76rem;color:var(--muted);">${u.badge}${u.ward ? " · " + u.ward : ""}</div>
        </div>
        <div style="font-weight:800;color:var(--green);">${u.points} pts</div>
      </div>`
          )
          .join("")
      : "";
  } catch (err) {
    listEl.innerHTML = `<div class="empty-state"><div class="em">⚠️</div><p>${err.message}</p></div>`;
  }
}

document.addEventListener("DOMContentLoaded", () => {
  Auth.requireAuth();
  loadLeaderboard();
});
