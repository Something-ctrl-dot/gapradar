import { describe, it, expect } from "vitest";

import {
  navigationGroups,
  moduleHref,
  canonicalPath
} from "../demo/navigation";

const links = (
  mode: "local" | "public" | "preview"
) => navigationGroups(mode).flatMap(g=>g.modules);

describe("Public and local workspace navigation", () => {
  it("preserves all fifteen local modules", () => {
    expect(links("local")).toHaveLength(15);
  });

  it("excludes private tools from public navigation", () => {
    const modules = links("public");

    expect(modules).toHaveLength(12);
    expect(modules.every(m=>!m.localOnly)).toBe(true);
    expect(modules.map(m=>m.href)).toContain("/research");
    expect(modules.map(m=>m.href)).toContain("/competitors");

    expect(modules.map(m=>m.href)).not.toContain("/analysis");
    expect(modules.map(m=>m.href)).not.toContain("/accuracy");
    expect(modules.map(m=>m.href)).not.toContain("/labelling");
  });

  it("routes the four recorded modules to preview pages", () => {
    const paths = links("preview").map(m=>m.href);

    expect(paths).toContain("/demo/dashboard");
    expect(paths).toContain("/demo/gaps");
    expect(paths).toContain("/demo/agents");
    expect(paths).toContain("/demo/rag");

    expect(moduleHref("/", "preview")).toBe("/demo");
  });

  it("uses canonical routes in production", () => {
    expect(links("public").map(m=>m.href))
      .not.toContain("/demo/dashboard");

    expect(moduleHref("/roi","public")).toBe("/roi");
  });

  it("supports active navigation for demo aliases", () => {
    expect(canonicalPath("/demo")).toBe("/");
    expect(canonicalPath("/demo/rag")).toBe("/rag");
    expect(canonicalPath("/gaps")).toBe("/gaps");
  });
});
