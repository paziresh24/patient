/**
 * Serialise one JSON-LD document for injection with dangerouslySetInnerHTML, or return null when
 * the value is not a document worth emitting.
 *
 * Two jobs, and the second one is why this returns `string | null` rather than a string. `<script
 * type="application/ld+json">null</script>` is valid JSON and invalid structured data: Google has
 * to fetch, parse and reject it. Earlier versions of this module emitted exactly that for anything
 * JSON.stringify could not handle, so the caller had no way to tell 'nothing to say' from 'here is
 * a document'. Now it can, and <Seo> drops the nulls before rendering a tag.
 *
 * It never throws, which is load-bearing rather than defensive: this runs inside render, so a throw
 * is a Next SSR 500 for the whole page. JSON.stringify RETURNS undefined for undefined, a function
 * or a symbol, and THROWS on a circular structure, a BigInt, a getter that throws or a toJSON that
 * throws. Both paths end at null here.
 *
 * `<` is escaped as the JSON escape, which keeps the document identical after JSON.parse and makes
 * `</script>` impossible to write in any casing, along with `<!--` and `<![CDATA[`. (This repo has
 * already shipped one XSS through search `formatted_title`.) Scope: `application/ld+json`, which is
 * parsed as data — it does NOT escape U+2028/U+2029, so do not reuse it for executable JavaScript.
 */
export const serializeJsonLd = (value: unknown): string | null => {
  if (!value || typeof value !== 'object') return null;
  let json: string | undefined;
  try {
    json = JSON.stringify(value);
  } catch {
    return null;
  }
  // Check what came OUT, not what went in: a toJSON can turn an object into null, a number or a
  // string, and `<script type="application/ld+json">null</script>` is the invalid document this
  // function exists to stop emitting.
  if (!json || json.length <= 2 || !(json.startsWith('{') || json.startsWith('['))) return null;
  return json.replace(/</g, '\\u003c');
};

export default serializeJsonLd;
