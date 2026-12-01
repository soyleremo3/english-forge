// Kelime sayacı (SPEC 7.3, 9.1): günlük yazı ve IELTS Writing aynı kuralı kullanır.
// IELTS'e yakın kural: boşlukla ayrılan ve en az bir harf ya da rakam içeren her parça bir kelimedir.
// Tireli kelime ("well-known"), sayı ("2,500", "25%", "2010–2020") ve kısaltma ("don't", "e.g.") birer kelime;
// tek başına tire ya da noktalama ("-", "—", "...") sayılmaz. Editördeki sayaç ve sunucudaki kayıt aynı fonksiyonu kullanır.

export function countWords(text: string): number {
  return text.split(/\s+/).filter((t) => /[\p{L}\p{N}]/u.test(t)).length;
}
