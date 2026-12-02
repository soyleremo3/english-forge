import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const openWord = vi.fn();
vi.mock("./dictionary-provider", () => ({ useDictionary: () => ({ openWord, close: () => {} }) }));

import { TappableText } from "./tappable-text";

type CaretDoc = Document & { caretRangeFromPoint?: (x: number, y: number) => Range | null };

/** jsdom konumdan kelime bulamaz: dokunulan öğenin ilk metin düğümünde `offset`'e düşen bir caret taklidi. */
function caretOn(el: Element, offset: number) {
  (document as CaretDoc).caretRangeFromPoint = () => {
    const node = el.firstChild as Text;
    const range = document.createRange();
    range.setStart(node, offset);
    return range;
  };
}

function tap(el: Element) {
  for (const type of ["pointerdown", "pointerup"]) {
    const e = new MouseEvent(type, { bubbles: true, clientX: 5, clientY: 5, button: 0 });
    Object.defineProperties(e, { pointerId: { value: 1 }, isPrimary: { value: true } });
    el.dispatchEvent(e);
  }
}

afterEach(() => {
  openWord.mockReset();
  Reflect.deleteProperty(document, "caretRangeFromPoint");
});

describe("TappableText", () => {
  it("kelimeye dokununca kelime ve cümleyle sözlüğü açar", () => {
    render(
      <TappableText as="p" context="journal">
        The cat sat. A dog barked loudly.
      </TappableText>,
    );
    const p = screen.getByText(/The cat sat/);
    expect(p).toHaveAttribute("lang", "en");
    caretOn(p, 16);
    tap(p);
    expect(openWord).toHaveBeenCalledWith({ word: "dog", sentence: "A dog barked loudly.", context: "journal", source: "manual" });
  });

  it("kapalıyken (sınav sorusu) açmaz", () => {
    render(
      <TappableText context="quiz" disabled>
        apple
      </TappableText>,
    );
    const el = screen.getByText("apple");
    caretOn(el, 1);
    tap(el);
    expect(openWord).not.toHaveBeenCalled();
  });

  it("Türkçe etikete, yazı kutusuna ve data-no-tap içine dokununca açmaz", () => {
    render(
      <TappableText as="div" context="errors">
        <span lang="tr">fiil zamanı</span>
        <textarea defaultValue="typed text" />
        <span data-no-tap>hidden answer</span>
      </TappableText>,
    );
    for (const el of [screen.getByText("fiil zamanı"), screen.getByText("hidden answer")]) {
      caretOn(el, 1);
      tap(el);
    }
    tap(screen.getByRole("textbox"));
    expect(openWord).not.toHaveBeenCalled();
  });

  it("fark görünümünde silinen kelime cümleye girmez", () => {
    render(
      <TappableText as="p" context="sentences">
        <span>I </span>
        <del data-tap-skip>goes</del>
        <span> went home.</span>
      </TappableText>,
    );
    const went = screen.getByText(/went home/);
    caretOn(went, 2);
    tap(went);
    expect(openWord).toHaveBeenCalledWith(expect.objectContaining({ word: "went", sentence: "I went home." }));
  });
});
