import { all, get } from "./db";

export type PostRow = {
  id: number; author_id: number; title: string; apt_name: string; address: string; unit_info: string;
  pyeong: number; started_on: string | null; finished_on: string | null; created_at: string; updated_at: string;
  portfolio_summary: string; status: "pending" | "approved" | "rejected"; reject_reason: string;
  company: string; real_name: string | null; trade: string;
};
type PhotoRow = { id: number; file: string; work_item_id: number | null; as_record_id: number | null };
type WorkRow = { id: number; category: string; content: string; worked_on: string | null };
type AsRow = { id: number; reported_on: string | null; issue: string; action: string; status: string; resolved_on: string | null };
export type ScheduleRow = { id: number; name: string; start_on: string | null; end_on: string | null; note: string };
export type PortfolioRow = { id: number; file: string; caption: string };

export function loadPost(id: number) {
  const post = get<PostRow>(
    `SELECT p.*, u.company, u.real_name, u.trade FROM posts p JOIN users u ON u.id = p.author_id WHERE p.id = ?`, id,
  );
  if (!post) return null;
  const photos = all<PhotoRow>("SELECT id, file, work_item_id, as_record_id FROM photos WHERE post_id = ? ORDER BY id", id);
  const schedule = all<ScheduleRow>("SELECT id, name, start_on, end_on, note FROM schedule_items WHERE post_id = ? ORDER BY sort, id", id);
  const works = all<WorkRow>("SELECT id, category, content, worked_on FROM work_items WHERE post_id = ? ORDER BY sort, id", id)
    .map((w) => ({ ...w, photos: photos.filter((p) => p.work_item_id === w.id) }));
  const as = all<AsRow>("SELECT id, reported_on, issue, action, status, resolved_on FROM as_records WHERE post_id = ? ORDER BY sort, id", id)
    .map((a) => ({ ...a, photos: photos.filter((p) => p.as_record_id === a.id) }));
  const portfolio = all<PortfolioRow>("SELECT id, file, caption FROM portfolio_photos WHERE post_id = ? ORDER BY sort, id", id);
  return { post, schedule, works, as, portfolio };
}
