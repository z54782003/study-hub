import { describe, expect, it } from "vitest";
import { bearerOk } from "./bearer";

const KEY = "0123456789abcdef-secret";
const req = (auth?: string) => new Request("http://x/api", { headers: auth ? { authorization: auth } : {} });

describe("bearerOk", () => {
  it("rejects when no key is configured", () => {
    expect(bearerOk(req("Bearer anything"), undefined)).toBe(false);
    expect(bearerOk(req("Bearer "), "")).toBe(false);
    expect(bearerOk(req(), undefined)).toBe(false);
  });
  it("rejects keys shorter than 16 characters even if they match", () => {
    expect(bearerOk(req("Bearer short-key"), "short-key")).toBe(false);
    expect(bearerOk(req("Bearer 123456789012345"), "123456789012345")).toBe(false);
    expect(bearerOk(req("Bearer 1234567890123456"), "1234567890123456")).toBe(true);
  });
  it("accepts the right Bearer key", () => {
    expect(bearerOk(req(`Bearer ${KEY}`), KEY)).toBe(true);
  });
  it("rejects wrong, missing or different-length keys", () => {
    expect(bearerOk(req(`Bearer ${KEY}x`), KEY)).toBe(false);
    expect(bearerOk(req(`Bearer ${KEY.slice(0, -1)}`), KEY)).toBe(false);
    expect(bearerOk(req(`Bearer ${"z".repeat(KEY.length)}`), KEY)).toBe(false);
    expect(bearerOk(req(), KEY)).toBe(false);
  });
});
