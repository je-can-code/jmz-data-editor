class NoteNormalizer
{
  /**
   * Normalizes line endings and reduces blank lines:
   * - Converts CRLF/CR to LF
   * - Collapses multiple blank lines to a single LF
   * - Trims at both ends
   */
  static normalize(input: string): string
  {
    let s = (input ?? '')
      .replace(/\r\n/g, '\n')
      .replace(/\r/g, '\n');

    // collapse 2+ newlines to a single newline
    s = s.replace(/\n{2,}/g, '\n');

    // trim both ends
    s = s.trim();

    return s;
  }

  /**
   * Removes any lines matching the regex, then normalizes.
   */
  static removeLinesMatching(
    input: string,
    regex: RegExp
  ): string
  {
    const asLf = (input ?? '')
      .replace(/\r\n/g, '\n')
      .replace(/\r/g, '\n');

    const filtered = asLf
      .split('\n')
      .filter(line =>
      {
        regex.lastIndex = 0;
        return !regex.test(line);
      })
      .join('\n');

    return NoteNormalizer.normalize(filtered);
  }

  /**
   * Appends a block to a base text with a single separating newline (if both present),
   * then normalizes the result.
   */
  static appendBlock(
    base: string,
    block: string
  ): string
  {
    const left = NoteNormalizer.normalize(base);
    const right = NoteNormalizer.normalize(block);

    const joined = [ left, right ]
      .filter(Boolean)
      .join('\n');

    return NoteNormalizer.normalize(joined);
  }

  static prependBlock(
    base: string,
    block: string
  ): string
  {
    const left = NoteNormalizer.normalize(base);
    const right = NoteNormalizer.normalize(block);
    const joined = right.length > 0
      ? [ right, left ].filter(Boolean)
        .join('\n')
      : left;
    return NoteNormalizer.normalize(joined);
  }

  /**
   * Sets the one line a single-valued tag lives on. The first line matching the regex becomes the line given, right
   * where it was, so changing a tag's value never moves it; any further matching lines go, so the tag is never said
   * twice; and with no match at all, the line is added at the end. Given null, every matching line goes.
   * @param {string} input The note.
   * @param {RegExp} regex Matches a line carrying the tag, whatever its value.
   * @param {string | null} line The tag's new line, or null to remove the tag.
   * @returns {string} The note, normalized.
   */
  static setSingleLine(
    input: string,
    regex: RegExp,
    line: string | null
  ): string
  {
    const out: string[] = [];
    let placed = false;
    for (const each of NoteNormalizer.normalize(input).split('\n'))
    {
      // keep every line that does not carry the tag.
      regex.lastIndex = 0;
      if (regex.test(each) === false)
      {
        out.push(each);
        continue;
      }

      // the first line carrying it takes the new line, in its place; any others are dropped.
      if (line !== null && placed === false)
      {
        out.push(line);
        placed = true;
      }
    }

    // a tag nowhere in the note goes on the end.
    if (line !== null && placed === false)
    {
      out.push(line);
    }

    return NoteNormalizer.normalize(out.join('\n'));
  }

}

export { NoteNormalizer };
