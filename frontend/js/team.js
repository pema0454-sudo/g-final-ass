/**
 * Waste cleaning team dashboard: full Nepal map of active reports, a
 * triage queue with Assign Truck / Mark Cleaned actions, and live stats.
 */

let teamMap, teamMarkers;
const STATUS_COLORS = { pending: "#b45309", assigned: "#1e40af", in_progress: "#5b21b6", cleaned: "#15803d" };
let currentFilter = "active";
let allReports = [];

function initTeamMap() {
  teamMap = L.map("teamMap").setView([28.3949, 84.124], 7);
  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    attribution: "&copy; OpenStreetMap contributors",
    maxZoom: 18,
  }).addTo(teamMap);
  teamMarkers = L.layerGroup().addTo(teamMap);
}

function plotReports(reports) {
  teamMarkers.clearLayers();
  reports.forEach((r) => {
    const color = STATUS_COLORS[r.status];
    L.circleMarker([r.lat, r.lng], { radius: 9, color, fillColor: color, fillOpacity: 0.85, weight: 2 })
      .bindPopup(
        `<strong>${r.municipality || "Unknown"} ${r.ward ? "Ward " + r.ward : ""}</strong><br>
         Urgency: ${r.urgency}<br>Status: ${r.status}<br>Reported by ${r.reporter_name}`
      )
      .addTo(teamMarkers);
  });
}

function queueCardHtml(r) {
  const date = new Date(r.created_at).toLocaleString("en-US", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
  const actions = [];
  if (r.status === "pending") {
    actions.push(`<input class="btn-sm" style="border-radius:8px;border:1.5px solid var(--border);padding:8px;width:90px" placeholder="Truck #" id="truck-${r.id}" />`);
    actions.push(`<button class="btn btn-secondary btn-sm" data-assign="${r.id}">🚛 Assign Truck</button>`);
  }
  if (r.status === "assigned" || r.status === "in_progress") {
    actions.push(`<button class="btn btn-primary btn-sm" data-clean="${r.id}">✅ Mark Cleaned</button>`);
  }
  return `
    <div class="queue-card reveal visible" data-report-card="${r.id}">
      <img src="${photoUrl(r.photo_url)}" alt="Waste report" loading="lazy" />
      <div class="loc" style="font-weight:700;font-size:0.92rem;">
        <span class="urgency-dot urgency-${r.urgency}"></span>${r.municipality || "Unknown area"}${r.ward ? " · Ward " + r.ward : ""}
      </div>
      <div class="meta" style="font-size:0.78rem;color:var(--muted);margin:4px 0 8px;">
        ${date} · Reported by ${r.reporter_name}
        ${r.description ? "<br>“" + r.description + "”" : ""}
      </div>
      <span class="status-badge status-${r.status}">${r.status.replace("_", " ")}</span>
      <div class="queue-card-actions">${actions.join("")}</div>
    </div>`;
}

function renderQueue() {
  const list = document.getElementById("teamQueue");
  const filtered = allReports.filter((r) => (currentFilter === "active" ? r.status !== "cleaned" : r.status === currentFilter));
  list.innerHTML = filtered.length
    ? filtered.map(queueCardHtml).join("")
    : `<div class="empty-state"><div class="em">🎉</div><p>Nothing here right now.</p></div>`;

  list.querySelectorAll("[data-assign]").forEach((btn) => btn.addEventListener("click", () => assignTruck(btn.dataset.assign)));
  list.querySelectorAll("[data-clean]").forEach((btn) => btn.addEventListener("click", () => markCleaned(btn.dataset.clean)));
}

async function assignTruck(reportId) {
  const input = document.getElementById(`truck-${reportId}`);
  const truckId = (input?.value || "").trim();
  if (!truckId) return showToast("Enter a truck number first", "error");
  try {
    await apiRequest(`/reports/${reportId}/status`, { method: "PATCH", body: { status: "assigned", truck_id: truckId } });
    showToast(`Truck ${truckId} dispatched 🚛`, "success");
    await refresh();
  } catch (err) {
    showToast(err.message, "error");
  }
}

async function markCleaned(reportId) {
  try {
    const data = await apiRequest(`/reports/${reportId}/status`, { method: "PATCH", body: { status: "cleaned" } });
    celebrate();
    showToast(`Marked cleaned! Reporter earned +${data.bonus_points_awarded} bonus points ✨`, "success");
    await refresh();
  } catch (err) {
    showToast(err.message, "error");
  }
}

function renderStats(stats) {
  document.getElementById("statTotal").textContent = stats.totals.total;
  document.getElementById("statPending").textContent = stats.totals.pending;
  document.getElementById("statProgress").textContent = stats.totals.assigned + stats.totals.in_progress;
  document.getElementById("statCleaned").textContent = stats.totals.cleaned;

  const wardEl = document.getElementById("wardChart");
  const max = Math.max(1, ...stats.by_ward.map((w) => w.count));
  wardEl.innerHTML = stats.by_ward.length
    ? stats.by_ward
        .map(
          (w) => `
    <div class="bar-row">
      <div class="bar-label"><span>${w.ward}</span><span>${w.count}</span></div>
      <div class="bar-track"><div class="bar-fill" style="width:${(w.count / max) * 100}%;background:var(--nepal-blue)"></div></div>
    </div>`
        )
        .join("")
    : `<p style="font-size:0.85rem;">No ward data yet.</p>`;
  requestAnimationFrame(() => wardEl.querySelectorAll(".bar-fill").forEach((b) => (b.style.width = b.style.width)));
}

async function refresh() {
  const [{ reports }, stats] = await Promise.all([apiRequest("/reports?limit=300"), apiRequest("/stats/overview")]);
  allReports = reports;
  plotReports(reports);
  renderQueue();
  renderStats(stats);
}

document.addEventListener("DOMContentLoaded", async () => {
  Auth.requireRole("team");
  initTeamMap();
  document.querySelectorAll(".filter-tab").forEach((tab) => {
    tab.addEventListener("click", () => {
      document.querySelectorAll(".filter-tab").forEach((t) => t.classList.remove("active"));
      tab.classList.add("active");
      currentFilter = tab.dataset.filter;
      renderQueue();
    });
  });
  try {
    await refresh();
  } catch (err) {
    showToast(err.message, "error");
  }
});
