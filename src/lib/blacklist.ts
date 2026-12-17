export const REPORT_CATEGORIES = ["계약·대금", "시공 품질", "하자보수", "연락 문제", "기타"] as const;

export function maskName(value: string) {
  const chars = Array.from(value.replace(/\s/g, ""));
  if (!chars.length) return "-";
  if (chars.length === 1) return "○";
  if (chars.length === 2) return `${chars[0]}○`;
  return `${chars[0]}${"○".repeat(chars.length - 2)}${chars[chars.length - 1]}`;
}
