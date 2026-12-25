import { ITEM_LESSONS } from "./lessons/items";
import { STRATEGY_LESSONS } from "./lessons/strategy";
import type { Lesson, LessonGroup } from "./types";

export const LESSON_GROUPS: readonly { id: LessonGroup; title: string; blurb: string }[] = [
  {
    id: "strategy",
    title: "Battle strategy",
    blurb: "Switching, Speed, set-up, and what weather and terrain change.",
  },
  { id: "items", title: "Item uses", blurb: "Why certain items are better at certain things." },
];

/** Every lesson, in the order the Learn page lists them. */
export const LESSONS: readonly Lesson[] = [...STRATEGY_LESSONS, ...ITEM_LESSONS];

export function findLesson(id: string): Lesson | undefined {
  return LESSONS.find((lesson) => lesson.id === id);
}

export function nextLesson(id: string): Lesson | undefined {
  return LESSONS[LESSONS.findIndex((lesson) => lesson.id === id) + 1];
}
