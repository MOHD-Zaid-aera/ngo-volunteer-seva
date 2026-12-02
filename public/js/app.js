// app.js — public experience, role-aware sign-in, and protected admin dashboard.
window.App = window.App || {};

(function () {
  const root = () => document.getElementById("view-root");
  const nav = document.getElementById("main-nav");
  const menuBtn = document.getElementById("menu-toggle");
  const backdrop = document.getElementById("nav-backdrop");
  const accountButton = document.getElementById("account-button");
  const isMobileNav = () => window.matchMedia("(max-width: 1280px)").matches;
  App.session = { role: "public", name: "", configured: true };

  document.getElementById("year").textContent = new Date().getFullYear();

  // Scroll progress bar, header shadow & back-to-top button
  const backToTop = document.getElementById("back-to-top");
  const scrollProgress = document.getElementById("scroll-progress");
  const siteHeader = document.querySelector(".site-header");
  const onScroll = () => {
    const y = window.scrollY || 0;
    if (backToTop) backToTop.classList.toggle("visible", y > 400);
    if (siteHeader) siteHeader.classList.toggle("is-scrolled", y > 12);
    if (scrollProgress) {
      const max = document.documentElement.scrollHeight - window.innerHeight;
      const pct = max > 0 ? Math.min(100, Math.max(0, (y / max) * 100)) : 0;
      scrollProgress.style.width = `${pct.toFixed(1)}%`;
    }
  };
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();
  if (backToTop) {
    backToTop.addEventListener("click", () => window.scrollTo({ top: 0, behavior: "smooth" }));
  }

  // Footer newsletter
  const footerSubscribe = document.getElementById("footer-subscribe");
  if (footerSubscribe) {
    footerSubscribe.addEventListener("click", () => {
      const emailInput = document.getElementById("footer-email");
      const email = emailInput?.value?.trim();
      if (!email || !email.includes("@")) {
        App.toastError("Please enter a valid email address.");
        return;
      }
      emailInput.value = "";
      App.toastSuccess("You're subscribed! We'll notify you of new opportunities.");
    });
  }

  const html = document.documentElement;
  const savedTheme = localStorage.getItem("seva-theme");
  if (savedTheme) html.setAttribute("data-theme", savedTheme);
  updateThemeIcon();
  document.getElementById("theme-toggle").addEventListener("click", () => {
    const next = html.getAttribute("data-theme") === "dark" ? "light" : "dark";
    html.setAttribute("data-theme", next);
    localStorage.setItem("seva-theme", next);
    updateThemeIcon();
  });

  function updateThemeIcon() {
    const dark = html.getAttribute("data-theme") === "dark";
    document.querySelector("#theme-toggle .icon-moon").style.display = dark ? "none" : "block";
    document.querySelector("#theme-toggle .icon-sun").style.display = dark ? "block" : "none";
  }

  function setMenuOpen(open, restoreFocus = false) {
    if (!isMobileNav()) open = false;
    nav.classList.toggle("open", open);
    backdrop.classList.toggle("open", open);
    nav.inert = isMobileNav() && !open;
    nav.setAttribute("aria-hidden", isMobileNav() && !open ? "true" : "false");
    backdrop.setAttribute("aria-hidden", String(!open));
    backdrop.tabIndex = open ? 0 : -1;
    menuBtn.setAttribute("aria-expanded", String(open));
    menuBtn.setAttribute("aria-label", open ? "Close menu" : "Open menu");
    if (open) {
      Array.from(nav.querySelectorAll(".nav-item")).find((item) => item.getClientRects().length)?.focus();
    }
    else if (restoreFocus) menuBtn.focus();
  }

  menuBtn.addEventListener("click", () => setMenuOpen(!nav.classList.contains("open"), true));
  backdrop.addEventListener("click", () => setMenuOpen(false, true));
  window.addEventListener("resize", () => setMenuOpen(nav.classList.contains("open")));
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && nav.classList.contains("open")) setMenuOpen(false, true);
  });

  function setRole(role, name = "", configured = App.session.configured) {
    App.session = { role, name, configured: configured !== false };
    document.body.classList.toggle("is-admin", role === "admin");
    document.body.classList.toggle("is-volunteer", role === "volunteer");
    document.body.classList.toggle("is-public", role === "public");
    const signedIn = role === "volunteer";
    document.getElementById("user-greeting").hidden = !signedIn;
    document.getElementById("user-greeting").textContent = signedIn ? `Hi, ${name}` : "";
    document.getElementById("account-logout").hidden = !signedIn;
    accountButton.hidden = role !== "public";
    document.getElementById("admin-logout").hidden = role !== "admin";
    setMenuOpen(false);
  }

  App.openAuthModal = (initialTab = "volunteer", initialMode = "login", options = {}) => {
    let tab = initialTab;
    let mode = initialMode;
    const modal = App.openModal({
      title: "Welcome to SevaConnect",
      description: options.taskTitle
        ? `Create a volunteer account or sign in to join ${options.taskTitle}.`
        : "Volunteer accounts are for exploring and joining our community. Admin sign-in is for authorized coordinators.",
      size: "md",
      className: "auth-modal",
      body: `<div class="auth-banner" id="auth-banner">
          <div class="auth-banner-icon" aria-hidden="true">${App.icon("heart")}</div>
          <div class="auth-banner-copy">
            <div class="auth-banner-title" id="auth-banner-title"></div>
            <div class="auth-banner-sub" id="auth-banner-sub"></div>
          </div>
          <span class="auth-banner-sparkle" aria-hidden="true">✦</span>
        </div>
        <div class="auth-tabs" role="tablist" aria-label="Account type">
          <button class="auth-tab" type="button" role="tab" data-auth-tab="volunteer">${App.icon("users")} Volunteer</button>
          <button class="auth-tab" type="button" role="tab" data-auth-tab="admin">${App.icon("award")} Admin</button>
        </div><div id="auth-form-container"></div>
        <p class="auth-privacy-note">Volunteer contact information is visible only to authorized admins.</p>`,
      footer: `<button class="btn btn-outline" data-close>Cancel</button><button class="btn btn-primary" id="auth-submit" type="submit" form="auth-form">Continue</button>`,
    });

    const showAuthError = (msg, focusFieldName) => {
      const currentForm = modal.$("#auth-form");
      if (!currentForm) return;
      let message = modal.$(".auth-error");
      if (!message) {
        message = document.createElement("p");
        message.className = "auth-error";
        message.setAttribute("role", "alert");
        currentForm.prepend(message);
      }
      message.textContent = msg;
      message.classList.remove("auth-shake");
      void message.offsetWidth;
      message.classList.add("auth-shake");
      if (focusFieldName) {
        const el = currentForm.querySelector(`[name="${focusFieldName}"]`);
        el?.focus();
      }
    };

    const scorePassword = (pw) => {
      if (!pw) return { pct: 0, label: "", cls: "" };
      if (pw.length < 8) return { pct: 25, label: `${8 - pw.length} more character${8 - pw.length === 1 ? "" : "s"} needed`, cls: "is-weak" };
      let score = 1;
      if (pw.length >= 10) score++;
      if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score++;
      if (/\d/.test(pw) || /[^A-Za-z0-9]/.test(pw)) score++;
      if (score <= 1) return { pct: 45, label: "Fair password", cls: "is-fair" };
      if (score === 2) return { pct: 72, label: "Good password", cls: "is-good" };
      return { pct: 100, label: "Strong password ✓", cls: "is-strong" };
    };

    const renderForm = () => {
      modal.$$(".auth-tab").forEach((button) => {
        const selected = button.dataset.authTab === tab;
        button.classList.toggle("is-active", selected);
        button.setAttribute("aria-selected", String(selected));
      });
      const registering = tab === "volunteer" && mode === "register";
      const adminNotConfigured = tab === "admin" && App.session.configured === false;

      const bannerTitle = modal.$("#auth-banner-title");
      const bannerSub = modal.$("#auth-banner-sub");
      if (tab === "admin") {
        bannerTitle.textContent = "Coordinator Portal";
        bannerSub.textContent = "Manage volunteers, schedules, and impact analytics.";
      } else if (registering) {
        bannerTitle.textContent = "Start Your Volunteer Journey";
        bannerSub.textContent = "Create your free account in 30 seconds.";
      } else {
        bannerTitle.textContent = "Welcome Back, Changemaker";
        bannerSub.textContent = "Sign in to view your upcoming drives and hours.";
      }

      const container = modal.$("#auth-form-container");
      container.innerHTML = `
        ${tab === "volunteer" ? `
          <div class="auth-subtabs" role="tablist" aria-label="Volunteer action">
            <button type="button" class="auth-subtab ${!registering ? "is-active" : ""}" data-auth-mode="login">Sign in</button>
            <button type="button" class="auth-subtab ${registering ? "is-active" : ""}" data-auth-mode="register">Create account</button>
          </div>` : ""}
        ${registering ? `
          <div class="auth-perks" aria-hidden="true">
            <span>✓ Track hours</span>
            <span>✓ Earn certificates</span>
            <span>✓ Join local drives</span>
          </div>` : ""}
        ${adminNotConfigured ? `
          <div class="auth-warning" role="alert">
            <strong>Admin login not configured on server.</strong>
            Set <code>ADMIN_USERNAME</code> and <code>ADMIN_PASSWORD</code> in your server environment variables (e.g. Render → Environment) and redeploy.
          </div>` : ""}
        <form id="auth-form" class="auth-form auth-form-anim" novalidate>
        ${registering ? `
          <label class="form-group"><span class="form-label">Your name *</span><input class="form-input" name="name" autocomplete="name" maxlength="120" placeholder="e.g. Aarav Sharma" required /></label>
          <label class="form-group"><span class="form-label">Email address *</span><input class="form-input" name="email" type="email" autocomplete="email" maxlength="254" placeholder="you@example.com" required /></label>
          <div class="form-grid-2">
            <label class="form-group"><span class="form-label">Phone (optional)</span><input class="form-input" name="phone" type="tel" autocomplete="tel" maxlength="40" placeholder="+91 ..." /></label>
            <label class="form-group"><span class="form-label">City (optional)</span><input class="form-input" name="city" autocomplete="address-level2" maxlength="100" placeholder="Pune" /></label>
          </div>
          <label class="form-group"><span class="form-label">Create password *</span>
            <div class="password-wrap">
              <input class="form-input" name="password" type="password" autocomplete="new-password" minlength="8" maxlength="256" placeholder="Minimum 8 characters" required />
              <button type="button" class="password-toggle" data-toggle-pw aria-label="Show password">Show</button>
            </div>
            <div class="pw-strength" aria-live="polite">
              <div class="pw-strength-track"><div class="pw-strength-bar" id="pw-bar"></div></div>
              <span class="pw-strength-label" id="pw-label">Use at least 8 characters.</span>
            </div>
          </label>
          <label class="auth-consent"><input type="checkbox" name="consent" required /><span>I agree that SevaConnect may use these details to contact me about volunteering. My contact details are private to the organization admins.</span></label>
        ` : `
          <label class="form-group"><span class="form-label">${tab === "admin" ? "Admin username" : "Email address"}</span><input class="form-input" name="identifier" type="${tab === "admin" ? "text" : "email"}" autocomplete="${tab === "admin" ? "username" : "email"}" maxlength="254" placeholder="${tab === "admin" ? "Enter admin username" : "you@example.com"}" required /></label>
          <label class="form-group"><span class="form-label">Password</span>
            <div class="password-wrap">
              <input class="form-input" name="password" type="password" autocomplete="current-password" maxlength="256" placeholder="Enter your password" required />
              <button type="button" class="password-toggle" data-toggle-pw aria-label="Show password">Show</button>
            </div>
          </label>
          ${tab === "admin" ? `<p class="form-hint">Admin accounts are configured via server environment variables. Admin registration is not available on this website.</p>` : ""}
        `}
      </form>
      ${tab === "volunteer" ? `<button class="auth-mode-toggle" type="button" id="auth-mode-toggle">${registering ? "Already have an account? Sign in" : "New volunteer? Create an account"}</button>` : ""}`;

      const submit = modal.$("#auth-submit");
      submit.textContent = registering ? "Create volunteer account" : "Sign in";
      modal.$$("[data-auth-mode]").forEach((btn) => btn.addEventListener("click", () => {
        mode = btn.dataset.authMode;
        renderForm();
      }));
      modal.$("#auth-mode-toggle")?.addEventListener("click", () => {
        mode = registering ? "login" : "register";
        renderForm();
      });
      modal.$$("[data-toggle-pw]").forEach((btn) => btn.addEventListener("click", () => {
        const input = btn.previousElementSibling;
        if (!input) return;
        const hidden = input.type === "password";
        input.type = hidden ? "text" : "password";
        btn.textContent = hidden ? "Hide" : "Show";
      }));

      if (registering) {
        const pwInput = modal.$('input[name="password"]');
        const pwBar = modal.$("#pw-bar");
        const pwLabel = modal.$("#pw-label");
        pwInput?.addEventListener("input", () => {
          const res = scorePassword(pwInput.value);
          pwBar.style.width = `${res.pct}%`;
          pwBar.className = `pw-strength-bar ${res.cls}`;
          pwLabel.textContent = res.label || "Use at least 8 characters.";
        });
      }

      modal.$("#auth-form").addEventListener("submit", async (event) => {
        event.preventDefault();
        modal.$(".auth-error")?.remove();
        const formData = new FormData(event.currentTarget);
        const payload = Object.fromEntries(formData.entries());
        if (registering) {
          payload.name = String(payload.name || "").trim();
          payload.email = String(payload.email || "").trim().toLowerCase();
          payload.phone = String(payload.phone || "").trim();
          payload.city = String(payload.city || "").trim();
          payload.consent = payload.consent === "on";
          if (!payload.name) return showAuthError("Please enter your full name.", "name");
          if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(payload.email)) return showAuthError("Please enter a valid email address.", "email");
          if (!payload.password || payload.password.length < 8) return showAuthError("Password must be at least 8 characters long.", "password");
          if (!payload.consent) return showAuthError("Please tick the consent checkbox to continue.", "consent");
        } else {
          payload.identifier = String(payload.identifier || "").trim();
          payload.mode = tab;
          if (!payload.identifier) return showAuthError(tab === "admin" ? "Please enter your admin username." : "Please enter your email address.", "identifier");
          if (!payload.password) return showAuthError("Please enter your password.", "password");
        }
        if (tab === "volunteer" && options.taskId) payload.taskId = options.taskId;
        submit.disabled = true;
        submit.textContent = registering ? "Creating account…" : "Signing in…";
        try {
          const result = registering
            ? await App.api.post("/api/auth/register", payload)
            : await App.api.post("/api/auth/login", payload);
          let joinedOpportunity = Boolean(result.joinedOpportunity);
          if (!registering && tab === "volunteer" && options.taskId) {
            try {
              await App.api.post("/api/auth/me/assignments", { taskId: options.taskId });
              joinedOpportunity = true;
            } catch {
              setRole(result.role, result.name);
              modal.close();
              App.store.set({ view: "volunteer-profile" });
              return;
            }
          }
          setRole(result.role, result.name);
          modal.close();
          if (registering || joinedOpportunity) App.celebrate?.();
          const targetView = result.role === "admin" ? "overview" : (options.taskId ? "volunteer-profile" : App.store.view);
          App.store.set({ view: targetView });
          App.toastSuccess(result.role === "admin"
            ? "Admin dashboard unlocked"
            : joinedOpportunity
              ? `You joined the opportunity. Welcome${result.name ? `, ${result.name}` : ""}!`
              : `Welcome${result.name ? `, ${result.name}` : ""}!`);
        } catch (error) {
          showAuthError(error.message || "Unable to sign in.");
        } finally {
          submit.disabled = false;
          submit.textContent = registering ? "Create volunteer account" : "Sign in";
        }
      });
    };

    modal.$$(".auth-tab").forEach((button) => button.addEventListener("click", () => {
      tab = button.dataset.authTab;
      mode = "login";
      renderForm();
    }));
    renderForm();
  };

  accountButton.addEventListener("click", () => App.openAuthModal("volunteer", "login"));
  document.getElementById("account-logout").addEventListener("click", logout);
  document.getElementById("admin-logout").addEventListener("click", logout);

  async function logout() {
    try {
      await App.api.post("/api/auth/logout", {});
      setRole("public");
      App.store.set({ view: "public-home" });
      App.toastInfo("You have signed out.");
    } catch (error) {
      App.toastError(error.message || "Unable to sign out.");
    }
  }

  App.requireLogin = () => {
    setRole("public");
    App.store.set({ view: "public-home" });
    App.toastError("Your admin session ended. Sign in again to access private data.");
  };

  function navigate(view) {
    if (App.session.role === "admin" && view === "public-home") view = "overview";
    const allowedViews = App.session.role === "admin"
      ? ["overview", "volunteers", "tasks", "schedule", "allocation", "participation", "reports"]
      : App.session.role === "volunteer"
        ? ["public-home", "public-opportunities", "public-reports", "volunteer-profile"]
        : ["public-home", "public-opportunities", "public-reports"];
    if (!allowedViews.includes(view)) return;
    const restoreFocus = nav.classList.contains("open");
    App.store.set({ view });
    setMenuOpen(false, restoreFocus);
  }

  document.querySelectorAll("[data-view]").forEach((button) => {
    button.addEventListener("click", (event) => {
      event.preventDefault();
      navigate(button.dataset.view);
    });
  });
  document.getElementById("register-cta").addEventListener("click", () => App.store.navigate("volunteers"));

  function updateActiveNav(view) {
    document.querySelectorAll(".nav-item").forEach((item) => {
      const active = item.dataset.view === view;
      item.classList.toggle("active", active);
      if (active) item.setAttribute("aria-current", "page");
      else item.removeAttribute("aria-current");
    });
  }

  async function renderView() {
    const permitted = App.session.role === "admin"
      ? ["overview", "volunteers", "tasks", "schedule", "allocation", "participation", "reports"]
      : App.session.role === "volunteer"
        ? ["public-home", "public-opportunities", "public-reports", "volunteer-profile"]
        : ["public-home", "public-opportunities", "public-reports"];
    if (!permitted.includes(App.store.view)) {
      App.store.view = App.session.role === "admin" ? "overview" : "public-home";
    }
    updateActiveNav(App.store.view);
    const viewRoot = root();
    viewRoot.innerHTML = `<div class="loading-state"><div class="spinner"></div><p>Loading…</p></div>`;
    const handler = App.views[App.store.view];
    if (!handler) {
      viewRoot.innerHTML = App.emptyState({ title: "View not found", description: App.store.view });
      return;
    }
    try {
      await handler.render(viewRoot);
      viewRoot.classList.remove("view-enter");
      void viewRoot.offsetWidth;
      viewRoot.classList.add("view-enter");
      App.initAnimations?.(viewRoot);
    } catch (error) {
      console.error("View render error", error);
      viewRoot.innerHTML = App.emptyState({ title: "Something went wrong", description: error?.message || "" });
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  App.store.subscribe(renderView);
  App.store.view = "public-home";
  setRole("public");
  renderView();
  App.api.get("/api/auth/session").then((session) => {
    App.session.configured = session.configured !== false;
    if (session.authenticated) {
      setRole(session.role, session.name, session.configured);
      App.store.set({ view: session.role === "admin" ? "overview" : "public-home" });
    }
  }).catch((error) => console.error("Unable to check existing sign-in", error));
})();
