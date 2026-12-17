"use client";

import { useState } from "react";

type ScheduleItem = {
  id: number;
  name: string;
  start_on: string | null;
  end_on: string | null;
  note: string;
};

const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"];

function validDate(value: string | null): string | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const time = Date.parse(`${value}T00:00:00Z`);
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value ? value : null;
}

function shiftMonth(month: string, amount: number): string {
  const date = new Date(`${month}-01T00:00:00Z`);
  date.setUTCMonth(date.getUTCMonth() + amount);
  return date.toISOString().slice(0, 7);
}

export default function ScheduleCalendar({ rows }: { rows: ScheduleItem[] }) {
  const items = rows.map((row) => {
    const start = validDate(row.start_on);
    const end = validDate(row.end_on);
    const invalid = (!!row.start_on && !start) || (!!row.end_on && !end) || (!!start && !!end && end < start);
    return { ...row, start, end, invalid };
  });
  const dated = items.filter((item) => item.start && !item.invalid);
  const starts = dated.flatMap((item) => item.start ? [item.start] : []).sort();
  const ends = dated.flatMap((item) => item.start ? [item.end ?? item.start] : []).sort();
  const firstMonth = starts[0]?.slice(0, 7);
  const lastMonth = ends[ends.length - 1]?.slice(0, 7);
  const [month, setMonth] = useState(firstMonth ?? "");
  const names = [...new Set(items.map((item) => item.name))];
  const colorFor = (name: string) => `hsl(${Math.round(names.indexOf(name) * 360 / names.length)} 75% 88%)`;

  const firstDay = month ? new Date(`${month}-01T00:00:00Z`) : null;
  const lastDay = firstDay ? new Date(firstDay.getTime()) : null;
  if (lastDay) lastDay.setUTCMonth(lastDay.getUTCMonth() + 1, 0);
  const daysInMonth = lastDay?.getUTCDate() ?? 0;
  const offset = firstDay?.getUTCDay() ?? 0;
  const weeks = Math.ceil((offset + daysInMonth) / 7);

  return (
    <div className="card">
      {firstDay && firstMonth && lastMonth ? (
        <section aria-label="공정 일정 달력">
          <div className="schedule-calendar-heading">
            <button type="button" className="ghost" aria-label="이전 달" disabled={month <= firstMonth}
              onClick={() => setMonth(shiftMonth(month, -1))}>‹</button>
            <h3 aria-live="polite">{month.slice(0, 4)}년 {Number(month.slice(5))}월</h3>
            <button type="button" className="ghost" aria-label="다음 달" disabled={month >= lastMonth}
              onClick={() => setMonth(shiftMonth(month, 1))}>›</button>
          </div>
          <p className="muted schedule-calendar-help">날짜별 공정을 표시합니다. 달력은 좌우로 스크롤할 수 있습니다.</p>
          <div className="schedule-calendar-scroll">
            <table className="schedule-calendar">
              <caption className="sr-only">{month} 공정 일정</caption>
              <thead><tr>{WEEKDAYS.map((day) => <th key={day} scope="col">{day}</th>)}</tr></thead>
              <tbody>
                {Array.from({ length: weeks }, (_, week) => (
                  <tr key={week}>
                    {WEEKDAYS.map((day, column) => {
                      const number = week * 7 + column - offset + 1;
                      if (number < 1 || number > daysInMonth) return <td key={day} />;
                      const date = `${month}-${String(number).padStart(2, "0")}`;
                      const active = dated.filter((item) => item.start && item.start <= date && date <= (item.end ?? item.start));
                      return (
                        <td key={day}>
                          <time dateTime={date}>{number}</time>
                          {active.map((item) => <span className="schedule-event" style={{ backgroundColor: colorFor(item.name) }} key={item.id}>{item.name}</span>)}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="muted schedule-calendar-help">전체 일정: {starts[0]} ~ {ends[ends.length - 1]}</p>
        </section>
      ) : <p className="muted">달력에 표시할 일정이 없습니다.</p>}
      <table className="sched">
        <thead><tr><th>공정</th><th>비고</th></tr></thead>
        <tbody>
          {items.map((item) => (
            <tr key={item.id}>
              <td>
                <strong className="schedule-legend" style={{ backgroundColor: colorFor(item.name) }}>{item.name}</strong>
                {item.invalid ? <div className="warn">날짜 확인 필요 ({item.start_on ?? "시작일 미정"} ~ {item.end_on ?? "종료일 미정"})</div>
                  : !item.start && <div className="muted">시작일 미정{item.end ? ` · 종료일 ${item.end}` : ""}</div>}
              </td>
              <td className="muted">{item.note}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
