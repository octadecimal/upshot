# Skill authoring guidance

This is the practical reference for skill structure and content. It names no
product paths, model names, or runtime guarantees: provider facts live in
[packaging-codex.md](packaging-codex.md) and
[packaging-claude-code.md](packaging-claude-code.md).

## Structure

```text
skill-name/
|-- SKILL.md
|-- agents/               optional provider metadata (see packaging files)
|-- references/           conditional guidance
|-- scripts/              deterministic reusable helpers
`-- assets/               files copied into generated output
```

Create only directories with a real use. A simple skill may need only `SKILL.md`.

## Frontmatter

```yaml
---
name: example-skill
description: Use when [specific trigger, symptom, or request].
---
```

The name uses lowercase letters, digits, and hyphens and matches the folder. Keep
the description concise, in third person, and discriminating. It answers "should
this skill load now?" without teaching the workflow.

Useful discovery language names symptoms and user intent: flaky, race condition,
timeout, redline, merge, schema migration, or the relevant file type. Avoid generic
names such as `helper` and descriptions such as "helps with files."

## Entry point

An effective `SKILL.md` usually contains:

1. purpose and core decision;
2. conditions or modes that change the workflow;
3. required safety and permission boundaries;
4. the smallest reusable procedure;
5. links to conditional references and scripts;
6. observable verification and honest stopping conditions.

This is a menu, not a mandatory outline. Remove sections that do not earn their
context cost.

## Progressive disclosure

Keep the main workflow in `SKILL.md`; move substantial conditional detail to a
directly linked reference. Prefer one level of references so an agent can discover
all relevant material from the entry point. A long reference benefits from a short
contents list and searchable headings.

Do not duplicate the same rule across files. Put it where the agent needs it and
link there. Assets are output material, not instructions.

## Instruction precision

Use high freedom when several approaches are sound and depend on context. Use a
preferred pattern when consistency helps but parameters vary. Use an exact command
or script when the operation is fragile, destructive, or repeatedly error-prone.

Every absolute rule needs a concrete reason. Preserve these as hard boundaries:
input validation at trust boundaries, data-loss prevention, security,
accessibility, permissions, billing, and explicit user requirements.

## Scripts

Add a script when deterministic execution is safer or cheaper than regenerating
logic. Document whether to run it or read it, its inputs and outputs, dependencies,
and useful failure messages. Prefer standard-library implementations and portable
forward-slash paths. Validate scripts with controlled fixtures.

## Provider metadata

Display metadata, invocation names, manifests, and validators differ by provider.
Follow [packaging-codex.md](packaging-codex.md) or
[packaging-claude-code.md](packaging-claude-code.md) for the target provider.

## Examples and visuals

One complete example beats several shallow language variants. Use prose for
linear steps and a table for comparisons.

## Diagrams

A diagram earns its place only for a decision or a loop that is not obvious
from the text: several outcomes that lead to different next steps, or a step
that repeats until a check passes. Leave it out when a numbered list says the
same thing.

Write the diagram as a `mermaid` block in the skill's Markdown. An agent reads
the block's text, a line for each arrow, so it must make sense unrendered.
GitHub draws the block in a pull request and in the file view, and so does an
editor whose Markdown preview supports Mermaid. Anywhere else a reader sees the
text. The plugin draws nothing, so there is no renderer to run and no image to
commit.

Give each kind of step one shape:

| A step that is | Shape | Written as |
| --- | --- | --- |
| A decision | Diamond | `id{Did validation pass?}` |
| An action | Box | `id[Fix the reported issue]` |
| An exact command | Slanted box | `id[/run validator/]` |
| A state | Rounded box | `id(Trigger state)` |
| A stop | Hexagon | `id{{STOP: do not publish}}` |
| An end | Double circle | `id(((Verified result)))` |

Label every arrow that leaves a decision. Word a decision as a question, an
action as a verb phrase, and a stop with what must not happen. Use short ids
that are words, so that a line reads without the drawing.

Add no theme, no `style` or `classDef` line, and no `click` directive. They
make the text harder to read and change nothing an agent acts on.

```mermaid
flowchart TD
    trigger(Trigger state) --> needed{Is a decision needed?}
    needed -- yes --> act[Perform the named action]
    needed -- no --> validate[/run validator/]
    act --> validate
    validate --> passed{Did validation pass?}
    passed -- yes --> done(((Verified result)))
    passed -- repairable --> fix[Fix the reported issue]
    fix --> validate
    passed -- blocked --> stop{{STOP: do not publish}}
```

## Review checklist

- The skill addresses a reusable failure or decision.
- The trigger is specific and excludes likely false matches.
- The body contains non-obvious guidance rather than generic competence.
- Permission and side-effect boundaries match the host environment.
- Every link and resource has a caller.
- Examples and references are current, portable, and attributed where needed.
- Validation tests behavior or structure that can realistically regress.
