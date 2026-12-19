/** Plain helpers shared by the lesprogramma and leerpad components. */
import { knownTopics } from "./grammarTopics";

export const LEVELS = ["A0", "A1", "A2", "B1", "B2"];

/** "3 links" in the current language, or null for none. */
export const linkCount = (t, n) => (n ? t("board.links", { n }) : null);

/**
 * Does a search hit this lesson? It looks at the title (Dutch and English) and at
 * the titles of the lesson's grammar topics, so "er" also finds a lesson that
 * only has the topic about er.
 */
export function matchesSearch({ title, titleEn, topicIds }, search) {
  const q = (search || "").trim().toLowerCase();
  if (!q) return true;
  const texts = [title, titleEn, ...knownTopics(topicIds || []).flatMap((topic) => [topic.title, topic.titleEn])];
  return texts.some((x) => x && x.toLowerCase().includes(q));
}

export function matchesFilter({ title, titleEn, topicIds, level, labelIds }, search, levelFilter, labelFilter, topicFilter) {
  if (labelFilter && !(labelIds || []).includes(labelFilter)) return false;
  if (topicFilter?.length && !topicFilter.some((id) => (topicIds || []).includes(id))) return false;
  if (!matchesSearch({ title, titleEn, topicIds }, search)) return false;
  if (levelFilter === "none") return !level;
  if (levelFilter && level !== levelFilter) return false;
  return true;
}

/** A lessons row in the shape matchesFilter reads. */
export const lessonFilterFields = (l) => ({
  title: l.title,
  titleEn: l.title_en,
  topicIds: l.topic_ids,
  level: l.level,
  labelIds: l.label_ids,
});

/** What a step shows: the lesson's content for a stap, its own content for a zijpad. */
export function stepContent(step) {
  if (step.lesson) {
    const l = step.lesson;
    return {
      title: l.title,
      titleEn: l.title_en || "",
      level: l.level,
      labelIds: l.label_ids,
      explanation: l.explanation,
      explanationEn: l.explanation_en || "",
      exercises: l.exercises || "",
      exercisesEn: l.exercises_en || "",
      links: l.links,
      attachments: l.attachments || [],
      wordList: l.word_list || null,
      sentenceList: l.sentence_list || null,
      topicIds: l.topic_ids || [],
      verbIds: l.verb_ids || [],
    };
  }
  return {
    title: step.title,
    level: step.level,
    labelIds: [],
    categories: step.categories,
    explanation: step.explanation,
    links: [],
    attachments: [],
    wordList: null,
    sentenceList: null,
    topicIds: [],
    verbIds: [],
  };
}
