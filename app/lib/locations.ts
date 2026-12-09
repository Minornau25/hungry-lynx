export const CORPORATE_LOCATION_NAME = "Hungry Lynx";

export function normalizeLocationName(value: unknown) {
  if (typeof value !== "string") return "";
  return value.normalize("NFC").trim().replace(/\s+/g, " ");
}

export function isValidLocationName(value: string) {
  return (
    value.length >= 2 &&
    value.length <= 60 &&
    !/[\u0000-\u001f\u007f]/.test(value)
  );
}
