import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";
import { generateCatalog, parseCatalog } from "./generate-azc0034-catalog.ts";

const commit = "0123456789abcdef0123456789abcdef01234567";
const names = "AccessToken\nResponse`1\nWidget\n";
const qualifiedNames =
  "Azure.Core.AccessToken;Azure.Core\nAzure.Response`1;Azure.Core\nWidget;Example.Package\n";

describe("AZC0034 catalog validation", () => {
  it("preserves aligned metadata names, generic arity and unqualified entries with LF or CRLF", () => {
    const expected = [
      ["AccessToken", "Azure.Core.AccessToken", "Azure.Core"],
      ["Response`1", "Azure.Response`1", "Azure.Core"],
      ["Widget", "Widget", "Example.Package"],
    ];
    expect(parseCatalog(names, qualifiedNames)).toEqual(expected);
    expect(
      parseCatalog(names.replaceAll("\n", "\r\n"), qualifiedNames.replaceAll("\n", "\r\n")),
    ).toEqual(expected);
    expect(parseCatalog(names.trimEnd(), qualifiedNames.trimEnd())).toEqual(expected);
  });

  it("rejects unequal counts instead of silently truncating the catalog", () => {
    expect(() => parseCatalog(names, qualifiedNames + "Extra;Example\n")).toThrow(
      "same line count",
    );
  });

  it.each([
    ["empty catalog", "", ""],
    ["blank simple name", "\nWidget", "Azure.Response;Azure.Core\nWidget;Example"],
    ["blank qualified row", "Response\nWidget", "\nWidget;Example"],
    ["extra trailing blank", "Widget\n\n", "Widget;Example\n\n"],
  ])("rejects %s", (_, simple, qualified) => {
    expect(() => parseCatalog(simple, qualified)).toThrow("nonblank");
  });

  it.each(["Namespace.Widget", "Widget<T>", "Widget`0", " Widget", "Widget "])(
    "rejects non-metadata simple name %s",
    (name) => {
      expect(() => parseCatalog(name, `${name};Example`)).toThrow("Invalid simple metadata name");
    },
  );

  it("rejects duplicate names even when they refer to different namespaces", () => {
    expect(() => parseCatalog("Widget\nWidget", "One.Widget;One\nTwo.Widget;Two")).toThrow(
      "Duplicate metadata name",
    );
  });

  it("requires ordinal sorting (including the backtick arity suffix)", () => {
    expect(() =>
      parseCatalog(
        "Response`1\nResponse",
        "Azure.Response`1;Azure.Core\nAzure.Response;Azure.Core",
      ),
    ).toThrow("must be sorted");
  });

  it.each([
    "Widget",
    ";Example",
    "Widget;",
    "Widget;Example;Ignored",
    "Widget;   ",
    "Azure..Widget;Example",
    "Azure.Widget ;Example",
  ])("rejects malformed qualified/package row %s", (qualified) => {
    expect(() => parseCatalog("Widget", qualified)).toThrow("qualifiedName;packageName");
  });

  it.each(["Other.Widget;Example", "Azure.Response;Azure.Core", "Azure.Response`2;Azure.Core"])(
    "rejects misaligned names or generic arity: %s",
    (qualified) => {
      expect(() => parseCatalog("Response`1", qualified)).toThrow("mismatch");
    },
  );

  it("requires a resolved revision rather than a moving ref for provenance", () => {
    expect(() => generateCatalog("main", names, qualifiedNames)).toThrow("commit SHA");
  });
});

describe("compact offline catalog", () => {
  it("round-trips exact lookup values, sharing prefixes only when their packages also match", () => {
    const simple = "Alpha\nBeta\nGamma`2\nWidget";
    const qualified =
      "Azure.Alpha;Package.One\nAzure.Beta;Package.One\nAzure.Gamma`2;Package.Two\nWidget;Package.One";
    const source = generateCatalog(commit, simple, qualified);
    expect(generateCatalog(commit, simple, qualified)).toBe(source);
    const root = mkdtempSync(join(tmpdir(), "azc0034-catalog-"));
    try {
      const file = join(root, "catalog.mts");
      writeFileSync(file, source);
      const result = execFileSync(
        process.execPath,
        [
          "--input-type=module",
          "-e",
          `globalThis.fetch = () => { throw new Error("Must remain offline"); };
const { reservedTypeNames } = await import(${JSON.stringify(pathToFileURL(file).href)});
console.log(JSON.stringify({ entries: [...reservedTypeNames],
  misses: ["Azure", "Unreserved", "Gamma"].map((name) => reservedTypeNames.has(name)) }));`,
        ],
        { encoding: "utf8" },
      );
      expect(JSON.parse(result)).toEqual({
        entries: parseCatalog(simple, qualified).map(([name, fullName, pkg]) => [
          name,
          [fullName, pkg],
        ]),
        misses: [false, false, false],
      });
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
