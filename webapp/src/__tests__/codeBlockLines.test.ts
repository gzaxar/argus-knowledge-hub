import { expect, test } from "vitest";
import { codeBlockText, codeLineCount, codeLineNumbers, markBlockCode } from "../lib/codeBlockLines";

test.each([
  ["", 1], ["command", 1], ["command\n", 1], ["command\n\n", 2],
  ["a\nb", 2], ["a\n\nb\n", 3], ["a\r\nb\r\n", 2], ["a\rb\r", 2],
  ["\n", 1], ["\n\n", 2],
])("counts source lines without adding a phantom terminal line: %j", (source, expected) => {
  expect(codeLineCount(String(source))).toBe(expected);
});

test("the nine-line etcd example includes its blank source lines", () => {
  const command = 'ETCDCTL_API=3 etcdctl --endpoints=https://example.test:2379 \\\n\n  --cacert=/example/ca.crt \\\n\n  --cert=/example/client.crt \\\n\n  --key=/example/client.key \\\n\n  endpoint health -w table\n';
  expect(codeLineCount(command)).toBe(9);
  expect(codeLineNumbers(command)).toBe("1\n2\n3\n4\n5\n6\n7\n8\n9");
  expect(command.startsWith("ETCDCTL_API=3")).toBe(true);
});

test("text extraction preserves shell punctuation, whitespace and Unicode", () => {
  const text = '  echo "$HOME" && printf "✓\\n"\n\n';
  const node = { type: "element", tagName: "pre", children: [
    { type: "element", tagName: "code", children: [{ type: "text", value: text }] },
  ] };
  expect(codeBlockText(node)).toBe(text);
  expect(codeBlockText(undefined)).toBe("");
});

test("raw HTML line breaks count as visible code lines; comments do not", () => {
  const node = { tagName: "pre", children: [
    { type: "text", value: "a" }, { tagName: "br" }, { type: "text", value: "b" },
    { type: "comment", value: "not code" },
  ] };
  expect(codeBlockText(node)).toBe("a\nb");
});

test("the block marker is idempotent and preserves languages and other properties", () => {
  const block = { tagName: "code", properties: { className: ["language-bash"], title: "example" } };
  const inline = { tagName: "code", properties: { className: ["inline-example"] } };
  const tree = { type: "root", children: [{ tagName: "pre", children: [block] }, inline] };
  markBlockCode()(tree);
  markBlockCode()(tree);
  expect(block.properties.className).toEqual(["language-bash", "argus-block-code"]);
  expect(block.properties.title).toBe("example");
  expect(inline.properties.className).toEqual(["inline-example"]);
});
