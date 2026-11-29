import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Celebration, celebratedKey } from "./celebration";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn() }),
}));

function mockReducedMotion(reduce: boolean) {
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    writable: true,
    value: (query: string) => ({
      matches: reduce && query.includes("reduce"),
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    }),
  });
}

const props = {
  date: "2026-11-29",
  streak: 8,
  summary: { newWords: 8, accuracy: 92, minutes: 14, xp: 180 },
  badges: ["streak_7"],
};

describe("Celebration", () => {
  beforeEach(() => window.localStorage.clear());
  afterEach(() => vi.restoreAllMocks());

  it("günün özetini, XP'yi ve yeni rozetleri gösterir; konfeti çizilir", () => {
    mockReducedMotion(false);
    render(<Celebration {...props} />);
    expect(screen.getByRole("heading", { name: "Gün tamamlandı!" })).toBeInTheDocument();
    expect(screen.getByText("%92")).toBeInTheDocument();
    expect(screen.getByText("14 dk")).toBeInTheDocument();
    expect(screen.getByText("+180")).toBeInTheDocument();
    expect(screen.getByText("7 günlük seri")).toBeInTheDocument();
    expect(screen.getByTestId("confetti")).toBeInTheDocument();
  });

  it("prefers-reduced-motion açıkken konfeti yok, kutlama yine görünür", () => {
    mockReducedMotion(true);
    render(<Celebration {...props} />);
    expect(screen.getByTestId("celebration")).toBeInTheDocument();
    expect(screen.queryByTestId("confetti")).not.toBeInTheDocument();
  });

  it("kapatılınca aynı gün yeniden açılmaz", () => {
    mockReducedMotion(true);
    const { unmount } = render(<Celebration {...props} />);
    fireEvent.click(screen.getByRole("button", { name: "Kapat" }));
    expect(screen.queryByTestId("celebration")).not.toBeInTheDocument();
    expect(window.localStorage.getItem(celebratedKey(props.date))).toBe("1");
    unmount();
    render(<Celebration {...props} />);
    expect(screen.queryByTestId("celebration")).not.toBeInTheDocument();
  });

  it("?celebrate=1 ile daha önce görülmüş olsa da açılır", () => {
    mockReducedMotion(true);
    window.localStorage.setItem(celebratedKey(props.date), "1");
    render(<Celebration {...props} force />);
    expect(screen.getByTestId("celebration")).toBeInTheDocument();
  });
});
