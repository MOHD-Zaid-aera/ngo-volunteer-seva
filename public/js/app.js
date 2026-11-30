// app.js — public experience, role-aware sign-in, and protected admin dashboard.
window.App = window.App || {};

(function () {
  const root = () => document.getElementById("view-root");
  const nav = document.getElementById("main-nav");
  const menuBtn = document.getElementById("menu-toggle");
  const backdrop = document.getElementById("nav-backdrop");
  const accountButton = document.getElementById("account-button");
  const isMobileNav = () => window.matchMedia("(max-width: 1280px)").matches;
  App.session = { role: "public", name: "" };

  document.getElementById("year").textContent = new Date().getFullYear();

  // Back-to-top button
  const backToTop = document.getElementById("back-to-top");
  if (backToTop) {
    window.addEventListener("scroll", () => {
      backToTop.classList.toggle("visible", window.scrollY > 400);
    }, { passive: true });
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

  function setRole(role, name = "") {
    App.session = { role, name };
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
        ? `Create a volunteer account to join ${options.taskTitle}.`
        : "Volunteer accounts are for exploring and joining our community. Admin sign-in is for authorized coordinators.",
      size: "md",
      body: `<div class="auth-tabs" role="tablist" aria-label="Account type">
          <button class="auth-tab" type="button" role="tab" data-auth-tab="volunteer">Volunteer</button>
          <button class="auth-tab" type="button" role="tab" data-auth-tab="admin">Admin</button>
        </div><div id="auth-form-container"></div>
        <p class="auth-privacy-note">Volunteer contact information is visible only to authorized admins.</p>`,
      footer: `<button class="btn btn-outline" data-close>Cancel</button><button class="btn btn-primary" id="auth-submit" type="submit" form="auth-form">Continue</button>`,
    });

    const renderForm = () => {
      modal.$$(".auth-tab").forEach((button) => {
        const selected = button.dataset.authTab === tab;
        button.classList.toggle("is-active", selected);
        button.setAttribute("aria-selected", String(selected));
      });
      const registering = tab === "volunteer" && mode === "register";
      const container = modal.$("#auth-form-container");
      container.innerHTML = `<form id="auth-form" class="auth-form">
        ${registering ? `
          <label class="form-group"><span class="form-label">Your name *</span><input class="form-input" name="name" autocomplete="name" maxlength="120" required /></label>
          <label class="form-group"><span class="form-label">Email address *</span><input class="form-input" name="email" type="email" autocomplete="email" maxlength="254" required /></label>
          <div class="form-grid-2">
            <label class="form-group"><span class="form-label">Phone (optional)</span><input class="form-input" name="phone" type="tel" autocomplete="tel" maxlength="40" /></label>
            <label class="form-group"><span class="form-label">City (optional)</span><input class="form-input" name="city" autocomplete="address-level2" maxlength="100" /></label>
          </div>
          <label class="form-group"><span class="form-label">Create password *</span><input class="form-input" name="password" type="password" autocomplete="new-password" minlength="10" maxlength="256" required /><span class="form-hint">Use at least 10 characters.</span></label>
          <label class="auth-consent"><input type="checkbox" name="consent" required /><span>I agree that SevaConnect may use these details to contact me about volunteering. My contact details are private to the organization admins.</span></label>
        ` : `
          <label class="form-group"><span class="form-label">${tab === "admin" ? "Admin username" : "Email address"}</span><input class="form-input" name="identifier" type="${tab === "admin" ? "text" : "email"}" autocomplete="${tab === "admin" ? "username" : "email"}" maxlength="254" required /></label>
          <label class="form-group"><span class="form-label">Password</span><input class="form-input" name="password" type="password" autocomplete="current-password" maxlength="256" required /></label>
          ${tab === "admin" ? `<p class="form-hint">Admin accounts are provided by the organization. Admin registration is not available on this website.</p>` : ""}
        `}
      </form>
      ${tab === "volunteer" ? `<button class="auth-mode-toggle" type="button" id="auth-mode-toggle">${registering ? "Already have an account? Sign in" : "New volunteer? Create an account"}</button>` : ""}`;
      const submit = modal.$("#auth-submit");
      submit.textContent = registering ? "Create volunteer account" : "Sign in";
      modal.$("#auth-mode-toggle")?.addEventListener("click", () => {
        mode = registering ? "login" : "register";
        renderForm();
      });
      modal.$("#auth-form").addEventListener("submit", async (event) => {
        event.preventDefault();
        const formData = new FormData(event.currentTarget);
        const payload = Object.fromEntries(formData.entries());
        if (registering) {
          payload.consent = payload.consent === "on";
        } else {
          payload.identifier = String(payload.identifier || "").trim();
        }
        if (tab === "volunteer" && options.taskId) payload.taskId = options.taskId;
        submit.disabled = true;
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
          const targetView = result.role === "admin" ? "overview" : (options.taskId ? "volunteer-profile" : "public-home");
          App.store.set({ view: targetView });
          App.toastSuccess(result.role === "admin"
            ? "Admin dashboard unlocked"
            : joinedOpportunity
              ? `You joined the opportunity. Welcome${result.name ? `, ${result.name}` : ""}!`
              : `Welcome${result.name ? `, ${result.name}` : ""}!`);
        } catch (error) {
          const currentForm = modal.$("#auth-form");
          let message = modal.$(".auth-error");
          if (!message) {
            message = document.createElement("p");
            message.className = "auth-error";
            message.setAttribute("role", "alert");
            currentForm.prepend(message);
          }
          message.textContent = error.message || "Unable to sign in.";
        } finally {
          submit.disabled = false;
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
    if (session.authenticated) {
      setRole(session.role, session.name);
      App.store.set({ view: session.role === "admin" ? "overview" : "public-home" });
    }
  }).catch((error) => console.error("Unable to check existing sign-in", error));
})();
