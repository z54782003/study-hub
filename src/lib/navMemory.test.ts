import { describe, expect, it } from "vitest";
import { tabOf } from "./navMemory";

const TABS = [
  { href: "/", also: [] },
  { href: "/ja", also: ["/n3"] },
  { href: "/en", also: ["/ted"] },
  { href: "/review", also: ["/mistakes"] },
  { href: "/history", also: [] },
];

describe("tabOf", () => {
  it("maps pages to their bottom tab", () => {
    expect(tabOf(TABS, "/")).toBe("/");
    expect(tabOf(TABS, "/ja/words")).toBe("/ja");
    expect(tabOf(TABS, "/n3")).toBe("/ja");
    expect(tabOf(TABS, "/review/session")).toBe("/review");
    expect(tabOf(TABS, "/mistakes")).toBe("/review");
    expect(tabOf(TABS, "/history")).toBe("/history");
  });
  it("does not match a longer word that only shares the prefix", () => {
    expect(tabOf(TABS, "/english")).toBeNull();
    expect(tabOf(TABS, "/login")).toBeNull();
  });
});
