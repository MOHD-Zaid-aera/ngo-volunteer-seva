// views/allocation.js
window.App = window.App || {};
App.views = App.views || {};

const ASSIGNMENT_STATUSES = ["assigned", "accepted", "declined", "completed", "no_show"];

App.views.allocation = {
  state: { q: "" },

  async render(root) {
    root.innerHTML = App.pageHeader({
      title: "Task Allocation",
      description: "Match volunteers to opportunities based on skills and availability.",
      iconSvg: App.icon("userPlus"),
      action: `<button class="btn btn-outline" id="back-tasks">${App.icon("back")} Back to opportunities</button>`,
    }) + `
      <div class="card"><div class="card-body">
        <label class="form-label">Select an opportunity</label>
        <select class="form-select" id="alloc-task"><option value="">Choose an opportunity to allocate volunteers...</option></select>
      </div></div>
      <div id="alloc-content"></div>`;
    root.querySelector("#back-tasks").addEventListener("click", () => App.store.navigate("tasks"));

    const tasks = await App.api.get("/api/tasks");
    const sel = root.querySelector("#alloc-task");
    sel.innerHTML = `<option value="">Choose an opportunity to allocate volunteers...</option>` +
      tasks.map((t) => `<option value="${t.id}" ${App.store.selectedTaskId === t.id ? "selected" : ""}>${App.escape(t.title)} · ${App.fmtDate(t.startDate)}</option>`).join("");
    sel.addEventListener("change", () => { App.store.set({ selectedTaskId: sel.value || null }); this.loadDetail(root); });

    if (App.store.selectedTaskId) this.loadDetail(root);
    else root.querySelector("#alloc-content").innerHTML = App.emptyState({ icon: App.icon("clipboard"), title: "No opportunity selected", description: "Pick an opportunity above to start assigning volunteers based on their skills." });
  },

  async loadDetail(root) {
    const content = root.querySelector("#alloc-content");
    const id = App.store.selectedTaskId;
    if (!id) return;
    content.innerHTML = `<div class="loading-state"><div class="spinner"></div></div>`;
    const [task, volunteers] = await Promise.all([
      App.api.get(`/api/tasks/${id}`),
      App.api.get("/api/volunteers?status=active"),
    ]);
    const assignedIds = new Set((task.assignments || []).map((a) => a.volunteerId));
    let available = (volunteers || []).filter((v) => !assignedIds.has(v.id));
    if (this.state.q) {
      const t = this.state.q.toLowerCase();
      available = available.filter((v) => v.name.toLowerCase().includes(t) || v.skills.join(" ").toLowerCase().includes(t) || (v.city || "").toLowerCase().includes(t));
    }
    const requiredSkills = task.requiredSkills || [];
    const skillMatched = (v) => requiredSkills.length > 0 && requiredSkills.some((s) => v.skills.includes(s));

    content.innerHTML = `
      <div class="card alloc-summary">
        <div class="card-body alloc-summary-grid">
          <div class="alloc-summary-left">
            <div class="task-badges">${App.categoryBadge(task.category)} ${App.taskStatusBadge(task.status)}</div>
            <div class="alloc-summary-title">${App.escape(task.title)}</div>
            ${task.description ? `<div class="alloc-summary-desc">${App.escape(task.description)}</div>` : ""}
            <div class="task-card-meta">
              <div>${App.icon("calendar")} ${App.fmtDate(task.startDate)}</div>
              <div>${App.icon("clock")} ${App.fmtTime(task.startDate)}–${App.fmtTime(task.endDate)} · ${App.durationLabel(task.startDate, task.endDate)}</div>
              ${task.location ? `<div>${App.icon("pin")} ${App.escape(task.location)}</div>` : ""}
            </div>
            ${requiredSkills.length ? `<div class="chip-row"><span class="text-muted text-sm">Needs:</span>${requiredSkills.map((s) => App.skillChip(s)).join("")}</div>` : ""}
          </div>
          <div class="alloc-summary-right">
            ${App.slotProgress(task.acceptedCount, task.requiredVolunteers)}
            <div class="text-muted text-sm">${task.assignments?.length || 0} assigned · ${task.acceptedCount} confirmed</div>
          </div>
        </div>
      </div>

      <div class="alloc-grid">
        <div class="card">
          <div class="card-header">
            <div class="card-title">${App.icon("check")} Assigned Volunteers</div>
            <div class="card-subtitle">${task.assignments?.length || 0} assigned to this opportunity</div>
          </div>
          <div class="card-body">
            ${(!task.assignments || !task.assignments.length)
              ? App.emptyState({ icon: App.icon("userPlus"), title: "No volunteers assigned yet", description: "Assign volunteers from the panel on the right." })
              : `<ul class="alloc-list scroll-area">${task.assignments.map((a) => `
                  <li class="alloc-item">
                    ${App.avatar(a.volunteer.name)}
                    <div class="alloc-item-body">
                      <div class="alloc-item-top">
                        <div>
                          <div class="alloc-item-name">${App.escape(a.volunteer.name)}</div>
                          <div class="alloc-item-email">${App.escape(a.volunteer.email)}</div>
                        </div>
                        <button class="btn btn-ghost btn-icon btn-sm unassign" data-id="${a.id}" style="color:var(--rose)">${App.icon("close")}</button>
                      </div>
                      <div class="chip-row">${(a.volunteer.skills || []).slice(0, 3).map((s) => App.skillChip(s, requiredSkills.includes(s))).join("")}</div>
                      <div class="alloc-item-status">
                        <select class="form-select form-select-sm" data-status="${a.id}">
                          ${ASSIGNMENT_STATUSES.map((s) => `<option value="${s}" ${a.status === s ? "selected" : ""}>${s.replace("_", " ")}</option>`).join("")}
                        </select>
                        ${App.assignmentStatusBadge(a.status)}
                      </div>
                    </div>
                  </li>`).join("")}</ul>`}
          </div>
        </div>

        <div class="card">
          <div class="card-header">
            <div class="card-title">${App.icon("userPlus")} Available Volunteers</div>
            <div class="card-subtitle">Active volunteers not yet assigned</div>
          </div>
          <div class="card-body">
            <div class="search-wrap">${App.icon("search")}<input class="form-input" id="alloc-q" placeholder="Search by name, skill, city..." value="${App.escape(this.state.q)}" /></div>
            ${available.length === 0
              ? App.emptyState({ icon: App.icon("search"), title: "No matching volunteers", description: "Try a different search or register more volunteers." })
              : `<ul class="alloc-list scroll-area">${available.sort((a, b) => Number(skillMatched(b)) - Number(skillMatched(a))).map((v) => {
                  const m = skillMatched(v);
                  return `<li class="alloc-item ${m ? "is-match" : ""}">
                    ${App.avatar(v.name)}
                    <div class="alloc-item-body">
                      <div class="alloc-item-top">
                        <div>
                          <div class="alloc-item-name">${App.escape(v.name)} ${m ? App.icon("sparkles") : ""}</div>
                          <div class="alloc-item-email">${App.escape(v.city || "")} · ${Math.round(v.totalHours)}h served</div>
                        </div>
                        <button class="btn ${m ? "btn-primary" : "btn-outline"} btn-sm assign" data-id="${v.id}">${App.icon("userPlus")} Assign</button>
                      </div>
                      ${v.skills.length ? `<div class="chip-row">${v.skills.slice(0, 4).map((s) => App.skillChip(s, requiredSkills.includes(s))).join("")}</div>` : ""}
                      ${App.volunteerStatusBadge(v.status)}
                    </div>
                  </li>`;
                }).join("")}</ul>`}
          </div>
        </div>
      </div>`;

    const qInput = content.querySelector("#alloc-q");
    if (qInput) qInput.addEventListener("input", (e) => { this.state.q = e.target.value; clearTimeout(this._t); this._t = setTimeout(() => this.loadDetail(root), 250); });
    content.querySelectorAll(".assign").forEach((b) => b.addEventListener("click", async () => {
      try { await App.api.post("/api/assignments", { volunteerId: b.dataset.id, taskId: id }); App.toastSuccess("Volunteer assigned"); this.loadDetail(root); } catch {}
    }));
    content.querySelectorAll(".unassign").forEach((b) => b.addEventListener("click", async () => {
      try { await App.api.del(`/api/assignments/${b.dataset.id}`); App.toastSuccess("Volunteer unassigned"); this.loadDetail(root); } catch {}
    }));
    content.querySelectorAll("[data-status]").forEach((s) => s.addEventListener("change", async () => {
      try { await App.api.patch(`/api/assignments/${s.dataset.status}`, { status: s.value }); this.loadDetail(root); } catch {}
    }));
  },
};
