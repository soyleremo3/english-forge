// Kelime düzeyinde fark (SPEC 7.2, 7.3): kullanıcının cümlesi ile düzeltilmiş hali.
// En uzun ortak alt dizi (LCS) ile hesaplanır; boşluklar korunarak yeniden birleştirilebilir.

export type DiffPart = { type: "equal" | "del" | "ins"; text: string };

/** Metni kelimelere böler (noktalama kelimeye yapışık kalır: "dog." tek parça). */
export function tokenize(text: string): string[] {
  return text.trim().split(/\s+/).filter((t) => t.length > 0);
}

/**
 * Eski ve yeni metin arasındaki farkı döner. Ardışık aynı türdeki parçalar birleştirilir.
 * Silinenler yeni metinde olmayan kelimeler, eklenenler eskisinde olmayanlardır.
 */
export function wordDiff(before: string, after: string): DiffPart[] {
  const a = tokenize(before);
  const b = tokenize(after);
  const n = a.length;
  const m = b.length;
  // lcs[i][j]: a[i..] ile b[j..]'nin en uzun ortak alt dizisinin uzunluğu
  const lcs: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      lcs[i]![j] = a[i] === b[j] ? lcs[i + 1]![j + 1]! + 1 : Math.max(lcs[i + 1]![j]!, lcs[i]![j + 1]!);
    }
  }

  const parts: DiffPart[] = [];
  const push = (type: DiffPart["type"], text: string) => {
    const last = parts[parts.length - 1];
    if (last && last.type === type) last.text = `${last.text} ${text}`;
    else parts.push({ type, text });
  };

  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) {
      push("equal", a[i]!);
      i++;
      j++;
    } else if (lcs[i + 1]![j]! >= lcs[i]![j + 1]!) {
      push("del", a[i]!);
      i++;
    } else {
      push("ins", b[j]!);
      j++;
    }
  }
  while (i < n) push("del", a[i++]!);
  while (j < m) push("ins", b[j++]!);
  return parts;
}

/** Fark yok mu (yalnızca boşluk farkı sayılmaz)? */
export function isUnchanged(parts: readonly DiffPart[]): boolean {
  return parts.every((p) => p.type === "equal");
}
