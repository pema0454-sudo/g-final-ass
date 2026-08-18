/**
 * "Report Waste" page: photo capture/upload, GPS auto-detect or map-click
 * location picking (bounded to Nepal), ward selection, and submission.
 */

let reportMap, marker;
let selectedCoords = null;

const NEPAL_CENTER = [28.3949, 84.124];
const NEPAL_BOUNDS = L && L.latLngBounds ? L.latLngBounds([26.3, 80.0], [30.5, 88.25]) : null;

function initMap() {
  reportMap = L.map("map", { minZoom: 6, maxBoundsViscosity: 0.8 }).setView(NEPAL_CENTER, 7);
  if (NEPAL_BOUNDS) reportMap.setMaxBounds(NEPAL_BOUNDS.pad(0.1));
  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    attribution: "&copy; OpenStreetMap contributors",
    maxZoom: 18,
  }).addTo(reportMap);

  reportMap.on("click", (e) => setLocation(e.latlng.lat, e.latlng.lng));
}

function setLocation(lat, lng) {
  selectedCoords = { lat, lng };
  if (marker) reportMap.removeLayer(marker);
  marker = L.marker([lat, lng]).addTo(reportMap);
  reportMap.setView([lat, lng], Math.max(reportMap.getZoom(), 13));
  document.getElementById("coordsLabel").textContent = `📍 ${lat.toFixed(5)}, ${lng.toFixed(5)}`;
  document.getElementById("submitBtn").disabled = false;
}

function useMyLocation() {
  const btn = document.getElementById("locateBtn");
  if (!navigator.geolocation) {
    showToast("Geolocation isn't supported on this device — tap the map instead.", "error");
    return;
  }
  btn.disabled = true;
  btn.innerHTML = `<span class="spinner dark"></span> Locating…`;
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      const { latitude, longitude } = pos.coords;
      setLocation(latitude, longitude);
      btn.disabled = false;
      btn.innerHTML = "📍 Use My Current Location";
    },
    () => {
      showToast("Couldn't get your location — tap the map to drop a pin instead.", "error");
      btn.disabled = false;
      btn.innerHTML = "📍 Use My Current Location";
    },
    { enableHighAccuracy: true, timeout: 8000 }
  );
}

function initPhotoInput() {
  const input = document.getElementById("photoInput");
  const dropzone = document.getElementById("dropzone");
  const preview = document.getElementById("photoPreview");

  input.addEventListener("change", () => {
    const file = input.files[0];
    if (!file) return;
    if (file.size > 6 * 1024 * 1024) {
      showToast("Photo must be under 6 MB", "error");
      input.value = "";
      return;
    }
    const reader = new FileReader();
    reader.onload = (e) => {
      preview.src = e.target.result;
      preview.style.display = "block";
    };
    reader.readAsDataURL(file);
  });

  ["dragover", "dragleave", "drop"].forEach((evt) => {
    dropzone.addEventListener(evt, (e) => {
      e.preventDefault();
      dropzone.classList.toggle("dragover", evt === "dragover");
      if (evt === "drop" && e.dataTransfer.files.length) {
        input.files = e.dataTransfer.files;
        input.dispatchEvent(new Event("change"));
      }
    });
  });
}

function populateWards() {
  apiRequest("/wards", { auth: false })
    .then((data) => {
      const select = document.getElementById("wardSelect");
      const munSelect = document.getElementById("municipalitySelect");
      data.municipalities.forEach((m) => {
        const opt = document.createElement("option");
        opt.value = m.name;
        opt.textContent = m.name;
        opt.dataset.wardCount = m.wardCount;
        opt.dataset.center = JSON.stringify(m.center);
        munSelect.appendChild(opt);
      });
      munSelect.addEventListener("change", () => {
        const opt = munSelect.selectedOptions[0];
        select.innerHTML = '<option value="">Select ward…</option>';
        if (!opt || !opt.dataset.wardCount) return;
        for (let w = 1; w <= Number(opt.dataset.wardCount); w++) {
          const wOpt = document.createElement("option");
          wOpt.value = w;
          wOpt.textContent = `Ward ${w}`;
          select.appendChild(wOpt);
        }
        if (opt.dataset.center) {
          const [lat, lng] = JSON.parse(opt.dataset.center);
          reportMap.setView([lat, lng], 12);
        }
      });
    })
    .catch(() => {});
}

async function submitReport(e) {
  e.preventDefault();
  const btn = document.getElementById("submitBtn");
  const fileInput = document.getElementById("photoInput");

  if (!fileInput.files[0]) return showToast("Please add a photo of the waste", "error");
  if (!selectedCoords) return showToast("Please set a location on the map", "error");

  const fd = new FormData();
  fd.append("photo", fileInput.files[0]);
  fd.append("lat", selectedCoords.lat);
  fd.append("lng", selectedCoords.lng);
  fd.append("description", document.getElementById("descriptionInput").value.trim());
  fd.append("municipality", document.getElementById("municipalitySelect").value);
  fd.append("ward", document.getElementById("wardSelect").value);
  const urgency = document.querySelector('input[name="urgency"]:checked');
  fd.append("urgency", urgency ? urgency.value : "medium");

  btn.disabled = true;
  btn.innerHTML = `<span class="spinner"></span> Submitting…`;
  try {
    const data = await apiRequest("/reports", { method: "POST", isForm: true, body: fd });
    Auth.updateUser({ ...Auth.getUser(), points: (Auth.getUser().points || 0) + data.points_earned });
    celebrate();
    showToast(`Report submitted! You earned +${data.points_earned} points 🎉`, "success", 5000);
    setTimeout(() => (window.location.href = "dashboard.html"), 1600);
  } catch (err) {
    showToast(err.message, "error");
    btn.disabled = false;
    btn.innerHTML = "🚛 Submit Report";
  }
}

document.addEventListener("DOMContentLoaded", () => {
  Auth.requireRole("citizen");
  initMap();
  initPhotoInput();
  populateWards();
  document.getElementById("locateBtn").addEventListener("click", useMyLocation);
  document.getElementById("reportForm").addEventListener("submit", submitReport);
});
