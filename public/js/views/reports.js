// views/reports.js — analytics with hand-drawn SVG charts (no chart library).
window.App = window.App || {};
App.views = App.views || {};

const CHART_COLORS = ["#c2410c", "#f59e0b", "#14b8a6", "#8b5cf6", "#ef4444", "#0d9488"];

App.views.reports = {
  async render(root) {
    root.innerHTML = App.pageHeader({
      title: "Reports & Analytics",
      description: "Measure engagement, participation and community impact over time.",
      iconSvg: App.icon("chart"),
    }) + `<div id="rep-content"><div class="loading-state"><div class="spinner"></div></div></div>`;

    const stats = await App.api.get("/api/stats");
    root.querySelector("#rep-content").innerHTML = `
      <div class="stat-grid">
        ${this.stat("primary", App.icon("users"), "Total Volunteers", stats.totalVolunteers, `${stats.activeVolunteers} active`)}
        ${this.stat("teal", App.icon("clock"), "Hours Served", Math.round(stats.totalHours), "Across all tasks")}
        ${this.stat("amber", App.icon("percent"), "Attendance Rate", stats.attendanceRate + "%", "Of logged participation")}
        ${this.stat("violet", App.icon("check"), "Tasks Completed", stats.completedTasks, `${stats.totalAssignments} assignments`)}
      </div>
      <div class="rep-grid">
        <div class="card chart-card">
          <div class="card-header"><div class="card-title">${App.icon("users")} Volunteers by Status</div><div class="card-subtitle">Distribution of the volunteer base</div></div>
          <div class="card-body">${this.donut(stats.volunteersByStatus)}</div>
        </div>
        <div class="card chart-card">
          <div class="card-header"><div class="card-title">${App.icon("target")} Tasks by Category</div><div class="card-subtitle">Where volunteering effort is focused</div></div>
          <div class="card-body">${this.bar(stats.tasksByCategory)}</div>
        </div>
        <div class="card chart-card" style="grid-column:1/-1">
          <div class="card-header"><div class="card-title">${App.icon("trend")} Volunteer Hours — Last 6 Months</div><div class="card-subtitle">Total hours served per month</div></div>
          <div class="card-body">${this.area(stats.hoursByMonth)}</div>
        </div>
      </div>
      <div class="card">
        <div class="card-header"><div class="card-title">${App.icon("award")} Top Volunteers by Hours</div><div class="card-subtitle">Recognising the most engaged members of the community</div></div>
        <div class="card-body">
          ${stats.topVolunteers.length === 0
            ? `<div class="text-muted text-sm" style="padding:1.5rem;text-align:center">No participation recorded yet.</div>`
            : `<ul class="leaderboard">${stats.topVolunteers.map((v, i) => {
                const max = stats.topVolunteers[0].hours || 1;
                const pct = max > 0 ? (v.hours / max) * 100 : 0;
                return `<li class="leader-item">
                  <div class="leader-rank">${i + 1}</div>
                  ${App.avatar(v.name)}
                  <div class="leader-body">
                    <div class="leader-name">${App.escape(v.name)}</div>
                    <div class="progress"><div class="progress-bar" style="width:${pct}%"></div></div>
                  </div>
                  <div class="leader-stats"><div class="leader-hours">${Math.round(v.hours)}h</div><div class="leader-tasks">${v.tasks} tasks</div></div>
                  ${i === 0 ? `<span class="chip is-match">Top</span>` : ""}
                </li>`;
              }).join("")}</ul>`}
        </div>
      </div>`;
  },

  stat(accent, icon, label, value, sub) {
    return `<div class="stat-card card"><div class="stat-icon accent-${accent}">${icon}</div><div class="stat-body"><div class="stat-label">${label}</div><div class="stat-value">${value}</div><div class="stat-sub">${App.escape(sub)}</div></div></div>`;
  },

  donut(data) {
    if (!data || !data.length) return `<div class="text-muted text-sm" style="text-align:center;padding:2rem">No data</div>`;
    const total = data.reduce((s, d) => s + d.value, 0);
    const cx = 80, cy = 80, rOut = 80, rIn = 50;
    let angle = -Math.PI / 2;
    const arcs = data.map((d, i) => {
      const frac = d.value / total;
      const a0 = angle, a1 = angle + frac * Math.PI * 2;
      angle = a1;
      const x0 = cx + rOut * Math.cos(a0), y0 = cy + rOut * Math.sin(a0);
      const x1 = cx + rOut * Math.cos(a1), y1 = cy + rOut * Math.sin(a1);
      const x2 = cx + rIn * Math.cos(a1), y2 = cy + rIn * Math.sin(a1);
      const x3 = cx + rIn * Math.cos(a0), y3 = cy + rIn * Math.sin(a0);
      const large = frac > 0.5 ? 1 : 0;
      const path = `M${x0},${y0} A${rOut},${rOut} 0 ${large} 1 ${x1},${y1} L${x2},${y2} A${rIn},${rIn} 0 ${large} 0 ${x3},${y3} Z`;
      return `<path d="${path}" fill="${CHART_COLORS[i % CHART_COLORS.length]}" />`;
    }).join("");
    return `<div class="donut-wrap">
      <svg viewBox="0 0 160 160" width="160" height="160">${arcs}<text x="80" y="78" text-anchor="middle" font-size="22" font-weight="700" fill="var(--fg)">${total}</text><text x="80" y="96" text-anchor="middle" font-size="10" fill="var(--muted-fg)">total</text></svg>
      <ul class="legend">${data.map((d, i) => `<li class="legend-item"><span class="legend-dot" style="background:${CHART_COLORS[i % CHART_COLORS.length]}"></span>${App.escape(d.label)}<strong style="margin-left:auto">${d.value}</strong></li>`).join("")}</ul>
    </div>`;
  },

  bar(data) {
    if (!data || !data.length) return `<div class="text-muted text-sm" style="text-align:center;padding:2rem">No data</div>`;
    const max = Math.max(...data.map((d) => d.value), 1);
    const W = 320, H = 160, pad = 24, barW = Math.min(36, (W - pad * 2) / data.length - 8);
    const xStep = (W - pad * 2) / data.length;
    const bars = data.map((d, i) => {
      const h = (d.value / max) * (H - pad * 2);
      const x = pad + i * xStep + (xStep - barW) / 2;
      const y = H - pad - h;
      return `<rect x="${x}" y="${y}" width="${barW}" height="${h}" rx="4" fill="${CHART_COLORS[i % CHART_COLORS.length]}" /><text x="${x + barW / 2}" y="${H - pad + 12}" text-anchor="middle" font-size="8" fill="var(--muted-fg)">${App.escape(d.label.slice(0, 4))}</text>`;
    }).join("");
    const grid = [0, 0.5, 1].map((g) => `<line x1="${pad}" y1="${H - pad - g * (H - pad * 2)}" x2="${W - pad}" y2="${H - pad - g * (H - pad * 2)}" stroke="var(--border)" stroke-dasharray="2 2" />`).join("");
    return `<svg viewBox="0 0 ${W} ${H}" style="width:100%;max-width:${W}px;height:auto">${grid}${bars}</svg>`;
  },

  area(data) {
    if (!data || !data.length) return `<div class="text-muted text-sm" style="text-align:center;padding:2rem">No data</div>`;
    const W = 640, H = 220, padL = 32, padR = 12, padT = 12, padB = 24;
    const max = Math.max(...data.map((d) => d.value), 1);
    const xStep = (W - padL - padR) / (data.length - 1 || 1);
    const pts = data.map((d, i) => [padL + i * xStep, H - padB - (d.value / max) * (H - padT - padB)]);
    const line = pts.map((p, i) => (i === 0 ? `M${p[0]},${p[1]}` : `L${p[0]},${p[1]}`)).join(" ");
    const area = `${line} L${pts[pts.length - 1][0]},${H - padB} L${pts[0][0]},${H - padB} Z`;
    const grid = [0, 0.5, 1].map((g) => `<line x1="${padL}" y1="${H - padB - g * (H - padT - padB)}" x2="${W - padR}" y2="${H - padB - g * (H - padT - padB)}" stroke="var(--border)" stroke-dasharray="2 2" />`).join("");
    const dots = pts.map((p) => `<circle cx="${p[0]}" cy="${p[1]}" r="3" fill="var(--primary)" />`).join("");
    const labels = data.map((d, i) => `<text x="${padL + i * xStep}" y="${H - 6}" text-anchor="middle" font-size="10" fill="var(--muted-fg)">${App.escape(d.label)}</text>`).join("");
    const defs = `<defs><linearGradient id="areaGrad" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="${CHART_COLORS[0]}" stop-opacity="0.4" /><stop offset="100%" stop-color="${CHART_COLORS[0]}" stop-opacity="0" /></linearGradient></defs>`;
    return `<svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto">${defs}${grid}<path d="${area}" fill="url(#areaGrad)" /><path d="${line}" fill="none" stroke="${CHART_COLORS[0]}" stroke-width="2" />${dots}${labels}</svg>`;
  },
};
