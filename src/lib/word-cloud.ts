export interface WordCount {
  word: string;
  count: number;
}

const STOP_WORDS = new Set([
  "для", "без", "при", "над", "под", "про", "через", "между", "после", "перед",
  "около", "почти", "слишком", "более", "менее", "много", "мало", "лучше",
  "самый", "самая", "самое", "самые", "один", "одна", "одно", "одни", "два",
  "три", "очень", "ещё", "еще", "уже", "только", "даже", "можно", "нужно",
  "есть", "был", "была", "было", "были", "будет", "быть", "всё", "все", "весь",
  "вся", "или", "когда", "где", "там", "тут", "потому", "поэтому", "чтобы",
  "если", "чем", "тем", "также", "тоже", "себе", "себя", "ради", "который",
  "которые", "которая", "которое", "этот", "эта", "эти", "это", "тот", "та",
  "те", "меня", "тебя", "его", "её", "ее", "их", "нас", "вас", "них", "мой",
  "моя", "моё", "мое", "твой", "свой", "своя", "своё", "свое", "что", "как",
  "нет", "так", "вот", "бы", "же", "ли", "то", "не", "ни", "но", "да", "а",
  "и", "в", "во", "на", "с", "со", "по", "от", "до", "за", "из", "к", "ко",
  "у", "о", "об", "the", "and", "for", "with", "not", "but", "you", "this",
  "that", "from", "are", "was", "were", "have", "has", "very", "too", "can",
  "all", "any", "its", "into", "out", "off", "over", "just", "like", "more",
  "most", "some", "than", "then", "they", "them", "their", "there", "here",
  "what", "when", "where", "which", "who", "will", "would", "could", "should",
  "does", "did", "done", "being", "been", "also", "game", "games",
]);

const CYRILLIC_SUFFIXES = [
  "иями", "ями", "ами", "ого", "его", "ому", "ему", "ыми", "ими", "ией",
  "ать", "ять", "еть", "ить", "ться", "тся", "ешь", "ишь", "ите", "ила",
  "или", "ило", "ами", "ов", "ев", "ей", "ой", "ий", "ый", "ая", "яя", "ое",
  "ее", "ые", "ие", "ую", "юю", "ам", "ям", "ах", "ях", "ом", "ем", "ия",
  "ие", "ии", "ию", "ут", "ют", "ат", "ят", "ет", "ит", "ск", "на", "но",
  "не", "ен", "ан", "ян", "а", "я", "о", "е", "ы", "и", "у", "ю", "ь",
];

const LATIN_SUFFIXES = [
  "ing", "ed", "es", "s", "er", "est", "ly", "ness", "ment",
];

function stemWord(word: string): string {
  if (/^[a-z]+$/i.test(word)) {
    for (const suffix of LATIN_SUFFIXES) {
      if (word.length - suffix.length >= 3 && word.endsWith(suffix)) {
        return word.slice(0, -suffix.length);
      }
    }
    return word;
  }
  for (const suffix of CYRILLIC_SUFFIXES) {
    if (word.length - suffix.length >= 4 && word.endsWith(suffix)) {
      let stem = word.slice(0, -suffix.length);
      // «сюжетные» → «сюжетн» → «сюжет»
      if (stem.length >= 5 && stem.endsWith("н")) stem = stem.slice(0, -1);
      return stem;
    }
  }
  return word;
}

/** Собирает облако частых слов из списков плюсов/минусов. */
export function buildWordCloud(texts: string[], limit = 24): WordCount[] {
  const counts = new Map<string, number>();
  for (const text of texts) {
    const words = text.toLowerCase().match(/[a-zа-яё][a-zа-яё0-9-]+/gi) ?? [];
    for (const raw of words) {
      if (raw.length < 3) continue;
      if (STOP_WORDS.has(raw)) continue;
      const stem = stemWord(raw);
      if (stem.length < 3 || STOP_WORDS.has(stem)) continue;
      counts.set(stem, (counts.get(stem) ?? 0) + 1);
    }
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "ru"))
    .slice(0, limit)
    .map(([word, count]) => ({ word, count }));
}
