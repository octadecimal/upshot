# Routing policy

Pick the role for the work and run `upshot route <role>` from the repository
root. Use `--project ABSOLUTE_PATH` when working from another directory.

| Role | Work |
| --- | --- |
| `worker.narrow` | A bounded lookup or mechanical change with a clear check. |
| `worker.routine` | Ordinary implementation, including a whole slice. |
| `worker.difficult` | Work with a named risk or a well-briefed routine attempt that failed. |
| `planner` | Planning and design. |
| `planner.deep` | Work that meets the [deep planning criteria](model-routing.md#deep-planning). |
| `reviewer` | Independent review using a different model provider from the author. |

Put the order for each role in [stored routing preferences](routing-preferences.md).
Use a reason and an expiry for each temporary exception. Set a quota floor
for each pool you want to reserve for planning or review. For example, this
file reserves the example pool below 10% and uses quota pace once the
selector can compare verified fits.

```json
{
  "version": 1,
  "rules": [
    { "role": "worker.narrow", "prefer": [{ "modelProvider": "google" }], "reason": "Bounded tasks" },
    { "role": "worker.routine", "prefer": [{ "modelProvider": "openai" }], "reason": "Routine builds" },
    { "role": "worker.difficult", "prefer": [{ "modelProvider": "anthropic" }], "reason": "Difficult builds" }
  ],
  "quotaFloors": [{ "poolId": "example-weekly", "minRemainingPercent": 10, "roles": ["planner", "reviewer"] }],
  "quotaPace": true
}
```

Without a catalog the command reports `availability: "unknown"`, with the
effective preference lists in precedence order. With live discovery, pipe an
object to `upshot route <role> --input` containing the selector's normalized
`candidates` (including profiles) and, when measured, `capacity` with its
clock. Pass the task's `bounded`, `requiredCapabilities`, `taskClass` and
`difficulty` as applicable under `task`. Review input must supply the author’s
model provider in `task.independentOf`. Pass session `pin`, `allow`, `prefer`,
`strategy` and `limits` under `session` when applicable. Use the
[selector input contract](routing-selector.md#inputs) for the evidence format.

The JSON shows the selected route, eligible routes in selector order, the
decisive rule or comparison, and held routes with their reasons. Capacity
evidence lists what each route's quota windows contributed. The command is
a local explanation. It accepts no credit approval and sends, reserves or
launches nothing. Dispatch still requires the normal
[assignment workflow](routed-assignments.md#prepare-the-request).
