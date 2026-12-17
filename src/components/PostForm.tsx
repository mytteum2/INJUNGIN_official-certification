"use client";

import { useState } from "react";
import RichEditor from "./RichEditor";

export type ScheduleInit = { name: string; start_on: string | null; end_on: string | null; note: string };
export type WorkInit = { category: string; content: string; worked_on: string | null };
export type AsInit = {
  reported_on: string | null; issue: string; action: string; status: string; resolved_on: string | null;
};
export type PostInit = {
  id?: number; title: string; apt_name: string; address: string; unit_info: string; pyeong: number | "";
  started_on: string | null; finished_on: string | null; portfolio_summary: string;
  schedule: ScheduleInit[]; works: WorkInit[]; as: AsInit[];
};

const CATEGORIES = ["철거", "설비", "전기", "목공", "타일", "도장", "도배", "바닥", "욕실", "주방", "가구", "창호", "기타"];

export default function PostForm({ init, action }: { init: PostInit; action: (f: FormData) => void }) {
  const [sched, setSched] = useState<(ScheduleInit & { k: number })[]>(init.schedule.map((x, k) => ({ ...x, k })));
  const [works, setWorks] = useState<(WorkInit & { k: number })[]>(
    (init.works.length ? init.works : [{ category: "철거", content: "", worked_on: null }]).map((w, k) => ({ ...w, k })),
  );
  const [as, setAs] = useState<(AsInit & { k: number })[]>(init.as.map((a, k) => ({ ...a, k })));
  const [next, setNext] = useState(100);
  const nk = () => { setNext(next + 1); return next; };
  const upSched = (n: number, patch: Partial<ScheduleInit>) => setSched(sched.map((x, j) => (j === n ? { ...x, ...patch } : x)));
  const upWork = (n: number, patch: Partial<WorkInit>) => setWorks(works.map((x, j) => (j === n ? { ...x, ...patch } : x)));
  const periodOf = (cat: string) => {
    const m = sched.find((x) => x.name.trim() && x.name.trim() === cat.trim() && x.start_on);
    return m ? `${m.start_on} ~ ${m.end_on ?? m.start_on}` : null;
  };

  return (
    <form action={action}>
      {init.id && <input type="hidden" name="id" value={init.id} />}
      <div className="card">
        <h2>① 현장 정보</h2>
        <label>제목</label><input name="title" defaultValue={init.title} required maxLength={200} />
        <div className="row">
          <div><label>아파트 단지명</label><input name="apt_name" defaultValue={init.apt_name} required /></div>
          <div><label>동/호 (선택)</label><input name="unit_info" defaultValue={init.unit_info} placeholder="예: 101동 1203호" /></div>
          <div><label>평형(평)</label><input name="pyeong" type="number" step="0.1" min="1" defaultValue={init.pyeong} required /></div>
        </div>
        <label>주소</label><input name="address" defaultValue={init.address} required />
        <div className="row">
          <div><label>공사 시작일</label><input name="started_on" type="date" defaultValue={init.started_on ?? ""} /></div>
          <div><label>공사 완료일</label><input name="finished_on" type="date" defaultValue={init.finished_on ?? ""} /></div>
        </div>
      </div>

      <h2>② 공정표</h2>
      <div className="card">
        {sched.length === 0 && <p className="muted">공정을 추가해 주세요. (예: 철거 → 설비 → 전기 → 목공 → 타일 → 도배 → 마감)</p>}
        {sched.map((x, n) => (
          <div className="sched-row" key={x.k}>
            <input type="hidden" name="sc_idx" value={x.k} />
            <input name={`sc_name_${x.k}`} value={x.name} onChange={(e) => upSched(n, { name: e.target.value })} placeholder="공정명" list="cats" required />
            <input name={`sc_start_${x.k}`} type="date" value={x.start_on ?? ""} onChange={(e) => upSched(n, { start_on: e.target.value || null })} title="시작일" />
            <input name={`sc_end_${x.k}`} type="date" value={x.end_on ?? ""} onChange={(e) => upSched(n, { end_on: e.target.value || null })} title="종료일" />
            <input name={`sc_note_${x.k}`} defaultValue={x.note} placeholder="비고 (담당, 자재 등)" />
            <button type="button" className="ghost" onClick={() => setSched(sched.filter((_, j) => j !== n))}>삭제</button>
          </div>
        ))}
        <button type="button" className="ghost" onClick={() =>
          setSched([...sched, { k: nk(), name: "", start_on: null, end_on: null, note: "" }])}>+ 공정 추가</button>
      </div>

      <h2>③ 시공 항목 / 내용 / 사진</h2>
      <p className="muted">내용 편집기에서 글꼴·표·목록을 쓰고, 🖼 사진 버튼으로 원하는 위치에 사진을 넣을 수 있습니다.</p>
      {works.map((w, n) => (
        <div className="card" key={w.k}>
          <input type="hidden" name="w_idx" value={w.k} />
          <div className="row">
            <div>
              <label>시공 항목 (공정표의 공정을 선택하면 시공일이 자동 연동됩니다)</label>
              <input name={`w_cat_${w.k}`} list="schednames" value={w.category} onChange={(e) => upWork(n, { category: e.target.value })} required />
            </div>
            <div>
              <label>시공일 (공정표 연동)</label>
              <input readOnly value={periodOf(w.category) ?? "공정표에 같은 이름의 공정이 없으면 비어 있습니다"} />
            </div>
          </div>
          <label>시공 내용</label>
          <RichEditor name={`w_content_${w.k}`} defaultHtml={w.content} />
          <p><button type="button" className="ghost" onClick={() => setWorks(works.filter((_, j) => j !== n))}>이 항목 삭제</button></p>
        </div>
      ))}
      <datalist id="cats">{CATEGORIES.map((c) => <option key={c} value={c} />)}</datalist>
      <datalist id="schednames">{sched.filter((x) => x.name.trim()).map((x) => <option key={x.k} value={x.name.trim()} />)}</datalist>
      <button type="button" className="ghost" onClick={() =>
        setWorks([...works, { k: nk(), category: "", content: "", worked_on: null }])}>+ 시공 항목 추가</button>

      <h2>④ 최종 공사 포트폴리오</h2>
      <div className="card">
        <p className="muted">진행 과정과 별개로, 공사 완료 후 완성 모습을 편집기로 작성해 주세요. 🖼 버튼으로 완성 사진을 넣고, 첫 번째 사진이 대표 이미지가 됩니다.</p>
        <RichEditor name="portfolio_summary" defaultHtml={init.portfolio_summary} />
      </div>

      <h2>⑤ 하자보수(A/S) 진행 내용</h2>
      {as.length === 0 && <p className="muted">등록된 A/S 내역이 없습니다.</p>}
      {as.map((a, n) => (
        <div className="card" key={a.k}>
          <input type="hidden" name="a_idx" value={a.k} />
          <div className="row">
            <div><label>하자 항목</label><input name={`a_issue_${a.k}`} defaultValue={a.issue} maxLength={200} placeholder="예: 욕실 실리콘 누수" required /></div>
            <div><label>접수일</label><input name={`a_date_${a.k}`} type="date" defaultValue={a.reported_on ?? ""} /></div>
          </div>
          <div className="row">
            <div>
              <label>처리 상태</label>
              <select name={`a_status_${a.k}`} defaultValue={a.status}>
                <option>접수</option><option>진행중</option><option>완료</option>
              </select>
            </div>
            <div><label>처리 완료일</label><input name={`a_resolved_${a.k}`} type="date" defaultValue={a.resolved_on ?? ""} /></div>
          </div>
          <label>하자 및 조치 내용 / 사진</label>
          <RichEditor name={`a_action_${a.k}`} defaultHtml={a.action} />
          <p><button type="button" className="ghost" onClick={() => setAs(as.filter((_, j) => j !== n))}>이 A/S 삭제</button></p>
        </div>
      ))}
      <button type="button" className="ghost" onClick={() =>
        setAs([...as, { k: nk(), reported_on: null, issue: "", action: "", status: "접수", resolved_on: null }])}>
        + A/S 내역 추가
      </button>

      <p style={{ marginTop: 24 }}><button>저장 (관리자 승인 후 공개)</button></p>
    </form>
  );
}


