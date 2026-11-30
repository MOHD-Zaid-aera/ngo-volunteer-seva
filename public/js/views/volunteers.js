// views/volunteers.js
window.App = window.App || {};
App.views = App.views || {};

const SKILL_OPTIONS = ["Teaching", "First Aid", "Driving", "Cooking", "Counseling", "Photography", "Translation", "Carpentry", "Nursing", "IT Support"];
const AVAILABILITY_OPTIONS = ["Weekday Mornings", "Weekday Evenings", "Weekday Afternoons", "Weekend Mornings", "Weekend Afternoons", "Weekends", "Weekdays"];
const INTEREST_OPTIONS = ["Education", "Environment", "Health", "Relief", "Community", "Animal Welfare"];

App.views.volunteers = {
  state: { status: "all", q: "" },

  async render(root) {
    root.innerHTML = App.pageHeader({
      title: "Volunteers",
      description: "Register, review and manage everyone who has signed up to help.",
      iconSvg: App.icon("users"),
      action: `<button class="btn btn-primary" id="add-vol">${App.icon("userPlus")} Register Volunteer</button>`,
    }) + `<div id="vol-content"><div class="loading-state"><div class="spinner"></div></div></div>`;

    root.querySelector("#add-vol").addEventListener("click", () => this.openForm(root, null));
    await this.loadList(root);
  },

  async loadList(root) {
    const content = root.querySelector("#vol-content");
    if (!content) return;
    const { status, q } = this.state;
    const url = `/api/volunteers?status=${encodeURIComponent(status)}&q=${encodeURIComponent(q)}`;
    const volunteers = await App.api.get(url);
    content.innerHTML = `
      <div class="filter-bar">
        <div class="search-wrap">
          ${App.icon("search")}
          <input class="form-input" id="vol-q" placeholder="Search by name, email, skill, city..." value="${App.escape(q)}" />
        </div>
        <select class="form-select" id="vol-status" style="max-width:12rem">
          <option value="all" ${status === "all" ? "selected" : ""}>All statuses</option>
          <option value="active" ${status === "active" ? "selected" : ""}>Active</option>
          <option value="pending" ${status === "pending" ? "selected" : ""}>Pending</option>
          <option value="inactive" ${status === "inactive" ? "selected" : ""}>Inactive</option>
        </select>
      </div>
      <div id="vol-grid"></div>`;

    content.querySelector("#vol-q").addEventListener("input", (e) => {
      this.state.q = e.target.value;
      clearTimeout(this._t);
      this._t = setTimeout(() => this.loadList(root), 250);
    });
    content.querySelector("#vol-status").addEventListener("change", (e) => {
      this.state.status = e.target.value;
      this.loadList(root);
    });

    const grid = content.querySelector("#vol-grid");
    if (!volunteers.length) {
      grid.innerHTML = App.emptyState({
        icon: App.icon("users"),
        title: "No volunteers found",
        description: "Adjust your filters or register a new volunteer to get started.",
        action: `<button class="btn btn-primary" id="empty-add">${App.icon("userPlus")} Register Volunteer</button>`,
      });
      grid.querySelector("#empty-add")?.addEventListener("click", () => this.openForm(root, null));
      return;
    }
    grid.className = "vol-grid";
    grid.innerHTML = volunteers.map((v) => this.card(v, root)).join("");
    grid.querySelectorAll("[data-view-vol]").forEach((b) => b.addEventListener("click", () => this.openProfile(b.dataset.viewVol)));
    grid.querySelectorAll("[data-edit-vol]").forEach((b) => b.addEventListener("click", (e) => { e.stopPropagation(); this.openForm(root, b.dataset.editVol); }));
    grid.querySelectorAll("[data-del-vol]").forEach((b) => b.addEventListener("click", async (e) => {
      e.stopPropagation();
      const ok = await App.confirmDialog({ title: "Delete volunteer?", description: "This will remove the volunteer and all their assignments. This cannot be undone.", confirmLabel: "Delete", destructive: true });
      if (!ok) return;
      await App.api.del(`/api/volunteers/${b.dataset.delVol}`);
      App.toastSuccess("Volunteer removed");
      this.loadList(root);
    }));
  },

  card(v, root) {
    return `
      <div class="card vol-card">
        <div class="card-body">
          <div class="vol-card-top">
            ${App.avatar(v.name, "vol-avatar")}
            <div class="vol-card-info">
              <div class="vol-card-name-row">
                <div>
                  <div class="vol-card-name">${App.escape(v.name)}</div>
                  <div class="vol-card-email">${App.escape(v.email)}</div>
                </div>
                <div class="vol-card-menu">
                  <button class="btn btn-ghost btn-icon btn-sm" data-edit-vol="${v.id}" title="Edit">${App.icon("edit")}</button>
                  <button class="btn btn-ghost btn-icon btn-sm" data-del-vol="${v.id}" title="Delete" style="color:var(--rose)">${App.icon("trash")}</button>
                </div>
              </div>
              <div class="vol-card-badges">
                ${App.volunteerStatusBadge(v.status)}
                <span class="text-muted text-sm">${App.escape(v.city || "")}</span>
              </div>
            </div>
          </div>
          ${v.skills.length ? `<div class="chip-row">${v.skills.slice(0, 4).map((s) => App.skillChip(s)).join("")}${v.skills.length > 4 ? App.skillChip("+" + (v.skills.length - 4)) : ""}</div>` : ""}
          <div class="vol-stats">
            <div><div class="vol-stat-num">${Math.round(v.totalHours)}</div><div class="vol-stat-label">Hours served</div></div>
            <div><div class="vol-stat-num">${v.tasksCompleted}</div><div class="vol-stat-label">Tasks done</div></div>
          </div>
          <button class="btn btn-outline btn-sm w-full" data-view-vol="${v.id}">${App.icon("eye")} View profile</button>
        </div>
      </div>`;
  },

  async openProfile(id) {
    const v = await App.api.get(`/api/volunteers/${id}`);
    const m = App.openModal({
      title: v.name,
      size: "lg",
      body: `
        <div class="profile-head">
          ${App.avatar(v.name, "profile-avatar")}
          <div>
            <div class="profile-name">${App.escape(v.name)}</div>
            <div class="profile-badges">${App.volunteerStatusBadge(v.status)} <span class="text-muted text-sm">Joined ${App.fmtDate(v.createdAt)}</span></div>
          </div>
        </div>
        <div class="profile-grid">
          ${this.info(App.icon("mail"), "Email", v.email)}
          ${this.info(App.icon("phone"), "Phone", v.phone || "—")}
          ${this.info(App.icon("pin"), "City", v.city || "—")}
          ${this.info(App.icon("users"), "Age", v.age ? v.age + " yrs" : "—")}
        </div>
        ${v.skills.length ? `<div class="profile-section"><div class="profile-section-title">Skills</div><div class="chip-row">${v.skills.map((s) => App.skillChip(s)).join("")}</div></div>` : ""}
        ${v.interests.length ? `<div class="profile-section"><div class="profile-section-title">Interests</div><div class="chip-row">${v.interests.map((s) => App.skillChip(s)).join("")}</div></div>` : ""}
        ${v.availability.length ? `<div class="profile-section"><div class="profile-section-title">Availability</div><div class="chip-row">${v.availability.map((s) => App.skillChip(s)).join("")}</div></div>` : ""}
        ${v.motivation ? `<div class="profile-section"><div class="profile-section-title">Motivation</div><div class="text-sm">${App.escape(v.motivation)}</div></div>` : ""}
        <div class="profile-stats">
          <div class="profile-stat"><div class="profile-stat-num">${Math.round(v.totalHours)}</div><div class="profile-stat-label">Total hours</div></div>
          <div class="profile-stat"><div class="profile-stat-num">${v.tasksCompleted}</div><div class="profile-stat-label">Tasks completed</div></div>
        </div>
        <div class="profile-section">
          <div class="profile-section-title">${App.icon("clock")} Assignments</div>
          ${v.assignments && v.assignments.length ? `<ul class="profile-list scroll-area">${v.assignments.map((a) => `<li><span class="truncate">${App.escape(a.task?.title || "—")}</span>${App.assignmentStatusBadge(a.status)}</li>`).join("")}</ul>` : `<div class="text-muted text-sm">No assignments yet.</div>`}
        </div>`,
    });
    void m;
  },

  info(icon, label, value) {
    return `<div class="profile-info"><span class="profile-info-icon">${icon}</span><div><div class="profile-info-label">${App.escape(label)}</div><div class="profile-info-value">${App.escape(value)}</div></div></div>`;
  },

  openForm(root, existingId) {
    const isEdit = !!existingId;
    const m = App.openModal({
      title: isEdit ? "Edit volunteer" : "Register a new volunteer",
      description: isEdit ? "Update the volunteer's profile and preferences." : "Capture profile, skills and availability to enable smart task matching.",
      size: "lg",
      body: this.formHTML(),
      footer: `<button class="btn btn-outline" data-close>Cancel</button><button class="btn btn-primary" id="save-vol">${App.icon("save")} ${isEdit ? "Save changes" : "Register volunteer"}</button>`,
    });

    // form state
    const state = {
      name: "", email: "", phone: "", age: "", gender: "", city: "", address: "",
      skills: [], interests: [], availability: [], motivation: "",
      emergencyName: "", emergencyPhone: "", status: "pending",
    };

    const set = (patch) => Object.assign(state, patch);
    const renderChips = () => {
      m.$("#chips-skills").innerHTML = this.chips(SKILL_OPTIONS, state.skills, "skills");
      m.$("#chips-interests").innerHTML = this.chips(INTEREST_OPTIONS, state.interests, "interests");
      m.$("#chips-avail").innerHTML = this.chips(AVAILABILITY_OPTIONS, state.availability, "availability");
    };
    const wireInputs = () => {
      ["name", "email", "phone", "age", "city", "address", "motivation", "emergencyName", "emergencyPhone"].forEach((k) => {
        m.$("#f-" + k).addEventListener("input", (e) => set({ [k]: e.target.value }));
      });
      m.$("#f-gender").addEventListener("change", (e) => set({ gender: e.target.value === "none" ? "" : e.target.value }));
      m.$("#f-status").addEventListener("change", (e) => set({ status: e.target.value }));
      m.$(".chips-skills, .chips-interests, .chips-avail")?.addEventListener("click", (e) => {
        const t = e.target.closest(".chip-toggle");
        if (!t) return;
        const key = t.dataset.key;
        const val = t.dataset.val;
        const arr = state[key];
        set({ [key]: arr.includes(val) ? arr.filter((x) => x !== val) : [...arr, val] });
        renderChips();
      });
    };

    if (isEdit) {
      App.api.get(`/api/volunteers/${existingId}`).then((v) => {
        Object.assign(state, {
          name: v.name, email: v.email, phone: v.phone, age: v.age ? String(v.age) : "",
          gender: v.gender || "", city: v.city || "", address: v.address || "",
          skills: v.skills, interests: v.interests, availability: v.availability,
          motivation: v.motivation || "", emergencyName: v.emergencyName || "",
          emergencyPhone: v.emergencyPhone || "", status: v.status,
        });
        m.$("#f-name").value = state.name; m.$("#f-email").value = state.email; m.$("#f-phone").value = state.phone;
        m.$("#f-age").value = state.age; m.$("#f-gender").value = state.gender || "none"; m.$("#f-city").value = state.city;
        m.$("#f-address").value = state.address; m.$("#f-motivation").value = state.motivation;
        m.$("#f-emergencyName").value = state.emergencyName; m.$("#f-emergencyPhone").value = state.emergencyPhone;
        m.$("#f-status").value = state.status;
        renderChips();
      });
    } else {
      renderChips();
    }
    wireInputs();

    m.$("#save-vol").addEventListener("click", async () => {
      if (!state.name.trim() || !state.email.trim()) return App.toastError("Name and email are required");
      const payload = { ...state, age: state.age ? Number(state.age) : null };
      try {
        if (isEdit) {
          await App.api.patch(`/api/volunteers/${existingId}`, payload);
          App.toastSuccess("Volunteer updated");
        } else {
          await App.api.post("/api/volunteers", payload);
          App.toastSuccess("Volunteer registered");
        }
        m.close();
        this.loadList(root);
      } catch {}
    });
  },

  formHTML() {
    return `
      <div class="form-section">
        <div class="form-section-title">Personal Information</div>
        <div class="form-grid-2">
          <div class="form-group" style="grid-column:1/-1"><label class="form-label">Full name *</label><input class="form-input" id="f-name" placeholder="e.g. Aarav Sharma" /></div>
          <div class="form-group"><label class="form-label">Email *</label><input class="form-input" id="f-email" type="email" placeholder="name@example.com" /></div>
          <div class="form-group"><label class="form-label">Phone</label><input class="form-input" id="f-phone" placeholder="+91 ..." /></div>
          <div class="form-group"><label class="form-label">Age</label><input class="form-input" id="f-age" type="number" min="14" max="99" /></div>
          <div class="form-group"><label class="form-label">Gender</label><select class="form-select" id="f-gender"><option value="none">Prefer not to say</option><option value="male">Male</option><option value="female">Female</option><option value="other">Other</option></select></div>
          <div class="form-group"><label class="form-label">City</label><input class="form-input" id="f-city" /></div>
          <div class="form-group" style="grid-column:1/-1"><label class="form-label">Address</label><input class="form-input" id="f-address" /></div>
        </div>
      </div>
      <div class="form-section">
        <div class="form-section-title">Skills & Availability</div>
        <div class="form-group"><label class="form-label">Skills</label><div class="chip-select chips-skills" id="chips-skills"></div></div>
        <div class="form-group"><label class="form-label">Areas of interest</label><div class="chip-select chips-interests" id="chips-interests"></div></div>
        <div class="form-group"><label class="form-label">Availability</label><div class="chip-select chips-avail" id="chips-avail"></div></div>
        <div class="form-group"><label class="form-label">Motivation</label><textarea class="form-textarea" id="f-motivation" rows="3" placeholder="Why do they want to volunteer?"></textarea></div>
      </div>
      <div class="form-section">
        <div class="form-section-title">Emergency Contact & Status</div>
        <div class="form-grid-2">
          <div class="form-group"><label class="form-label">Emergency contact name</label><input class="form-input" id="f-emergencyName" /></div>
          <div class="form-group"><label class="form-label">Emergency contact phone</label><input class="form-input" id="f-emergencyPhone" /></div>
          <div class="form-group" style="grid-column:1/-1"><label class="form-label">Status</label><select class="form-select" id="f-status"><option value="pending">pending</option><option value="active">active</option><option value="inactive">inactive</option></select></div>
        </div>
      </div>`;
  },

  chips(options, selected, key) {
    return options.map((o) => `<button type="button" class="chip-toggle ${selected.includes(o) ? "is-active" : ""}" data-key="${key}" data-val="${App.escape(o)}">${App.escape(o)}</button>`).join("");
  },
};
