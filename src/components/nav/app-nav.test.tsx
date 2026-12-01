import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AppNav } from "./app-nav";
import { isActive } from "./nav-items";

vi.mock("next/navigation", () => ({
  usePathname: () => "/words/42",
}));

describe("isActive", () => {
  it("ana sayfayı yalnızca tam eşleşmede aktif sayar", () => {
    expect(isActive("/", "/")).toBe(true);
    expect(isActive("/words", "/")).toBe(false);
  });

  it("alt rotalarda üst menüyü aktif sayar", () => {
    expect(isActive("/words/42", "/words")).toBe(true);
    expect(isActive("/wordsmith", "/words")).toBe(false);
  });

  it("Videolar Kitaplık sekmesinin altında (SPEC 8.2)", () => {
    expect(isActive("/videos", "/library")).toBe(true);
    expect(isActive("/videos/abc", "/library")).toBe(true);
    expect(isActive("/videos", "/words")).toBe(false);
    // IELTS Çalış sekmesinin altında (SPEC 9.1)
    expect(isActive("/ielts", "/study")).toBe(true);
    expect(isActive("/ielts/write/task1", "/study")).toBe(true);
    expect(isActive("/ielts", "/me")).toBe(false);
    // Yöntemler Çalış sekmesinin altında (SPEC 10)
    expect(isActive("/methods", "/study")).toBe(true);
    expect(isActive("/methods", "/me")).toBe(false);
  });
});

describe("AppNav", () => {
  it("SPEC 12'deki beş menü öğesini sırayla gösterir", () => {
    render(<AppNav />);
    const labels = screen.getAllByRole("link").map((a) => a.textContent);
    expect(labels).toEqual(["Bugün", "Çalış", "Kelimeler", "Kitaplık", "Ben"]);
  });

  it("geçerli sayfayı aria-current ile işaretler", () => {
    render(<AppNav />);
    expect(screen.getByRole("link", { name: "Kelimeler" })).toHaveAttribute(
      "aria-current",
      "page",
    );
  });
});
