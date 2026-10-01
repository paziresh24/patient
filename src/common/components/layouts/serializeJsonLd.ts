/**
 * JSON-LD is injected with dangerouslySetInnerHTML, and JSON.stringify does not escape `<`.
 * A CMS value containing `</script>` therefore closes the tag and whatever follows it executes
 * (this repo has already shipped one XSS through search `formatted_title`). Escaping `<` as the
 * JSON escape keeps the document identical after JSON.parse and makes `</script>` impossible to
 * write. `&` and `>` cannot break out of a script element on their own.
 */
export const serializeJsonLd = (value: unknown): string => JSON.stringify(value).replace(/</g, '\\u003c');

export default serializeJsonLd;
