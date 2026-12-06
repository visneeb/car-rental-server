// The permission keys the app checks. SUPER_ADMIN grants them to roles at runtime.
export const PERMISSIONS = {
  CARS_MANAGE: "cars.manage",
  LOCATIONS_MANAGE: "locations.manage",
  PRICING_MANAGE: "pricing.manage",
  BOOKINGS_MANAGE: "bookings.manage",
  USERS_MANAGE: "users.manage",
  REPORTS_VIEW: "reports.view",
} as const;

export type PermissionKey = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];

export const PERMISSION_KEYS = Object.values(PERMISSIONS);

export const isPermissionKey = (value: string): value is PermissionKey =>
  PERMISSION_KEYS.includes(value as PermissionKey);
