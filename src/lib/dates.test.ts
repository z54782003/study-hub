import { describe, expect, it } from "vitest";
import { addDays, diffDays, formatJP, isDay, isMonth, isWeekend, todayISO, weekday } from "./dates";

describe("dates", () => {
  it("todayISO uses the given time zone", () => {
    expect(todayISO("Asia/Tokyo", new Date("2026-12-31T15:30:00Z"))).toBe("2027-01-01");
    expect(todayISO("UTC", new Date("2026-12-31T15:30:00Z"))).toBe("2026-12-31");
  });
  it("addDays / diffDays cross months, years and leap days", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
    expect(addDays("2027-02-28", 1)).toBe("2027-03-01");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
    expect(diffDays("2026-12-07", "2026-12-18")).toBe(11);
    expect(diffDays("2026-12-18", "2026-12-07")).toBe(-11);
  });
  it("weekday / isWeekend / formatJP", () => {
    expect(weekday("2026-12-07")).toBe(1);
    expect(isWeekend("2026-12-06")).toBe(true);
    expect(isWeekend("2026-12-07")).toBe(false);
    expect(formatJP("2026-10-27")).toBe("10/27（火）");
  });
  it("isDay accepts real dates only", () => {
    expect(isDay("2026-12-07")).toBe(true);
    expect(isDay("2028-02-29")).toBe(true);
    expect(isDay("2026-02-30")).toBe(false);
    expect(isDay("2027-02-29")).toBe(false);
    expect(isDay("2026-13-01")).toBe(false);
    expect(isDay("2026-00-10")).toBe(false);
    expect(isDay("2026-1-1")).toBe(false);
    expect(isDay(20261207)).toBe(false);
    expect(isDay(null)).toBe(false);
  });
  it("isMonth needs 01–12", () => {
    expect(isMonth("2026-12")).toBe(true);
    expect(isMonth("2026-00")).toBe(false);
    expect(isMonth("2026-13")).toBe(false);
    expect(isMonth("2026-1")).toBe(false);
  });
});
