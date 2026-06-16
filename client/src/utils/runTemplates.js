export const runTemplates = [
  {
    id: "smoke-desktop",
    name: "Desktop smoke",
    description: "Quick Chromium check on desktop with full-page screenshots.",
    mode: "balanced",
    browsers: ["chromium"],
    viewports: ["desktop"],
    advanced: {
      fullPage: true,
      blockThirdPartyResources: false,
      slowMs: 2_000,
    },
  },
  {
    id: "cross-browser-qa",
    name: "Cross-browser QA",
    description: "Chromium, Firefox, and WebKit across the key responsive sizes.",
    mode: "accurate",
    browsers: ["chromium", "firefox", "webkit"],
    viewports: ["mobile", "tablet", "desktop"],
    advanced: {
      fullPage: true,
      blockThirdPartyResources: true,
      slowMs: 2_000,
    },
  },
  {
    id: "mobile-checkout",
    name: "Mobile checkout",
    description: "Mobile-first regression sweep for popular phone viewports.",
    mode: "fast",
    browsers: ["chromium"],
    viewports: ["iphone-14", "iphone-14-pro-max", "pixel-7"],
    advanced: {
      fullPage: false,
      blockThirdPartyResources: true,
      slowMs: 1_500,
    },
  },
  {
    id: "a11y-audit",
    name: "Accessibility audit",
    description: "Focused desktop and tablet pass with stricter diagnostics.",
    mode: "balanced",
    browsers: ["chromium", "firefox"],
    viewports: ["desktop", "tablet"],
    advanced: {
      fullPage: true,
      blockThirdPartyResources: false,
      slowMs: 2_500,
    },
  },
];
