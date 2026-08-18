/**
 * Citizen dashboard: profile summary, points/badge, personal stats, report
 * history list, and a mini Nepal map plotting only this user's reports.
 */

const BADGE_THRESHOLDS = [
  { min: 600, label: "Platinum Cleaner", emoji: "🏆" },
  { min: 300, label: "Gold Cleaner", emoji: "🥇" },
  { min: 100, label: "Silver Cleaner", emoji: "🥈" },
  { min: 0, label: "Bronze Cleaner", emoji: "🥉" },
];
function badgeFor(points) {
  return BADGE_THRESHOLDS.find((b) => points >= b.min);
}

function statusLabel(status) {
  return { pending: "Pending", assigned: "Truck Assigned", in_progress: "In Progress", cleaned: "Cleaned" }[status] || status;
}

function reportRowHtml(r) {
  const date = new Date(r.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  return `
    <div class="report-row reveal visible">
      <img class="report-thumb" src="${photoUrl(r.photo_url)}" alt="Waste report photo" loading="lazy" />
      <div class="report-info">
        <div class="loc"><span class="urgency-dot urgency-${r.urgency}"></span>${r.municipality || "Unknown area"}${r.ward ? " · " + r.ward : ""}</div>
        <div class="meta">${date} · +${r.points_awarded} pts${r.assigned_truck_id ? " · Truck " + r.assigned_truck_id : ""}</div>
      </div>
      <span class="status-badge status-${r.status}">${statusLabel(r.status)}</span>
    </div>`;
}

let miniMap, miniMarkers;
function initMiniMap(reports) {
  const mapEl = document.getElementById("miniMap");
  if (!mapEl || typeof L === "undefined") return;
  miniMap = L.map("miniMap", { scrollWheelZoom: false }).setView([28.3949, 84.1240], 7);
  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    attribution: "&copy; OpenStreetMap contributors",
    maxZoom: 18,
  }).addTo(miniMap);
  miniMarkers = L.layerGroup().addTo(miniMap);
  plotMiniMarkers(reports);
}

function plotMiniMarkers(reports) {
  if (!miniMarkers) return;
  miniMarkers.clearLayers();
  const bounds = [];
  reports.forEach((r) => {
    const color = { pending: "#b45309", assigned: "#1e40af", in_progress: "#5b21b6", cleaned: "#15803d" }[r.status];
    const marker = L.circleMarker([r.lat, r.lng], {
      radius: 8,
      color,
      fillColor: color,
      fillOpacity: 0.8,
      weight: 2,
    }).bindPopup(`<strong>${statusLabel(r.status)}</strong><br>${r.municipality || ""} ${r.ward || ""}`);
    miniMarkers.addLayer(marker);
    bounds.push([r.lat, r.lng]);
  });
  if (bounds.length) miniMap.fitBounds(bounds, { padding: [30, 30], maxZoom: 12 });
}

async function loadDashboard() {
  const user = Auth.getUser();
  document.getElementById("welcomeName").textContent = user.name.split(" ")[0];

  try {
    const fresh = await apiRequest("/auth/me");
    Auth.updateUser(fresh.user);
  } catch (_) { /* keep cached user if this fails */ }

  const current = Auth.getUser();
  const badge = badgeFor(current.points);
  document.getElementById("badgePill").textContent = `${badge.emoji} ${badge.label}`;
  document.getElementById("pointsStat").textContent = current.points;
  renderNavAuthState();

  const listEl = document.getElementById("reportList");
  listEl.innerHTML = `<div class="skeleton" style="height:64px;margin-bottom:12px;"></div>`.repeat(3);

  try {
    const { reports } = await apiRequest("/reports?mine=true");
    document.getElementById("totalStat").textContent = reports.length;
    document.getElementById("pendingStat").textContent = reports.filter((r) => r.status !== "cleaned").length;
    document.getElementById("cleanedStat").textContent = reports.filter((r) => r.status === "cleaned").length;

    listEl.innerHTML = reports.length
      ? reports.map(reportRowHtml).join("")
      : `<div class="empty-state"><div class="em">🌿</div><p>You haven't reported any waste yet.</p><a class="btn btn-primary" href="report.html">Report Your First Fohor</a></div>`;

    initMiniMap(reports);
  } catch (err) {
    listEl.innerHTML = `<div class="empty-state"><div class="em">⚠️</div><p>${err.message}</p></div>`;
  }
}

document.addEventListener("DOMContentLoaded", () => {
  Auth.requireRole("citizen");
  loadDashboard();
});
