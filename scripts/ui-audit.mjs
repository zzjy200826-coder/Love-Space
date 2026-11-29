import { mkdir, rm } from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright";

const baseUrl = process.env.LOVE_SPACE_URL || "http://localhost:5188";
const password = process.env.LOVE_SPACE_PASSWORD ?? "";
const outputDir = path.resolve("output", "playwright", "current-audit");
const viewTargets = ["today", "memory", "map", "interaction", "more"];
const keySelectors = {
  today: [".journal-home", ".journal-cover", ".journal-feature", ".journal-overview"],
  memory: [".memory-center", ".memory-archive", ".view-memory"],
  map: [".map-room"],
  interaction: [".interaction-room", ".interaction-page__tabs", ".letter-desk"],
  more: [".organizer-room", ".more-room", ".view-more"],
  commandPalette: [".command-panel", ".command-search", ".command-results"],
  recordModal: [".record-form", ".record-steps", ".ai-record-dock", ".record-choice-grid"],
  recordModalCore: [".record-form", ".record-steps", ".record-step-copy", ".record-actions"],
  quickCapture: [".quick-capture-form", ".quick-mode-grid", ".quick-capture-actions"],
  albumDetail: [".album-detail", ".event-detail__cover-wrap", ".event-detail__actions", ".album-photo-wall"],
  memoryLightbox: [".memory-lightbox", ".memory-lightbox > button", ".memory-lightbox img"]
};
const profiles = [
  { name: "mobile-375", viewport: { width: 375, height: 812 }, isMobile: true },
  { name: "mobile-390", viewport: { width: 390, height: 844 }, isMobile: true },
  { name: "tablet-768", viewport: { width: 768, height: 1024 }, isMobile: true },
  { name: "desktop-1440", viewport: { width: 1440, height: 900 }, isMobile: false }
];

await rm(outputDir, { recursive: true, force: true });
await mkdir(outputDir, { recursive: true });

const warmLazyImages = async (page) => {
  await page.evaluate(async () => {
    const sleep = (duration) => new Promise((resolve) => window.setTimeout(resolve, duration));
    const maxY = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
    const steps = Math.min(6, Math.max(2, Math.ceil(maxY / Math.max(window.innerHeight, 1))));

    for (let step = 0; step <= steps; step += 1) {
      window.scrollTo(0, Math.round((maxY * step) / steps));
      await sleep(120);
    }

    window.scrollTo(0, 0);
    await sleep(180);
  });
};

const activateView = async (page, view) => {
  const clicked = await page.evaluate((targetView) => {
    const isVisible = (node) => {
      if (!(node instanceof HTMLElement)) {
        return false;
      }
      const style = window.getComputedStyle(node);
      const rect = node.getBoundingClientRect();
      return style.visibility !== "hidden" && style.display !== "none" && rect.width > 0 && rect.height > 0;
    };
    const inViewport = (node) => {
      const rect = node.getBoundingClientRect();
      return rect.bottom > 0 && rect.top < window.innerHeight && rect.right > 0 && rect.left < window.innerWidth;
    };
    const targets = Array.from(document.querySelectorAll(`[data-view-target="${targetView}"]`));
    const target = targets.find((node) => isVisible(node) && inViewport(node)) ?? targets.find(isVisible);
    if (!(target instanceof HTMLElement)) {
      return false;
    }
    target.click();
    return true;
  }, view);

  if (!clicked) {
    throw new Error(`Could not activate view target: ${view}`);
  }
};

const activateMemoryView = async (page) => activateView(page, "memory");
const activateTodayView = async (page) => activateView(page, "today");
const openAlbumDetailPanel = async (page) => {
  const entryButton = page.locator("[data-testid='album-open-detail']").first();
  if (await entryButton.isVisible().catch(() => false)) {
    await entryButton.click();
  }
  await page.locator(".album-detail").waitFor({ state: "visible", timeout: 1600 });
};
const expandAlbumPhotoWall = async (page) => {
  const toggle = page.locator(".album-photo-wall-toggle").first();
  if (await toggle.isVisible().catch(() => false)) {
    await toggle.click();
    await page.locator(".album-photo-wall").waitFor({ state: "visible", timeout: 1200 });
  }
};

const collectMetrics = async (page, { surface, isMobile }) => page.evaluate(({ surface, keySelectors, isMobile }) => {
  const isVisible = (node) => {
    if (!(node instanceof HTMLElement)) {
      return false;
    }
    const style = window.getComputedStyle(node);
    const rect = node.getBoundingClientRect();
    return style.visibility !== "hidden" && style.display !== "none" && rect.width > 0 && rect.height > 0;
  };
  const effectiveOpacity = (node) => {
    let opacity = 1;
    let current = node;
    while (current instanceof HTMLElement) {
      const style = window.getComputedStyle(current);
      opacity *= Number.parseFloat(style.opacity || "1");
      current = current.parentElement;
    }
    return opacity;
  };
  const isVisuallyActive = (node) => isVisible(node) && effectiveOpacity(node) > 0.05;
  const all = Array.from(document.querySelectorAll("button, input, textarea, select, h1, h2, h3, p, span, strong, small, label, figcaption"));
  const visibleText = (node) => node.textContent?.replace(/\s+/g, " ").trim() || "";
  const labelledByText = (node) => {
    const ids = node.getAttribute("aria-labelledby")?.trim().split(/\s+/).filter(Boolean) ?? [];
    return ids.map((id) => document.getElementById(id)?.textContent?.trim() ?? "").filter(Boolean).join(" ");
  };
  const controlName = (node) => {
    const explicitName = node.getAttribute("aria-label") || labelledByText(node) || node.getAttribute("title") || "";
    if (explicitName.trim()) {
      return explicitName.trim();
    }
    if (node instanceof HTMLButtonElement) {
      return visibleText(node);
    }
    if (node.id) {
      const label = document.querySelector(`label[for="${CSS.escape(node.id)}"]`);
      if (label?.textContent?.trim()) {
        return label.textContent.trim();
      }
    }
    const wrappingLabel = node.closest("label");
    if (wrappingLabel?.textContent?.trim()) {
      return wrappingLabel.textContent.trim();
    }
    return "";
  };
  const overflowing = all
    .filter((node) => isVisible(node) && node.scrollWidth > node.clientWidth + 2)
    .map((node) => ({
      tag: node.tagName,
      text: node.textContent?.trim().slice(0, 80) || "",
      scrollWidth: node.scrollWidth,
      clientWidth: node.clientWidth
    }))
    .slice(0, 10);
  const brokenVisibleText = all
    .filter((node) => isVisible(node))
    .filter((node) => !Array.from(node.children).some((child) => isVisible(child) && child.textContent?.trim()))
    .map((node) => ({
      tag: node.tagName,
      text: node.textContent?.replace(/\s+/g, " ").trim().slice(0, 120) || ""
    }))
    .filter((item) => /\?{2,}/.test(item.text))
    .slice(0, 10);
  const unnamedButtons = Array.from(document.querySelectorAll("button"))
    .filter((node) => isVisible(node))
    .filter((node) => !controlName(node))
    .map((node) => {
      const rect = node.getBoundingClientRect();
      return {
        className: node.className || "",
        width: Math.round(rect.width),
        height: Math.round(rect.height),
        html: node.innerHTML.replace(/\s+/g, " ").trim().slice(0, 120)
      };
    })
    .slice(0, 10);
  const unlabeledFields = Array.from(document.querySelectorAll("input, textarea, select"))
    .filter((node) => isVisible(node) && node.getAttribute("type") !== "hidden")
    .filter((node) => !controlName(node))
    .map((node) => ({
      tag: node.tagName,
      type: node.getAttribute("type") || "",
      placeholder: node.getAttribute("placeholder") || "",
      className: node.className || ""
    }))
    .slice(0, 10);
  const selectors = keySelectors[surface] ?? [];
  const missingKeySelectors =
    selectors.length && !selectors.some((selector) => Array.from(document.querySelectorAll(selector)).some(isVisible))
      ? [`none visible: ${selectors.join(", ")}`]
      : [];
  const mobileDocumentHeightLimits = {
    interaction: 4200,
    ...(window.innerWidth <= 640 ? { memory: 4500 } : {})
  };
  const documentHeightLimit = isMobile ? mobileDocumentHeightLimits[surface] : null;
  const excessiveDocumentHeight = documentHeightLimit && document.documentElement.scrollHeight > documentHeightLimit
    ? [{
        surface,
        documentHeight: document.documentElement.scrollHeight,
        limit: documentHeightLimit
      }]
    : [];
  const majorControlSelector = [
    "[data-view-target]",
    ".header-actions button",
    ".quick-capture-fab",
    ".quick-capture-menu button",
    ".interaction-tabs button",
    ".map-searchbar input",
    ".map-searchbar button",
    ".map-search-chips button",
    ".map-mode-switch button",
    ".city-rail__list button",
    ".city-memory-tabs button",
    ".sub-tabs button",
    ".control-tabs button",
    ".command-panel button",
    ".command-search input",
    ".record-form button",
    ".record-form input",
    ".record-form select",
    ".record-form textarea",
    ".quick-capture-form button",
    ".quick-capture-form input",
    ".quick-capture-form select",
    ".quick-capture-form textarea",
    ".quick-file-drop",
    ".material-composer button",
    ".material-composer input",
    ".material-composer select",
    ".material-composer textarea",
    ".material-file-input",
    ".event-detail button",
    ".memory-center__photos button",
    ".memory-center__routes button",
    ".album-detail button",
    ".album-photo-wall button",
    ".album-load-more",
    ".memory-lightbox > button",
    ".journal-intro__actions button",
    ".journal-pagination button",
    ".journal-agenda__row",
    ".journal-moods button",
    ".interaction-page__tabs button",
    "button[type='submit']"
  ].join(",");
  const smallTouchTargets = isMobile
    ? Array.from(document.querySelectorAll(majorControlSelector))
        .filter((node) => isVisuallyActive(node) && !node.closest("[hidden]"))
        .map((node) => {
          const rect = node.getBoundingClientRect();
          return {
            tag: node.tagName,
            text: node.textContent?.trim().slice(0, 80) || node.getAttribute("aria-label") || "",
            width: Math.round(rect.width),
            height: Math.round(rect.height)
          };
        })
        .filter((item) => item.width < 44 || item.height < 44)
        .slice(0, 10)
    : [];
  const tabbar = document.querySelector(".mobile-tabbar");
  const tabbarRect = tabbar instanceof HTMLElement && isVisuallyActive(tabbar) ? tabbar.getBoundingClientRect() : null;
  const coveredCriticalTargets = isMobile && tabbarRect
    ? Array.from(document.querySelectorAll([
        ".quick-capture-fab",
        "button[type='submit']",
        ".interaction-tabs button.is-active",
        ".command-panel > header button",
        ".record-form button[type='submit']",
        ".event-detail button",
        ".album-detail button",
        ".memory-lightbox > button",
        ".mailroom-panel button",
        ".mailroom-panel input",
        ".mailroom-panel textarea",
        ".mailroom-panel select",
        ".organizer-tabs button",
        ".organizer-room h2",
        ".organizer-room .section-header p",
        ".organizer-room button",
        ".organizer-room input",
        ".organizer-room textarea",
        ".organizer-room select",
        ".route-board__mast button",
        ".map-mode-switch button",
        ".map-searchbar button",
        ".map-searchbar input",
        ".map-search-chips button",
        ".signal-core",
        ".wish-workshop button",
        ".wish-ritual-studio button",
        ".expression-studio button",
        ".planner-panel button"
      ].join(",")))
        .filter((node) => isVisible(node))
        .map((node) => {
          const rect = node.getBoundingClientRect();
          const overlapTop = Math.max(rect.top, tabbarRect.top);
          const overlapBottom = Math.min(rect.bottom, tabbarRect.bottom);
          const sampleX = rect.left + rect.width / 2;
          const sampleY = overlapTop + Math.max(0, overlapBottom - overlapTop) / 2;
          const topNode = document.elementFromPoint(sampleX, sampleY);
          return {
            tag: node.tagName,
            className: node.className || "",
            text: node.textContent?.trim().slice(0, 80) || node.getAttribute("aria-label") || "",
            top: Math.round(rect.top),
            bottom: Math.round(rect.bottom),
            overlapsTabbar: rect.bottom > tabbarRect.top && rect.top < tabbarRect.bottom,
            tabbarOnTop: Boolean(topNode && (topNode === tabbar || topNode.closest(".mobile-tabbar")))
          };
        })
        .filter((item) => item.overlapsTabbar && item.tabbarOnTop)
        .slice(0, 10)
    : [];
  const coveredImportantText = isMobile && tabbarRect
    ? Array.from(document.querySelectorAll([
        ".memory-magazine-hero h1",
        ".memory-magazine-hero h2",
        ".memory-magazine-hero p",
        ".memory-magazine-hero span",
        ".memory-magazine-hero strong",
        ".memory-magazine-hero small",
        ".memory-magazine-hero figcaption",
        ".organizer-room .invite-card h2",
        ".organizer-room .invite-card h3",
        ".organizer-room .invite-card p",
        ".organizer-room .invite-card span",
        ".organizer-room .invite-card strong",
        ".organizer-room .invite-card small",
        ".organizer-room .invite-card a",
        ".record-form .record-step-copy",
        ".record-form .signal-card strong",
        ".record-form .signal-card small",
        ".record-form label",
        ".record-form p",
        ".exhibition-panel--collapsed .section-header p",
        ".mailroom-panel h2",
        ".mailroom-panel h3",
        ".mailroom-panel p",
        ".mailroom-panel label"
      ].join(",")))
        .filter((node) => isVisible(node))
        .filter((node) => visibleText(node).length >= 8)
        .filter((node) => !Array.from(node.children).some((child) => isVisible(child) && visibleText(child).length >= 8))
        .map((node) => {
          const rect = node.getBoundingClientRect();
          const left = Math.max(rect.left, tabbarRect.left);
          const right = Math.min(rect.right, tabbarRect.right);
          const top = Math.max(rect.top, tabbarRect.top);
          const bottom = Math.min(rect.bottom, tabbarRect.bottom);
          if (right <= left || bottom <= top) {
            return null;
          }
          const sampleX = Math.min(Math.max(left + (right - left) / 2, 1), window.innerWidth - 1);
          const sampleY = Math.min(Math.max(top + (bottom - top) / 2, 1), window.innerHeight - 1);
          const topNode = document.elementFromPoint(sampleX, sampleY);
          const tabbarOnTop = Boolean(topNode && (topNode === tabbar || topNode.closest(".mobile-tabbar")));
          return tabbarOnTop
            ? {
                tag: node.tagName,
                className: node.className || "",
                text: visibleText(node).slice(0, 100),
                top: Math.round(rect.top),
                bottom: Math.round(rect.bottom),
                coveredBy: ".mobile-tabbar"
              }
            : null;
        })
        .filter(Boolean)
        .slice(0, 10)
    : [];
  const coveredImportantRegions = isMobile && tabbarRect
    ? Array.from(document.querySelectorAll([
        ".organizer-room .invite-card",
        ".memory-magazine-hero__rail",
        ".exhibition-panel--collapsed",
        ".record-choice-grid",
        ".mailroom-panel .ai-mail-desk"
      ].join(",")))
        .filter((node) => isVisible(node))
        .map((node) => {
          const rect = node.getBoundingClientRect();
          const left = Math.max(rect.left, tabbarRect.left);
          const right = Math.min(rect.right, tabbarRect.right);
          const top = Math.max(rect.top, tabbarRect.top);
          const bottom = Math.min(rect.bottom, tabbarRect.bottom);
          if (right <= left || bottom <= top || bottom - top < 12) {
            return null;
          }
          const sampleX = Math.min(Math.max(left + (right - left) / 2, 1), window.innerWidth - 1);
          const sampleY = Math.min(Math.max(top + (bottom - top) / 2, 1), window.innerHeight - 1);
          const topNode = document.elementFromPoint(sampleX, sampleY);
          const tabbarOnTop = Boolean(topNode && (topNode === tabbar || topNode.closest(".mobile-tabbar")));
          return tabbarOnTop
            ? {
                tag: node.tagName,
                className: node.className || "",
                text: visibleText(node).slice(0, 100),
                top: Math.round(rect.top),
                bottom: Math.round(rect.bottom),
                overlap: Math.round(bottom - top),
                coveredBy: ".mobile-tabbar"
              }
            : null;
        })
        .filter(Boolean)
        .slice(0, 10)
    : [];
  const imageIssues = Array.from(document.querySelectorAll("img"))
    .filter((node) => isVisible(node) && !node.closest("[aria-hidden='true']"))
    .map((node) => {
      const rect = node.getBoundingClientRect();
      const inViewport = rect.bottom > 0 && rect.top < window.innerHeight && rect.right > 0 && rect.left < window.innerWidth;
      return {
        alt: node.getAttribute("alt") || "",
        src: node.currentSrc || node.getAttribute("src") || "",
        complete: node.complete,
        naturalWidth: node.naturalWidth,
        inViewport
      };
    })
    .filter((item) => item.inViewport && (!item.complete || item.naturalWidth === 0))
    .slice(0, 10);
  const overlayPanel = document.querySelector(".modal-panel, .command-panel, .memory-lightbox");
  const overlayScrollLockIssues = overlayPanel instanceof HTMLElement && isVisible(overlayPanel)
    ? (() => {
        const bodyOverflow = window.getComputedStyle(document.body).overflowY;
        const inlineBodyOverflow = document.body.style.overflow;
        const isLocked = ["hidden", "clip"].includes(bodyOverflow) || ["hidden", "clip"].includes(inlineBodyOverflow);
        return isLocked ? [] : [{ bodyOverflow, inlineBodyOverflow }];
      })()
    : [];
  const overlayBackdropVisualNoise = overlayPanel instanceof HTMLElement && isVisible(overlayPanel)
    ? [".app-header", ".mobile-tabbar", ".quick-capture-fab", ".quick-capture-menu"]
        .flatMap((selector) => Array.from(document.querySelectorAll(selector)).map((node) => ({ selector, node })))
        .filter(({ node }) => node instanceof HTMLElement && isVisible(node))
        .map(({ selector, node }) => {
          const opacity = effectiveOpacity(node);
          const rect = node.getBoundingClientRect();
          return {
            selector,
            opacity,
            top: Math.round(rect.top),
            bottom: Math.round(rect.bottom)
          };
        })
        .filter((item) => item.opacity > 0.05)
        .slice(0, 10)
    : [];
  const floatingOverlayConflicts = overlayPanel instanceof HTMLElement && isVisible(overlayPanel)
    ? [".mobile-tabbar", ".quick-capture-dock", ".quick-capture-fab"]
        .flatMap((selector) => Array.from(document.querySelectorAll(selector)).map((node) => ({ selector, node })))
        .filter(({ node }) => node instanceof HTMLElement && isVisible(node))
        .map(({ selector, node }) => {
          const panelRect = overlayPanel.getBoundingClientRect();
          const floatingRect = node.getBoundingClientRect();
          const left = Math.max(panelRect.left, floatingRect.left);
          const right = Math.min(panelRect.right, floatingRect.right);
          const top = Math.max(panelRect.top, floatingRect.top);
          const bottom = Math.min(panelRect.bottom, floatingRect.bottom);
          if (right <= left || bottom <= top) {
            return null;
          }
          const sampleX = left + (right - left) / 2;
          const sampleY = top + (bottom - top) / 2;
          const topNode = document.elementFromPoint(sampleX, sampleY);
          const isFloatingOnTop = Boolean(topNode && (topNode === node || topNode.closest(selector)));
          return {
            selector,
            top: Math.round(floatingRect.top),
            bottom: Math.round(floatingRect.bottom),
            panelTop: Math.round(panelRect.top),
            panelBottom: Math.round(panelRect.bottom),
            isFloatingOnTop
          };
        })
        .filter((item) => item?.isFloatingOnTop)
        .slice(0, 10)
    : [];
  const floatingControlIssues = isMobile && !(overlayPanel instanceof HTMLElement && isVisible(overlayPanel))
    ? (() => {
        const dock = document.querySelector(".quick-capture-dock:not(.is-open)");
        const fab = dock instanceof HTMLElement ? dock.querySelector(".quick-capture-fab") : null;
        if (!(fab instanceof HTMLElement) || !isVisuallyActive(fab)) {
          return [];
        }
        const rect = fab.getBoundingClientRect();
        const centerRatio = (rect.left + rect.width / 2) / window.innerWidth;
        const isInReadingColumn = centerRatio > 0.35 && centerRatio < 0.65;
        const centeredIssue = isInReadingColumn
          ? {
              selector: ".quick-capture-fab",
              issue: "centered-floating-control",
              centerRatio: Number(centerRatio.toFixed(2)),
              top: Math.round(rect.top),
              bottom: Math.round(rect.bottom)
            }
          : null;
        const coveredControl = Array.from(document.querySelectorAll([
          ".mailroom-panel button",
          ".mailroom-panel input",
          ".mailroom-panel textarea",
          ".mailroom-panel select",
          ".organizer-tabs button",
          ".organizer-room button",
          ".organizer-room input",
          ".organizer-room textarea",
          ".organizer-room select"
        ].join(",")))
          .filter((node) => node instanceof HTMLElement && isVisible(node))
          .map((node) => {
            const targetRect = node.getBoundingClientRect();
            const left = Math.max(rect.left, targetRect.left);
            const right = Math.min(rect.right, targetRect.right);
            const top = Math.max(rect.top, targetRect.top);
            const bottom = Math.min(rect.bottom, targetRect.bottom);
            if (right <= left || bottom <= top) {
              return null;
            }
            const sampleX = left + (right - left) / 2;
            const sampleY = top + (bottom - top) / 2;
            const topNode = document.elementFromPoint(sampleX, sampleY);
            const isFloatingOnTop = Boolean(topNode && (topNode === fab || topNode.closest(".quick-capture-dock")));
            return isFloatingOnTop
              ? {
                  selector: ".quick-capture-fab",
                  issue: "floating-control-covers-form",
                  targetTag: node.tagName,
                  targetClassName: node.className || "",
                  top: Math.round(rect.top),
                  bottom: Math.round(rect.bottom),
                  targetTop: Math.round(targetRect.top),
                  targetBottom: Math.round(targetRect.bottom)
                }
              : null;
          })
          .find(Boolean);
        return [centeredIssue, coveredControl].filter(Boolean).slice(0, 3);
      })()
    : [];
  return {
    url: window.location.href,
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
    documentHeight: document.documentElement.scrollHeight,
    hasHorizontalScroll: document.documentElement.scrollWidth > window.innerWidth + 2,
    missingKeySelectors,
    excessiveDocumentHeight,
    overflowing,
    brokenVisibleText,
    unnamedButtons,
    unlabeledFields,
    smallTouchTargets,
    coveredCriticalTargets,
    coveredImportantText,
    coveredImportantRegions,
    imageIssues,
    overlayScrollLockIssues,
    overlayBackdropVisualNoise,
    floatingOverlayConflicts,
    floatingControlIssues
  };
}, { surface, keySelectors, isMobile });

const collectKeyboardMetrics = async (page, { closeWithEscape = true } = {}) => {
  const focusIssues = [];
  const seen = new Set();
  let sawFocusableElement = false;

  await page.evaluate(() => {
    const isVisible = (candidate) => {
      if (!(candidate instanceof HTMLElement)) {
        return false;
      }
      const style = window.getComputedStyle(candidate);
      const rect = candidate.getBoundingClientRect();
      return style.visibility !== "hidden" && style.display !== "none" && rect.width > 0 && rect.height > 0;
    };
    const overlayPanel = Array.from(document.querySelectorAll(".modal-panel, .command-panel, .memory-lightbox"))
      .find((candidate) => candidate instanceof HTMLElement && isVisible(candidate));

    if (overlayPanel instanceof HTMLElement) {
      const focusable = Array.from(overlayPanel.querySelectorAll("a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex='-1'])"))
        .filter((candidate) => candidate instanceof HTMLElement && isVisible(candidate));
      (focusable[0] ?? overlayPanel).focus({ preventScroll: true });
    } else if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    window.scrollTo(0, 0);
  });
  await page.waitForTimeout(380);

  for (let index = 0; index < 18; index += 1) {
    await page.keyboard.press("Tab");
    await page.waitForTimeout(50);

    const focusState = await page.evaluate(() => {
      const node = document.activeElement;
      const isVisible = (candidate) => {
        if (!(candidate instanceof HTMLElement)) {
          return false;
        }
        const style = window.getComputedStyle(candidate);
        const rect = candidate.getBoundingClientRect();
        return style.visibility !== "hidden" && style.display !== "none" && rect.width > 0 && rect.height > 0;
      };
      const effectiveOpacity = (candidate) => {
        let opacity = 1;
        let current = candidate;
        while (current instanceof HTMLElement) {
          const style = window.getComputedStyle(current);
          opacity *= Number.parseFloat(style.opacity || "1");
          current = current.parentElement;
        }
        return opacity;
      };
      const isVisuallyActive = (candidate) => isVisible(candidate) && effectiveOpacity(candidate) > 0.05;
      const labelledByText = (candidate) => {
        const ids = candidate.getAttribute("aria-labelledby")?.trim().split(/\s+/).filter(Boolean) ?? [];
        return ids.map((id) => document.getElementById(id)?.textContent?.trim() ?? "").filter(Boolean).join(" ");
      };
      const controlName = (candidate) => (
        candidate.getAttribute("aria-label") ||
        labelledByText(candidate) ||
        candidate.getAttribute("title") ||
        candidate.textContent?.replace(/\s+/g, " ").trim() ||
        candidate.getAttribute("placeholder") ||
        ""
      ).trim();

      if (!(node instanceof HTMLElement) || node === document.body) {
        return { issue: "no-active-focus", tag: node?.tagName || "none", text: "" };
      }

      const rect = node.getBoundingClientRect();
      const style = window.getComputedStyle(node);
      const centerX = Math.min(Math.max(rect.left + rect.width / 2, 1), window.innerWidth - 1);
      const centerY = Math.min(Math.max(rect.top + rect.height / 2, 1), window.innerHeight - 1);
      const topNode = document.elementFromPoint(centerX, centerY);
      const overlayPanel = Array.from(document.querySelectorAll(".modal-panel, .command-panel, .memory-lightbox"))
        .find((candidate) => candidate instanceof HTMLElement && isVisible(candidate));
      const inViewport = rect.bottom > 0 && rect.top < window.innerHeight && rect.right > 0 && rect.left < window.innerWidth;
      const covered = Boolean(topNode && topNode !== node && !node.contains(topNode) && !topNode.contains(node));
      const outsideOverlay = Boolean(overlayPanel && !overlayPanel.contains(node));
      const fixedChromeCoverage = [
        ".mobile-tabbar",
        ".quick-capture-dock:not(.is-open)",
        ".app-header"
      ]
        .flatMap((selector) => Array.from(document.querySelectorAll(selector)).map((chrome) => ({ selector, chrome })))
        .filter(({ chrome }) => chrome instanceof HTMLElement && isVisuallyActive(chrome) && !chrome.contains(node))
        .map(({ selector, chrome }) => {
          const chromeStyle = window.getComputedStyle(chrome);
          if (!["fixed", "sticky"].includes(chromeStyle.position)) {
            return null;
          }
          const chromeRect = chrome.getBoundingClientRect();
          const left = Math.max(rect.left, chromeRect.left);
          const right = Math.min(rect.right, chromeRect.right);
          const top = Math.max(rect.top, chromeRect.top);
          const bottom = Math.min(rect.bottom, chromeRect.bottom);
          if (right <= left || bottom <= top) {
            return null;
          }
          const sampleX = Math.min(Math.max(left + (right - left) / 2, 1), window.innerWidth - 1);
          const sampleY = Math.min(Math.max(top + (bottom - top) / 2, 1), window.innerHeight - 1);
          const overlapNode = document.elementFromPoint(sampleX, sampleY);
          const chromeOnTop = Boolean(overlapNode && (overlapNode === chrome || overlapNode.closest(selector) === chrome));
          return chromeOnTop
            ? {
                selector,
                top: Math.round(chromeRect.top),
                bottom: Math.round(chromeRect.bottom)
              }
            : null;
        })
        .find(Boolean);
      const outlineWidth = Number.parseFloat(style.outlineWidth || "0");
      const focusWrapper = node.closest(".field, .command-search, .map-searchbar, .home-ai-search, .ai-map-search, .password-field, .reply-form");
      const wrapperStyle = focusWrapper instanceof HTMLElement ? window.getComputedStyle(focusWrapper) : null;
      const hasVisibleFocus = (
        (style.outlineStyle !== "none" && outlineWidth > 0) ||
        style.boxShadow !== "none" ||
        style.filter !== "none" ||
        Boolean(wrapperStyle && wrapperStyle.boxShadow !== "none")
      );

      return {
        issue: !isVisible(node)
          ? "focused-hidden"
          : !inViewport
            ? "focused-offscreen"
           : outsideOverlay
              ? "focus-left-overlay"
              : fixedChromeCoverage
                ? "focused-covered-by-fixed-chrome"
                : covered
                  ? "focused-covered"
                  : !hasVisibleFocus
                    ? "focus-not-visible"
                    : "",
        tag: node.tagName,
        text: controlName(node).slice(0, 80),
        className: node.className || "",
        top: Math.round(rect.top),
        bottom: Math.round(rect.bottom),
        width: Math.round(rect.width),
        height: Math.round(rect.height),
        fixedChrome: fixedChromeCoverage,
        topNode: topNode instanceof HTMLElement
          ? {
              tag: topNode.tagName,
              className: topNode.className || "",
              text: controlName(topNode).slice(0, 60)
            }
          : null
      };
    });

    await page.evaluate(() => {
      if (document.activeElement instanceof HTMLElement && document.activeElement !== document.body) {
        document.activeElement.scrollIntoView({ block: "nearest", inline: "nearest" });
      }
    });
    await page.waitForTimeout(20);

    const key = `${focusState.issue}:${focusState.tag}:${focusState.text}:${focusState.className}`;
    if (focusState.tag && focusState.tag !== "BODY" && focusState.tag !== "none") {
      sawFocusableElement = true;
    }
    if (focusState.issue && !seen.has(key)) {
      seen.add(key);
      focusIssues.push(focusState);
    }
  }

  if (closeWithEscape) {
    await page.keyboard.press("Escape").catch(() => {});
  }
  await page.evaluate(() => window.scrollTo(0, 0));
  const reportableFocusIssues = sawFocusableElement
    ? focusIssues.filter((issue) => issue.issue !== "no-active-focus")
    : focusIssues;
  return { focusIssues: reportableFocusIssues.slice(0, 10) };
};

const overlayTargets = [
  {
    name: "command-palette",
    surface: "commandPalette",
    open: async (page) => {
      await page.locator(".header-actions button").nth(1).click();
      await page.locator(".command-panel").waitFor({ state: "visible" });
    },
    close: async (page) => {
      await page.keyboard.press("Escape");
      await page.locator(".command-panel").waitFor({ state: "hidden", timeout: 1200 }).catch(async () => {
        await page.locator(".command-panel > header button").first().click();
      });
    }
  },
  {
    name: "record-modal",
    surface: "recordModal",
    open: async (page) => {
      await page.locator(".header-actions button").first().click();
      await page.locator(".record-form").waitFor({ state: "visible" });
    },
    close: async (page) => {
      await page.keyboard.press("Escape");
      await page.locator(".record-form").waitFor({ state: "hidden", timeout: 1200 }).catch(async () => {
        await page.locator(".modal-panel > header button").first().click();
      });
    }
  },
  {
    name: "record-modal-core",
    surface: "recordModalCore",
    open: async (page) => {
      await page.locator(".header-actions button").first().click();
      await page.locator(".record-form").waitFor({ state: "visible" });
      await page.locator(".record-actions button").last().click();
      await page.locator(".record-step-copy").waitFor({ state: "visible" });
    },
    close: async (page) => {
      await page.keyboard.press("Escape");
      await page.locator(".record-form").waitFor({ state: "hidden", timeout: 1200 }).catch(async () => {
        await page.locator(".modal-panel > header button").first().click();
      });
    }
  },
  {
    name: "quick-capture",
    surface: "quickCapture",
    mobileOnly: true,
    open: async (page) => {
      await activateTodayView(page);
      await page.evaluate(() => window.scrollTo(0, Math.min(680, document.documentElement.scrollHeight - window.innerHeight)));
      await page.waitForTimeout(250);
      await page.locator(".quick-capture-fab").click();
      await page.locator(".quick-capture-menu button").first().click();
      await page.locator(".quick-capture-form").waitFor({ state: "visible" });
    },
    close: async (page) => {
      await page.keyboard.press("Escape");
      await page.locator(".quick-capture-form").waitFor({ state: "hidden", timeout: 1200 }).catch(async () => {
        await page.locator(".modal-panel > header button").first().click();
      });
    }
  },
  {
    name: "album-detail",
    surface: "albumDetail",
    fullPage: true,
    open: async (page) => {
      await activateMemoryView(page);
      await page.waitForTimeout(350);
      await openAlbumDetailPanel(page);
      await expandAlbumPhotoWall(page);
      await warmLazyImages(page);
    },
    close: async (page) => {
      await activateMemoryView(page);
    }
  },
  {
    name: "memory-lightbox",
    surface: "memoryLightbox",
    open: async (page) => {
      await activateMemoryView(page);
      await page.waitForTimeout(350);
      await openAlbumDetailPanel(page);
      await expandAlbumPhotoWall(page);
      await page.locator(".album-photo-wall button").first().click();
      await page.locator(".memory-lightbox").waitFor({ state: "visible" });
    },
    close: async (page) => {
      await page.keyboard.press("Escape");
      await page.locator(".memory-lightbox").waitFor({ state: "hidden", timeout: 1200 }).catch(async () => {
        await page.locator(".memory-lightbox > button").first().click();
      });
    }
  }
];

const browser = await chromium.launch();
const results = [];

try {
  for (const profile of profiles) {
    const context = await browser.newContext({ viewport: profile.viewport });
    const page = await context.newPage();
    await page.goto(baseUrl, { waitUntil: "networkidle" });

    const passwordInput = page.locator("input[type='password']").first();
    if (await passwordInput.count()) {
      await passwordInput.fill(password);
      await page.locator("button[type='submit']").first().click();
      await page.waitForLoadState("networkidle");
    }

    for (const view of viewTargets) {
      await activateView(page, view);
      await page.waitForTimeout(350);
      await warmLazyImages(page);
      const metrics = await collectMetrics(page, { surface: view, isMobile: profile.isMobile });
      await page.screenshot({ path: path.join(outputDir, `${profile.name}-${view}.png`), fullPage: true });
      const keyboardMetrics = await collectKeyboardMetrics(page);
      results.push({ profile: profile.name, surface: "view", view, ...metrics, ...keyboardMetrics });
    }

    for (const overlay of overlayTargets) {
      if (overlay.mobileOnly && !profile.isMobile) {
        continue;
      }
      await overlay.open(page);
      await page.waitForTimeout(250);
      const metrics = await collectMetrics(page, { surface: overlay.surface, isMobile: profile.isMobile });
      await page.screenshot({ path: path.join(outputDir, `${profile.name}-${overlay.name}.png`), fullPage: Boolean(overlay.fullPage) });
      const keyboardMetrics = await collectKeyboardMetrics(page, { closeWithEscape: false });
      results.push({ profile: profile.name, surface: "overlay", view: overlay.name, ...metrics, ...keyboardMetrics });
      await overlay.close(page);
      await page.waitForTimeout(150);
    }

    await context.close();
  }
} finally {
  await browser.close();
}

console.log(JSON.stringify(results, null, 2));

const failures = results.filter((item) =>
  item.hasHorizontalScroll ||
  item.missingKeySelectors.length > 0 ||
  item.excessiveDocumentHeight.length > 0 ||
  item.overflowing.length > 0 ||
  item.brokenVisibleText.length > 0 ||
  item.unnamedButtons.length > 0 ||
  item.unlabeledFields.length > 0 ||
  item.focusIssues.length > 0 ||
  item.smallTouchTargets.length > 0 ||
  item.coveredCriticalTargets.length > 0 ||
  item.coveredImportantText.length > 0 ||
  item.coveredImportantRegions.length > 0 ||
  item.imageIssues.length > 0 ||
  item.overlayScrollLockIssues.length > 0 ||
  item.overlayBackdropVisualNoise.length > 0 ||
  item.floatingOverlayConflicts.length > 0 ||
  item.floatingControlIssues.length > 0
);
if (failures.length) {
  console.error(`UI audit found ${failures.length} layout issue group(s).`);
  process.exit(1);
}
