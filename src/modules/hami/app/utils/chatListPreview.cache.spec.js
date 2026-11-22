import { formatPreviewForList } from "./chatListPreview";

describe("formatPreviewForList cache", () => {
  it("returns the same result for the same text without formatting it again", () => {
    const a = formatPreviewForList("<p>سلام <b>دکتر</b> https://example.com</p>");
    const b = formatPreviewForList("<p>سلام <b>دکتر</b> https://example.com</p>");
    expect(b).toBe(a);
    expect(a.html).toContain("کلیک کنید");
  });

  it("gives different texts their own result", () => {
    expect(formatPreviewForList("یک").html).not.toBe(formatPreviewForList("دو").html);
    expect(formatPreviewForList("")).toEqual({ html: "", isPlain: false });
  });
});
