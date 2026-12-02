// views/schedule.js — Easy-to-use Admin Schedule (Month Calendar, Week, Agenda, Quick Add & Reschedule).
window.App = window.App || {};
App.views = App.views || {};

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const SCHED_CATEGORIES = ["Education", "Environment", "Health", "Relief", "Community", "Animal Welfare", "General"];
const SCHED_STATUSES = ["open", "full", "ongoing", "completed", "cancelled", "draft"];
const SCHED_SKILLS = ["Teaching", "First Aid", "Driving", "Cooking", "Counseling", "Photography", "Translation", "Carpentry", "Nursing", "IT Support"];

function pad2(n) {
  return String(n).padStart(2, "0");
}

function localDateKey(d) {
  const dt = d instanceof Date ? d : new Date(d);
  return `${dt.getFullYear()}-${pad2(dt.getMonth() + 1)}-${pad2(dt.getDate())}`;
}

function fromLocalDateKey(key) {
  const [y, m, d] = String(key).split("-").map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 0, 0, 0, 0);
}

function localTimeStr(d) {
  const dt = d instanceof Date ? d : new Date(d);
  return `${pad2(dt.getHours())}:${pad2(dt.getMinutes())}`;
}

function combineDateTime(dateKey, timeStr) {
  const [y, m, d] = dateKey.split("-").map(Number);
  const [hh, mm] = (timeStr || "09:00").split(":").map(Number);
  return new Date(y, m - 1, d, hh || 0, mm || 0, 0, 0);
}

App.views.schedule = {
  state: {
    mode: "calendar", // "calendar" | "week" | "agenda"
    cursor: new Date(new Date().getFullYear(), new Date().getMonth(), 1),
    selectedDay: App.startOfDay(new Date()),
    status: "all",
    q: "",
    agendaScope: "upcoming", // "upcoming" | "all"
  },

  async render(root) {
    root.innerHTML = App.pageHeader({
      title: "Schedule",
      description: "Plan, reschedule, and manage volunteer events across days, weeks, and causes.",
      iconSvg: App.icon("calendar"),
      action: `<button class="btn btn-primary" id="sched-add-btn">${App.icon("plus")} Schedule Event</button>`,
    }) + `<div id="sched-content"><div class="loading-state"><div class="spinner"></div><p>Loading schedule…</p></div></div>`;

    root.querySelector("#sched-add-btn").addEventListener("click", () => {
      this.openEventModal(root, null, localDateKey(this.state.selectedDay || new Date()));
    });
    await this.load(root);
  },

  async load(root) {
    const content = root.querySelector("#sched-content");
    if (!content) return;

    const allTasks = await App.api.get("/api/tasks");
    const q = this.state.q.trim().toLowerCase();
    const filtered = allTasks.filter((t) => {
      if (this.state.status !== "all" && t.status !== this.state.status) return false;
      if (q && ![t.title, t.location, t.category, t.description].some((v) => String(v || "").toLowerCase().includes(q))) return false;
      return true;
    }).sort((a, b) => new Date(a.startDate) - new Date(b.startDate));

    const byDay = new Map();
    for (const t of filtered) {
      const key = localDateKey(new Date(t.startDate));
      if (!byDay.has(key)) byDay.set(key, []);
      byDay.get(key).push(t);
    }

    const cursor = this.state.cursor;
    const year = cursor.getFullYear();
    const month = cursor.getMonth();
    const now = new Date();
    const today = App.startOfDay(now);
    const next7 = new Date(today);
    next7.setDate(today.getDate() + 7);

    const monthCount = allTasks.filter((t) => {
      const d = new Date(t.startDate);
      return d.getFullYear() === year && d.getMonth() === month;
    }).length;
    const upcoming7Count = allTasks.filter((t) => {
      const d = new Date(t.startDate);
      return d >= today && d <= next7 && t.status !== "cancelled" && t.status !== "completed";
    }).length;
    const openSpots = allTasks
      .filter((t) => ["open", "ongoing"].includes(t.status))
      .reduce((sum, t) => sum + Math.max(0, Number(t.requiredVolunteers || 0) - Number(t.acceptedCount || 0)), 0);

    content.className = "sched-shell";
    content.innerHTML = `
      <div class="sched-summary-strip">
        <div class="sched-kpi card">
          <span class="sched-kpi-val">${monthCount}</span>
          <span class="sched-kpi-lbl">Events in ${MONTHS[month]}</span>
        </div>
        <div class="sched-kpi card">
          <span class="sched-kpi-val">${upcoming7Count}</span>
          <span class="sched-kpi-lbl">Upcoming (next 7 days)</span>
        </div>
        <div class="sched-kpi card">
          <span class="sched-kpi-val">${openSpots}</span>
          <span class="sched-kpi-lbl">Volunteer spots open</span>
        </div>
      </div>

      <div class="card sched-toolbar-card">
        <div class="sched-toolbar">
          <div class="sched-mode-tabs" role="tablist" aria-label="Schedule view">
            <button type="button" class="sched-mode-tab ${this.state.mode === "calendar" ? "is-active" : ""}" data-sched-mode="calendar">Calendar</button>
            <button type="button" class="sched-mode-tab ${this.state.mode === "week" ? "is-active" : ""}" data-sched-mode="week">Week</button>
            <button type="button" class="sched-mode-tab ${this.state.mode === "agenda" ? "is-active" : ""}" data-sched-mode="agenda">Agenda List</button>
          </div>
          <div class="sched-filters">
            <div class="search-wrap">${App.icon("search")}<input class="form-input" id="sched-q" type="search" placeholder="Search events or locations…" value="${App.escape(this.state.q)}" /></div>
            <select class="form-select" id="sched-status" aria-label="Filter by status">
              <option value="all" ${this.state.status === "all" ? "selected" : ""}>All statuses</option>
              ${SCHED_STATUSES.map((s) => `<option value="${s}" ${this.state.status === s ? "selected" : ""}>${s[0].toUpperCase() + s.slice(1)}</option>`).join("")}
            </select>
          </div>
        </div>
      </div>

      <div id="sched-body"></div>
    `;

    content.querySelectorAll("[data-sched-mode]").forEach((btn) => {
      btn.addEventListener("click", () => {
        this.state.mode = btn.dataset.schedMode;
        this.load(root);
      });
    });

    const qInput = content.querySelector("#sched-q");
    qInput.addEventListener("input", (e) => {
      this.state.q = e.target.value;
      clearTimeout(this._t);
      this._t = setTimeout(() => this.load(root), 200);
    });
    content.querySelector("#sched-status").addEventListener("change", (e) => {
      this.state.status = e.target.value;
      this.load(root);
    });

    const body = content.querySelector("#sched-body");
    if (this.state.mode === "calendar") {
      this.renderCalendar(root, body, byDay, today);
    } else if (this.state.mode === "week") {
      this.renderWeek(root, body, byDay, today);
    } else {
      this.renderAgenda(root, body, filtered, today);
    }
  },

  renderCalendar(root, container, byDay, today) {
    const cursor = this.state.cursor;
    const year = cursor.getFullYear();
    const month = cursor.getMonth();
    const first = new Date(year, month, 1);
    const gridStart = new Date(year, month, 1 - first.getDay());
    const todayKey = localDateKey(today);
    const selKey = this.state.selectedDay ? localDateKey(this.state.selectedDay) : todayKey;

    const cells = [];
    for (let i = 0; i < 42; i++) {
      const d = new Date(gridStart);
      d.setDate(gridStart.getDate() + i);
      const key = localDateKey(d);
      cells.push({
        date: d,
        key,
        inMonth: d.getMonth() === month,
        isToday: key === todayKey,
        isSelected: key === selKey,
      });
    }

    const selDate = fromLocalDateKey(selKey);
    const selTasks = byDay.get(selKey) || [];

    container.innerHTML = `
      <div class="sched-layout">
        <div class="card cal-card">
          <div class="card-header is-row">
            <div>
              <div class="card-title">${MONTHS[month]} ${year}</div>
              <div class="card-subtitle">Click a day to view or add events</div>
            </div>
            <div class="cal-nav">
              <button class="btn btn-outline btn-icon btn-sm" id="cal-prev" title="Previous month" aria-label="Previous month">${App.icon("chevL")}</button>
              <button class="btn btn-outline btn-sm" id="cal-today">Today</button>
              <button class="btn btn-outline btn-icon btn-sm" id="cal-next" title="Next month" aria-label="Next month">${App.icon("chevR")}</button>
            </div>
          </div>
          <div class="card-body">
            <div class="calendar-head-row">${WEEKDAYS.map((d) => `<div class="calendar-head">${d}</div>`).join("")}</div>
            <div class="calendar-grid">
              ${cells.map((c) => {
                const dayTasks = byDay.get(c.key) || [];
                const cls = ["calendar-cell"];
                if (!c.inMonth) cls.push("outside");
                if (c.isToday) cls.push("is-today");
                if (c.isSelected) cls.push("is-selected");
                return `<div class="${cls.join(" ")}" data-day="${c.key}" role="button" tabindex="0" aria-label="${c.date.toDateString()}, ${dayTasks.length} events">
                  <div class="cal-cell-top">
                    <span class="day-num ${c.isToday ? "today" : ""}">${c.date.getDate()}</span>
                    <button type="button" class="cal-quick-add" data-add-day="${c.key}" title="Add event on ${c.key}" aria-label="Add event on ${c.key}">+</button>
                  </div>
                  <div class="cal-events">
                    ${dayTasks.slice(0, 2).map((t) => `<div class="cal-event is-${t.status}" title="${App.escape(t.title)}">${App.fmtTime(t.startDate)} ${App.escape(t.title)}</div>`).join("")}
                    ${dayTasks.length > 2 ? `<div class="cal-more">+${dayTasks.length - 2} more</div>` : ""}
                  </div>
                </div>`;
              }).join("")}
            </div>
          </div>
        </div>

        <div class="card cal-detail">
          <div class="card-header is-row">
            <div>
              <div class="card-title">${selDate.toLocaleDateString("en-US", { weekday: "long", day: "numeric", month: "long" })}</div>
              <div class="card-subtitle">${selTasks.length} scheduled ${selTasks.length === 1 ? "event" : "events"}</div>
            </div>
            <button class="btn btn-primary btn-sm" id="day-add-btn">${App.icon("plus")} Add</button>
          </div>
          <div class="card-body">
            ${selTasks.length === 0
              ? App.emptyState({
                  icon: App.icon("calendar"),
                  title: "Nothing scheduled",
                  description: "No volunteer activities planned for this day yet.",
                  action: `<button class="btn btn-outline btn-sm" id="day-empty-add">${App.icon("plus")} Schedule on this day</button>`,
                })
              : `<div class="cal-detail-list scroll-area">${selTasks.map((t) => this.eventCardHTML(root, t)).join("")}</div>`}
          </div>
        </div>
      </div>`;

    container.querySelector("#cal-prev").addEventListener("click", () => {
      this.state.cursor = new Date(year, month - 1, 1);
      this.load(root);
    });
    container.querySelector("#cal-next").addEventListener("click", () => {
      this.state.cursor = new Date(year, month + 1, 1);
      this.load(root);
    });
    container.querySelector("#cal-today").addEventListener("click", () => {
      const d = new Date();
      this.state.cursor = new Date(d.getFullYear(), d.getMonth(), 1);
      this.state.selectedDay = App.startOfDay(d);
      this.load(root);
    });
    container.querySelector("#day-add-btn").addEventListener("click", () => this.openEventModal(root, null, selKey));
    container.querySelector("#day-empty-add")?.addEventListener("click", () => this.openEventModal(root, null, selKey));

    container.querySelectorAll("[data-day]").forEach((cell) => {
      const selectDay = () => {
        this.state.selectedDay = fromLocalDateKey(cell.dataset.day);
        this.load(root);
      };
      cell.addEventListener("click", (e) => {
        if (e.target.closest("[data-add-day]")) return;
        selectDay();
      });
      cell.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          selectDay();
        }
      });
    });

    container.querySelectorAll("[data-add-day]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const dayKey = btn.dataset.addDay;
        this.state.selectedDay = fromLocalDateKey(dayKey);
        this.openEventModal(root, null, dayKey);
      });
    });

    this.wireEventActions(root, container);
  },

  renderWeek(root, container, byDay, today) {
    const base = this.state.selectedDay ? new Date(this.state.selectedDay) : new Date(today);
    const weekStart = new Date(base);
    weekStart.setDate(base.getDate() - base.getDay());
    const todayKey = localDateKey(today);

    const days = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date(weekStart);
      d.setDate(weekStart.getDate() + i);
      days.push({ date: d, key: localDateKey(d), isToday: localDateKey(d) === todayKey });
    }
    const rangeLabel = `${App.fmtDate(days[0].date)} – ${App.fmtDate(days[6].date)}`;

    container.innerHTML = `
      <div class="card">
        <div class="card-header is-row">
          <div>
            <div class="card-title">Week of ${rangeLabel}</div>
            <div class="card-subtitle">7-day overview — click + on any day to schedule an event</div>
          </div>
          <div class="cal-nav">
            <button class="btn btn-outline btn-icon btn-sm" id="week-prev" aria-label="Previous week">${App.icon("chevL")}</button>
            <button class="btn btn-outline btn-sm" id="week-today">This week</button>
            <button class="btn btn-outline btn-icon btn-sm" id="week-next" aria-label="Next week">${App.icon("chevR")}</button>
          </div>
        </div>
        <div class="card-body">
          <div class="week-grid">
            ${days.map((d) => {
              const list = byDay.get(d.key) || [];
              return `<div class="week-col ${d.isToday ? "is-today" : ""}">
                <div class="week-col-head">
                  <div>
                    <div class="week-day-name">${WEEKDAYS[d.date.getDay()]}</div>
                    <div class="week-day-num">${d.date.getDate()} ${MONTHS[d.date.getMonth()].slice(0, 3)}</div>
                  </div>
                  <button type="button" class="btn btn-ghost btn-icon btn-sm" data-add-day="${d.key}" title="Add event">${App.icon("plus")}</button>
                </div>
                <div class="week-col-body">
                  ${list.length
                    ? list.map((t) => `
                      <div class="week-event-card is-${t.status}">
                        <div class="week-event-time">${App.fmtTime(t.startDate)} – ${App.fmtTime(t.endDate)}</div>
                        <div class="week-event-title">${App.escape(t.title)}</div>
                        <div class="week-event-meta">${App.categoryBadge(t.category)} <span>${t.acceptedCount}/${t.requiredVolunteers}</span></div>
                        <div class="week-event-actions">
                          <button type="button" class="btn btn-outline btn-sm" data-edit-event="${t.id}">Reschedule</button>
                          <button type="button" class="btn btn-ghost btn-sm" data-alloc-event="${t.id}">Allocate</button>
                        </div>
                      </div>`).join("")
                    : `<div class="week-empty">No events</div>`}
                </div>
              </div>`;
            }).join("")}
          </div>
        </div>
      </div>`;

    container.querySelector("#week-prev").addEventListener("click", () => {
      const d = new Date(weekStart); d.setDate(d.getDate() - 7);
      this.state.selectedDay = d;
      this.state.cursor = new Date(d.getFullYear(), d.getMonth(), 1);
      this.load(root);
    });
    container.querySelector("#week-next").addEventListener("click", () => {
      const d = new Date(weekStart); d.setDate(d.getDate() + 7);
      this.state.selectedDay = d;
      this.state.cursor = new Date(d.getFullYear(), d.getMonth(), 1);
      this.load(root);
    });
    container.querySelector("#week-today").addEventListener("click", () => {
      const d = App.startOfDay(new Date());
      this.state.selectedDay = d;
      this.state.cursor = new Date(d.getFullYear(), d.getMonth(), 1);
      this.load(root);
    });
    container.querySelectorAll("[data-add-day]").forEach((btn) => {
      btn.addEventListener("click", () => this.openEventModal(root, null, btn.dataset.addDay));
    });
    this.wireEventActions(root, container);
  },

  renderAgenda(root, container, tasks, today) {
    const scope = this.state.agendaScope;
    const shown = scope === "upcoming"
      ? tasks.filter((t) => new Date(t.endDate || t.startDate) >= today && t.status !== "cancelled")
      : tasks;

    const groups = new Map();
    for (const t of shown) {
      const key = localDateKey(new Date(t.startDate));
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(t);
    }

    container.innerHTML = `
      <div class="card">
        <div class="card-header is-row">
          <div>
            <div class="card-title">Agenda List</div>
            <div class="card-subtitle">${shown.length} ${shown.length === 1 ? "event" : "events"} shown</div>
          </div>
          <div class="segmented">
            <button type="button" class="btn btn-sm ${scope === "upcoming" ? "btn-primary" : "btn-outline"}" data-scope="upcoming">Upcoming</button>
            <button type="button" class="btn btn-sm ${scope === "all" ? "btn-primary" : "btn-outline"}" data-scope="all">All dates</button>
          </div>
        </div>
        <div class="card-body">
          ${shown.length === 0
            ? App.emptyState({
                icon: App.icon("calendar"),
                title: "No events found",
                description: scope === "upcoming" ? "No upcoming events match your filters. Switch to All dates or schedule a new event." : "Try adjusting your search or schedule a new event.",
                action: `<button class="btn btn-primary btn-sm" id="agenda-empty-add">${App.icon("plus")} Schedule Event</button>`,
              })
            : `<div class="agenda-groups">
                ${Array.from(groups.entries()).map(([key, list]) => {
                  const d = fromLocalDateKey(key);
                  const isToday = key === localDateKey(today);
                  return `<div class="agenda-group">
                    <div class="agenda-date-hdr ${isToday ? "is-today" : ""}">
                      <span>${isToday ? "Today · " : ""}${d.toLocaleDateString("en-US", { weekday: "short", day: "numeric", month: "short", year: "numeric" })}</span>
                      <button type="button" class="btn btn-ghost btn-sm" data-add-day="${key}">${App.icon("plus")} Add</button>
                    </div>
                    <div class="agenda-items">${list.map((t) => this.eventCardHTML(root, t)).join("")}</div>
                  </div>`;
                }).join("")}
              </div>`}
        </div>
      </div>`;

    container.querySelectorAll("[data-scope]").forEach((btn) => {
      btn.addEventListener("click", () => {
        this.state.agendaScope = btn.dataset.scope;
        this.load(root);
      });
    });
    container.querySelector("#agenda-empty-add")?.addEventListener("click", () => {
      this.openEventModal(root, null, localDateKey(new Date()));
    });
    container.querySelectorAll("[data-add-day]").forEach((btn) => {
      btn.addEventListener("click", () => this.openEventModal(root, null, btn.dataset.addDay));
    });
    this.wireEventActions(root, container);
  },

  eventCardHTML(_root, t) {
    return `
      <div class="cal-detail-item">
        <div class="cal-detail-head">
          <div class="cal-detail-time">${App.icon("clock")} ${App.fmtTime(t.startDate)} – ${App.fmtTime(t.endDate)} (${App.durationLabel(t.startDate, t.endDate)})</div>
          ${App.taskStatusBadge(t.status)}
        </div>
        <div class="cal-detail-title">${App.escape(t.title)}</div>
        <div class="cal-detail-meta">
          ${App.categoryBadge(t.category)}
          ${t.location ? `<span class="text-muted">${App.icon("pin")} ${App.escape(t.location)}</span>` : ""}
        </div>
        <div class="cal-detail-progress">${App.slotProgress(t.acceptedCount, t.requiredVolunteers)}</div>
        <div class="cal-detail-actions">
          <button type="button" class="btn btn-outline btn-sm" data-edit-event="${t.id}">${App.icon("edit")} Edit / Reschedule</button>
          <button type="button" class="btn btn-outline btn-sm" data-alloc-event="${t.id}">${App.icon("userPlus")} Allocate</button>
          <button type="button" class="btn btn-ghost btn-sm" data-part-event="${t.id}">${App.icon("check")} Attendance</button>
        </div>
      </div>`;
  },

  wireEventActions(root, container) {
    container.querySelectorAll("[data-edit-event]").forEach((btn) => {
      btn.addEventListener("click", () => this.openEventModal(root, btn.dataset.editEvent, null));
    });
    container.querySelectorAll("[data-alloc-event]").forEach((btn) => {
      btn.addEventListener("click", () => App.store.selectTask(btn.dataset.allocEvent));
    });
    container.querySelectorAll("[data-part-event]").forEach((btn) => {
      btn.addEventListener("click", () => App.store.set({ selectedTaskId: btn.dataset.partEvent, view: "participation" }));
    });
  },

  openEventModal(root, existingId, defaultDateKey) {
    const isEdit = Boolean(existingId);
    const initialDate = defaultDateKey || localDateKey(this.state.selectedDay || new Date());
    const state = {
      title: "",
      description: "",
      category: "Community",
      location: "",
      date: initialDate,
      startTime: "09:00",
      endTime: "12:00",
      requiredVolunteers: "6",
      requiredSkills: [],
      status: "open",
    };

    const m = App.openModal({
      title: isEdit ? "Edit / Reschedule Event" : "Schedule New Event",
      description: isEdit
        ? "Quickly update the date, time, location, or status."
        : "Pick a date and time to add this volunteer activity to the schedule.",
      size: "lg",
      body: `
        <div class="form-group">
          <label class="form-label">Event title *</label>
          <input class="form-input" id="se-title" placeholder="e.g. Weekend Food Distribution" />
        </div>
        <div class="form-grid-2">
          <div class="form-group">
            <label class="form-label">Date *</label>
            <input class="form-input" type="date" id="se-date" value="${state.date}" />
          </div>
          <div class="form-group">
            <label class="form-label">Category</label>
            <select class="form-select" id="se-category">
              ${SCHED_CATEGORIES.map((c) => `<option value="${c}">${c}</option>`).join("")}
            </select>
          </div>
        </div>
        <div class="form-grid-2">
          <div class="form-group">
            <label class="form-label">Start time *</label>
            <input class="form-input" type="time" id="se-start" value="${state.startTime}" />
          </div>
          <div class="form-group">
            <label class="form-label">End time *</label>
            <input class="form-input" type="time" id="se-end" value="${state.endTime}" />
          </div>
        </div>
        <div class="sched-duration-presets">
          <span class="text-muted" style="font-size:0.75rem">Quick duration:</span>
          <button type="button" class="chip-toggle" data-dur="2">+2 hours</button>
          <button type="button" class="chip-toggle" data-dur="3">+3 hours</button>
          <button type="button" class="chip-toggle" data-dur="4">+4 hours</button>
          <button type="button" class="chip-toggle" data-dur="6">+6 hours</button>
        </div>
        <div class="form-grid-2" style="margin-top:0.875rem">
          <div class="form-group">
            <label class="form-label">Location</label>
            <input class="form-input" id="se-location" placeholder="e.g. Community Center, Pune" />
          </div>
          <div class="form-group">
            <label class="form-label">Volunteers needed</label>
            <input class="form-input" type="number" min="1" id="se-volunteers" value="${state.requiredVolunteers}" />
          </div>
        </div>
        <div class="form-grid-2">
          <div class="form-group">
            <label class="form-label">Status</label>
            <select class="form-select" id="se-status">
              ${SCHED_STATUSES.map((s) => `<option value="${s}">${s[0].toUpperCase() + s.slice(1)}</option>`).join("")}
            </select>
          </div>
          <div class="form-group">
            <label class="form-label">Description</label>
            <input class="form-input" id="se-desc" placeholder="Brief summary for volunteers" />
          </div>
        </div>
        <div class="form-group">
          <label class="form-label">Required skills (optional)</label>
          <div class="chip-select" id="se-skills"></div>
        </div>`,
      footer: `
        ${isEdit ? `<button type="button" class="btn btn-danger" id="se-delete" style="margin-right:auto">${App.icon("trash")} Delete</button>` : ""}
        <button type="button" class="btn btn-outline" data-close>Cancel</button>
        <button type="button" class="btn btn-primary" id="se-save">${App.icon("save")} ${isEdit ? "Save Schedule" : "Create Event"}</button>`,
    });

    const renderSkills = () => {
      m.$("#se-skills").innerHTML = SCHED_SKILLS.map((s) =>
        `<button type="button" class="chip-toggle ${state.requiredSkills.includes(s) ? "is-active" : ""}" data-skill="${App.escape(s)}">${App.escape(s)}</button>`
      ).join("");
    };

    m.$("#se-skills").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-skill]");
      if (!btn) return;
      const val = btn.dataset.skill;
      state.requiredSkills = state.requiredSkills.includes(val)
        ? state.requiredSkills.filter((x) => x !== val)
        : [...state.requiredSkills, val];
      renderSkills();
    });

    m.$$("[data-dur]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const hrs = Number(btn.dataset.dur);
        const startVal = m.$("#se-start").value || "09:00";
        const [hh, mm] = startVal.split(":").map(Number);
        const endH = Math.min(23, (hh || 0) + hrs);
        const endVal = `${pad2(endH)}:${pad2(mm || 0)}`;
        m.$("#se-end").value = endVal;
        state.endTime = endVal;
      });
    });

    if (isEdit) {
      App.api.get(`/api/tasks/${existingId}`).then((t) => {
        const startDt = new Date(t.startDate);
        const endDt = new Date(t.endDate);
        Object.assign(state, {
          title: t.title || "",
          description: t.description || "",
          category: t.category || "General",
          location: t.location || "",
          date: localDateKey(startDt),
          startTime: localTimeStr(startDt),
          endTime: localTimeStr(endDt),
          requiredVolunteers: String(t.requiredVolunteers || 1),
          requiredSkills: t.requiredSkills || [],
          status: t.status || "open",
        });
        m.$("#se-title").value = state.title;
        m.$("#se-desc").value = state.description;
        m.$("#se-category").value = state.category;
        m.$("#se-location").value = state.location;
        m.$("#se-date").value = state.date;
        m.$("#se-start").value = state.startTime;
        m.$("#se-end").value = state.endTime;
        m.$("#se-volunteers").value = state.requiredVolunteers;
        m.$("#se-status").value = state.status;
        renderSkills();
      });
    } else {
      m.$("#se-category").value = state.category;
      m.$("#se-status").value = state.status;
      renderSkills();
    }

    m.$("#se-delete")?.addEventListener("click", async () => {
      const ok = await App.confirmDialog({
        title: "Delete scheduled event?",
        description: "This will remove the event and all its volunteer assignments.",
        confirmLabel: "Delete",
        destructive: true,
      });
      if (!ok) return;
      await App.api.del(`/api/tasks/${existingId}`);
      App.toastSuccess("Event deleted");
      m.close();
      this.load(root);
    });

    m.$("#se-save").addEventListener("click", async () => {
      const title = m.$("#se-title").value.trim();
      const dateVal = m.$("#se-date").value;
      const startVal = m.$("#se-start").value;
      const endVal = m.$("#se-end").value;
      if (!title) return App.toastError("Please enter an event title.");
      if (!dateVal || !startVal || !endVal) return App.toastError("Date, start time, and end time are required.");
      const startDt = combineDateTime(dateVal, startVal);
      const endDt = combineDateTime(dateVal, endVal);
      if (endDt <= startDt) return App.toastError("End time must be after start time.");

      const payload = {
        title,
        description: m.$("#se-desc").value.trim(),
        category: m.$("#se-category").value,
        location: m.$("#se-location").value.trim(),
        startDate: startDt.toISOString(),
        endDate: endDt.toISOString(),
        requiredVolunteers: Math.max(1, Number(m.$("#se-volunteers").value) || 1),
        requiredSkills: state.requiredSkills,
        status: m.$("#se-status").value,
      };
      const saveBtn = m.$("#se-save");
      saveBtn.disabled = true;
      try {
        if (isEdit) {
          await App.api.patch(`/api/tasks/${existingId}`, payload);
          App.toastSuccess("Schedule updated");
        } else {
          await App.api.post("/api/tasks", payload);
          App.toastSuccess("Event added to schedule");
        }
        this.state.selectedDay = fromLocalDateKey(dateVal);
        this.state.cursor = new Date(this.state.selectedDay.getFullYear(), this.state.selectedDay.getMonth(), 1);
        m.close();
        this.load(root);
      } catch {
        saveBtn.disabled = false;
      }
    });
  },
};
