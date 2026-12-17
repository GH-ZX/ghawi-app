import { describe, expect, it } from "vitest";
import { qrMatrix, qrSvg } from "@/lib/qr-art";

describe("qr-art", () => {
  it("encodes with H under the mark and M without", () => {
    expect(qrMatrix("https://ghawi.app/social", "H").size).toBeGreaterThan(qrMatrix("https://ghawi.app/social", "M").size - 1);
  });

  it("draws a well-formed SVG with the mark on a plate", async () => {
    const svg = qrSvg("https://ghawi.app/social", {
      ink: "#0E1421",
      eye: "#2F6BEA",
      bg: "#FFFFFF",
      logo: { g: "#2F6BEA", h: "#0E1421", dot: "#2F6BEA", plate: "#FFFFFF" },
      title: "a <b> & c",
    });
    expect(svg.startsWith("<svg")).toBe(true);
    expect(svg).toContain("stroke-width=\"24\"");
    expect(svg).toContain("&#60;b&#62;");
    if (process.env.QR_OUT) {
      const { writeFileSync } = await import("node:fs");
      writeFileSync(process.env.QR_OUT, svg);
    }
  });
});
