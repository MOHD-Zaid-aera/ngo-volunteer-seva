// utils.js — DOM helpers, toasts, modal, badges, date formatting.
// Attaches to a global `App` namespace.
window.App = window.App || {};

/* ---------------- DOM ---------------- */
App.$ = (sel, root = document) => root.querySelector(sel);
App.$$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
App.h = (html) => {
  const t = document.createElement("template");
  t.innerHTML = html.trim();
  return t.content.firstElementChild;
};
App.escape = (s) =>
  String(s == null ? "" : s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

/* ---------------- Toast ---------------- */
App.toast = (type, message, opts = {}) => {
  const root = document.getElementById("toast-root");
  if (!root) return;
  const el = document.createElement("div");
  el.className = `toast ${type}`;
  el.innerHTML = `<span>${App.escape(message)}</span>`;
  if (opts.description) el.innerHTML += `<div class="toast-desc">${App.escape(opts.description)}</div>`;
  root.appendChild(el);
  requestAnimationFrame(() => el.classList.add("show"));
  setTimeout(() => {
    el.classList.remove("show");
    setTimeout(() => el.remove(), 300);
  }, opts.duration || 3800);
};
App.toastSuccess = (m, d) => App.toast("success", m, { description: d });
App.toastError = (m, d) => App.toast("error", m, { description: d });
App.toastInfo = (m, d) => App.toast("info", m, { description: d });

/* ---------------- Modal ---------------- */
App.openModal = ({ title, description = "", body, footer = "", size = "", className = "" }) => {
  const root = document.getElementById("modal-root");
  const overlay = document.createElement("div");
  overlay.className = "modal-overlay";
  overlay.innerHTML = `
    <div class="modal ${size} ${className}" role="dialog" aria-modal="true" aria-label="${App.escape(title)}">
      <div class="modal-header">
        <div>
          <div class="modal-title">${App.escape(title)}</div>
          ${description ? `<div class="modal-desc">${App.escape(description)}</div>` : ""}
        </div>
        <button class="close-btn btn btn-ghost btn-icon" data-close aria-label="Close">
          <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M19 6.41 17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z" fill="currentColor"/></svg>
        </button>
      </div>
      <div class="modal-body">${body || ""}</div>
      ${footer ? `<div class="modal-footer">${footer}</div>` : ""}
    </div>`;
  root.appendChild(overlay);
  const close = () => {
    overlay.classList.remove("open");
    overlay.remove();
  };
  overlay.addEventListener("click", (e) => {
    if (e.target === overlay || e.target.closest("[data-close]")) close();
  });
  document.addEventListener("keydown", function esc(e) {
    if (e.key === "Escape") {
      close();
      document.removeEventListener("keydown", esc);
    }
  });
  requestAnimationFrame(() => overlay.classList.add("open"));
  return { overlay, close, $: (sel) => overlay.querySelector(sel), $$: (sel) => Array.from(overlay.querySelectorAll(sel)) };
};

App.confirmDialog = ({ title, description = "", confirmLabel = "Confirm", destructive = false }) =>
  new Promise((resolve) => {
    const m = App.openModal({
      title,
      description,
      footer: `
        <button class="btn btn-outline" data-cancel>Cancel</button>
        <button class="btn ${destructive ? "btn-danger" : "btn-primary"}" data-confirm>${App.escape(confirmLabel)}</button>`,
    });
    m.overlay.querySelector("[data-cancel]").onclick = () => {
      m.close();
      resolve(false);
    };
    m.overlay.querySelector("[data-confirm]").onclick = () => {
      m.close();
      resolve(true);
    };
  });

/* ---------------- Date helpers ---------------- */
App.fmtDate = (d) => new Date(d).toLocaleDateString("en-US", { day: "numeric", month: "short", year: "numeric" });
App.fmtTime = (d) => new Date(d).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
App.fmtDateTime = (d) => new Date(d).toLocaleString("en-US", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" });
App.fmtRelative = (d) => {
  const date = new Date(d);
  const diff = date.getTime() - Date.now();
  const abs = Math.abs(diff);
  const day = 86400000, hour = 3600000, min = 60000;
  if (abs < min) return "just now";
  if (abs < hour) { const m = Math.round(abs / min); return diff < 0 ? `${m}m ago` : `in ${m}m`; }
  if (abs < day) { const h = Math.round(abs / hour); return diff < 0 ? `${h}h ago` : `in ${h}h`; }
  const dd = Math.round(abs / day);
  return diff < 0 ? `${dd}d ago` : `in ${dd}d`;
};
App.durationLabel = (start, end) => {
  const hrs = Math.max(0.5, Math.round(((new Date(end) - new Date(start)) / 3600000) * 2) / 2);
  return `${hrs}h`;
};
App.isSameDay = (a, b) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
App.startOfDay = (d) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };

/* ---------------- Badge helpers ---------------- */
App.volunteerStatusBadge = (status) => {
  const map = { active: "badge-active", pending: "badge-pending", inactive: "badge-inactive" };
  return `<span class="badge ${map[status] || "badge-pending"}">${App.escape(status)}</span>`;
};
App.taskStatusBadge = (status) => {
  const map = { draft: "badge-draft", open: "badge-open", full: "badge-full", ongoing: "badge-ongoing", completed: "badge-completed", cancelled: "badge-cancelled" };
  return `<span class="badge ${map[status] || "badge-open"}">${App.escape(status)}</span>`;
};
App.assignmentStatusBadge = (status) => {
  const map = { assigned: "badge-assigned", accepted: "badge-accepted", declined: "badge-declined", completed: "badge-completed", no_show: "badge-no_show" };
  return `<span class="badge ${map[status] || "badge-assigned"}">${App.escape(status.replace("_", " "))}</span>`;
};
App.categoryBadge = (category) => {
  const cls = "cat-" + String(category).replace(/[^a-zA-Z]/g, "-");
  return `<span class="category ${cls}">${App.escape(category)}</span>`;
};
App.skillChip = (label, isMatch = false) =>
  `<span class="chip${isMatch ? " is-match" : ""}">${App.escape(label)}${isMatch ? " ✓" : ""}</span>`;
App.avatar = (name, cls = "") => {
  const init = name.split(" ").map((p) => p[0]).filter(Boolean).slice(0, 2).join("").toUpperCase();
  const colors = [
    ["#d1fae5", "#047857"], ["fef3c7", "#b45309"], ["ccfbf1", "#0f766e"],
    ["ede9fe", "#6d28d9"], ["ffe4e6", "#be123c"], ["ffedd5", "#c2410c"],
  ];
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = name.charCodeAt(i) + ((hash << 5) - hash);
  const [bg, fg] = colors[Math.abs(hash) % colors.length];
  return `<span class="avatar ${cls}" style="background:${bg};color:${fg}">${App.escape(init)}</span>`;
};
App.slotProgress = (filled, total) => {
  const pct = total > 0 ? Math.min(100, (filled / total) * 100) : 0;
  const full = filled >= total;
  return `<div class="slot-progress">
    <div class="progress-row">
      <span class="${full ? "text-full" : "text-muted"}">${filled}/${total} volunteers</span>
      ${full ? '<span class="text-full">Full</span>' : ""}
    </div>
    <div class="progress"><div class="progress-bar ${full ? "is-full" : ""}" style="width:${pct}%"></div></div>
  </div>`;
};
App.emptyState = ({ icon = "", title, description = "", action = "" }) =>
  `<div class="empty-state">
    <div class="empty-icon">${icon || '<svg viewBox="0 0 24 24" width="24" height="24"><path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm1 15h-2v-2h2v2zm0-4h-2V7h2v6z" fill="currentColor"/></svg>'}</div>
    <div class="empty-title">${App.escape(title)}</div>
    ${description ? `<div class="empty-desc">${App.escape(description)}</div>` : ""}
    ${action ? `<div class="empty-action">${action}</div>` : ""}
  </div>`;
App.pageHeader = ({ title, description = "", iconSvg = "", action = "" }) =>
  `<div class="page-header">
    <div class="page-header-left">
      ${iconSvg ? `<div class="page-header-icon">${iconSvg}</div>` : ""}
      <div>
        <h1 class="page-header-title">${App.escape(title)}</h1>
        ${description ? `<p class="page-header-desc">${App.escape(description)}</p>` : ""}
      </div>
    </div>
    ${action ? `<div class="page-header-actions">${action}</div>` : ""}
  </div>`;
App.icon = (name) => App.ICONS[name] || "";

/* ---------------- Animations (scroll reveal & stat count-up) ---------------- */
App.initAnimations = (root = document) => {
  if (!root) return;
  const reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const revealEls = Array.from(root.querySelectorAll(
    ".how-step, .cause-tile, .public-opportunity-card, .testimonial-card, .faq-item, .public-bottom-cta, .public-report-panel, .public-stat-card"
  ));

  revealEls.forEach((el, idx) => {
    if (reduced) {
      el.classList.add("is-visible");
      return;
    }
    el.classList.add("anim-reveal");
    el.style.setProperty("--reveal-delay", `${(idx % 6) * 65}ms`);
  });

  if (!reduced && revealEls.length) {
    if ("IntersectionObserver" in window) {
      const io = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            io.unobserve(entry.target);
          }
        });
      }, { threshold: 0.08, rootMargin: "0px 0px -24px 0px" });
      revealEls.forEach((el) => io.observe(el));
    } else {
      revealEls.forEach((el) => el.classList.add("is-visible"));
    }
  }

  // Smooth number count-up on KPI / impact stat values
  if (!reduced) {
    root.querySelectorAll(".public-stat-value, .stat-value, .sched-kpi-val").forEach((el) => {
      if (el.dataset.counted) return;
      const raw = el.textContent.trim();
      const match = raw.match(/^(\d+(?:\.\d+)?)(%|h)?$/);
      if (!match) return;
      const target = Number(match[1]);
      const suffix = match[2] || "";
      if (!Number.isFinite(target) || target <= 0) return;
      el.dataset.counted = "1";
      const isFloat = match[1].includes(".");
      const duration = Math.min(950, Math.max(420, target * 12));
      const start = performance.now();
      const tick = (now) => {
        const p = Math.min(1, (now - start) / duration);
        const eased = 1 - Math.pow(1 - p, 3);
        const val = target * eased;
        el.textContent = (isFloat ? val.toFixed(1) : Math.round(val)) + suffix;
        if (p < 1) requestAnimationFrame(tick);
        else el.textContent = raw;
      };
      requestAnimationFrame(tick);
    });
  }

  // Interactive cursor spotlight & gentle 3D tilt on cards + hero art parallax
  const finePointer = window.matchMedia && window.matchMedia("(pointer: fine)").matches;
  if (!reduced && finePointer) {
    root.querySelectorAll(".public-opportunity-card, .how-step, .testimonial-card, .cause-tile, .vol-card, .task-card").forEach((card) => {
      card.classList.add("spotlight-card");
      card.addEventListener("mousemove", (e) => {
        const rect = card.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;
        card.style.setProperty("--mx", `${x}px`);
        card.style.setProperty("--my", `${y}px`);
        const rx = ((y / rect.height) - 0.5) * -4;
        const ry = ((x / rect.width) - 0.5) * 4;
        card.style.transform = `perspective(700px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg) translateY(-4px)`;
      });
      card.addEventListener("mouseleave", () => {
        card.style.transform = "";
      });
    });

    const hero = root.querySelector(".public-hero");
    const heroArt = root.querySelector(".public-hero-art");
    if (hero && heroArt) {
      hero.addEventListener("mousemove", (e) => {
        const rect = hero.getBoundingClientRect();
        const dx = ((e.clientX - rect.left) / rect.width) - 0.5;
        const dy = ((e.clientY - rect.top) / rect.height) - 0.5;
        heroArt.style.transform = `translate3d(${(dx * 16).toFixed(1)}px, ${(dy * 12).toFixed(1)}px, 0) rotateX(${(-dy * 6).toFixed(2)}deg) rotateY(${(dx * 6).toFixed(2)}deg)`;
      });
      hero.addEventListener("mouseleave", () => {
        heroArt.style.transform = "";
      });
    }
  }
};

/* ---------------- Lightweight celebration burst ---------------- */
App.celebrate = () => {
  if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const layer = document.createElement("div");
  layer.className = "confetti-layer";
  layer.setAttribute("aria-hidden", "true");
  const colors = ["#c2410c", "#fb923c", "#f59e0b", "#14b8a6", "#ec4899", "#8b5cf6"];
  for (let i = 0; i < 28; i++) {
    const piece = document.createElement("span");
    piece.className = "confetti-piece";
    piece.style.setProperty("--cx", `${(Math.random() - 0.5) * 320}px`);
    piece.style.setProperty("--cy", `${-90 - Math.random() * 190}px`);
    piece.style.setProperty("--cr", `${Math.round((Math.random() - 0.5) * 540)}deg`);
    piece.style.setProperty("--cd", `${Math.round(Math.random() * 140)}ms`);
    piece.style.background = colors[i % colors.length];
    layer.appendChild(piece);
  }
  document.body.appendChild(layer);
  setTimeout(() => layer.remove(), 1400);
};

/* ---------------- SVG icon set ---------------- */
App.ICONS = {
  users: '<svg viewBox="0 0 24 24" width="20" height="20"><path d="M16 11c1.66 0 3-1.34 3-3s-1.34-3-3-3-3 1.34-3 3 1.34 3 3 3zm-8 0c1.66 0 3-1.34 3-3S9.66 5 8 5 5 6.34 5 8s1.34 3 3 3zm0 2c-2.33 0-7 1.17-7 3.5V19h14v-2.5c0-2.33-4.67-3.5-7-3.5zm8 0c-.29 0-.62.02-.97.05 1.16.84 1.97 1.97 1.97 3.45V19h6v-2.5c0-2.33-4.67-3.5-7-3.5z" fill="currentColor"/></svg>',
  plus: '<svg viewBox="0 0 24 24" width="20" height="20"><path d="M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z" fill="currentColor"/></svg>',
  search: '<svg viewBox="0 0 24 24" width="20" height="20"><path d="M15.5 14h-.79l-.28-.27a6.5 6.5 0 1 0-.7.7l.27.28v.79l5 4.99L20.49 19l-4.99-5zm-6 0A4.5 4.5 0 1 1 14 9.5 4.49 4.49 0 0 1 9.5 14z" fill="currentColor"/></svg>',
  clipboard: '<svg viewBox="0 0 24 24" width="20" height="20"><path d="M19 3h-4.18C14.4 1.84 13.3 1 12 1s-2.4.84-2.82 2H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm-9 14l-5-5 1.41-1.41L10 14.17l7.59-7.59L19 8l-9 9z" fill="currentColor"/></svg>',
  calendar: '<svg viewBox="0 0 24 24" width="20" height="20"><path d="M19 4h-1V2h-2v2H8V2H6v2H5c-1.11 0-1.99.9-1.99 2L3 20a2 2 0 0 0 2 2h14c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm0 16H5V10h14v10zM7 12h5v5H7v-5z" fill="currentColor"/></svg>',
  userPlus: '<svg viewBox="0 0 24 24" width="20" height="20"><path d="M15 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm-9-1V8H4v3H1v2h3v3h2v-3h3v-2H6zm9 3c-2.67 0-8 1.34-8 4v3h16v-3c0-2.66-5.33-4-8-4z" fill="currentColor"/></svg>',
  check: '<svg viewBox="0 0 24 24" width="20" height="20"><path d="M9 16.17 4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41L9 16.17z" fill="currentColor"/></svg>',
  chart: '<svg viewBox="0 0 24 24" width="20" height="20"><path d="M5 9.2h3V19H5V9.2zM10.6 5h2.8v14h-2.8V5zm5.6 8H19v6h-2.8v-6z" fill="currentColor"/></svg>',
  clock: '<svg viewBox="0 0 24 24" width="18" height="18"><path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 18a8 8 0 1 1 0-16 8 8 0 0 1 0 16zm.5-13H11v6l5.2 3.2.8-1.3-4.5-2.7V7z" fill="currentColor"/></svg>',
  pin: '<svg viewBox="0 0 24 24" width="18" height="18"><path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5a2.5 2.5 0 1 1 0-5 2.5 2.5 0 0 1 0 5z" fill="currentColor"/></svg>',
  star: '<svg viewBox="0 0 24 24" width="20" height="20"><path d="M12 17.27 18.18 21l-1.64-7.03L22 9.24l-7.19-.61L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21z" fill="currentColor"/></svg>',
  arrow: '<svg viewBox="0 0 24 24" width="16" height="16"><path d="M5 12h12l-6-6 1.41-1.41L21.41 12l-9 9L12 19.59 18 13H5v-1z" fill="currentColor"/></svg>',
  back: '<svg viewBox="0 0 24 24" width="16" height="16"><path d="M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z" fill="currentColor"/></svg>',
  trash: '<svg viewBox="0 0 24 24" width="16" height="16"><path d="M6 19a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z" fill="currentColor"/></svg>',
  edit: '<svg viewBox="0 0 24 24" width="16" height="16"><path d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04a1 1 0 0 0 0-1.41l-2.34-2.34a1 1 0 0 0-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z" fill="currentColor"/></svg>',
  eye: '<svg viewBox="0 0 24 24" width="16" height="16"><path d="M12 4.5C7 4.5 2.73 7.61 1 12c1.73 4.39 6 7.5 11 7.5s9.27-3.11 11-7.5c-1.73-4.39-6-7.5-11-7.5zM12 17a5 5 0 1 1 0-10 5 5 0 0 1 0 10zm0-8a3 3 0 1 0 0 6 3 3 0 0 0 0-6z" fill="currentColor"/></svg>',
  more: '<svg viewBox="0 0 24 24" width="16" height="16"><path d="M12 8a2 2 0 1 0 0-4 2 2 0 0 0 0 4zm0 2a2 2 0 1 0 0 4 2 2 0 0 0 0-4zm0 6a2 2 0 1 0 0 4 2 2 0 0 0 0-4z" fill="currentColor"/></svg>',
  close: '<svg viewBox="0 0 24 24" width="16" height="16"><path d="M19 6.41 17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z" fill="currentColor"/></svg>',
  sparkles: '<svg viewBox="0 0 24 24" width="16" height="16"><path d="M12 2l1.5 5.5L19 9l-5.5 1.5L12 16l-1.5-5.5L5 9l5.5-1.5L12 2z" fill="currentColor"/></svg>',
  activity: '<svg viewBox="0 0 24 24" width="16" height="16"><path d="M3.5 18.49l6-6.01 4 4L22 6.92l-1.41-1.41-7.09 7.97-4-4L2 16.99z" fill="currentColor"/></svg>',
  award: '<svg viewBox="0 0 24 24" width="18" height="18"><path d="M19 5h-2V3H7v2H5a2 2 0 0 0-2 2v1c0 2.55 1.92 4.63 4.39 4.94A5.01 5.01 0 0 0 10 14.9V17H7v2h10v-2h-3v-2.1a5.01 5.01 0 0 0 2.61-1.96C19.08 12.63 21 10.55 21 8V7a2 2 0 0 0-2-2zM5 8V7h2v3.82C5.84 10.4 5 9.3 5 8zm14 0c0 1.3-.84 2.4-2 2.82V7h2v1z" fill="currentColor"/></svg>',
  trend: '<svg viewBox="0 0 24 24" width="18" height="18"><path d="M16 6l2.29 2.29-4.88 4.88-4-4L2 16.59 3.41 18l6-6 4 4 6.3-6.29L22 12V6z" fill="currentColor"/></svg>',
  target: '<svg viewBox="0 0 24 24" width="18" height="18"><path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 18a8 8 0 1 1 0-16 8 8 0 0 1 0 16zm0-12a4 4 0 1 0 0 8 4 4 0 0 0 0-8zm0 6a2 2 0 1 1 0-4 2 2 0 0 1 0 4z" fill="currentColor"/></svg>',
  percent: '<svg viewBox="0 0 24 24" width="18" height="18"><path d="M7.5 4A3.5 3.5 0 1 0 11 7.5 3.5 3.5 0 0 0 7.5 4zm0 5A1.5 1.5 0 1 1 9 7.5 1.5 1.5 0 0 1 7.5 9zm9 3a3.5 3.5 0 1 0 3.5 3.5 3.5 3.5 0 0 0-3.5-3.5zm0 5a1.5 1.5 0 1 1 1.5-1.5 1.5 1.5 0 0 1-1.5 1.5zM5.59 19 4 17.41 17.41 4 19 5.59z" fill="currentColor"/></svg>',
  mail: '<svg viewBox="0 0 24 24" width="16" height="16"><path d="M20 4H4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2zm0 4-8 5-8-5V6l8 5 8-5z" fill="currentColor"/></svg>',
  phone: '<svg viewBox="0 0 24 24" width="16" height="16"><path d="M6.62 10.79a15.05 15.05 0 0 0 6.59 6.59l2.2-2.2a1 1 0 0 1 1.02-.24 11.36 11.36 0 0 0 3.57.57 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1 11.36 11.36 0 0 0 .57 3.57 1 1 0 0 1-.24 1.02l-2.2 2.2z" fill="currentColor"/></svg>',
  heart: '<svg viewBox="0 0 24 24" width="18" height="18"><path d="M12 21s-7.5-4.6-10-9.2C.4 8.3 2 5 5.2 5c2 0 3.4 1.2 4.8 3 1.4-1.8 2.8-3 4.8-3C18 5 19.6 8.3 22 11.8 19.5 16.4 12 21 12 21z" fill="currentColor"/></svg>',
  save: '<svg viewBox="0 0 24 24" width="16" height="16"><path d="M17 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14c1.1 0 2-.9 2-2V7l-4-4zm-5 16a3 3 0 1 1 0-6 3 3 0 0 1 0 6zm3-10H5V5h10z" fill="currentColor"/></svg>',
  chevL: '<svg viewBox="0 0 24 24" width="20" height="20"><path d="M15.41 7.41 14 6l-6 6 6 6 1.41-1.41L10.83 12z" fill="currentColor"/></svg>',
  chevR: '<svg viewBox="0 0 24 24" width="20" height="20"><path d="M10 6 8.59 7.41 13.17 12l-4.58 4.59L10 18l6-6z" fill="currentColor"/></svg>',
};
