// views/tasks.js
window.App = window.App || {};
App.views = App.views || {};

const CATEGORIES = ["Education", "Environment", "Health", "Relief", "Community", "Animal Welfare", "General"];
const TASK_STATUSES = ["draft", "open", "full", "ongoing", "completed", "cancelled"];

App.views.tasks = {
  state: { category: "all", status: "all", q: "" },

  async render(root) {
    root.innerHTML = App.pageHeader({
      title: "Volunteer Opportunities",
      description: "Create and manage tasks and events that need volunteers.",
      iconSvg: App.icon("clipboard"),
      action: `<button class="btn btn-primary" id="add-task">${App.icon("plus")} Create Opportunity</button>`,
    }) + `<div id="tasks-content"><div class="loading-state"><div class="spinner"></div></div></div>`;
    root.querySelector("#add-task").addEventListener("click", () => this.openForm(root, null));
    await this.loadList(root);
  },

  async loadList(root) {
    const content = root.querySelector("#tasks-content");
    if (!content) return;
    const { category, status, q } = this.state;
    const url = `/api/tasks?category=${encodeURIComponent(category)}&status=${encodeURIComponent(status)}&q=${encodeURIComponent(q)}`;
    const tasks = await App.api.get(url);
    content.innerHTML = `
      <div class="filter-bar tasks-filters">
        <div class="search-wrap">${App.icon("search")}<input class="form-input" id="t-q" placeholder="Search opportunities..." value="${App.escape(q)}" /></div>
        <select class="form-select" id="t-cat">
          <option value="all" ${category === "all" ? "selected" : ""}>All categories</option>
          ${CATEGORIES.map((c) => `<option value="${c}" ${category === c ? "selected" : ""}>${c}</option>`).join("")}
        </select>
        <select class="form-select" id="t-status">
          <option value="all" ${status === "all" ? "selected" : ""}>All statuses</option>
          ${["open", "full", "ongoing", "completed", "cancelled"].map((s) => `<option value="${s}" ${status === s ? "selected" : ""}>${s[0].toUpperCase() + s.slice(1)}</option>`).join("")}
        </select>
      </div>
      <div id="tasks-grid"></div>`;

    content.querySelector("#t-q").addEventListener("input", (e) => {
      this.state.q = e.target.value;
      clearTimeout(this._t);
      this._t = setTimeout(() => this.loadList(root), 250);
    });
    content.querySelector("#t-cat").addEventListener("change", (e) => { this.state.category = e.target.value; this.loadList(root); });
    content.querySelector("#t-status").addEventListener("change", (e) => { this.state.status = e.target.value; this.loadList(root); });

    const grid = content.querySelector("#tasks-grid");
    if (!tasks.length) {
      grid.innerHTML = App.emptyState({
        icon: App.icon("clipboard"),
        title: "No opportunities yet",
        description: "Create your first volunteer opportunity to start matching volunteers.",
        action: `<button class="btn btn-primary" id="empty-add">${App.icon("plus")} Create Opportunity</button>`,
      });
      grid.querySelector("#empty-add")?.addEventListener("click", () => this.openForm(root, null));
      return;
    }
    grid.className = "tasks-grid";
    grid.innerHTML = tasks.map((t) => this.card(t)).join("");
    grid.querySelectorAll("[data-edit-task]").forEach((b) => b.addEventListener("click", (e) => { e.stopPropagation(); this.openForm(root, b.dataset.editTask); }));
    grid.querySelectorAll("[data-alloc-task]").forEach((b) => b.addEventListener("click", (e) => { e.stopPropagation(); App.store.selectTask(b.dataset.allocTask); }));
    grid.querySelectorAll("[data-del-task]").forEach((b) => b.addEventListener("click", async (e) => {
      e.stopPropagation();
      const ok = await App.confirmDialog({ title: "Delete opportunity?", description: "This will remove the opportunity and all its assignments and participation records.", confirmLabel: "Delete", destructive: true });
      if (!ok) return;
      await App.api.del(`/api/tasks/${b.dataset.delTask}`);
      App.toastSuccess("Opportunity deleted");
      this.loadList(root);
    }));
  },

  card(t) {
    return `
      <div class="card task-card">
        <div class="card-body">
          <div class="task-card-top">
            <div class="task-badges">${App.categoryBadge(t.category)} ${App.taskStatusBadge(t.status)}</div>
            <div class="task-menu">
              <button class="btn btn-ghost btn-icon btn-sm" data-edit-task="${t.id}" title="Edit">${App.icon("edit")}</button>
              <button class="btn btn-ghost btn-icon btn-sm" data-alloc-task="${t.id}" title="Allocate">${App.icon("userPlus")}</button>
              <button class="btn btn-ghost btn-icon btn-sm" data-del-task="${t.id}" title="Delete" style="color:var(--rose)">${App.icon("trash")}</button>
            </div>
          </div>
          <div class="task-card-title" data-alloc-task="${t.id}">${App.escape(t.title)}</div>
          ${t.description ? `<div class="task-card-desc line-clamp-2">${App.escape(t.description)}</div>` : ""}
          <div class="task-card-meta">
            <div>${App.icon("calendar")} ${App.fmtDate(t.startDate)}</div>
            <div>${App.icon("clock")} ${App.fmtTime(t.startDate)} – ${App.fmtTime(t.endDate)} · ${App.durationLabel(t.startDate, t.endDate)}</div>
            ${t.location ? `<div>${App.icon("pin")} ${App.escape(t.location)}</div>` : ""}
          </div>
          ${t.requiredSkills.length ? `<div class="chip-row">${t.requiredSkills.map((s) => App.skillChip(s)).join("")}</div>` : ""}
          ${App.slotProgress(t.acceptedCount, t.requiredVolunteers)}
          <button class="btn btn-outline btn-sm w-full" data-alloc-task="${t.id}">${App.icon("userPlus")} Manage allocation ${App.icon("arrow")}</button>
        </div>
      </div>`;
  },

  openForm(root, existingId) {
    const isEdit = !!existingId;
    const start = new Date(); start.setDate(start.getDate() + 7); start.setHours(10, 0, 0, 0);
    const end = new Date(start); end.setHours(end.getHours() + 3);
    const state = {
      title: "", description: "", category: "General", location: "",
      startDate: toLocalInput(start), endDate: toLocalInput(end),
      requiredVolunteers: "5", requiredSkills: [], status: "open",
    };
    const m = App.openModal({
      title: isEdit ? "Edit opportunity" : "Create a new opportunity",
      description: isEdit ? "Update the details of this volunteer opportunity." : "Define the task, schedule and skills needed.",
      size: "lg",
      body: this.formHTML(),
      footer: `<button class="btn btn-outline" data-close>Cancel</button><button class="btn btn-primary" id="save-task">${App.icon("save")} ${isEdit ? "Save changes" : "Create opportunity"}</button>`,
    });

    const renderChips = () => { m.$("#chips-skills").innerHTML = this.chips(SKILL_OPTIONS, state.requiredSkills); };
    const wire = () => {
      ["title", "description", "location", "startDate", "endDate", "requiredVolunteers"].forEach((k) => {
        m.$("#t-" + k).addEventListener("input", (e) => (state[k] = e.target.value));
      });
      m.$("#t-category").addEventListener("change", (e) => (state.category = e.target.value));
      m.$("#t-status").addEventListener("change", (e) => (state.status = e.target.value));
      m.$(".chips-skills")?.addEventListener("click", (e) => {
        const t = e.target.closest(".chip-toggle"); if (!t) return;
        const val = t.dataset.val;
        state.requiredSkills = state.requiredSkills.includes(val) ? state.requiredSkills.filter((x) => x !== val) : [...state.requiredSkills, val];
        renderChips();
      });
    };

    if (isEdit) {
      App.api.get(`/api/tasks/${existingId}`).then((t) => {
        Object.assign(state, {
          title: t.title, description: t.description || "", category: t.category, location: t.location || "",
          startDate: toLocalInput(t.startDate), endDate: toLocalInput(t.endDate),
          requiredVolunteers: String(t.requiredVolunteers), requiredSkills: t.requiredSkills, status: t.status,
        });
        m.$("#t-title").value = state.title; m.$("#t-description").value = state.description;
        m.$("#t-category").value = state.category; m.$("#t-location").value = state.location;
        m.$("#t-startDate").value = state.startDate; m.$("#t-endDate").value = state.endDate;
        m.$("#t-requiredVolunteers").value = state.requiredVolunteers; m.$("#t-status").value = state.status;
        renderChips();
      });
    } else {
      renderChips();
    }
    wire();

    m.$("#save-task").addEventListener("click", async () => {
      if (!state.title.trim()) return App.toastError("Title is required");
      if (new Date(state.startDate) >= new Date(state.endDate)) return App.toastError("End time must be after start time");
      const payload = { ...state, requiredVolunteers: Number(state.requiredVolunteers) || 1, startDate: new Date(state.startDate).toISOString(), endDate: new Date(state.endDate).toISOString() };
      try {
        if (isEdit) { await App.api.patch(`/api/tasks/${existingId}`, payload); App.toastSuccess("Opportunity updated"); }
        else { await App.api.post("/api/tasks", payload); App.toastSuccess("Opportunity created"); }
        m.close();
        this.loadList(root);
      } catch {}
    });
  },

  formHTML() {
    return `
      <div class="form-section">
        <div class="form-section-title">Opportunity Details</div>
        <div class="form-group"><label class="form-label">Title *</label><input class="form-input" id="t-title" placeholder="e.g. Monsoon Tree Plantation" /></div>
        <div class="form-group"><label class="form-label">Description</label><textarea class="form-textarea" id="t-description" rows="3" placeholder="What will volunteers do? Who benefits?"></textarea></div>
        <div class="form-grid-2">
          <div class="form-group"><label class="form-label">Category</label><select class="form-select" id="t-category">${CATEGORIES.map((c) => `<option value="${c}">${c}</option>`).join("")}</select></div>
          <div class="form-group"><label class="form-label">Location</label><input class="form-input" id="t-location" placeholder="e.g. Community Hall, Hadapsar" /></div>
        </div>
      </div>
      <div class="form-section">
        <div class="form-section-title">Schedule & Capacity</div>
        <div class="form-grid-2">
          <div class="form-group"><label class="form-label">Starts</label><input class="form-input" type="datetime-local" id="t-startDate" /></div>
          <div class="form-group"><label class="form-label">Ends</label><input class="form-input" type="datetime-local" id="t-endDate" /></div>
          <div class="form-group"><label class="form-label">Volunteers needed</label><input class="form-input" type="number" min="1" id="t-requiredVolunteers" /></div>
          <div class="form-group"><label class="form-label">Status</label><select class="form-select" id="t-status">${TASK_STATUSES.map((s) => `<option value="${s}">${s.replace("_", " ")}</option>`).join("")}</select></div>
        </div>
        <div class="form-hint">To accept more volunteers for a full opportunity, increase its capacity and set its status to open.</div>
        <div class="form-group"><label class="form-label">Required skills (optional)</label><div class="chip-select chips-skills" id="chips-skills"></div><div class="form-hint">Volunteers with these skills will be highlighted when allocating.</div></div>
      </div>`;
  },

  chips(options, selected) {
    return options.map((o) => `<button type="button" class="chip-toggle ${selected.includes(o) ? "is-active" : ""}" data-val="${App.escape(o)}">${App.escape(o)}</button>`).join("");
  },
};

function toLocalInput(d) {
  const date = new Date(d);
  const off = date.getTimezoneOffset();
  return new Date(date.getTime() - off * 60000).toISOString().slice(0, 16);
}
