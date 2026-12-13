# Tidy command line

**Status:** active

A `tidy` command that applies the functions from [Text tidy](text-tidy.md) to
text on standard input.

[Planning index](../plans.md)

**Goal** A person can slug or wrap text from a shell without writing a script.

## Slices

### Slice 1: The tidy command

- **Status:** authorized on Dec 11, 2026
- **Merge:** on green
- **Depends on:** text-tidy/2

**Outcome** `tidy slug` and `tidy wrap <width>` read standard input and print
the result.

The slice covers:

- A `bin/tidy.mjs` entry that dispatches on the first argument.
- A non-zero exit code and a message for an unknown command.

**Verify** `node --test` passes, including a test that runs the command.

### Slice 2: Publish the package

- **Status:** authorized on Dec 11, 2026
- **Merge:** after testing
- **Depends on:** Slice 1, the package name being registered

**Outcome** The command installs from the package registry.

The slice covers:

- Dropping `"private"` from `package.json` and adding `bin`.

**Verify** A clean install runs `tidy slug`.

### Slice 3: Configuration file

- **Status:** proposed
- **Depends on:** [Slice 2](text-tidy.md#slice-2-fold-accents), text-tidy/3

**Outcome** A `tidy.json` file sets the default wrap width.
