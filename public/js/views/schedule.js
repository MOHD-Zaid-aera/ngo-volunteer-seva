// views/schedule.js
window.App = window.App || {};
App.views = App.views || {};

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

App.views.schedule = {
  state: { cursor: new Date(new Date().getFullYear(), new Date().getMonth(), 1), selectedDay: App.startOfDay(new Date()) },

  async render(root) {
    root.innerHTML = App.pageHeader({
      title: "Schedule",
      description: "A shared calendar of all volunteer activities and events.",
      iconSvg: App.icon("calendar"),
    }) + `<div id="sched-content"><div class="loading-state"><div class="spinner"></div></div></div>`;
    await this.load(root);
  },

  async load(root) {
    const content = root.querySelector("#sched-content");
    const tasks = await App.api.get("/api/tasks");
    const byDay = new Map();
    for (const t of tasks) {
      const key = App.startOfDay(new Date(t.startDate)).toISOString().slice(0, 10);
      if (!byDay.has(key)) byDay.set(key, []);
      byDay.get(key).push(t);
    }
    const cursor = this.state.cursor;
    const year = cursor.getFullYear();
    const month = cursor.getMonth();
    const first = new Date(year, month, 1);
    const gridStart = new Date(year, month, 1 - first.getDay());
    const today = App.startOfDay(new Date());
    const cells = [];
    for (let i = 0; i < 42; i++) {
      const d = new Date(gridStart); d.setDate(gridStart.getDate() + i);
      cells.push({ date: d, inMonth: d.getMonth() === month, isToday: App.startOfDay(d).getTime() === today.getTime() });
    }
    const selKey = this.state.selectedDay ? App.startOfDay(this.state.selectedDay).toISOString().slice(0, 10) : null;
    const selTasks = selKey ? byDay.get(selKey) || [] : [];

    content.className = "sched-layout";
    content.innerHTML = `
      <div class="card cal-card">
        <div class="card-header is-row">
          <div>
            <div class="card-title">${MONTHS[month]} ${year}</div>
            <div class="card-subtitle">Click a day to see scheduled activities</div>
          </div>
          <div class="cal-nav">
            <button class="btn btn-outline btn-icon" id="cal-prev">${App.icon("chevL")}</button>
            <button class="btn btn-outline btn-sm" id="cal-today">Today</button>
            <button class="btn btn-outline btn-icon" id="cal-next">${App.icon("chevR")}</button>
          </div>
        </div>
        <div class="card-body">
          <div class="calendar-head-row">${WEEKDAYS.map((d) => `<div class="calendar-head">${d}</div>`).join("")}</div>
          <div class="calendar-grid">
            ${cells.map((c) => {
              const key = App.startOfDay(c.date).toISOString().slice(0, 10);
              const dayTasks = byDay.get(key) || [];
              const sel = this.state.selectedDay && App.startOfDay(c.date).getTime() === App.startOfDay(this.state.selectedDay).getTime();
              const cls = ["calendar-cell"];
              if (!c.inMonth) cls.push("outside");
              if (c.isToday) cls.push("is-today");
              if (sel) cls.push("is-selected");
              return `<button class="${cls.join(" ")}" data-day="${key}">
                <span class="day-num ${c.isToday ? "today" : ""}">${c.date.getDate()}</span>
                <div class="cal-events">${dayTasks.slice(0, 3).map((t) => `<div class="cal-event is-${t.status}">${App.escape(t.title)}</div>`).join("")}${dayTasks.length > 3 ? `<div class="cal-more">+${dayTasks.length - 3} more</div>` : ""}</div>
              </button>`;
            }).join("")}
          </div>
        </div>
      </div>
      <div class="card cal-detail">
        <div class="card-header">
          <div class="card-title">${this.state.selectedDay ? this.state.selectedDay.toLocaleDateString("en-US", { weekday: "long", day: "numeric", month: "long" }) : "Select a day"}</div>
          <div class="card-subtitle">${selTasks.length} scheduled ${selTasks.length === 1 ? "activity" : "activities"}</div>
        </div>
        <div class="card-body">
          ${selTasks.length === 0
            ? App.emptyState({ icon: App.icon("calendar"), title: "Nothing scheduled", description: "No activities planned for this day." })
            : `<ul class="cal-detail-list scroll-area">${selTasks.map((t) => `
                <li><button class="cal-detail-item" data-task="${t.id}">
                  <div class="cal-detail-time">${App.fmtTime(t.startDate)}</div>
                  <div class="cal-detail-info">
                    <div class="cal-detail-title">${App.escape(t.title)}</div>
                    <div class="cal-detail-cat">${App.categoryBadge(t.category)}</div>
                    <div class="cal-detail-progress">${App.slotProgress(t.acceptedCount, t.requiredVolunteers)}</div>
                  </div>
                  ${App.taskStatusBadge(t.status)}
                </button></li>`).join("")}</ul>`}
        </div>
      </div>`;

    content.querySelector("#cal-prev").addEventListener("click", () => { this.state.cursor = new Date(year, month - 1, 1); this.load(root); });
    content.querySelector("#cal-next").addEventListener("click", () => { this.state.cursor = new Date(year, month + 1, 1); this.load(root); });
    content.querySelector("#cal-today").addEventListener("click", () => { const d = new Date(); this.state.cursor = new Date(d.getFullYear(), d.getMonth(), 1); this.state.selectedDay = App.startOfDay(d); this.load(root); });
    content.querySelectorAll("[data-day]").forEach((b) => b.addEventListener("click", () => { this.state.selectedDay = new Date(b.dataset.day + "T00:00:00"); this.load(root); }));
    content.querySelectorAll("[data-task]").forEach((b) => b.addEventListener("click", () => App.store.selectTask(b.dataset.task)));
  },
};
