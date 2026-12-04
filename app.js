const API = "https://ramanan-ai-job-search-v24.ramanank333.workers.dev";
const GOOGLE_CLIENT_ID = "166818538446-p3bkblj4fvolo92pj4afhdld2q8jdamc.apps.googleusercontent.com";

const $ = (selector) => document.querySelector(selector);

let token = localStorage.getItem("ramanan_v24_token") || "";
let currentUser = JSON.parse(localStorage.getItem("ramanan_v24_user") || "null");
let applications = [];
let jobs = [];
let currentPage = "dashboard";

const escapeHTML = (value = "") =>
  String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);

function toast(message, type = "info") {
  const container = $("#toastContainer");
  if (!container) {
    alert(message);
    return;
  }

  const item = document.createElement("div");
  item.className = `toast ${type}`;
  item.textContent = message;
  container.appendChild(item);
  setTimeout(() => item.remove(), 3500);
}

async function apiRequest(path, options = {}) {
  const headers = {
    "Content-Type": "application/json",
    ...(options.headers || {})
  };

  if (token) headers.Authorization = `Bearer ${token}`;

  const response = await fetch(`${API}${path}`, {
    ...options,
    headers
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    if (response.status === 401) logout(false);
    throw new Error(data.error || data.message || `Request failed (${response.status})`);
  }

  return data;
}

function showLogin() {
  if ($("#loginScreen")) $("#loginScreen").hidden = false;
  if ($("#appContent")) $("#appContent").hidden = true;
}

function showApp() {
  if ($("#loginScreen")) $("#loginScreen").hidden = true;
  if ($("#appContent")) $("#appContent").hidden = false;

  if (currentUser) {
    const name = currentUser.name || "User";
    const email = currentUser.email || "";
    const picture = currentUser.picture || "";

    if ($("#userName")) $("#userName").textContent = name;
    if ($("#welcomeName")) $("#welcomeName").textContent = name.split(" ")[0];
    if ($("#userEmail")) $("#userEmail").textContent = email;
    if ($("#profileName")) $("#profileName").textContent = name;
    if ($("#profileEmail")) $("#profileEmail").textContent = email;

    if (picture) {
      if ($("#userAvatar")) $("#userAvatar").src = picture;
      if ($("#profilePicture")) {
        $("#profilePicture").src = picture;
        $("#profilePicture").hidden = false;
      }
    }

    if ($("#profileInitial")) {
      $("#profileInitial").textContent = name.charAt(0).toUpperCase();
    }
  }

  navigate("dashboard");
  loadApplications();
}

function initializeGoogleSignIn() {
  if (!window.google?.accounts?.id) {
    setTimeout(initializeGoogleSignIn, 500);
    return;
  }

  if (!GOOGLE_CLIENT_ID ||
      GOOGLE_CLIENT_ID === "PASTE_YOUR_GOOGLE_CLIENT_ID_HERE") {
    toast("Add your Google Client ID in app.js first.", "error");
    return;
  }

  google.accounts.id.initialize({
    client_id: GOOGLE_CLIENT_ID,
    callback: handleGoogleCredential
  });

  const button = $("#googleButton");
  if (button) {
    google.accounts.id.renderButton(button, {
      theme: "filled_black",
      size: "large",
      shape: "pill",
      text: "signin_with",
      width: 260
    });
  }
}

async function handleGoogleCredential(response) {
  try {
    toast("Signing in...");

    const data = await apiRequest("/login", {
      method: "POST",
      body: JSON.stringify({
        credential: response.credential
      })
    });

    if (!data.token) throw new Error("Login token was not returned.");

    token = data.token;
    currentUser = data.user || data.profile || null;

    localStorage.setItem("ramanan_v24_token", token);
    localStorage.setItem("ramanan_v24_user", JSON.stringify(currentUser));

    showApp();
    toast("Login successful!", "success");
  } catch (error) {
    toast(error.message, "error");
  }
}

function logout(showMessage = true) {
  token = "";
  currentUser = null;
  applications = [];
  jobs = [];

  localStorage.removeItem("ramanan_v24_token");
  localStorage.removeItem("ramanan_v24_user");

  if (window.google?.accounts?.id) {
    google.accounts.id.disableAutoSelect();
  }

  showLogin();

  if (showMessage) toast("Signed out successfully.");
}

function navigate(page) {
  currentPage = page;

  document.querySelectorAll("[data-page]").forEach((button) => {
    button.classList.toggle("active", button.dataset.page === page);
  });

  document.querySelectorAll(".page").forEach((section) => {
    section.hidden = section.id !== `${page}Page`;
  });

  const titles = {
    dashboard: "Dashboard",
    search: "Universal Job Search",
    applications: "Application Tracker",
    sources: "Job Sources",
    profile: "My Profile",
    settings: "Settings"
  };

  if ($("#pageTitle")) {
    $("#pageTitle").textContent = titles[page] || "Ramanan AI";
  }

  if ($("#sidebar")) $("#sidebar").classList.remove("open");
}

function setupNavigation() {
  document.querySelectorAll("[data-page]").forEach((button) => {
    button.addEventListener("click", () => navigate(button.dataset.page));
  });

  document.querySelectorAll("[data-go]").forEach((button) => {
    button.addEventListener("click", () => navigate(button.dataset.go));
  });

  $("#menuBtn")?.addEventListener("click", () => {
    $("#sidebar")?.classList.toggle("open");
  });

  $("#signoutBtn")?.addEventListener("click", () => logout());
  $("#settingsSignout")?.addEventListener("click", () => logout());
}

function getSearchValues() {
  return {
    keyword: $("#jobKeyword")?.value.trim() || "Accounts Payable",
    location: $("#jobLocation")?.value.trim() || "Chennai",
    days: $("#dateFilter")?.value || "7",
    experience: $("#experienceFilter")?.value || "all"
  };
}

async function searchJobs() {
  if (!token) return showLogin();

  const values = getSearchValues();
  const params = new URLSearchParams(values);

  if ($("#jobsList")) {
    $("#jobsList").innerHTML = "<p>Searching for jobs...</p>";
  }

  try {
    const data = await apiRequest(`/search?${params.toString()}`);

    jobs = Array.isArray(data.jobs) ? data.jobs : [];

    renderJobs();
    renderPortalLinks(data.portalSearches || {});

    if ($("#resultsSummary")) {
      $("#resultsSummary").textContent =
        `${jobs.length} job results found`;
    }

    if ($("#resultCount")) {
      $("#resultCount").textContent = jobs.length;
    }

    if ($("#jobsCount")) {
      $("#jobsCount").textContent = jobs.length;
    }

    toast("Job search completed.", "success");
  } catch (error) {
    if ($("#jobsList")) {
      $("#jobsList").innerHTML =
        `<p>${escapeHTML(error.message)}</p>`;
    }
    toast(error.message, "error");
  }
}

function renderJobs() {
  const container = $("#jobsList");
  if (!container) return;

  if (!jobs.length) {
    container.innerHTML = "<p>No jobs found. Try another keyword or location.</p>";
    return;
  }

  container.innerHTML = jobs.map((job) => {
    const id = escapeHTML(job.id || "");
    const company = escapeHTML(job.company || "Company not listed");
    const title = escapeHTML(job.title || "Job opening");
    const location = escapeHTML(job.location || "Location not available");
    const salary = escapeHTML(job.salary || "Salary not disclosed");
    const source = escapeHTML(job.source || "Job source");
    const date = job.date_posted
      ? escapeHTML(String(job.date_posted).slice(0, 10))
      : "Date not available";
    const url = safeURL(job.job_url);

    return `
      <article class="job-card">
        <div class="job-card-content">
          <span class="job-source">${source}</span>
          <h3>${title}</h3>
          <p>${company}</p>
          <p>${location}</p>
          <p>${salary}</p>
          <small>Posted: ${date}</small>
        </div>
        <div class="job-card-actions">
          ${url ? `<a href="${escapeHTML(url)}" target="_blank" rel="noopener noreferrer">Apply</a>` : ""}
          <button type="button" data-save-job="${id}" ${id ? "" : "disabled"}>
            Save Job
          </button>
        </div>
      </article>
    `;
  }).join("");

  container.querySelectorAll("[data-save-job]").forEach((button) => {
    button.addEventListener("click", () => saveJob(button.dataset.saveJob));
  });
}

function safeURL(value) {
  try {
    const url = new URL(value);
    if (url.protocol === "https:" || url.protocol === "http:") {
      return url.href;
    }
  } catch (_) {}
  return "";
}

async function saveJob(jobId) {
  if (!jobId) return;

  try {
    await apiRequest("/save-job", {
      method: "POST",
      body: JSON.stringify({ job_id: jobId })
    });

    toast("Job saved successfully.", "success");
    loadApplications();
  } catch (error) {
    toast(error.message, "error");
  }
}

function renderPortalLinks(links) {
  const container = $("#portalLinks");
  if (!container) return;

  const entries = Object.entries(links);

  if (!entries.length) {
    container.innerHTML = "<p>External job portal links are not available.</p>";
    return;
  }

  container.innerHTML = entries.map(([name, url]) => {
    const safe = safeURL(url);
    if (!safe) return "";

    return `<a href="${escapeHTML(safe)}" target="_blank" rel="noopener noreferrer">${escapeHTML(name)}</a>`;
  }).join("");
}

async function loadApplications() {
  if (!token) return;

  try {
    const data = await apiRequest("/applications");
    applications = Array.isArray(data.applications)
      ? data.applications
      : [];

    renderApplications();
    updateDashboardStats();
  } catch (error) {
    toast(error.message, "error");
  }
}

function renderApplications() {
  const container = $("#applicationsList");
  if (!container) return;

  const filter = $("#applicationStatusFilter")?.value || "all";

  const filtered = filter === "all"
    ? applications
    : applications.filter((app) => app.status === filter);

  if (!filtered.length) {
    container.innerHTML = "<p>No applications found.</p>";
    return;
  }

  const statuses = [
    "To review",
    "Applied",
    "Under review",
    "Interview",
    "Offer",
    "Rejected"
  ];

  container.innerHTML = filtered.map((app) => {
    const id = escapeHTML(app.id || "");
    const title = escapeHTML(app.title || "Job application");
    const company = escapeHTML(app.company || "Company");
    const status = statuses.includes(app.status) ? app.status : "To review";
    const url = safeURL(app.job_url);

    return `
      <article class="application-card">
        <h3>${title}</h3>
        <p>${company}</p>
        ${url ? `<a href="${escapeHTML(url)}" target="_blank" rel="noopener noreferrer">View Job</a>` : ""}
        <label>Status</label>
        <select data-app-status="${id}">
          ${statuses.map((s) =>
            `<option value="${escapeHTML(s)}" ${s === status ? "selected" : ""}>${escapeHTML(s)}</option>`
          ).join("")}
        </select>
      </article>
    `;
  }).join("");

  container.querySelectorAll("[data-app-status]").forEach((select) => {
    select.addEventListener("change", () => {
      updateApplicationStatus(select.dataset.appStatus, select.value);
    });
  });
}

async function updateApplicationStatus(id, status) {
  try {
    await apiRequest("/update-application", {
      method: "POST",
      body: JSON.stringify({ id, status })
    });

    toast("Application status updated.", "success");
    await loadApplications();
  } catch (error) {
    toast(error.message, "error");
  }
}

function updateDashboardStats() {
  const count = (status) =>
    applications.filter((app) => app.status === status).length;

  if ($("#applicationsCount")) {
    $("#applicationsCount").textContent = applications.length;
  }

  if ($("#interviewsCount")) {
    $("#interviewsCount").textContent = count("Interview");
  }

  if ($("#offersCount")) {
    $("#offersCount").textContent = count("Offer");
  }
}

function exportCSV() {
  if (!applications.length) {
    toast("No applications to export.", "error");
    return;
  }

  const columns = [
    "Company",
    "Job Title",
    "Status",
    "Date Applied",
    "Job URL",
    "Notes"
  ];

  const rows = applications.map((app) => [
    app.company,
    app.title,
    app.status,
    app.date_applied,
    app.job_url,
    app.notes
  ]);

  const csv = [columns, ...rows]
    .map((row) =>
      row.map((value) =>
        `"${String(value ?? "").replace(/"/g, '""')}"`
      ).join(",")
    )
    .join("\r\n");

  const blob = new Blob(["\uFEFF" + csv], {
    type: "text/csv;charset=utf-8;"
  });

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "Ramanan_AI_Applications.csv";
  link.click();
  URL.revokeObjectURL(url);

  toast("CSV exported successfully.", "success");
}

function setupEvents() {
  $("#jobSearchBtn")?.addEventListener("click", searchJobs);

  $("#quickSearchBtn")?.addEventListener("click", () => {
    navigate("search");

    if ($("#jobKeyword") && $("#quickKeyword")) {
      $("#jobKeyword").value = $("#quickKeyword").value;
    }

    if ($("#jobLocation") && $("#quickLocation")) {
      $("#jobLocation").value = $("#quickLocation").value;
    }

    searchJobs();
  });

  $("#applicationStatusFilter")?.addEventListener("change", renderApplications);
  $("#exportBtn")?.addEventListener("click", exportCSV);

  $("#jobKeyword")?.addEventListener("keydown", (event) => {
    if (event.key === "Enter") searchJobs();
  });

  $("#jobLocation")?.addEventListener("keydown", (event) => {
    if (event.key === "Enter") searchJobs();
  });
}

function startApp() {
  setupNavigation();
  setupEvents();
  initializeGoogleSignIn();

  if (token && currentUser) {
    showApp();
  } else {
    showLogin();
  }
}

document.addEventListener("DOMContentLoaded", startApp);
    
