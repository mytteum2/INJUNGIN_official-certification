"use client";

import { useState } from "react";

export default function PasswordInput({ autoComplete, minLength }: { autoComplete: "current-password" | "new-password"; minLength?: number }) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="password-field">
      <input id="password" name="password" type={visible ? "text" : "password"} required autoComplete={autoComplete} minLength={minLength} />
      <button type="button" className="password-toggle" aria-label={visible ? "비밀번호 숨기기" : "비밀번호 보기"} aria-pressed={visible} onClick={() => setVisible(!visible)}>
        <svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12Z" />
          <circle cx="12" cy="12" r="3" />
          {!visible && <path d="M4 20 20 4" />}
        </svg>
      </button>
    </div>
  );
}
