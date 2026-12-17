/**
 * Voortgang: which decks the lesprogramma offers and how far someone is.
 * A deck is one part of a lesson (its words, its verbs or its sentences) and
 * has the level of its lesson. Shared by the student's Voortgang tab and the
 * docent's "Decks per les".
 */
import { LEVELS } from "../data/schema.js";
import { drillable, fillCount } from "./conjugate";
import { PARTS, itemsOf } from "./cards";

export { LEVELS };

/** The verbs (with a present-tense table) among some items, each once. */
export function verbsOf(items) {
  return drillable([...new Map(items.filter((i) => i?.partOfSpeech === "verb").map((i) => [i.id, i])).values()]);
}

/**
 * The kinds of practice a list offers (only those it has material for), each
 * with its count and path: flashcards for every list, Vervoegen when it has
 * verbs with a conjugation, Invullen when its words are marked in sentences.
 */
export function deckKinds(deck, cardsOf) {
  const cards = cardsOf(deck);
  const items = cards.map((c) => c.item);
  return [
    { kind: "flashcards", n: cards.length, path: deck.id },
    // Vervoegen only for a lesson's verb list; word and sentence lists get flashcards (and Invullen).
    { kind: "vervoegen", n: deck.source?.part === "verbs" ? verbsOf(items).length : 0, path: `vervoegen-${deck.id}` },
    { kind: "invullen", n: fillCount(items), path: `invullen-${deck.id}` },
  ].filter((k) => k.n > 0);
}

/**
 * Lessons in lesprogramma order: lane by lane, top to bottom.
 * lanes: [{ id, position }], lessons: [{ lane_id, position }].
 */
export function inProgramOrder(lanes, lessons) {
  const laneOrder = new Map(lanes.map((l) => [l.id, l.position]));
  return [...lessons].sort(
    (a, b) => (laneOrder.get(a.lane_id) ?? 1e9) - (laneOrder.get(b.lane_id) ?? 1e9) || a.position - b.position
  );
}

/**
 * A lesson's decks: { words, verbs, sentences }, each { items } or null when
 * the lesson has nothing for that part.
 */
export function lessonParts(lesson) {
  const one = new Map([[lesson.id, lesson]]);
  return Object.fromEntries(
    PARTS.map((part) => {
      const items = itemsOf({ lesson: lesson.id, part }, one);
      return [part, items.length ? { items } : null];
    })
  );
}

export const partCount = (parts) => PARTS.filter((p) => parts[p]).length;

/** The decks someone has for one part of a lesson (the whole part, or one of its lists). */
export const decksFor = (decks, lessonId, part) =>
  decks.filter((d) => d.source?.lesson === lessonId && d.source?.part === part);

/**
 * Where someone is with one part of a lesson: "new" (not in their lists),
 * "added" (in their lists, not finished) or "done". Finished: the whole part
 * is done, or every list of it they added is.
 */
export function partState(mine) {
  if (!mine.length) return "new";
  const whole = mine.filter((d) => d.source.index == null);
  if (whole.some((d) => d.done_at) || mine.every((d) => d.done_at)) return "done";
  return "added";
}

/**
 * The student's rows: per lesson its parts with state, and whether the whole
 * lesson is done. Lessons without anything to practise are left out.
 */
export function progressRows(lessons, decks, leerpadIds = new Set()) {
  return lessons
    .map((lesson) => {
      const parts = lessonParts(lesson);
      const cells = Object.fromEntries(
        PARTS.map((part) => {
          if (!parts[part]) return [part, null];
          const mine = decksFor(decks, lesson.id, part);
          return [part, { state: partState(mine), decks: mine, n: parts[part].items.length }];
        })
      );
      const present = PARTS.filter((p) => cells[p]);
      return {
        lesson,
        cells,
        total: present.length,
        done: present.filter((p) => cells[p].state === "done").length,
        added: present.filter((p) => cells[p].state === "added").length,
        onLeerpad: leerpadIds.has(lesson.id),
      };
    })
    .filter((r) => r.total > 0);
}

/** Per level: { level, total, done, added } over the rows' decks. */
export function levelTotals(rows) {
  return LEVELS.map((level) => {
    const at = rows.filter((r) => r.lesson.level === level);
    return {
      level,
      total: at.reduce((n, r) => n + r.total, 0),
      done: at.reduce((n, r) => n + r.done, 0),
      added: at.reduce((n, r) => n + r.added, 0),
    };
  });
}

/** "Alles", "Nog te doen" (a deck left), "Afgerond" (every deck done). */
export function filterRows(rows, filter) {
  if (filter === "todo") return rows.filter((r) => r.done < r.total);
  if (filter === "done") return rows.filter((r) => r.done === r.total);
  return rows;
}

/**
 * Rows grouped by the lesson's first label, in the label order; lessons
 * without a label last. labels: [{ id, position }].
 */
export function groupByLabel(rows, labels) {
  const order = new Map(labels.map((l, i) => [l.id, i]));
  const groups = new Map();
  rows.forEach((r) => {
    const id = (r.lesson.label_ids || []).find((x) => order.has(x)) || null;
    if (!groups.has(id)) groups.set(id, []);
    groups.get(id).push(r);
  });
  return [...groups.entries()]
    .sort(([a], [b]) => (a == null ? 1e9 : order.get(a)) - (b == null ? 1e9 : order.get(b)))
    .map(([labelId, list]) => ({ label: labels.find((l) => l.id === labelId) || null, rows: list }));
}

/* ----- Docent: decks per lesson ----- */

/** Sentences checked by a person vs only by AI (or not reviewed at all). */
export function reviewCounts(items) {
  const checked = items.filter((s) => s.reviewStatus === "human-verified").length;
  return { checked, aiOnly: items.length - checked };
}

/**
 * The docent's rows: per lesson the size of each part, how many of its
 * sentences only AI checked, and anonymous counts: on how many leerpaden the
 * lesson is, how many lists (of anyone) point at it and how many of those are
 * done. steps: [{ lesson_id }], decks: [{ source, done_at }].
 */
export function lessonStats(lessons, steps, decks) {
  const onLeerpad = new Map();
  steps.forEach((s) => s.lesson_id && onLeerpad.set(s.lesson_id, (onLeerpad.get(s.lesson_id) || 0) + 1));
  const inLists = new Map();
  const doneLists = new Map();
  decks.forEach((d) => {
    const id = d.source?.lesson;
    if (!id) return;
    inLists.set(id, (inLists.get(id) || 0) + 1);
    if (d.done_at) doneLists.set(id, (doneLists.get(id) || 0) + 1);
  });
  return lessons.map((lesson) => {
    const parts = lessonParts(lesson);
    const size = (p) => parts[p]?.items.length || 0;
    return {
      lesson,
      words: size("words"),
      verbs: size("verbs"),
      sentences: size("sentences"),
      review: reviewCounts(parts.sentences?.items || []),
      decks: partCount(parts),
      cards: size("words") + size("verbs") + size("sentences"),
      onLeerpad: onLeerpad.get(lesson.id) || 0,
      inLists: inLists.get(lesson.id) || 0,
      done: doneLists.get(lesson.id) || 0,
    };
  });
}

/** Per level (and lessons without one): lessons, lessons with decks, decks, sentences checked. */
export function levelStats(rows) {
  const at = (level) => rows.filter((r) => (r.lesson.level || null) === level);
  const sum = (list, f) => list.reduce((n, r) => n + f(r), 0);
  const levels = [...LEVELS, ...(rows.some((r) => !r.lesson.level) ? [null] : [])];
  return levels.map((level) => {
    const list = at(level);
    const withDecks = list.filter((r) => r.decks > 0);
    return {
      level,
      lessons: list.length,
      withDecks: withDecks.length,
      decks: sum(list, (r) => r.decks),
      sentences: sum(list, (r) => r.sentences),
      checked: sum(list, (r) => r.review.checked),
    };
  });
}

export const SORTS = {
  program: () => 0,
  cards: (a, b) => b.cards - a.cards,
  aiOnly: (a, b) => b.review.aiOnly - a.review.aiOnly,
  used: (a, b) => b.inLists - a.inLists || b.onLeerpad - a.onLeerpad,
};

/** A list this small or large is worth a look. */
export const SMALL = 6;
export const LARGE = 60;
