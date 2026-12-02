// Public landing page and opportunity browser.
window.App = window.App || {};
App.views = App.views || {};

App.views["public-home"] = {
  async render(root) {
    const [stats, opportunities] = await Promise.all([
      App.api.get("/api/public/stats"),
      App.api.get("/api/public/opportunities"),
    ]);
    root.innerHTML = `
      <section class="public-hero">
        <div class="public-hero-copy">
          <span class="hero-pill"><span class="live-dot" aria-hidden="true"></span>${App.icon("heart")} Small acts. Real community impact.</span>
          <h1 class="public-hero-title">Give your time.<br><span>Grow your community.</span></h1>
          <p class="public-hero-text">Find meaningful local volunteer opportunities, share your skills, and help make a difference — one day at a time.</p>
          <div class="hero-search-bar">
            <span class="hero-search-icon">${App.icon("search")}</span>
            <input class="hero-search-input" id="hero-search" type="search" placeholder="Search opportunities, causes, cities…" aria-label="Search opportunities" />
            <button class="btn btn-primary hero-search-btn" id="hero-search-btn">Search</button>
          </div>
          <div class="hero-actions">
            <button class="btn btn-primary btn-lg hero-cta-pulse" id="public-join">${App.icon("userPlus")} Join as a volunteer</button>
            <button class="btn btn-outline btn-lg" id="browse-opportunities">${App.icon("arrow")} Explore opportunities</button>
          </div>
          <p class="public-privacy-note">Your contact details are only visible to the organization's admins.</p>
        </div>
        <div class="public-hero-art" aria-hidden="true">
          <span class="hero-orb hero-orb-1"></span>
          <span class="hero-orb hero-orb-2"></span>
          <span class="hero-sparkle hero-sparkle-1">✦</span>
          <span class="hero-sparkle hero-sparkle-2">♥</span>
          <span class="hero-sparkle hero-sparkle-3">✦</span>
          <div class="public-sun"></div><div class="public-art-heart">${App.icon("heart")}</div>
          <div class="public-art-caption">Better together</div>
        </div>
      </section>
      <section class="stat-grid public-stat-grid" aria-label="Community impact">
        ${this.statCard(App.icon("users"), "Active volunteers", stats.activeVolunteers)}
        ${this.statCard(App.icon("clipboard"), "Open opportunities", stats.openOpportunities)}
        ${this.statCard(App.icon("clock"), "Hours served", stats.hoursServed)}
        ${this.statCard(App.icon("check"), "Tasks completed", stats.tasksCompleted)}
      </section>
      ${this.howItWorksSection()}
      ${this.causesSection()}
      <section class="public-section">
        <div class="public-section-heading">
          <div><span class="public-eyebrow">MAKE A DIFFERENCE</span><h2>Opportunities to get involved</h2>
          <p>Find a cause that matters to you and take the first step.</p></div>
          <button class="btn btn-outline" id="all-opportunities">View all opportunities ${App.icon("arrow")}</button>
        </div>
        <div class="public-opportunity-grid">
          ${opportunities.slice(0, 3).map((task) => this.opportunityCard(task)).join("") ||
            App.emptyState({ title: "New opportunities are on the way", description: "Please check back soon." })}
        </div>
      </section>
      ${this.testimonialsSection()}
      ${this.faqSection()}
      <section class="public-bottom-cta">
        <div><span class="public-eyebrow">YOUR COMMUNITY NEEDS YOU</span><h2>Ready to lend a hand?</h2>
        <p>Create a volunteer account to get started. It only takes a moment.</p></div>
        <button class="btn btn-primary btn-lg" id="bottom-join">Sign up to volunteer ${App.icon("arrow")}</button>
      </section>`;

    const joinAction = () => {
      if (App.session.role === "volunteer") App.store.navigate("volunteer-profile");
      else if (App.session.role === "admin") App.store.navigate("overview");
      else App.openAuthModal("volunteer", "register");
    };
    root.querySelector("#public-join").addEventListener("click", joinAction);
    root.querySelector("#bottom-join").addEventListener("click", joinAction);
    root.querySelector("#browse-opportunities").addEventListener("click", () => App.store.navigate("public-opportunities"));
    root.querySelector("#all-opportunities").addEventListener("click", () => App.store.navigate("public-opportunities"));

    // Hero search
    const heroSearchFn = () => {
      const q = root.querySelector("#hero-search").value.trim();
      App.store.navigate("public-opportunities");
      setTimeout(() => {
        const searchEl = document.getElementById("public-search");
        if (searchEl && q) { searchEl.value = q; searchEl.dispatchEvent(new Event("input")); }
      }, 150);
    };
    root.querySelector("#hero-search-btn").addEventListener("click", heroSearchFn);
    root.querySelector("#hero-search").addEventListener("keydown", (e) => { if (e.key === "Enter") heroSearchFn(); });

    root.querySelectorAll("[data-public-task]").forEach((button) => {
      button.addEventListener("click", () => this.openOpportunity(button.dataset.publicTask, opportunities));
    });

    // Cause filter chips
    root.querySelectorAll("[data-cause-filter]").forEach((btn) => {
      btn.addEventListener("click", () => {
        App.store.navigate("public-opportunities");
        setTimeout(() => {
          const catEl = document.getElementById("public-category");
          if (catEl) { catEl.value = btn.dataset.causeFilter; catEl.dispatchEvent(new Event("change")); }
        }, 150);
      });
    });

    // FAQ accordion
    root.querySelectorAll(".faq-item button").forEach((btn) => {
      btn.addEventListener("click", () => {
        const item = btn.closest(".faq-item");
        const isOpen = item.classList.contains("open");
        root.querySelectorAll(".faq-item").forEach((i) => i.classList.remove("open"));
        if (!isOpen) item.classList.add("open");
      });
    });

    // Share buttons
    root.querySelectorAll("[data-share-task]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const title = btn.dataset.shareTask;
        if (navigator.share) {
          navigator.share({ title: `Volunteer opportunity: ${title}`, url: location.href });
        } else {
          navigator.clipboard?.writeText(location.href);
          App.toastSuccess("Link copied to clipboard!");
        }
      });
    });
  },

  howItWorksSection() {
    const steps = [
      { icon: App.icon("userPlus"), num: "1", title: "Create your profile", desc: "Register in under 2 minutes — share your skills, availability, and location." },
      { icon: App.icon("search"), num: "2", title: "Find an opportunity", desc: "Browse open volunteer roles filtered by cause, date, or city — pick what excites you." },
      { icon: App.icon("check"), num: "3", title: "Make an impact", desc: "Show up, contribute your time, and get your hours & certificate automatically." },
    ];
    return `<section class="how-it-works-section">
      <div class="public-section-heading" style="justify-content:center;text-align:center;flex-direction:column;align-items:center;">
        <span class="public-eyebrow">HOW IT WORKS</span>
        <h2>Volunteering made simple</h2>
        <p>Three easy steps to start making a real difference in your community.</p>
      </div>
      <div class="how-it-works-grid">
        ${steps.map((s) => `
          <article class="how-step card hoverable">
            <div class="how-step-num">${App.escape(s.num)}</div>
            <div class="how-step-icon">${s.icon}</div>
            <h3>${App.escape(s.title)}</h3>
            <p>${App.escape(s.desc)}</p>
          </article>`).join("")}
      </div>
    </section>`;
  },

  causesSection() {
    const causes = [
      { label: "Education", emoji: "📚", color: "sky" },
      { label: "Environment", emoji: "🌱", color: "success" },
      { label: "Health", emoji: "❤️‍🩹", color: "rose" },
      { label: "Relief", emoji: "🤝", color: "orange" },
      { label: "Community", emoji: "🏘️", color: "violet" },
      { label: "Animal Welfare", emoji: "🐾", color: "amber" },
    ];
    return `<section class="causes-section">
      <div class="public-section-heading" style="justify-content:center;text-align:center;flex-direction:column;align-items:center;">
        <span class="public-eyebrow">CAUSES WE SUPPORT</span>
        <h2>Find your cause</h2>
        <p>Tap a cause to explore matching volunteer opportunities.</p>
      </div>
      <div class="causes-grid">
        ${causes.map((c) => `
          <button class="cause-tile cause-tile-${App.escape(c.color)}" data-cause-filter="${App.escape(c.label)}" aria-label="Browse ${App.escape(c.label)} opportunities">
            <span class="cause-emoji" aria-hidden="true">${c.emoji}</span>
            <span>${App.escape(c.label)}</span>
          </button>`).join("")}
      </div>
    </section>`;
  },

  testimonialsSection() {
    const items = [
      { name: "Priya Nair", city: "Kochi", quote: "Joining the health camp changed my perspective. Seeing 200 patients get care they couldn't afford was life-changing.", initials: "PN", hours: "8h served" },
      { name: "Aarav Sharma", city: "Pune", quote: "SevaConnect made it so easy to find tutoring slots that fit my weekend schedule. The kids' smiles are priceless.", initials: "AS", hours: "5h served" },
      { name: "Meera Joshi", city: "Pune", quote: "Cooking for the community kitchen was just the beginning — now I'm coordinating my whole housing society!", initials: "MJ", hours: "4h served" },
    ];
    return `<section class="testimonials-section">
      <div class="public-section-heading" style="justify-content:center;text-align:center;flex-direction:column;align-items:center;">
        <span class="public-eyebrow">VOLUNTEER STORIES</span>
        <h2>Voices from the community</h2>
        <p>Hear from people who chose to show up — and what it meant to them.</p>
      </div>
      <div class="testimonials-grid">
        ${items.map((t) => `
          <article class="testimonial-card card">
            <div class="testimonial-stars">${"★".repeat(5)}</div>
            <blockquote class="testimonial-quote">"${App.escape(t.quote)}"</blockquote>
            <footer class="testimonial-footer">
              <span class="avatar" style="background:var(--primary-soft);color:var(--primary);font-size:0.8rem;width:36px;height:36px;">${App.escape(t.initials)}</span>
              <div>
                <strong>${App.escape(t.name)}</strong>
                <p class="text-muted" style="font-size:0.8rem">${App.escape(t.city)} · ${App.escape(t.hours)}</p>
              </div>
            </footer>
          </article>`).join("")}
      </div>
    </section>`;
  },

  faqSection() {
    const faqs = [
      { q: "Who can volunteer with SevaConnect?", a: "Anyone 16 years or older with a willingness to contribute. We welcome students, working professionals, retirees, and corporate teams." },
      { q: "Is there a minimum commitment?", a: "No. Each opportunity lists its own hours. Some are as short as 2 hours; others may run over a weekend. You choose what fits your schedule." },
      { q: "How are my volunteer hours tracked?", a: "Admins log your attendance and hours after each event. These appear instantly on your volunteer profile and count towards your impact total." },
      { q: "Will I get a certificate for my service?", a: "Yes! You can download a personalized volunteer certificate from your profile once hours are recorded for a completed opportunity." },
      { q: "Can I volunteer as a corporate group?", a: "Absolutely. Contact us at hello@sevaconnect.org to arrange a group registration and customised CSR volunteering experience." },
      { q: "What if I need to cancel?", a: "Life happens. Contact the event organizer as early as possible through the opportunity page so the team can find a replacement." },
    ];
    return `<section class="faq-section">
      <div class="public-section-heading" style="justify-content:center;text-align:center;flex-direction:column;align-items:center;">
        <span class="public-eyebrow">FREQUENTLY ASKED</span>
        <h2>Got questions?</h2>
        <p>Everything you need to know before you start volunteering.</p>
      </div>
      <div class="faq-list">
        ${faqs.map((f, i) => `
          <div class="faq-item${i === 0 ? " open" : ""}">
            <button class="faq-question" aria-expanded="${i === 0}" type="button">
              <span>${App.escape(f.q)}</span>
              <span class="faq-chevron" aria-hidden="true"></span>
            </button>
            <div class="faq-answer"><p>${App.escape(f.a)}</p></div>
          </div>`).join("")}
      </div>
    </section>`;
  },

  statCard(icon, label, value) {
    return `<article class="card public-stat-card"><span class="public-stat-icon">${icon}</span>
      <div class="public-stat-copy"><span class="public-stat-value">${Number(value) || 0}</span>
      <span class="public-stat-label">${App.escape(label)}</span></div></article>`;
  },

  opportunityCard(task) {
    const placesLeft = Math.max(0, Number(task.requiredVolunteers || 0) - Number(task.assignedCount || 0));
    const daysUntil = Math.ceil((new Date(task.startDate) - Date.now()) / 86400000);
    const countdownBadge = daysUntil > 0 && daysUntil <= 14
      ? `<span class="countdown-badge">${App.icon("clock")} ${daysUntil === 1 ? "Tomorrow!" : `In ${daysUntil} days`}</span>`
      : "";
    return `<article class="card public-opportunity-card">
      <div class="public-opportunity-top">${App.categoryBadge(task.category)}${App.taskStatusBadge(task.status)}${countdownBadge}</div>
      <h3>${App.escape(task.title)}</h3>
      <p class="public-opportunity-description">${App.escape(task.description || "Join the team and help make a difference.")}</p>
      <div class="public-opportunity-meta">
        <span>${App.icon("calendar")}${App.escape(App.fmtDate(task.startDate))}</span>
        <span>${App.icon("pin")}${App.escape(task.location || "Location shared after signup")}</span>
        <span>${App.icon("users")}${placesLeft ? `${placesLeft} ${placesLeft === 1 ? "place" : "places"} left` : "Full"}</span>
      </div>
      <div class="opp-card-actions">
        <button class="btn btn-outline w-full" data-public-task="${App.escape(task.id)}">View details ${App.icon("arrow")}</button>
        <button class="btn btn-ghost btn-icon opp-share-btn" data-share-task="${App.escape(task.title)}" title="Share this opportunity" aria-label="Share">
          <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><path d="M18 16.1c-.8 0-1.4.3-1.9.8l-6.9-4c.1-.3.1-.5.1-.8 0-.3 0-.6-.1-.8l6.8-3.9c.5.5 1.2.8 1.9.8 1.7 0 3-1.3 3-3S19.7 2 18 2s-3 1.3-3 3c0 .3 0 .6.1.8L8.3 9.8C7.8 9.3 7.1 9 6.4 9c-1.7 0-3 1.3-3 3s1.3 3 3 3c.7 0 1.4-.3 1.9-.8l6.9 4c-.1.2-.1.4-.1.7 0 1.6 1.3 2.9 2.9 2.9s2.9-1.3 2.9-2.9-1.3-2.9-2.9-2.9z"/></svg>
        </button>
      </div>
    </article>`;
  },

  openOpportunity(id, tasks) {
    const task = tasks.find((item) => item.id === id);
    if (!task) return;
    const hasSpace = ["open", "ongoing"].includes(task.status)
      && Number(task.assignedCount || 0) < Number(task.requiredVolunteers || 0);
    const placesLeft = Math.max(0, Number(task.requiredVolunteers || 0) - Number(task.assignedCount || 0));
    App.openModal({
      title: task.title,
      size: "lg",
      body: `<div class="public-opportunity-top">${App.categoryBadge(task.category)}${App.taskStatusBadge(task.status)}</div>
        <p>${App.escape(task.description || "Join the team and help make a difference.")}</p>
        <div class="public-detail-list">
          <p><strong>Date:</strong> ${App.escape(App.fmtDateTime(task.startDate))}</p>
          <p><strong>Location:</strong> ${App.escape(task.location || "Shared after signup")}</p>
          <p><strong>Volunteers:</strong> ${Number(task.assignedCount) || 0} of ${Number(task.requiredVolunteers) || 0} places filled</p>
          <p>${hasSpace
            ? `<strong>${placesLeft} ${placesLeft === 1 ? "place" : "places"} available.</strong>`
            : "<strong>This opportunity is full.</strong> Ask an administrator to add places and reopen it."}</p>
          <p><strong>Skills:</strong> ${task.requiredSkills?.length ? task.requiredSkills.map(App.escape).join(", ") : "Everyone is welcome"}</p>
        </div>`,
      footer: `<button class="btn btn-outline" data-close>Close</button><button class="btn btn-primary" id="details-join" ${hasSpace ? "" : "disabled"}>${hasSpace ? `${App.icon("userPlus")} Join this opportunity` : "Full — ask to reopen"}</button>`,
    });
    const modal = document.querySelector("#modal-root .modal-overlay:last-child");
    modal.querySelector("#details-join").addEventListener("click", async (event) => {
      const button = event.currentTarget;
      if (App.session.role !== "volunteer") {
        const selectedTaskId = task.id;
        modal.querySelector("[data-close]").click();
        App.openAuthModal("volunteer", "register", { taskId: selectedTaskId, taskTitle: task.title });
        return;
      }
      button.disabled = true;
      try {
        await App.api.post("/api/auth/me/assignments", { taskId: task.id });
        modal.querySelector("[data-close]").click();
        App.toastSuccess(`You joined ${task.title}`);
        App.store.set({ view: "volunteer-profile" });
      } catch {
        button.disabled = false;
      }
    });
  },
};

App.views["public-opportunities"] = {
  async render(root) {
    root.innerHTML = `
      ${App.pageHeader({
        title: "Volunteer opportunities",
        description: "Explore open community events and find a way to help.",
        iconSvg: App.icon("clipboard"),
        action: `<button class="btn btn-primary" id="opportunities-join">${App.icon("userPlus")} Join as a volunteer</button>`,
      })}
      <div class="filter-bar public-filter">
        <div class="search-wrap">${App.icon("search")}<input class="form-input" id="public-search" type="search" placeholder="Search opportunities, causes, or locations..." /></div>
        <select class="form-select" id="public-category" aria-label="Filter opportunities by category">
          <option value="">All opportunity types</option>
        </select>
        <select class="form-select" id="public-sort" aria-label="Sort opportunities">
          <option value="date">Soonest first</option>
          <option value="spots">Most spots left</option>
          <option value="az">A to Z</option>
        </select>
      </div>
      <div class="public-opportunity-grid" id="public-opportunities-list"><div class="loading-state"><div class="spinner"></div><p>Loading opportunities…</p></div></div>`;
    root.querySelector("#opportunities-join").addEventListener("click", () => {
      if (App.session.role === "volunteer") App.store.navigate("volunteer-profile");
      else App.openAuthModal("volunteer", "register");
    });
    const categories = await App.api.get("/api/public/categories");
    const categorySelect = root.querySelector("#public-category");
    categorySelect.insertAdjacentHTML("beforeend", categories.map((category) =>
      `<option value="${App.escape(category)}">${App.escape(category)}</option>`
    ).join(""));
    const getSort = () => root.querySelector("#public-sort").value;
    const reload = () => this.load(root, root.querySelector("#public-search").value.trim(), categorySelect.value, getSort());
    root.querySelector("#public-search").addEventListener("input", () => { clearTimeout(this.timer); this.timer = setTimeout(reload, 200); });
    categorySelect.addEventListener("change", reload);
    root.querySelector("#public-sort").addEventListener("change", reload);
    await this.load(root, "", "", "date");
  },

  async load(root, query, category, sort = "date") {
    const list = root.querySelector("#public-opportunities-list");
    if (!list) return;
    let opportunities = await App.api.get(`/api/public/opportunities?q=${encodeURIComponent(query)}&category=${encodeURIComponent(category)}`);
    if (sort === "spots") {
      opportunities = [...opportunities].sort((a, b) =>
        (Number(b.requiredVolunteers || 0) - Number(b.assignedCount || 0)) - (Number(a.requiredVolunteers || 0) - Number(a.assignedCount || 0)));
    } else if (sort === "az") {
      opportunities = [...opportunities].sort((a, b) => a.title.localeCompare(b.title));
    } else {
      opportunities = [...opportunities].sort((a, b) => new Date(a.startDate) - new Date(b.startDate));
    }
    list.innerHTML = opportunities.length
      ? opportunities.map((task) => App.views["public-home"].opportunityCard(task)).join("")
      : App.emptyState({ icon: App.icon("search"), title: "No matching opportunities", description: "Try a different search, or check back later." });
    list.querySelectorAll("[data-public-task]").forEach((button) => {
      button.addEventListener("click", () => App.views["public-home"].openOpportunity(button.dataset.publicTask, opportunities));
    });
    list.querySelectorAll("[data-share-task]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const title = btn.dataset.shareTask;
        if (navigator.share) {
          navigator.share({ title: `Volunteer opportunity: ${title}`, url: location.href });
        } else {
          navigator.clipboard?.writeText(location.href);
          App.toastSuccess("Link copied to clipboard!");
        }
      });
    });
  },
};

App.views["public-reports"] = {
  async render(root) {
    const report = await App.api.get("/api/public/reports");
    const maxCategory = Math.max(1, ...report.opportunitiesByCategory.map((item) => item.value));
    const maxHours = Math.max(1, ...report.hoursByMonth.map((item) => item.value));
    root.innerHTML = `
      ${App.pageHeader({
        title: "Community impact reports",
        description: "See how volunteer time and community opportunities are making a difference.",
        iconSvg: App.icon("clipboard"),
      })}
      <p class="auth-privacy-note">These are community-wide totals only. Individual volunteer profiles and activity are private.</p>
      <section class="public-report-grid" aria-label="Community impact summary">
        ${this.summaryCard("Active volunteers", report.activeVolunteers)}
        ${this.summaryCard("Completed opportunities", report.completedOpportunities)}
        ${this.summaryCard("Volunteer hours served", report.totalHours)}
        ${this.summaryCard("Attendance rate", `${Number(report.attendanceRate) || 0}%`)}
      </section>
      <section class="public-report-panels">
        <article class="card public-report-panel">
          <h2>Opportunities by type</h2>
          <div class="report-bars">
            ${report.opportunitiesByCategory.length ? report.opportunitiesByCategory.map((item) => `
              <div class="report-bar-row">
                <span class="report-bar-label">${App.escape(item.label)}</span>
                <span class="report-bar-track"><span class="report-bar-fill" style="display:block;width:${Math.max(0, Math.min(100, (item.value / maxCategory) * 100))}%"></span></span>
                <strong>${Number(item.value) || 0}</strong>
              </div>`).join("") : `<p class="text-muted">No opportunity data yet.</p>`}
          </div>
        </article>
        <article class="card public-report-panel">
          <h2>Volunteer hours by month</h2>
          <div class="report-bars">
            ${report.hoursByMonth.map((item) => `
              <div class="report-bar-row">
                <span class="report-bar-label">${App.escape(item.label)}</span>
                <span class="report-bar-track"><span class="report-bar-fill" style="display:block;width:${Math.max(0, Math.min(100, (item.value / maxHours) * 100))}%"></span></span>
                <strong>${Number(item.value) || 0}h</strong>
              </div>`).join("")}
          </div>
        </article>
      </section>`;
  },

  summaryCard(label, value) {
    return `<article class="card public-stat-card public-report-card">
      <div class="public-stat-copy"><span class="public-stat-label">${App.escape(label)}</span>
      <strong class="public-stat-value">${App.escape(value)}</strong></div></article>`;
  },
};

App.views["volunteer-profile"] = {
  async render(root) {
    const profile = await App.api.get("/api/auth/me");
    const participationByAssignment = new Map(profile.participation.map((entry) => [entry.assignmentId, entry]));
    const activities = profile.assignments.map((assignment) => {
      const participation = participationByAssignment.get(assignment.id);
      return {
        title: assignment.task?.title || "Volunteer opportunity",
        status: participation ? (participation.attended ? "Attended" : "Did not attend") : assignment.status.replace("_", " "),
        hours: participation?.attended ? Number(participation.hoursServed) || 0 : 0,
        date: participation?.loggedAt || assignment.assignedAt,
      };
    }).sort((a, b) => new Date(b.date) - new Date(a.date));
    const details = [
      ["Email", profile.email],
      ["Phone", profile.phone],
      ["City", profile.city],
      ["Status", profile.status],
      ["Member since", profile.createdAt ? App.fmtDate(profile.createdAt) : ""],
      ["Skills", profile.skills?.join(", ")],
      ["Interests", profile.interests?.join(", ")],
      ["Availability", profile.availability?.join(", ")],
    ].filter(([, value]) => value);

    const totalHours = Number(profile.totalHours) || 0;
    const badgeLevel = totalHours >= 50 ? { label: "Gold Volunteer", color: "#b8860b", bg: "#fef3c7" }
      : totalHours >= 20 ? { label: "Silver Volunteer", color: "#6b7280", bg: "#f3f4f6" }
      : totalHours >= 5 ? { label: "Bronze Volunteer", color: "#c2410c", bg: "#fff1e8" }
      : null;

    root.innerHTML = `
      ${App.pageHeader({
        title: "My volunteer profile",
        description: "Your profile and your activity with the community.",
        iconSvg: App.icon("users"),
      })}
      <section class="card" aria-label="Your profile">
        <div class="profile-heading">${App.avatar(profile.name)}<div>
          <h2>${App.escape(profile.name)}</h2>
          ${badgeLevel ? `<span class="volunteer-badge" style="background:${badgeLevel.bg};color:${badgeLevel.color};">${App.icon("award")} ${badgeLevel.label}</span>` : ""}
          <p class="text-muted">Your profile is private to you and authorized administrators.</p>
        </div></div>
        <div class="profile-details">${details.map(([label, value]) => `
          <div class="profile-detail"><div class="profile-detail-label">${App.escape(label)}</div>
            <div class="profile-detail-value">${App.escape(value)}</div></div>`).join("")}</div>
        ${totalHours >= 1 ? `<div style="margin-top:1.25rem;">
          <button class="btn btn-outline" id="download-cert">${App.icon("award")} Download volunteer certificate</button>
        </div>` : ""}
      </section>
      <section class="public-report-grid" aria-label="Your activity summary">
        ${App.views["public-reports"].summaryCard("Hours served", totalHours)}
        ${App.views["public-reports"].summaryCard("Activities logged", profile.participation.length)}
        ${App.views["public-reports"].summaryCard("Tasks completed", Number(profile.tasksCompleted) || 0)}
        ${App.views["public-reports"].summaryCard("Opportunities joined", profile.assignments.length)}
      </section>
      <section class="public-section">
        <div class="public-section-heading"><div><span class="public-eyebrow">YOUR CONTRIBUTION</span>
          <h2>Recent activities</h2><p>Your opportunity assignments and recorded participation.</p></div></div>
        ${activities.length ? `<div class="profile-activity-list">${activities.map((activity) => `
          <article class="profile-activity-item"><div><strong>${App.escape(activity.title)}</strong>
            <p>${App.escape(activity.status)}${activity.hours ? ` · ${activity.hours} hours served` : ""}</p></div>
            <time class="profile-activity-date" datetime="${App.escape(activity.date)}">${App.escape(App.fmtDate(activity.date))}</time>
          </article>`).join("")}</div>` :
          App.emptyState({ title: "No activities yet", description: "Join an opportunity to see it here, along with any attendance and hours recorded by the organization." })}
      </section>`;

    // Certificate download
    const certBtn = root.querySelector("#download-cert");
    if (certBtn) {
      certBtn.addEventListener("click", () => this.downloadCertificate(profile, totalHours));
    }
  },

  downloadCertificate(profile, hours) {
    const name = profile.name || "Volunteer";
    const date = new Date().toLocaleDateString("en-US", { day: "numeric", month: "long", year: "numeric" });
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="560" viewBox="0 0 800 560">
      <defs>
        <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#fff8f1"/>
          <stop offset="100%" stop-color="#ffdfc5"/>
        </linearGradient>
        <linearGradient id="border-grad" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stop-color="#c2410c"/>
          <stop offset="100%" stop-color="#fb923c"/>
        </linearGradient>
      </defs>
      <rect width="800" height="560" fill="url(#bg)" rx="20"/>
      <rect x="12" y="12" width="776" height="536" fill="none" stroke="url(#border-grad)" stroke-width="4" rx="16"/>
      <rect x="24" y="24" width="752" height="512" fill="none" stroke="#f1d5c3" stroke-width="1" rx="12"/>
      <!-- Heart logo -->
      <text x="400" y="90" font-family="serif" font-size="42" fill="#c2410c" text-anchor="middle">♥</text>
      <!-- SevaConnect -->
      <text x="400" y="130" font-family="'Georgia', serif" font-size="20" fill="#7c2d12" text-anchor="middle" letter-spacing="4">SEVACONNECT</text>
      <!-- Title -->
      <text x="400" y="185" font-family="'Georgia', serif" font-size="36" fill="#1a0a04" text-anchor="middle" font-weight="bold">Certificate of Appreciation</text>
      <!-- Divider -->
      <line x1="200" y1="205" x2="600" y2="205" stroke="#f97316" stroke-width="2"/>
      <!-- Presented to -->
      <text x="400" y="250" font-family="sans-serif" font-size="16" fill="#74675f" text-anchor="middle">This is to proudly certify that</text>
      <!-- Name -->
      <text x="400" y="310" font-family="'Georgia', serif" font-size="44" fill="#c2410c" text-anchor="middle" font-style="italic">${name}</text>
      <!-- Description -->
      <text x="400" y="360" font-family="sans-serif" font-size="16" fill="#51443b" text-anchor="middle">has volunteered ${hours} hour${hours !== 1 ? "s" : ""} through the SevaConnect platform,</text>
      <text x="400" y="385" font-family="sans-serif" font-size="16" fill="#51443b" text-anchor="middle">contributing to community wellbeing and social impact.</text>
      <!-- Date -->
      <text x="400" y="440" font-family="sans-serif" font-size="14" fill="#74675f" text-anchor="middle">Issued on ${date}</text>
      <!-- Bottom line -->
      <line x1="300" y1="480" x2="500" y2="480" stroke="#c2410c" stroke-width="1.5"/>
      <text x="400" y="500" font-family="sans-serif" font-size="12" fill="#7c2d12" text-anchor="middle">SevaConnect · Empowering volunteers, one task at a time.</text>
    </svg>`;
    const blob = new Blob([svg], { type: "image/svg+xml" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `SevaConnect_Certificate_${name.replace(/\s+/g, "_")}.svg`;
    a.click();
    URL.revokeObjectURL(url);
    App.toastSuccess("Certificate downloaded!");
  },
};
