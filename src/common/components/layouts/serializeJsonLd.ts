/**
 * JSON-LD is injected with dangerouslySetInnerHTML, and JSON.stringify does not escape `<`.
 * A CMS value containing `</script>` therefore closes the tag and whatever follows it executes
 * (this repo has already shipped one XSS through search `formatted_title`). Escaping `<` as the
 * JSON escape keeps the document identical after JSON.parse and makes `</script>` impossible to
 * write, in any casing, along with `<!--` and `<![CDATA[`.
 *
 * It never throws, and that is load-bearing rather than defensive: this runs inside render, so a
 * throw is a Next SSR 500 for the whole page. JSON.stringify RETURNS undefined for undefined, a
 * function or a symbol, and THROWS on a circular structure, a BigInt, or a toJSON that throws —
 * both paths end at 'null' here. A caller that does not want a `null` document in the page must
 * filter the value out before serialising; that is the consumer’s job, not this function’s.
 *
 * Scope: for `application/ld+json`, which is parsed as data. It does NOT escape U+2028 and U+2029,
 * so do not reuse it to emit executable JavaScript inside a <script> block.
 */
export const serializeJsonLd = (value: unknown): string => {
  let json: string | undefined;
  try {
    json = JSON.stringify(value);
  } catch {
    return 'null';
  }
  return (json ?? 'null').replace(/</g, '\\u003c');
};

export default serializeJsonLd;
