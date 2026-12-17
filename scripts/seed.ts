// 테스트 계정 생성: npm run seed (개발/테스트 전용)
import { run, get } from "../src/lib/db.ts";
import { hashPassword, identityHash } from "../src/lib/password.ts";

const PASSWORD = "Test1234!";
const accounts = [
  { email: "admin@test.com", role: "admin", name: "관리자", company: "", trade: "", birth: "1980-01-01", phone: "01000000001" },
  { email: "contractor@test.com", role: "contractor", name: "김시공", company: "테스트인테리어", trade: "종합인테리어", birth: "1985-05-05", phone: "01000000002" },
  { email: "user@test.com", role: "user", name: "이일반", company: "", trade: "", birth: "1990-09-09", phone: "01000000003" },
];

for (const a of accounts) {
  const h = identityHash(a.name, a.birth, a.phone);
  if (get("SELECT id FROM users WHERE email = ?", a.email)) {
    run("UPDATE users SET password_hash=?, role=?, real_name=?, company=?, trade=?, identity_hash=?, verified_at=datetime('now') WHERE email=?",
      hashPassword(PASSWORD), a.role, a.name, a.company, a.trade, h, a.email);
  } else {
    run("INSERT INTO users (email, password_hash, role, real_name, company, trade, identity_hash, verified_at) VALUES (?,?,?,?,?,?,?,datetime('now'))",
      a.email, hashPassword(PASSWORD), a.role, a.name, a.company, a.trade, h);
  }
  console.log(`${a.role.padEnd(10)} ${a.email} / ${PASSWORD}`);
}
