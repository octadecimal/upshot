# Collaborative brainstorming

Keep one planner responsible for the conversation, choices, and decision
record. Give quick or explicitly solo requests a direct answer. For a
substantial decision, offer an independent challenge when another perspective
could expose a consequential tradeoff. An explicit request for deeper
exploration can cover several questions or rounds within the agreed limits.

## Agree on the work

Use the user's request or their existing consent for the specific brainstorm.
Before sending work to an additional provider, confirm consent for the
providers, material, scope, and applicable limits. When consent is missing,
keep exploring with the planner. A formal review approval covers only its
own scope. Use the [model routing policy](model-routing.md) to confirm which
routes can run the work and honor model pins, privacy and spending limits.
Offer a specific collaboration scope with the reason for the extra work.

## Send independent briefs

Give each contributor a fresh read-only context. Send the same question,
relevant facts and sources, settled constraints, and requested output. Ask
for a proposal, its strongest tradeoff, and what evidence would change it.
Use only material within the agreed scope. Keep the planner's preferred
answer and other contributors' answers out of the initial briefs.

Route each brief as a separate bounded work assignment requiring `read-only`.
Give each brief its own task ID and each attempt a unique ID in the ledger.
Use the [assignment contract](model-routing.md#route-a-wave) to preview options,
reserve authorized work, and reconcile the host results through
`routeAssignments` and `reconcileAssignment`. Record the actual participant,
route and child handle privately. If a launch is unresolved, reconcile its
owner and hold before allocating the same capacity. If a route is unavailable,
state the gap and continue with the contributions received or the planner's
own analysis. Use another route only if it fits the consent and current
routing limits. Attribute a response only when the host confirms who gave it.

## Synthesize and record

Return one synthesis by default. Identify who raised each meaningful point,
what the evidence supports, and where proposals disagree and why. Distinguish
source facts from assumptions. Compare or challenge the claims, give the
planner's recommendation with its tradeoff, and surface any consequential
choice still open to the user. Keep examples and source pointers with the
relevant claims. Use the [design checkpoint](design-checkpoint.md) to retain
decisions and reasons, the source of unresolved dissent, and deferred ideas.

## Bring a contributor back on request

When asked for a roundtable, invite the named contributor to respond to the
specific question. Share only the excerpts and user choices needed for that
follow-up and covered by the agreed scope. Use the recorded route and child
handle with the host's supported continuation. For live work, follow the
active-owner path. If the initial assignment settled, treat the new turn as
new work for authorization and capacity, with new task and attempt IDs and
candidates restricted to the recorded continuation route. If that handle
cannot be resumed, say so and let the planner answer or seek consent for a
fresh brief when it would help.

Label the contributor's reply and keep the planner responsible for the
decision record. Change a settled choice when the user changes it. A
contributor may propose a next step, while the user's authority governs any
formal plan, implementation, or publication.

## Formal plan review

Brainstorm contributions inform the design. Formal independent review uses
its own approval, inputs, revision and reporting scope, with independence
checked by model provider against the covered authors. Follow the
[review procedure](cross-provider-review.md) and the assignment contract's
[review scope](routing-fields.md#review-requests) at that point. The
[delivery authority](ci-completion.md#delivery-authority) still governs
implementation and delivery.
