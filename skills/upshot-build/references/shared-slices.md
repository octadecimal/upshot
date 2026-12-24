# Shared slice pull requests in a build

Read this when the repository's `AGENTS.md` allows shared slice pull requests and
you consider grouping. The delivery rules are
[shared slice pull requests](../../../references/ci-completion.md#shared-slice-pull-requests).

Group picked slices of one plan only when each is already eligible, they need
verification together and can be reverted together. Keep separate PRs for work
with separate owners or PRs. Group only slices whose required dependencies have
already merged.

Record all references and each merge policy in the run record before launch. The
first slice in plan order names the branch. Put every member's exact reference in
the owner title and launch prompt, so another coordinator finds the owner before
a draft exists. Assign one owner and worktree. Apply the launch checks to every
member immediately before the single launch, and put every member in the owner's
[slice prompt](slice-prompt.md). Record the shared owner, branch and, when known,
PR for each slice. On resume, recover the group before dispatching a member. The
shared PR is one entry in the merge order with every member's external
prerequisites. Reserve capacity once for the owner, and publish each member under
its own task id with the shared attempt and verified outcome.
