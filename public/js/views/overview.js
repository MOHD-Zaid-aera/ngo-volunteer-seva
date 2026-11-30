// views/overview.js
window.App = window.App || {};
App.views = App.views || {};

App.views.overview = {
  async render(root) {
    root.innerHTML = `
      <div class="loading-state"><div class="spinner"></div><p>Loading…</p></div>`;
    const [stats, tasks] = await Promise.all([
      App.api.get("/api/stats"),
      App.api.get("/api/tasks"),
    ]);
    const upcoming = tasks
      .filter((t) => t.status !== "completed" && t.status !== "cancelled" && new Date(t.startDate) >= new Date())
      .slice(0, 3);

    const activityIcon = {
      registration: App.icon("userPlus"),
      assignment: App.icon("userPlus"),
      task: App.icon("clipboard"),
      participation: App.icon("check"),
    };

    root.innerHTML = `
      ${this.hero()}
      <section class="stat-grid" aria-label="Key statistics">
        ${this.statCard("primary", App.icon("users"), "Active Volunteers", stats.activeVolunteers, `${stats.pendingVolunteers} pending approval`)}
        ${this.statCard("amber", App.icon("clipboard"), "Open Opportunities", stats.openTasks, `${stats.upcomingTasks} upcoming this period`)}
        ${this.statCard("teal", App.icon("clock"), "Hours Served", Math.round(stats.totalHours), `${stats.attendanceRate}% attendance rate`)}
        ${this.statCard("violet", App.icon("calendar"), "Tasks Completed", stats.completedTasks, `${stats.totalAssignments} total assignments`)}
      </section>

      <div class="overview-grid">
        <section class="card">
          <div class="card-header is-row">
            <div>
              <div class="card-title">${App.icon("calendar")} Upcoming Opportunities</div>
              <div class="card-subtitle">Tasks needing volunteers soon</div>
            </div>
            <button class="btn btn-ghost btn-sm" data-nav="tasks">View all ${App.icon("arrow")}</button>
          </div>
          <div class="card-body" id="upcoming-list">
            ${upcoming.length === 0
              ? App.emptyState({ title: "No upcoming opportunities" })
              : upcoming.map((t) => this.upcomingItem(t)).join("")}
          </div>
        </section>

        <section class="card">
          <div class="card-header">
            <div class="card-title">${App.icon("activity")} Recent Activity</div>
            <div class="card-subtitle">Latest across the platform</div>
          </div>
          <div class="card-body">
            <ol class="activity-list scroll-area">
              ${stats.recentActivity.map((a) => `
                <li class="activity-item">
                  <span class="activity-icon">${activityIcon[a.type] || App.icon("activity")}</span>
                  <div class="activity-text">
                    <div>${App.escape(a.message)}</div>
                    <div class="text-muted">${App.fmtRelative(a.at)}</div>
                  </div>
                </li>`).join("")}
            </ol>
          </div>
        </section>
      </div>

      ${this.howItWorks()}
    `;

    root.querySelectorAll("[data-nav]").forEach((b) => b.addEventListener("click", () => App.store.navigate(b.dataset.nav)));
    root.querySelectorAll("[data-task]").forEach((b) => b.addEventListener("click", () => App.store.selectTask(b.dataset.task)));
  },

  hero() {
    return `
      <section class="hero">
        <div class="hero-pattern"></div>
        <div class="hero-content">
          <span class="hero-pill">${App.icon("sparkles")} Volunteer Management Platform</span>
          <h2 class="hero-title">Empowering communities through organised volunteering</h2>
          <p class="hero-text">SevaConnect helps NGOs recruit, schedule and manage volunteers end-to-end — from registration and skill-matched task allocation to participation tracking and impact reporting.</p>
          <div class="hero-actions">
            <button class="btn btn-primary btn-lg" data-nav="volunteers">${App.icon("userPlus")} Register a Volunteer</button>
            <button class="btn btn-outline btn-lg" data-nav="tasks">${App.icon("clipboard")} Browse Opportunities</button>
          </div>
        </div>
      </section>`;
  },

  statCard(accent, icon, label, value, sub) {
    return `
      <div class="stat-card card">
        <div class="stat-icon accent-${accent}">${icon}</div>
        <div class="stat-body">
          <div class="stat-label">${App.escape(label)}</div>
          <div class="stat-value">${value}</div>
          <div class="stat-sub">${App.escape(sub || "")}</div>
        </div>
      </div>`;
  },

  upcomingItem(t) {
    const d = new Date(t.startDate);
    return `
      <button class="upcoming-item" data-task="${t.id}">
        <div class="upcoming-date">
          <span>${d.toLocaleString("en-US", { month: "short" })}</span>
          <strong>${d.getDate()}</strong>
        </div>
        <div class="upcoming-info">
          <div class="upcoming-title">${App.escape(t.title)} ${App.categoryBadge(t.category)}</div>
          <div class="upcoming-meta">${App.escape(t.location || "")} · ${App.fmtDate(t.startDate)} · ${t.requiredSkills.length ? "Needs: " + t.requiredSkills.join(", ") : "Open to all"}</div>
          <div class="upcoming-progress">${App.slotProgress(t.acceptedCount, t.requiredVolunteers)}</div>
        </div>
        ${App.icon("arrow")}
      </button>`;
  },

  howItWorks() {
    const steps = [
      { icon: App.icon("userPlus"), title: "1. Register", text: "Volunteers sign up with skills, interests and availability. Coordinators approve profiles." },
      { icon: App.icon("check"), title: "2. Allocate & Schedule", text: "Create opportunities, match volunteers by skill and availability, and publish a shared schedule." },
      { icon: App.icon("trend"), title: "3. Track & Report", text: "Log attendance and hours, gather feedback, and measure community impact over time." },
    ];
    return `
      <section>
        ${App.pageHeader({ title: "How SevaConnect works", description: "A complete digital mechanism for volunteer-driven impact.", iconSvg: App.icon("heart") })}
        <div class="how-grid">
          ${steps.map((s) => `
            <div class="card">
              <div class="how-icon">${s.icon}</div>
              <div class="how-title">${App.escape(s.title)}</div>
              <div class="how-text">${App.escape(s.text)}</div>
            </div>`).join("")}
        </div>
      </section>`;
  },
};
