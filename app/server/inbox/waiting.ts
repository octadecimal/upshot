import { z } from "zod";

import { questionSchema } from "../../shared/inbox.ts";
import { AREAS, lookAt } from "../database/index.ts";

/**
 * The questions that wait for the person in one project, oldest first. It only looks: it never creates, migrates or
 * upgrades the database. Null when this computer has no inbox. It throws when the inbox cannot be read, also when
 * a newer version wrote it.
 */
export function waitingQuestions(folder: string, projectId: string) {
  return lookAt(folder, ({ sql, versions }) => {
    const step = versions.get("inbox") ?? 0;
    if (step === 0) return [];
    if (step > (AREAS.find(({ area }) => area === "inbox")?.steps.length ?? 0)) throw new Error("A newer version wrote the inbox.");
    const rows = z.array(z.object({ record: z.string() })).parse(sql.prepare(`SELECT record FROM inbox_questions AS q WHERE project = ? AND state = 'open'
      AND (record ->> '$.action.adoption' IS NULL OR record ->> '$.action.adopted' = 1)
      AND NOT EXISTS (SELECT 1 FROM inbox_replies WHERE question = q.id AND state = 'waiting')
      ORDER BY record ->> '$.askedAt', id LIMIT 200`).all(projectId));
    return rows.map(({ record }) => questionSchema.parse(JSON.parse(record)));
  });
}
