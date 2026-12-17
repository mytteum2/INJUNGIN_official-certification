import { DatabaseSync } from "node:sqlite";
import { join } from "node:path";

const db = new DatabaseSync(join(process.cwd(), "data", "interior.db"));
try {
  const result = db.prepare("DELETE FROM quote_requests WHERE created_at <= datetime('now','-6 months')").run();
  console.log(`Deleted ${result.changes} expired quote requests.`);
} finally {
  db.close();
}
