# Text tidy

**Status:** active

Functions that clean up and shape text, kept in `src/`. The
[tidy command line](tidy-cli.md) plan builds on them.

[Planning index](../plans.md)

**Goal** A caller can turn any title into a slug and any paragraph into
fixed-width lines without writing the string handling again.

## Slices

### Slice 1: Slugify

- **Status:** merged in #3
- **Merge:** on green

Added `slugify` in `src/slug.mjs`, which lowercases, drops punctuation, and
joins words with hyphens.

Rules:

- A slug holds only `a` to `z`, digits, and single hyphens, never at either end.

### Slice 2: Fold accents

- **Status:** merged in #4, #6
- **Merge:** after testing
- **Depends on:** Slice 1

Folded accented letters to their base letter before the rest of `slugify`
runs. The second pull request fixed a lone combining mark.

Rules:

- Fold with Unicode normalization, not a lookup table.

### Slice 3: Wrap lines

- **Status:** in progress
- **Merge:** on green
- **Depends on:** Slice 2

**Outcome** `wrap(text, width)` returns lines of at most `width` characters.

The slice covers:

- Breaking only at spaces, and keeping a longer word on its own line.
- Rejecting a width below one.

**Verify** `node --test` passes, including the cases in `test/wrap.test.mjs`.

### Slice 4: Truncate with an ellipsis

- **Status:** authorized on Dec 8, 2026
- **Merge:** on green
- **Depends on:** Slice 3

**Outcome** `truncate(text, width)` shortens text to fit, ending in an ellipsis.

The slice covers:

- Cutting at a word boundary when one fits.
- Reusing the word splitting from `wrap`.

**Verify** `node --test` passes with new cases for text that already fits.

### Slice 5: Help page

- **Status:** authorized on Dec 9, 2026
- **Merge:** after testing
- **Depends on:** Slice 2

**Outcome** A person who runs the package by mistake sees how to use it.

**Changes for members** Running the package with no arguments prints a short
usage page instead of a stack trace.

The slice covers:

- The page layout in the [mockup](mockups/text-tidy/5.html).
- A `usage()` function in `src/help.mjs` that returns the page text.

**Verify** `node --test` passes, and the page matches the mockup.

### Slice 6: Locale-aware sorting

- **Status:** authorized on Dec 10, 2026
- **Merge:** on green
- **Gates:** The maintainer has not chosen between `Intl.Collator` and a collation library.

**Outcome** `sortWords(words, locale)` orders words the way a reader of that
locale expects.

The slice covers:

- Sorting with the chosen collation source.

**Verify** `node --test` passes with cases in two locales.

### Slice 7: Word counts

- **Status:** proposed
- **Depends on:** Slice 3

**Outcome** `countWords(text)` returns how many words a text holds.

### Slice 8: Strip emoji

- **Status:** not kept

Dropped: slugs already remove every character outside `a` to `z` and digits, so
a separate step added nothing.

### Slice 9: Wrap by sentence

- **Status:** superseded by [Slice 3](#slice-3-wrap-lines)

Folded into the line wrapping in Slice 3, which breaks at any space.
