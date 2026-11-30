// views/participation.js
window.App = window.App || {};
App.views = App.views || {};

App.views.participation = {
  entries: {},

  async render(root) {
    root.innerHTML = App.pageHeader({
      title: "Participation Tracking",
      description: "Record attendance, hours served and feedback for each opportunity.",
      iconSvg: App.icon("check"),
    }) + `
      <div class="card"><div class="card-body">
        <label class="form-label">Select an opportunity</label>
        <select class="form-select" id="part-task"><option value="">Choose an opportunity to track participation...</option></select>
      </div></div>
      <div id="part-content"></div>`;

    const tasks = await App.api.get("/api/tasks");
    const sel = root.querySelector("#part-task");
    sel.innerHTML = `<option value="">Choose an opportunity to track participation...</option>` +
      tasks.map((t) => `<option value="${t.id}" ${App.store.selectedTaskId === t.id ? "selected" : ""}>${App.escape(t.title)} · ${App.fmtDate(t.startDate)}</option>`).join("");
    sel.addEventListener("change", () => { App.store.set({ selectedTaskId: sel.value || null }); this.loadDetail(root); });

    if (App.store.selectedTaskId) this.loadDetail(root);
    else root.querySelector("#part-content").innerHTML = App.emptyState({ icon: App.icon("check"), title: "No opportunity selected", description: "Pick an opportunity above to record attendance and hours." });
  },

  async loadDetail(root) {
    const content = root.querySelector("#part-content");
    const id = App.store.selectedTaskId;
    if (!id) return;
    content.innerHTML = `<div class="loading-state"><div class="spinner"></div></div>`;
    const task = await App.api.get(`/api/tasks/${id}`);
    this.entries = {};
    const defaultHrs = Math.max(1, Math.round((new Date(task.endDate) - new Date(task.startDate)) / 3600000));
    (task.assignments || []).forEach((a) => {
      const p = a.participation;
      this.entries[a.id] = {
        attended: p ? p.attended : false,
        hours: p ? String(p.hoursServed) : String(defaultHrs),
        rating: p ? p.rating || 0 : 0,
        feedback: p ? p.feedback || "" : "",
        saved: !!p,
      };
    });

    const attendedCount = Object.values(this.entries).filter((e) => e.attended).length;
    const total = (task.assignments || []).length;

    content.innerHTML = `
      <div class="card part-summary">
        <div class="card-body part-summary-grid">
          <div>
            <div class="task-badges">${App.categoryBadge(task.category)} ${App.taskStatusBadge(task.status)}</div>
            <div class="alloc-summary-title">${App.escape(task.title)}</div>
            <div class="task-card-meta">
              <div>${App.icon("calendar")} ${App.fmtDate(task.startDate)}</div>
              <div>${App.icon("clock")} ${App.fmtTime(task.startDate)}–${App.fmtTime(task.endDate)}</div>
              ${task.location ? `<div>${App.icon("pin")} ${App.escape(task.location)}</div>` : ""}
            </div>
          </div>
          <div class="part-stats">
            ${this.miniStat(total, "Assigned")}
            ${this.miniStat(attendedCount, "Present", "primary")}
            ${this.miniStat(total - attendedCount, "Absent", "rose")}
          </div>
        </div>
      </div>

      <div class="card">
        <div class="card-header is-row">
          <div>
            <div class="card-title">Attendance Roster</div>
            <div class="card-subtitle">Mark who showed up and log their hours</div>
          </div>
          <button class="btn btn-primary" id="save-all">${App.icon("save")} Save all</button>
        </div>
        <div class="card-body">
          ${total === 0
            ? App.emptyState({ icon: App.icon("check"), title: "No volunteers assigned", description: "Assign volunteers in the Allocation view first." })
            : `<div class="roster">${(task.assignments || []).map((a) => this.rosterRow(a)).join("")}</div>`}
        </div>
      </div>

      ${(task.participation && task.participation.length) ? `
        <div class="card">
          <div class="card-header"><div class="card-title">${App.icon("activity")} Participation Log</div><div class="card-subtitle">Recorded attendance and feedback</div></div>
          <div class="card-body">
            <ul class="part-log scroll-area">
              ${task.participation.map((p) => `
                <li class="part-log-item">
                  ${App.avatar(p.volunteer.name, "sm")}
                  <div class="part-log-body">
                    <div class="part-log-top">
                      <span class="part-log-name">${App.escape(p.volunteer.name)}</span>
                      <span class="${p.attended ? "text-primary" : "text-rose"}">${p.attended ? p.hoursServed + "h served" : "Absent"}</span>
                    </div>
                    ${p.attended && p.rating ? `<div class="star-rating">${[1, 2, 3, 4, 5].map((n) => `<span class="star ${n <= p.rating ? "filled" : ""}">${App.icon("star")}</span>`).join("")}</div>` : ""}
                    ${p.feedback ? `<div class="part-log-feedback">"${App.escape(p.feedback)}"</div>` : ""}
                  </div>
                </li>`).join("")}
            </ul>
          </div>
        </div>` : ""}
    `;

    // wire
    content.querySelectorAll("[data-att]").forEach((cb) => cb.addEventListener("change", () => {
      const id = cb.dataset.att;
      this.entries[id].attended = cb.checked;
      this.entries[id].saved = false;
      this.refreshRow(id, content);
    }));
    content.querySelectorAll("[data-hours]").forEach((inp) => inp.addEventListener("input", () => { this.entries[inp.dataset.hours].hours = inp.value; this.entries[inp.dataset.hours].saved = false; }));
    content.querySelectorAll("[data-rate]").forEach((btn) => btn.addEventListener("click", () => {
      const id = btn.dataset.rate; const n = Number(btn.dataset.n);
      this.entries[id].rating = this.entries[id].rating === n ? 0 : n;
      this.entries[id].saved = false;
      this.refreshRow(id, content);
    }));
    content.querySelectorAll("[data-feedback]").forEach((ta) => ta.addEventListener("input", () => { this.entries[ta.dataset.feedback].feedback = ta.value; this.entries[ta.dataset.feedback].saved = false; }));
    content.querySelectorAll("[data-save-one]").forEach((b) => b.addEventListener("click", async () => {
      const id = b.dataset.saveOne;
      await this.saveOne(id, task);
      this.refreshRow(id, content);
    }));
    const saveAll = content.querySelector("#save-all");
    if (saveAll) saveAll.addEventListener("click", async () => {
      const pending = (task.assignments || []).filter((a) => !this.entries[a.id]?.saved);
      if (!pending.length) return App.toastInfo("All entries are already saved");
      let ok = 0;
      for (const a of pending) { try { await this.saveOne(a.id, task); ok++; } catch {} }
      App.toastSuccess(`Saved ${ok} participation record${ok === 1 ? "" : "s"}`);
      this.loadDetail(root);
    });
  },

  miniStat(value, label, accent) {
    return `<div class="part-mini ${accent ? "accent-" + accent : ""}"><div class="part-mini-num">${value}</div><div class="part-mini-label">${label}</div></div>`;
  },

  rosterRow(a) {
    const e = this.entries[a.id];
    const stars = [1, 2, 3, 4, 5].map((n) => `<button type="button" class="star ${n <= e.rating ? "filled" : ""}" data-rate="${a.id}" data-n="${n}" ${!e.attended ? "disabled" : ""}>${App.icon("star")}</button>`).join("");
    return `
      <div class="roster-row ${e.saved ? "is-saved" : ""}" data-row="${a.id}">
        <div class="roster-vol">
          ${App.avatar(a.volunteer.name)}
          <div><div class="roster-name">${App.escape(a.volunteer.name)}</div><div class="roster-email">${App.escape(a.volunteer.email)}</div>${App.assignmentStatusBadge(a.status)}</div>
        </div>
        <div class="roster-controls">
          <label class="checkbox-row"><input type="checkbox" class="form-checkbox" data-att="${a.id}" ${e.attended ? "checked" : ""} />
            <span class="${e.attended ? "text-primary" : "text-muted"}">${e.attended ? "Present" : "Absent"}</span>
          </label>
          <div class="form-group"><label class="form-label text-xs">Hours served</label><input type="number" min="0" step="0.5" class="form-input form-input-sm" data-hours="${a.id}" value="${e.attended ? e.hours : "0"}" ${!e.attended ? "disabled" : ""} /></div>
          <div class="form-group"><label class="form-label text-xs">Rating</label><div class="star-rating">${stars}</div></div>
          <div class="form-group roster-feedback"><label class="form-label text-xs">Feedback</label><textarea class="form-textarea form-textarea-sm" rows="2" data-feedback="${a.id}" placeholder="How did it go?" ${!e.attended ? "disabled" : ""}>${App.escape(e.feedback)}</textarea></div>
        </div>
        <button class="btn ${e.saved ? "btn-outline" : "btn-primary"} btn-sm" data-save-one="${a.id}">${App.icon("save")} ${e.saved ? "Saved" : "Save"}</button>
      </div>`;
  },

  refreshRow(id, content) {
    const row = content.querySelector(`[data-row="${id}"]`);
    if (!row) return;
    const e = this.entries[id];
    const newHtml = this.rosterRow({ id, volunteer: { name: "", email: "" }, status: "" });
    // Only re-render the dynamic parts to avoid losing focus in textarea
    row.classList.toggle("is-saved", e.saved);
    const present = row.querySelector(".checkbox-row span");
    present.className = e.attended ? "text-primary" : "text-muted";
    present.textContent = e.attended ? "Present" : "Absent";
    row.querySelectorAll(".star").forEach((s, i) => s.classList.toggle("filled", (i + 1) <= e.rating));
    const hrs = row.querySelector("[data-hours]");
    hrs.value = e.attended ? e.hours : "0";
    hrs.disabled = !e.attended;
    void newHtml;
  },

  async saveOne(assignmentId, task) {
    const a = task.assignments.find((x) => x.id === assignmentId);
    if (!a) return;
    const e = this.entries[assignmentId];
    await App.api.post("/api/participation", {
      assignmentId: a.id, volunteerId: a.volunteerId, taskId: a.taskId,
      attended: e.attended, hoursServed: e.attended ? Number(e.hours) || 0 : 0,
      rating: e.rating || undefined, feedback: e.feedback || undefined,
    });
    e.saved = true;
    App.toastSuccess(`${a.volunteer.name}'s participation saved`);
  },
};
