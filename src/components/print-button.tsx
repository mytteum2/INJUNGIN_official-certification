"use client";

export function PrintButton() {
  return <button type="button" onClick={() => window.print()}>영수증 출력</button>;
}
