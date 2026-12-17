"use client";

import { useEffect, useRef, useState } from "react";

const SIZES: [string, string][] = [["2", "작게"], ["3", "보통"], ["5", "크게"], ["6", "아주 크게"]];

const TABLE_HTML =
  "<table><tbody>" + "<tr><td>&nbsp;</td><td>&nbsp;</td><td>&nbsp;</td></tr>".repeat(3) + "</tbody></table><p><br></p>";

export default function RichEditor({ name, defaultHtml }: { name: string; defaultHtml: string }) {
  const box = useRef<HTMLDivElement>(null);
  const hidden = useRef<HTMLInputElement>(null);
  const html = useRef(defaultHtml);
  const fileRef = useRef<HTMLInputElement>(null);
  const saved = useRef<Range | null>(null);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (box.current) box.current.innerHTML = defaultHtml;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const sync = () => {
    if (hidden.current && box.current) {
      html.current = box.current.innerHTML;
      hidden.current.value = html.current;
    }
  };
  const remember = () => {
    const sel = window.getSelection();
    if (sel && sel.rangeCount && box.current?.contains(sel.anchorNode)) saved.current = sel.getRangeAt(0).cloneRange();
  };
  const restore = () => {
    box.current?.focus();
    const sel = window.getSelection();
    if (sel && saved.current) {
      sel.removeAllRanges();
      sel.addRange(saved.current);
    }
  };
  const cmd = (c: string, v?: string) => {
    restore();
    document.execCommand(c, false, v);
    remember();
    sync();
  };

  async function upload(file: File) {
    setBusy(true);
    setMsg("");
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/upload", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "업로드 실패");
      cmd("insertImage", data.url);
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "업로드 실패");
    } finally {
      setBusy(false);
    }
  }

  const B = ({ c, v, children, title }: { c: string; v?: string; children: React.ReactNode; title: string }) => (
    <button type="button" className="tb" title={title} onMouseDown={(e) => e.preventDefault()} onClick={() => cmd(c, v)}>
      {children}
    </button>
  );

  return (
    <div className="editor">
      <input type="hidden" name={name} ref={hidden} defaultValue={html.current} />
      <div className="toolbar">
        <B c="undo" title="되돌리기">↶</B>
        <B c="redo" title="다시 실행">↷</B>
        <span className="sep" />
        <select
          title="글자 크기"
          defaultValue="3"
          onChange={(e) => cmd("fontSize", e.target.value)}
        >
          {SIZES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
        <B c="bold" title="굵게"><b>B</b></B>
        <B c="italic" title="기울임"><i>I</i></B>
        <B c="underline" title="밑줄"><u>U</u></B>
        <B c="strikeThrough" title="취소선"><s>S</s></B>
        <label className="tb" title="글자 색">
          A<input type="color" defaultValue="#000000" onChange={(e) => cmd("foreColor", e.target.value)} />
        </label>
        <span className="sep" />
        <B c="insertOrderedList" title="번호 목록">1.</B>
        <B c="insertUnorderedList" title="글머리 목록">•</B>
        <B c="justifyLeft" title="왼쪽 정렬">⇤</B>
        <B c="justifyCenter" title="가운데 정렬">≡</B>
        <B c="justifyRight" title="오른쪽 정렬">⇥</B>
        <span className="sep" />
        <B c="insertHTML" v={TABLE_HTML} title="표 삽입">▦</B>
        <B c="insertHorizontalRule" title="구분선">―</B>
        <button type="button" className="tb" title="사진 삽입" disabled={busy}
          onMouseDown={(e) => { e.preventDefault(); remember(); }} onClick={() => fileRef.current?.click()}>
          🖼 {busy ? "업로드 중…" : "사진"}
        </button>
        <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" multiple hidden
          onChange={async (e) => {
            const files = Array.from(e.target.files ?? []);
            e.target.value = "";
            for (const f of files) await upload(f);
          }} />
      </div>
      {msg && <div className="err" style={{ margin: 6 }}>{msg}</div>}
      <div ref={box} className="rich editor-body" contentEditable suppressContentEditableWarning
        onInput={sync} onBlur={() => { remember(); sync(); }} onKeyUp={remember} onMouseUp={remember} />
    </div>
  );
}
