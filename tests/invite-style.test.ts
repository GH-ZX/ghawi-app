import { describe, expect, it } from "vitest";
import { DEFAULT_CONFIG, pictureColors, sanitizeConfig } from "../src/lib/invite";
import { pictureVersion } from "../src/lib/invite-mark";
import { contrast, DEFAULT_STYLE, MIDDLE_KEYS, ownColors, readable, sanitizeStyle } from "../src/lib/invite-style";

describe("an invitation's drawings, colours and order", () => {
  it("starts from the defaults, for an invitation saved before there was a choice", () => {
    expect(sanitizeConfig({ groomShort: "سامر" }).style).toEqual(DEFAULT_STYLE);
  });

  it("keeps what is known and drops the rest", () => {
    const style = sanitizeStyle({ emblem: "moon", frame: "hexagon", verse: "lines", divider: 3, joiner: "waw", names: 400, main: "#AA3355", trim: "url(x)" });
    expect(style).toMatchObject({ emblem: "moon", frame: "square", verse: "lines", divider: "heart", joiner: "waw", names: 125, main: "#aa3355", trim: "" });
    expect(sanitizeStyle({ names: "abc" }).names).toBe(100);
  });

  it("shows every section once, whatever order it was sent", () => {
    const { order } = sanitizeStyle({ order: ["rsvp", "words", "rsvp", "hero", "x"] });
    expect(order.slice(0, 2)).toEqual(["rsvp", "words"]);
    expect([...order].sort()).toEqual([...MIDDLE_KEYS].sort());
  });

  it("makes any colour readable on light and on dark", () => {
    for (const color of ["#ffffff", "#000000", "#ffe600", "#0011aa", "#7f7f7f", "#b5677a"]) {
      const { own, vars } = ownColors({ main: color, trim: color });
      expect(own).toBe("main trim");
      expect(contrast(vars["--own-main"], "#f3e9df")).toBeGreaterThanOrEqual(4.5);
      expect(contrast(vars["--own-main-dark"], "#33262b")).toBeGreaterThanOrEqual(4.5);
      // What is written on a button of that colour.
      expect(contrast(vars["--own-main"], vars["--own-ink"])).toBeGreaterThanOrEqual(4.5);
      expect(contrast(vars["--own-main-dark"], vars["--own-ink-dark"])).toBeGreaterThanOrEqual(4.5);
    }
    expect(readable("#0a3d62", "#ffffff", 4.5)).toBe("#0a3d62");
    expect(ownColors({ main: "", trim: "" })).toEqual({ own: undefined, vars: {} });
  });

  it("draws the link picture and the cards in those colours, at a new address", () => {
    const own = { ...DEFAULT_CONFIG, style: { ...DEFAULT_STYLE, main: "#0a3d62" } };
    expect(pictureColors(own).main).toBe("#0a3d62");
    expect(pictureColors(DEFAULT_CONFIG).main).toBe("#7A1F2B");
    const versions = { logo: null, share: null };
    expect(pictureVersion(own, versions)).not.toBe(pictureVersion(DEFAULT_CONFIG, versions));
  });
});
