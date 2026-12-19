import { openDatabase } from "../../server/database/index.ts";
import { Inbox, Refused } from "../../server/inbox/index.ts";

/*
 * One of two processes that race for the same record. It is given a folder, and then one step at a time. It answers
 * with whether it won: `win`, or the code of the refusal, or `nothing` when a pickup found nothing.
 */
const [, , folder = ""] = process.argv;
const database = openDatabase(folder);
const inbox = new Inbox(database, () => Date.now());

function act([what = "", ...ids]: readonly string[]): string {
  const [id = "", session = ""] = ids;
  try {
    switch (what) {
      case "edit": inbox.edit({ id, version: 1, body: { option: "b", note: null } }, { kind: "pc" }); break;
      case "dismiss": inbox.dismiss(id); break;
      case "take": return inbox.take({ id: session, provider: "claude" }, null).replies.length === 1 ? "win" : "nothing";
      // Dies inside the transaction, after its change and before the commit.
      case "die": database.write("inbox", (sql) => {
        sql.prepare("DELETE FROM inbox_replies").run();
        process.kill(process.pid, "SIGKILL");
        Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0);
      }); break;
    }
    return "win";
  } catch (error) {
    return error instanceof Refused ? error.code : `error ${String(error)}`;
  }
}

process.on("message", (step) => { process.send?.(act(String(step).split(" "))); });
process.on("disconnect", () => { process.exit(); });
process.send?.("ready");
