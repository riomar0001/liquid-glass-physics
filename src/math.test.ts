import katex from "katex";
import page from "../index.html?raw";

const sources = [...page.matchAll(/data-tex="([^"]*)"/g)].map((m) => m[1] ?? "");

test("the page sets its formulas in TeX", () => {
  expect(sources.length).toBeGreaterThanOrEqual(9);
});

test("every TeX formula on the page parses", () => {
  for (const tex of sources) {
    expect(() => katex.renderToString(tex, { throwOnError: true })).not.toThrow();
  }
});
