import { useState } from "react";

import { ConnectionProblem } from "../connection/index.ts";
import type { Answer } from "../data/index.ts";
import { type Sending, useSending } from "./sending.ts";

/** Names the state that a change was based on. */
type Revision = string | null;
interface Typed<Form> {
  form: Form;
  revision: Revision;
}

export interface Draft<Form> {
  form: Form;
  isChanged: boolean;
  /** Somebody else changed it after the person began to type. Nothing is lost, and nothing is saved until they choose. */
  isConflict: boolean;
  sending: Sending;
  edit: (changes: Partial<Form>) => void;
  save: () => void;
  /** Drops what was typed and shows what is saved now. */
  takeTheirs: () => void;
  /** Saves what was typed over what is saved now. */
  applyMine: () => void;
  /** Drops what was typed, once something else replaced the saved state. */
  forget: () => void;
}

/**
 * A form over something that several writers change. It follows the saved state until the person types. From then on it
 * keeps what they typed, and the server refuses a save that was based on an older state.
 */
export function useDraft<Data extends { revision: Revision }, Form extends object>(answer: Answer<Data>, data: Data, formOf: (data: Data) => Form, send: (form: Form, revision: Revision) => Promise<Data>): Draft<Form> {
  const [typed, setTyped] = useState<Typed<Form> | null>(null);
  const [isConflict, setConflict] = useState(false);
  const sending = useSending();
  const now: Typed<Form> = typed ?? { form: formOf(data), revision: data.revision };

  const attempt = async (from: Typed<Form>): Promise<string> => {
    try {
      const saved = await send(from.form, from.revision);
      answer.accept(saved);
      setConflict(false);
      // What was typed while it was on its way is another change.
      setTyped((latest) => latest === null || latest.form === from.form ? null : { form: latest.form, revision: saved.revision });
      return "Saved";
    } catch (error) {
      if (error instanceof ConnectionProblem && error.code === "changed-elsewhere") setConflict(true);
      throw error;
    }
  };
  const readLatest = async (): Promise<Data> => {
    const latest = await answer.reload();
    if (latest === null) throw new ConnectionProblem("unreachable");
    return latest;
  };
  return {
    form: now.form, isChanged: typed !== null, isConflict, sending,
    edit: (changes) => {
      setTyped({ form: { ...now.form, ...changes }, revision: now.revision });
      sending.forget();
    },
    save: () => { void sending.run("save", () => attempt(now)); },
    forget: () => {
      setTyped(null);
      setConflict(false);
    },
    takeTheirs: () => {
      void sending.run("reload", async () => {
        await readLatest();
        setTyped(null);
        setConflict(false);
        return "This is what is saved now";
      });
    },
    applyMine: () => { void sending.run("save", async () => attempt({ form: now.form, revision: (await readLatest()).revision })); },
  };
}
