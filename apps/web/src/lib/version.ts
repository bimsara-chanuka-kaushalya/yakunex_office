export const APP_VERSION_PARTS = {
  major: 0,
  feature: 2,
  improvement: 3,
  fix: 1,
} as const;

export const APP_VERSION_NUMBER = `${APP_VERSION_PARTS.major}.${APP_VERSION_PARTS.feature}.${APP_VERSION_PARTS.improvement}.${APP_VERSION_PARTS.fix}`;
export const APP_VERSION = `V${APP_VERSION_NUMBER}`;
export const APP_EDITION = 'Executive Studio';
