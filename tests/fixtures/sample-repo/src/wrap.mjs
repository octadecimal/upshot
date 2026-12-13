/** Breaks text into lines of at most `width` characters, splitting only at spaces. A longer word keeps its own line. */
export function wrap(text, width) {
  if (!Number.isInteger(width) || width < 1) throw new RangeError("width must be a positive integer");
  const lines = [];
  let line = "";
  for (const word of text.split(/\s+/).filter((part) => part !== "")) {
    if (line === "") line = word;
    else if (line.length + 1 + word.length <= width) line += ` ${word}`;
    else {
      lines.push(line);
      line = word;
    }
  }
  if (line !== "") lines.push(line);
  return lines;
}
