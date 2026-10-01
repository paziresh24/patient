/**
 * JSON-LD is injected with dangerouslySetInnerHTML, and JSON.stringify does not escape `<`.
 * A CMS value containing `</script>` therefore closes the tag and whatever follows it executes
 * (this repo has already shipped one XSS through search `formatted_title`). Escaping `<` as the
 * JSON escape keeps the document identical after JSON.parse and makes `</script>` impossible to
 * write, in any casing, along with `<!--` and `<![CDATA[`.
 *
 * `?? 'null'` is load-bearing: JSON.stringify returns undefined for undefined, a function or a
 * symbol, and calling .replace on that throws inside render, which Next turns into a 500 for the
 * whole page. The value before this module existed was an empty <script> tag, and a serialiser
 * must not be the thing that takes a page down.
 *
 * Scope: this is for `application/ld+json`, which is parsed as data. It does NOT escape U+2028 and
 * U+2029, so do not reuse it to emit executable JavaScript inside a <script> block.
 */
export const serializeJsonLd = (value: unknown): string => (JSON.stringify(value) ?? 'null').replace(/</g, '\\u003c');

export default serializeJsonLd;
