import { describe, expect, it } from "vitest";
import { EXAMS } from "./config";
import { formOrder } from "./formOrder";

describe("formOrder", () => {
  it("照教過的順序，7 天後才考的算還沒教", () => {
    const r = formOrder(EXAMS, "2026-11-29");
    expect(r.order).toEqual(["ます", "ない", "て", "た", "可能", "意向", "尊敬", "條件", "受身", "命令", "禁止"]);
    expect(r.untaught).toEqual(["命令", "禁止"]);
  });
  it("10 月初：可能形以後都還沒教", () => {
    expect(formOrder(EXAMS, "2026-10-01").untaught).toEqual(["可能", "意向", "尊敬", "條件", "受身", "命令", "禁止"]);
  });
});
