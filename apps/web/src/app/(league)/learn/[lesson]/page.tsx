import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getFormat } from "@/lib/format";
import { findLesson, LESSONS, nextLesson } from "@/lib/learn";
import { playLesson } from "@/lib/learn/simulate";
import { LessonPlayer } from "./lesson-player";

export function generateStaticParams() {
  return LESSONS.map((lesson) => ({ lesson: lesson.id }));
}

export async function generateMetadata({
  params,
}: PageProps<"/learn/[lesson]">): Promise<Metadata> {
  return { title: findLesson((await params).lesson)?.title ?? "Learn" };
}

/** Battles are simulated once per build; the browser only gets their logs. */
async function playable(id: string) {
  "use cache";
  const lesson = findLesson(id);
  // Until Seasons exist (M1), lessons use the default format.
  return Promise.resolve(lesson ? playLesson(lesson, getFormat()) : null);
}

export default async function LessonPage({ params }: PageProps<"/learn/[lesson]">) {
  const { lesson: id } = await params;
  const lesson = await playable(id);
  if (!lesson) notFound();
  const next = nextLesson(id);
  return (
    <section className="space-y-6">
      <header className="space-y-1">
        <Link href="/learn" className="text-sm text-muted hover:text-foreground">
          ← All lessons
        </Link>
        <h1 className="text-2xl font-semibold">{lesson.title}</h1>
      </header>
      <LessonPlayer
        key={lesson.id}
        lesson={lesson}
        next={next ? { id: next.id, title: next.title } : null}
      />
    </section>
  );
}
