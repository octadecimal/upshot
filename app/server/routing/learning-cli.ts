import { homedir } from 'node:os';
import { openLearningStore } from './learning.ts';

const USAGE = 'Usage: upshot learning on | off | inspect | reset | forget <project-id>';
const outcomes = (n: number | bigint) => `${String(n)} saved outcome${n === 1 ? '' : 's'}`;

/** Runs `upshot learning <args>` and returns the exit code and what to print. */
export function runLearning(args: readonly string[], home = homedir()) {
  const [command, ...rest] = args;
  const arity = new Map([['on', 0], ['off', 0], ['inspect', 0], ['reset', 0], ['forget', 1]]);
  if (command === undefined || rest.length !== arity.get(command)) {
    const message = command === undefined ? 'Expected a learning command.'
      : arity.has(command) ? `Wrong arguments for learning ${command}.` : `Unknown learning command: ${command}`;
    return { code: 2, stdout: '', stderr: `${message}\n${USAGE}` };
  }
  try {
    const store = openLearningStore(home);
    let stdout;
    if (command === 'on') {
      store.setEnabled(true);
      stdout = 'Local routing learning is on.';
    } else if (command === 'off') {
      store.setEnabled(false);
      stdout = 'Local routing learning is off. Saved outcomes are kept until you run: learning reset';
    } else if (command === 'inspect') {
      const state = store.inspect();
      const setting = !state.chosen ? 'not-chosen' : state.enabled ? 'on' : 'off';
      stdout = JSON.stringify({ setting, outcomes: state.outcomes }, null, 2);
    } else if (command === 'reset') {
      stdout = `Deleted ${outcomes(store.reset())}.`;
    } else {
      stdout = `Deleted ${outcomes(store.forgetProject(rest[0]))} for that project.`;
    }
    return { code: 0, stdout, stderr: '' };
  } catch (error) {
    return { code: 1, stdout: '', stderr: error instanceof Error ? error.message : String(error) };
  }
}
