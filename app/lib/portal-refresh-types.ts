export const portalRefreshResources = [
  "announcements",
  "catalog",
  "fridge",
  "guides",
  "partners",
  "rascas",
  "service-purchases",
  "settings",
  "suggestions",
  "timeclock",
] as const;

export type PortalRefreshResource = (typeof portalRefreshResources)[number];

export function isPortalRefreshResource(value: unknown): value is PortalRefreshResource {
  return typeof value === "string" &&
    portalRefreshResources.some((resource) => resource === value);
}
