import { describe, expect, it } from "vitest";
import { attachTap, isTapBlocked, isTapGesture, selectionStarted, TAP_MAX_MOVE, TAP_MAX_MS } from "./tap-detect";

describe("isTapGesture", () => {
  const start = { x: 100, y: 100, t: 0 };
  it("kısa ve kıpırdamayan dokunuş", () => {
    expect(isTapGesture(start, { x: 103, y: 104, t: 120 })).toBe(true);
    expect(isTapGesture(start, { x: 100 + TAP_MAX_MOVE, y: 100, t: TAP_MAX_MS })).toBe(true);
  });
  it("kaydırma dokunma sayılmaz", () => {
    expect(isTapGesture(start, { x: 100, y: 100 + TAP_MAX_MOVE + 1, t: 100 })).toBe(false);
    expect(isTapGesture(start, { x: 140, y: 60, t: 100 })).toBe(false);
  });
  it("uzun basma (metin seçme) dokunma sayılmaz", () => {
    expect(isTapGesture(start, { x: 100, y: 100, t: TAP_MAX_MS + 1 })).toBe(false);
  });
});

describe("isTapBlocked", () => {
  const html = (s: string) => {
    document.body.innerHTML = s;
    return document.body;
  };
  it("düz metin engellenmez", () => {
    html('<p id="root"><span id="w">hello</span></p>');
    expect(isTapBlocked(document.getElementById("w"), document.getElementById("root"))).toBe(false);
  });
  it("bağlantı, düğme, yazı kutusu ve data-no-tap engellenir", () => {
    html('<div id="root"><a href="#"><span id="a">x</span></a><button><span id="b">y</span></button><textarea id="c"></textarea><span data-no-tap><b id="d">z</b></span></div>');
    const root = document.getElementById("root");
    for (const id of ["a", "b", "c", "d"]) expect(isTapBlocked(document.getElementById(id), root)).toBe(true);
  });
  it("kökün dışındaki düğme engel sayılmaz (kelime kartı)", () => {
    html('<button><span id="root"><em id="w">word</em></span></button>');
    expect(isTapBlocked(document.getElementById("w"), document.getElementById("root"))).toBe(false);
  });
  it("hedef yoksa engellenir", () => {
    expect(isTapBlocked(null)).toBe(true);
  });
});

describe("attachTap", () => {
  function pointer(type: string, x: number, y: number, timeStamp: number) {
    const e = new MouseEvent(type, { bubbles: true, clientX: x, clientY: y, button: 0 });
    Object.defineProperties(e, {
      pointerId: { value: 1 },
      isPrimary: { value: true },
      timeStamp: { value: timeStamp },
    });
    return e;
  }

  it("dokunuşta çağırır, kaydırmada çağırmaz, işlenen dokunuşun click'ini yutar", () => {
    document.body.innerHTML = '<div id="root"><span id="w">word</span></div>';
    const root = document.getElementById("root") as HTMLElement;
    const w = document.getElementById("w") as HTMLElement;
    const taps: number[] = [];
    let clicked = 0;
    root.parentElement?.addEventListener("click", () => clicked++);
    const detach = attachTap(root, (x) => {
      taps.push(x);
      return true;
    });

    w.dispatchEvent(pointer("pointerdown", 10, 10, 0));
    w.dispatchEvent(pointer("pointerup", 12, 11, 100));
    w.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    expect(taps).toEqual([12]);
    expect(clicked).toBe(0);

    w.dispatchEvent(pointer("pointerdown", 10, 10, 1000));
    w.dispatchEvent(pointer("pointerup", 10, 80, 1100));
    expect(taps).toHaveLength(1);

    detach();
    w.dispatchEvent(pointer("pointerdown", 10, 10, 2000));
    w.dispatchEvent(pointer("pointerup", 10, 10, 2050));
    expect(taps).toHaveLength(1);
  });
});

describe("selectionStarted", () => {
  it("dokunuş sırasında oluşan seçim engeller, önceki seçim engellemez", () => {
    expect(selectionStarted("", "")).toBe(false);
    expect(selectionStarted("", "garden")).toBe(true);
    expect(selectionStarted("the garden", "the garden")).toBe(false);
    expect(selectionStarted("the garden", "")).toBe(false);
  });
});

describe("attachTap (iframe)", () => {
  it("başka pencerenin (EPUB bölüm iframe'i) belgesinde de çalışır", () => {
    const frame = document.createElement("iframe");
    document.body.append(frame);
    const doc = frame.contentDocument as Document;
    doc.body.innerHTML = '<p id="w">lantern</p>';
    const w = doc.getElementById("w") as HTMLElement;
    const targets: (Element | null)[] = [];
    attachTap(doc, (_x, _y, el) => {
      targets.push(el);
      return true;
    });
    const Ev = (frame.contentWindow as Window & typeof globalThis).MouseEvent;
    for (const type of ["pointerdown", "pointerup"]) {
      const e = new Ev(type, { bubbles: true, clientX: 3, clientY: 3, button: 0 });
      Object.defineProperties(e, { pointerId: { value: 2 }, isPrimary: { value: true } });
      w.dispatchEvent(e);
    }
    expect(targets).toEqual([w]);
    expect(isTapBlocked(targets[0] ?? null, doc.body)).toBe(false);
    frame.remove();
  });
});
