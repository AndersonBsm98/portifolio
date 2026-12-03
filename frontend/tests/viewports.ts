/** Larguras do portão visual e dos E2E (spec NFR, plan.md §11). */
export const VIEWPORTS = {
  "1440x900": { width: 1440, height: 900 },
  "1024x768": { width: 1024, height: 768 },
  "375x812": { width: 375, height: 812 },
  "320x640": { width: 320, height: 640 },
} as const;

export type ViewportName = keyof typeof VIEWPORTS;
