(() => {
  const reducedMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* 1. Fixed header that shrinks smoothly on scroll */
  const header = document.getElementById("site-header");
  const updateHeader = () => {
    if (!header) return;
    header.classList.toggle("is-scrolled", window.scrollY > 28);
  };
  updateHeader();
  window.addEventListener("scroll", updateHeader, { passive: true });

  /* Mobile nav toggle */
  const navToggle = document.querySelector(".nav-toggle");
  const nav = document.getElementById("primary-nav");
  if (navToggle && nav) {
    navToggle.addEventListener("click", () => {
      const open = nav.classList.toggle("is-open");
      navToggle.setAttribute("aria-expanded", String(open));
    });
    nav.querySelectorAll("a").forEach((link) => {
      link.addEventListener("click", () => {
        nav.classList.remove("is-open");
        navToggle.setAttribute("aria-expanded", "false");
      });
    });
  }

  /* Active nav section highlighting */
  const navLinks = Array.from(document.querySelectorAll('.site-nav a[href^="#"]'));
  const observedSections = navLinks
    .map((a) => document.querySelector(a.getAttribute("href")))
    .filter(Boolean);
  if ("IntersectionObserver" in window && observedSections.length) {
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          const id = "#" + entry.target.id;
          navLinks.forEach((a) => a.classList.toggle("is-current", a.getAttribute("href") === id));
        });
      },
      { rootMargin: "-25% 0px -60% 0px" }
    );
    observedSections.forEach((sec) => io.observe(sec));
  }

  /* 2. Interactive Export Dialog toggle in Workflow Step 02 */
  const exportButtons = document.querySelectorAll("[data-export-count]");
  const exportCta = document.getElementById("export-cta");
  exportButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      exportButtons.forEach((b) => {
        const active = b === btn;
        b.classList.toggle("is-active", active);
        b.setAttribute("aria-pressed", String(active));
      });
      if (exportCta) {
        exportCta.textContent = `Export ${btn.dataset.exportCount} rows ↓`;
      }
    });
  });

  /* 3. Interactive Preview Checklist in Workflow Step 06 */
  const checklist = document.getElementById("preview-checklist");
  const checklistStatus = document.getElementById("checklist-status");
  if (checklist && checklistStatus) {
    const boxes = Array.from(checklist.querySelectorAll('input[type="checkbox"]'));
    const syncChecklist = () => {
      const done = boxes.filter((b) => b.checked).length;
      checklistStatus.textContent = `${done} / ${boxes.length} checked`;
    };
    boxes.forEach((b) => b.addEventListener("change", syncChecklist));
    syncChecklist();
  }

  /* 4. Command Center Dashboard Tour: 3s auto-cycle with cross-fade, stops on user click */
  const DASH_META = {
    timeline: {
      title: "Command Center · Timeline",
      caption: "<strong>Timeline:</strong> Active slices pinned first, live shared capacity strip, and sticky routing inspector explaining why Astra took over independent review when Fable hit 0%."
    },
    board: {
      title: "Command Center · Board",
      caption: "<strong>Board:</strong> Slices grouped into In progress, Authorized, Proposed, and Merged, with a docked inspector showing dependencies and readiness."
    },
    graph: {
      title: "Command Center · Dependency Graph",
      caption: "<strong>Dependency Graph:</strong> Live slice graph showing merged prerequisites in mint and waiting prerequisites in dashed amber."
    },
    insights: {
      title: "Command Center · Insights",
      caption: "<strong>Insights:</strong> Opt-in local learning (non-overlapping 95% Wilson confidence intervals), merged routing policy, and curated host-by-role model profiles."
    },
    settings: {
      title: "Command Center · Settings",
      caption: "<strong>Settings:</strong> Personal routing strategy, metered credit guards, local learning controls, live refresh defaults, and manual provider capacity readings."
    },
    overview: {
      title: "Command Center · All-projects Overview",
      caption: "<strong>Overview:</strong> Only repositories you explicitly register appear here, highlighting active model allocation and any project waiting for human testing."
    }
  };

  const workbench = document.getElementById("dash-workbench");
  const railButtons = Array.from(document.querySelectorAll("[data-dash-view]"));
  const dashImages = Array.from(document.querySelectorAll("[data-dash-img]"));
  const dashChromeTitle = document.getElementById("dash-chrome-title");
  const dashCaption = document.getElementById("dash-caption");
  const dashMode = document.getElementById("dash-mode");
  const dashResume = document.getElementById("dash-resume");
  const dashZoomBtn = document.getElementById("dash-zoom-btn");

  const viewOrder = railButtons.map((b) => b.dataset.dashView);
  let activeIndex = 0;
  let cycleTimer = null;
  let userStopped = false;

  const setDashboardView = (index) => {
    activeIndex = (index + viewOrder.length) % viewOrder.length;
    const key = viewOrder[activeIndex];
    const meta = DASH_META[key];

    railButtons.forEach((btn, i) => {
      const active = i === activeIndex;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-selected", String(active));
      // Restart progress bar animation cleanly when switching
      const bar = btn.querySelector(".rail-progress");
      if (bar && active) {
        bar.style.animation = "none";
        void bar.offsetWidth;
        bar.style.animation = "";
      }
    });

    dashImages.forEach((img) => {
      img.classList.toggle("is-active", img.dataset.dashImg === key);
    });

    if (meta) {
      if (dashChromeTitle) dashChromeTitle.textContent = meta.title;
      if (dashCaption) dashCaption.innerHTML = meta.caption;
    }
  };

  const stopCycle = (byUser) => {
    if (cycleTimer !== null) {
      window.clearInterval(cycleTimer);
      cycleTimer = null;
    }
    if (workbench) workbench.classList.remove("is-cycling");
    if (byUser) {
      userStopped = true;
      if (dashMode) dashMode.textContent = "Manual view";
      if (dashResume) dashResume.hidden = false;
    }
  };

  const startCycle = () => {
    if (reducedMotion || userStopped || cycleTimer !== null || viewOrder.length < 2) return;
    if (workbench) workbench.classList.add("is-cycling");
    if (dashMode) dashMode.textContent = "Auto-cycling · 3s";
    if (dashResume) dashResume.hidden = true;
    cycleTimer = window.setInterval(() => {
      setDashboardView(activeIndex + 1);
    }, 3000);
  };

  railButtons.forEach((btn, i) => {
    btn.addEventListener("click", () => {
      stopCycle(true);
      setDashboardView(i);
    });
  });

  if (dashResume) {
    dashResume.addEventListener("click", () => {
      userStopped = false;
      setDashboardView(activeIndex);
      startCycle();
    });
  }

  if (reducedMotion && dashMode) {
    dashMode.textContent = "Manual view (reduced motion)";
  } else {
    startCycle();
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) {
        stopCycle(false);
      } else if (!userStopped) {
        setDashboardView(activeIndex);
        startCycle();
      }
    });
  }

  /* 5. Lightbox for full-size screenshot inspection */
  const lightbox = document.getElementById("lightbox");
  const lightboxImg = document.getElementById("lightbox-img");
  const lightboxCaption = document.getElementById("lightbox-caption");

  const openLightbox = (src, alt, captionText) => {
    if (!lightbox || !lightboxImg) return;
    lightboxImg.src = src;
    lightboxImg.alt = alt || "";
    if (lightboxCaption) lightboxCaption.textContent = captionText || alt || "";
    lightbox.hidden = false;
    document.body.style.overflow = "hidden";
    const closeBtn = lightbox.querySelector(".lightbox-close");
    if (closeBtn) closeBtn.focus();
  };

  const closeLightbox = () => {
    if (!lightbox || lightbox.hidden) return;
    lightbox.hidden = true;
    document.body.style.overflow = "";
  };

  document.querySelectorAll("[data-zoom-src]").forEach((trigger) => {
    trigger.addEventListener("click", () => {
      const img = trigger.querySelector("img");
      openLightbox(trigger.dataset.zoomSrc, img ? img.alt : "", trigger.dataset.zoomCaption || "");
    });
  });

  const zoomCurrentDashboard = () => {
    const activeImg = dashImages.find((img) => img.classList.contains("is-active"));
    if (!activeImg) return;
    stopCycle(true);
    const key = activeImg.dataset.dashImg;
    const plainCap = dashCaption ? dashCaption.textContent : (DASH_META[key] ? DASH_META[key].title : "");
    openLightbox(activeImg.getAttribute("src"), activeImg.alt, plainCap);
  };

  dashImages.forEach((img) => img.addEventListener("click", zoomCurrentDashboard));
  if (dashZoomBtn) dashZoomBtn.addEventListener("click", zoomCurrentDashboard);

  if (lightbox) {
    lightbox.querySelectorAll("[data-lightbox-close]").forEach((el) => {
      el.addEventListener("click", closeLightbox);
    });
  }
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeLightbox();
  });

  /* 6. Install Host Tabs & Copy Buttons */
  const installTabs = Array.from(document.querySelectorAll("[data-install-host]"));
  const installPanels = Array.from(document.querySelectorAll("[data-install-panel]"));

  installTabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      const host = tab.dataset.installHost;
      installTabs.forEach((t) => {
        const active = t === tab;
        t.classList.toggle("is-active", active);
        t.setAttribute("aria-selected", String(active));
      });
      installPanels.forEach((panel) => {
        const active = panel.dataset.installPanel === host;
        panel.classList.toggle("is-active", active);
        panel.hidden = !active;
      });
    });
  });

  document.querySelectorAll("[data-copy-target]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const target = document.getElementById(btn.dataset.copyTarget);
      if (!target) return;
      const text = target.textContent.trim();
      const orig = btn.textContent;
      try {
        await navigator.clipboard.writeText(text);
        btn.textContent = "Copied ✓";
        btn.classList.add("is-copied");
        window.setTimeout(() => {
          btn.textContent = orig;
          btn.classList.remove("is-copied");
        }, 1800);
      } catch {
        btn.textContent = "Select & copy";
        window.setTimeout(() => { btn.textContent = orig; }, 1800);
      }
    });
  });
})();
