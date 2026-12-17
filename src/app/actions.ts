"use server";

import { randomUUID } from "node:crypto";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { all, get, run, tx, PROOF_DIR, cleanupPendingProofs } from "@/lib/db";
import {
  createSession, destroySession, hashPassword, identityHash, requireUser, requireAdmin,
  requireVerified, requireContractor, verifyPassword, currentUser,
} from "@/lib/auth";
import { removePhotoFile, savePhoto } from "@/lib/photos";
import { cleanHtml, extractFiles, isEmptyHtml } from "@/lib/html";
import { REPORT_CATEGORIES } from "@/lib/blacklist";
import { REGIONS } from "@/lib/regions";

const s = (f: FormData, k: string, max = 2000) => String(f.get(k) ?? "").trim().slice(0, max);
const fail = (path: string, msg: string): never => redirect(`${path}?e=${encodeURIComponent(msg)}`);
const date = (v: string) => (/^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);

export async function register(f: FormData) {
  const role = s(f, "role", 20) === "contractor" ? "contractor" : "user";
  const back = `/register?type=${role}`;
  const email = s(f, "email", 200).toLowerCase();
  const pw = String(f.get("password") ?? "");
  const company = role === "contractor" ? s(f, "company", 100) : "";
  const trade = role === "contractor" ? s(f, "trade", 100) : "";
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) fail(back, "이메일 형식이 올바르지 않습니다.");
  if (pw.length < 8) fail(back, "비밀번호는 8자 이상이어야 합니다.");
  if (role === "contractor" && !company) fail(back, "상호(업체명)를 입력해 주세요.");
  if (get("SELECT id FROM users WHERE email = ?", email)) fail(back, "이미 가입된 이메일입니다.");
  const r = run(
    "INSERT INTO users (email, password_hash, company, trade, role) VALUES (?,?,?,?,?)",
    email, hashPassword(pw), company, trade, role,
  );
  await createSession(Number(r.lastInsertRowid));
  redirect("/");
}

export async function login(f: FormData) {
  const email = s(f, "email", 200).toLowerCase();
  const u = get<{ id: number; password_hash: string }>("SELECT id, password_hash FROM users WHERE email = ?", email);
  if (!u || !verifyPassword(String(f.get("password") ?? ""), u.password_hash)) {
    fail("/login", "이메일 또는 비밀번호가 올바르지 않습니다.");
    return;
  }
  await createSession(u.id);
  redirect("/");
}

export async function logout() {
  await destroySession();
  redirect("/");
}

export async function updateProfile(f: FormData) {
  const user = await requireUser();
  if (user.role !== "contractor") fail("/mypage", "업체 회원만 업체 정보를 변경할 수 있습니다.");
  const company = s(f, "company", 100), trade = s(f, "trade", 100);
  if (!company) fail("/mypage", "업체명을 입력해 주세요.");
  run("UPDATE users SET company=?, trade=? WHERE id=?", company, trade, user.id);
  revalidatePath("/");
  revalidatePath("/posts");
  redirect("/mypage?updated=1");
}

export async function changePassword(f: FormData) {
  const user = await requireUser();
  const row = get<{ password_hash: string }>("SELECT password_hash FROM users WHERE id=?", user.id);
  if (!row || !verifyPassword(String(f.get("current_password") ?? ""), row.password_hash)) fail("/mypage", "현재 비밀번호가 올바르지 않습니다.");
  const next = String(f.get("new_password") ?? "");
  if (next.length < 8 || next.length > 200 || next !== String(f.get("confirm_password") ?? "")) fail("/mypage", "새 비밀번호는 8~200자이며 확인란과 일치해야 합니다.");
  tx(() => {
    run("UPDATE users SET password_hash=? WHERE id=?", hashPassword(next), user.id);
    run("DELETE FROM sessions WHERE user_id=?", user.id);
  });
  await destroySession();
  redirect("/login?changed=1");
}

export async function withdrawAccount(f: FormData) {
  const user = await requireUser();
  if (user.role === "admin") fail("/mypage", "관리자 계정은 직접 탈퇴할 수 없습니다.");
  const row = get<{ password_hash: string }>("SELECT password_hash FROM users WHERE id=?", user.id);
  if (!row || !verifyPassword(String(f.get("password") ?? ""), row.password_hash)) fail("/mypage", "현재 비밀번호가 올바르지 않습니다.");
  if (f.get("confirm") !== "yes") fail("/mypage", "탈퇴 안내를 확인해 주세요.");
  const proofs = all<{ proof_file: string }>("SELECT proof_file FROM owner_claims WHERE user_id=?", user.id);
  tx(() => {
    run("DELETE FROM sessions WHERE user_id=?", user.id);
    proofs.forEach((p) => run("INSERT OR IGNORE INTO proof_delete_queue (file) VALUES (?)", p.proof_file));
    run("DELETE FROM owner_claims WHERE user_id=?", user.id);
    run("UPDATE users SET email=?, password_hash='', real_name=NULL, company=?, trade='', identity_hash=NULL, verified_at=NULL WHERE id=?",
      `withdrawn-${randomUUID()}@invalid.example`, "탈퇴한 회원", user.id);
  });
  await destroySession();
  let proofPending = false;
  try {
    cleanupPendingProofs(proofs.map((p) => p.proof_file));
  } catch (error) {
    console.error("탈퇴 회원의 증빙 삭제 실패", error);
    proofPending = true;
  }
  redirect(`/login?withdrawn=1${proofPending ? "&proof_pending=1" : ""}`);
}

export async function submitBlacklistReport(f: FormData) {
  const user = await requireUser();
  if (user.role !== "admin" && !(user.role === "user" && user.verified_at)) {
    fail("/blacklist/report", "실명인증한 일반 회원 또는 관리자만 제보할 수 있습니다.");
  }
  const company = s(f, "company", 100), representative = s(f, "representative", 50);
  const region = s(f, "region", 20), category = s(f, "category", 30), detail = s(f, "detail", 3000);
  if (!company || !representative || !Object.hasOwn(REGIONS, region) || !REPORT_CATEGORIES.some((v) => v === category) || detail.length < 10) {
    fail("/blacklist/report", "업체명, 대표자, 지역, 문제 유형과 상세 내용(10자 이상)을 확인해 주세요.");
  }
  run("INSERT INTO blacklist_reports (reporter_id,company,representative,region,category,detail) VALUES (?,?,?,?,?,?)",
    user.id, company, representative, region, category, detail);
  redirect("/blacklist/report?submitted=1");
}

export async function reviewBlacklistReport(f: FormData) {
  await requireAdmin();
  const id = Number(s(f, "id", 20)), decision = s(f, "decision", 20);
  if (!Number.isSafeInteger(id) || id < 1 || !["approve", "reject"].includes(decision)) fail("/admin", "잘못된 제보 심사 요청입니다.");
  const report = get<{ company: string; representative: string }>("SELECT company,representative FROM blacklist_reports WHERE id=?", id);
  if (!report) return fail("/admin", "제보를 찾을 수 없습니다.");
  const { company, representative } = report;
  const summary = s(f, "summary", 1000);
  if (decision === "approve") {
    if (!summary) fail("/admin", "공개 요약을 입력해 주세요.");
    const compact = (value: string) => value.replace(/\s/g, "").toLowerCase();
    const text = compact(summary);
    if ([company, representative].some((value) => compact(value).length > 1 && text.includes(compact(value))) ||
        /(?:\d[\s().-]*){9,}/.test(summary)) {
      fail("/admin", "공개 요약에서 업체명, 대표자명과 연락처 등 식별 정보를 제거해 주세요.");
    }
  }
  run("UPDATE blacklist_reports SET status=?, public_summary=?, reviewed_at=datetime('now') WHERE id=?",
    decision === "approve" ? "approved" : "rejected", decision === "approve" ? summary : "", id);
  revalidatePath("/blacklist");
  redirect("/admin#blacklist-reports");
}

export async function requestQuote(f: FormData) {
  const user = await requireUser();
  const postId = Number(s(f, "post_id", 20));
  if (!Number.isSafeInteger(postId) || postId < 1) redirect("/");
  const back = `/posts/${postId}/quote`;
  if (user.role !== "user") fail(back, "일반 회원만 견적을 신청할 수 있습니다.");
  const post = get<{ author_id: number }>("SELECT author_id FROM posts WHERE id = ? AND status = 'approved'", postId);
  if (!post) redirect("/");
  const name = s(f, "name", 50), phone = s(f, "phone", 20), address = s(f, "address", 300);
  if (name.length < 2 || !/^01[016789][0-9]{7,8}$/.test(phone.replace(/[-\s]/g, "")) || !address) {
    fail(back, "이름, 휴대폰 번호와 공사 주소를 정확히 입력해 주세요.");
  }
  if (f.get("consent") !== "yes") fail(back, "개인정보 수집·이용 및 업체 제공에 동의해 주세요.");
  run("INSERT INTO quote_requests (post_id, contractor_id, user_id, name, phone, address) VALUES (?,?,?,?,?,?)",
    postId, post.author_id, user.id, name, phone, address);
  redirect(`${back}?ok=1`);
}

// 실명인증. 운영 환경에서는 본인인증 업체(PASS/PortOne 등) 서버 검증 결과로 대체해야 합니다.
export async function verifyIdentity(f: FormData) {
  const u = await requireUser();
  const mockOk = process.env.NODE_ENV !== "production" || process.env.ALLOW_MOCK_IDENTITY === "1";
  if (!mockOk) fail("/verify", "본인인증 업체 연동이 설정되지 않았습니다.");
  const name = s(f, "name", 50);
  const birth = s(f, "birth", 10);
  const phone = s(f, "phone", 20);
  if (name.length < 2 || !date(birth) || phone.replace(/\D/g, "").length < 10) {
    fail("/verify", "실명, 생년월일, 휴대폰 번호를 정확히 입력해 주세요.");
  }
  const h = identityHash(name, birth, phone);
  const dup = get<{ id: number }>("SELECT id FROM users WHERE identity_hash = ? AND id != ?", h, u.id);
  if (dup) fail("/verify", "이미 인증된 다른 계정이 있습니다. (1인 1계정)");
  run("UPDATE users SET real_name = ?, identity_hash = ?, verified_at = datetime('now') WHERE id = ?", name, h, u.id);
  redirect("/");
}

export async function savePost(f: FormData) {
  const user = await requireContractor();
  const rawId = s(f, "id", 20);
  const postId = rawId ? Number(rawId) : null;
  const back = postId ? `/posts/${postId}/edit` : "/posts/new";
  if (postId) {
    const p = get<{ author_id: number }>("SELECT author_id FROM posts WHERE id = ?", postId);
    if (!p || p.author_id !== user.id) redirect("/");
  }
  const title = s(f, "title", 200), apt = s(f, "apt_name", 100), address = s(f, "address", 300);
  const unit = s(f, "unit_info", 100), pyeong = Number(s(f, "pyeong", 10));
  if (!title || !apt || !address) fail(back, "제목, 아파트명, 주소는 필수입니다.");
  if (!(pyeong > 0 && pyeong < 500)) fail(back, "평형(평)을 올바르게 입력해 주세요.");

  const summary = cleanHtml(String(f.get("portfolio_summary") ?? "").slice(0, 200_000));

  const id = tx(() => {
    let pid = postId;
    const started = date(s(f, "started_on", 10)), finished = date(s(f, "finished_on", 10));
    if (pid) {
      const snap = {
        post: get("SELECT * FROM posts WHERE id = ?", pid),
        schedule: all("SELECT * FROM schedule_items WHERE post_id = ?", pid),
        works: all("SELECT * FROM work_items WHERE post_id = ?", pid),
        as: all("SELECT * FROM as_records WHERE post_id = ?", pid),
        photos: all("SELECT * FROM photos WHERE post_id = ?", pid),
        portfolio: all("SELECT * FROM portfolio_photos WHERE post_id = ?", pid),
      };
      run("INSERT INTO post_revisions (post_id, editor_id, snapshot) VALUES (?,?,?)", pid, user.id, JSON.stringify(snap));
      // 수정본도 관리자 재승인 전까지는 비공개
      run(
        "UPDATE posts SET title=?, apt_name=?, address=?, unit_info=?, pyeong=?, started_on=?, finished_on=?, portfolio_summary=?, status='pending', reject_reason='', reviewed_at=NULL, updated_at=datetime('now') WHERE id=?",
        title, apt, address, unit, pyeong, started, finished, summary, pid,
      );
    } else {
      pid = Number(
        run(
          "INSERT INTO posts (author_id, title, apt_name, address, unit_info, pyeong, started_on, finished_on, portfolio_summary, status) VALUES (?,?,?,?,?,?,?,?,?,'pending')",
          user.id, title, apt, address, unit, pyeong, started, finished, summary,
        ).lastInsertRowid,
      );
    }
    run("DELETE FROM portfolio_photos WHERE post_id = ?", pid);
    run("DELETE FROM schedule_items WHERE post_id = ?", pid);
    run("DELETE FROM work_items WHERE post_id = ?", pid);
    run("DELETE FROM as_records WHERE post_id = ?", pid);
    run("DELETE FROM photos WHERE post_id = ?", pid);

    const periods = new Map<string, string | null>();
    f.getAll("sc_idx").map(String).forEach((i, n) => {
      const name = s(f, `sc_name_${i}`, 100);
      if (!name) return;
      const start = date(s(f, `sc_start_${i}`, 10)), end = date(s(f, `sc_end_${i}`, 10));
      if (!periods.has(name)) periods.set(name, start);
      run("INSERT INTO schedule_items (post_id, name, start_on, end_on, note, sort) VALUES (?,?,?,?,?,?)",
        pid, name, start, end && start && end < start ? start : end, s(f, `sc_note_${i}`, 300), n);
    });

    f.getAll("w_idx").map(String).forEach((i, n) => {
      const category = s(f, `w_cat_${i}`, 100);
      const html = cleanHtml(String(f.get(`w_content_${i}`) ?? "").slice(0, 200_000));
      if (!category && isEmptyHtml(html)) return;
      // 시공일은 공정표의 같은 이름 공정 시작일과 동기화
      run("INSERT INTO work_items (post_id, category, content, worked_on, sort) VALUES (?,?,?,?,?)",
        pid, category || "기타", html, periods.get(category) ?? null, n);
    });

    f.getAll("a_idx").map(String).forEach((i, n) => {
      const issue = s(f, `a_issue_${i}`, 200);
      if (!issue) return;
      const st = s(f, `a_status_${i}`);
      const status = ["접수", "진행중", "완료"].includes(st) ? st : "접수";
      const action = cleanHtml(String(f.get(`a_action_${i}`) ?? "").slice(0, 200_000));
      run("INSERT INTO as_records (post_id, reported_on, issue, action, status, resolved_on, sort) VALUES (?,?,?,?,?,?,?)",
        pid, date(s(f, `a_date_${i}`, 10)), issue, action, status, date(s(f, `a_resolved_${i}`, 10)), n);
    });
    return pid;
  });
  revalidatePath("/");
  redirect(`/posts/${id}`);
}

export async function reviewPost(f: FormData) {
  await requireAdmin();
  const id = Number(s(f, "id", 20));
  const approve = s(f, "decision", 10) === "approve";
  run(
    "UPDATE posts SET status=?, reject_reason=?, reviewed_at=datetime('now') WHERE id=?",
    approve ? "approved" : "rejected", approve ? "" : s(f, "reason", 300), id,
  );
  revalidatePath("/");
  revalidatePath("/admin");
  revalidatePath(`/posts/${id}`);
}

export async function deletePost(f: FormData) {
  const user = await requireVerified();
  const id = Number(s(f, "id", 20));
  const p = get<{ author_id: number }>("SELECT author_id FROM posts WHERE id = ?", id);
  if (!p || (p.author_id !== user.id && user.role !== "admin")) redirect("/");

  const files = new Set<string>();
  const add = (list: string[]) => list.forEach((x) => files.add(x));
  add(all<{ file: string }>("SELECT file FROM photos WHERE post_id = ?", id).map((x) => x.file));
  add(all<{ file: string }>("SELECT file FROM portfolio_photos WHERE post_id = ?", id).map((x) => x.file));
  add(all<{ content: string }>("SELECT content FROM work_items WHERE post_id = ?", id).flatMap((w) => extractFiles(w.content)));
  add(all<{ action: string }>("SELECT action FROM as_records WHERE post_id = ?", id).flatMap((a) => extractFiles(a.action)));
  add(extractFiles(get<{ portfolio_summary: string }>("SELECT portfolio_summary FROM posts WHERE id = ?", id)?.portfolio_summary ?? ""));
  for (const r of all<{ snapshot: string }>("SELECT snapshot FROM post_revisions WHERE post_id = ?", id)) {
    const snap = JSON.parse(r.snapshot) as {
      photos?: { file: string }[]; portfolio?: { file: string }[]; works?: { content: string }[];
      as?: { action: string }[]; post?: { portfolio_summary?: string };
    };
    add((snap.photos ?? []).map((x) => x.file));
    add((snap.portfolio ?? []).map((x) => x.file));
    add((snap.works ?? []).flatMap((w) => extractFiles(w.content)));
    add((snap.as ?? []).flatMap((a) => extractFiles(a.action ?? "")));
    add(extractFiles(snap.post?.portfolio_summary ?? ""));
  }
  const proofs = all<{ proof_file: string }>("SELECT proof_file FROM owner_claims WHERE post_id = ?", id);
  run("DELETE FROM posts WHERE id = ?", id);
  files.forEach((x) => removePhotoFile(x));
  proofs.forEach((x) => removePhotoFile(x.proof_file, PROOF_DIR));
  revalidatePath("/");
  redirect("/");
}

// 집주인 인증 신청: 일반 회원이 증빙 이미지를 제출하면 관리자가 승인
export async function requestOwnerClaim(f: FormData) {
  const user = await requireVerified();
  const postId = Number(s(f, "post_id", 20));
  const back = `/posts/${postId}`;
  if (user.role !== "user") fail(back, "집주인 인증은 일반 회원만 신청할 수 있습니다.");
  if (!get("SELECT id FROM posts WHERE id = ? AND status = 'approved'", postId)) redirect("/");
  const old = get<{ id: number; status: string; proof_file: string }>(
    "SELECT id, status, proof_file FROM owner_claims WHERE post_id = ? AND user_id = ?", postId, user.id,
  );
  if (old?.status === "approved") redirect(back);
  const file = f.get("proof");
  const name = file instanceof File ? await savePhoto(file, PROOF_DIR) : null;
  if (!name) fail(back, "증빙 이미지(JPG/PNG/WebP, 10MB 이하)를 첨부해 주세요.");
  const memo = s(f, "memo", 300);
  if (old) {
    run("UPDATE owner_claims SET proof_file=?, memo=?, status='pending', created_at=datetime('now'), reviewed_at=NULL WHERE id=?", name!, memo, old.id);
    removePhotoFile(old.proof_file, PROOF_DIR);
  } else {
    run("INSERT INTO owner_claims (post_id, user_id, proof_file, memo) VALUES (?,?,?,?)", postId, user.id, name!, memo);
  }
  revalidatePath(back);
  redirect(back);
}

export async function reviewOwnerClaim(f: FormData) {
  await requireAdmin();
  const id = Number(s(f, "id", 20));
  const status = s(f, "decision", 10) === "approve" ? "approved" : "rejected";
  run("UPDATE owner_claims SET status=?, reviewed_at=datetime('now') WHERE id=?", status, id);
  revalidatePath("/admin");
}

export async function addComment(f: FormData) {
  const user = await requireVerified();
  const postId = Number(s(f, "post_id", 20));
  const body = s(f, "body", 2000);
  const kind = s(f, "kind", 10) === "owner" ? "owner" : "general";
  if (!body || !get("SELECT id FROM posts WHERE id = ? AND status = 'approved'", postId)) return;
  if (kind === "owner") {
    // 승인된 집주인만 집주인 댓글 작성 가능
    const ok = get("SELECT id FROM owner_claims WHERE post_id = ? AND user_id = ? AND status = 'approved'", postId, user.id);
    if (!ok) return;
  }
  run("INSERT INTO comments (post_id, author_id, body, kind) VALUES (?,?,?,?)", postId, user.id, body, kind);
  revalidatePath(`/posts/${postId}`);
}

export async function editComment(f: FormData) {
  const user = await requireVerified();
  const id = Number(s(f, "id", 20));
  const body = s(f, "body", 2000);
  const c = get<{ post_id: number; author_id: number }>("SELECT post_id, author_id FROM comments WHERE id = ?", id);
  if (!c || c.author_id !== user.id || !body) return;
  run("UPDATE comments SET body = ?, updated_at = datetime('now') WHERE id = ?", body, id);
  revalidatePath(`/posts/${c.post_id}`);
}

export async function deleteComment(f: FormData) {
  const user = await currentUser();
  if (!user) return;
  const id = Number(s(f, "id", 20));
  const c = get<{ post_id: number; author_id: number }>("SELECT post_id, author_id FROM comments WHERE id = ?", id);
  if (!c || (c.author_id !== user.id && user.role !== "admin")) return;
  run("DELETE FROM comments WHERE id = ?", id);
  revalidatePath(`/posts/${c.post_id}`);
}
