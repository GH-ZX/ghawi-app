import { describe, expect, it } from "vitest";
import { DEFAULT_CONTENT } from "../src/lib/content";
import { isRepoUrl, sanitizeContent } from "../src/lib/site-content";

describe("CV projects", () => {
  it("tells a repository link from the account and from other sites", () => {
    expect(isRepoUrl("https://github.com/GH-ZX/TechVerse-App")).toBe(true);
    expect(isRepoUrl("http://www.github.com/someone/repo/tree/main")).toBe(true);
    expect(isRepoUrl("https://github.com/GH-ZX")).toBe(false);
    expect(isRepoUrl("https://github.com/GH-ZX/")).toBe(false);
    expect(isRepoUrl("https://stori.ghawi.app")).toBe(false);
  });

  it("drops repository projects from a copy the CV builder saved earlier", () => {
    const saved = structuredClone(DEFAULT_CONTENT);
    const repos = [
      { name: "gh-store-tele", url: "https://github.com/GH-ZX/gh-store-tele", period: "2026", body: "Old bot." },
      { name: "TechVerse", url: "https://github.com/GH-ZX/TechVerse-App", period: "2025", body: "Old app." },
    ];
    saved.en.cv.projects = [...saved.en.cv.projects.slice(0, 2), ...repos];
    saved.ar.cv.projects = [...saved.ar.cv.projects.slice(0, 2), ...repos];

    const content = sanitizeContent(JSON.parse(JSON.stringify(saved)));
    for (const dict of [content.en, content.ar]) {
      expect(dict.cv.projects.map((project) => project.name)).toEqual(["GH Store", "ghawi.app"]);
    }
  });

  it("keeps the built-in projects, none of which is a repository", () => {
    const content = sanitizeContent(DEFAULT_CONTENT);
    expect(content.en.cv.projects).toEqual(DEFAULT_CONTENT.en.cv.projects);
    expect(content.en.cv.projects.some((project) => isRepoUrl(project.url))).toBe(false);
  });
});
