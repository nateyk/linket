export interface LessonDirtySnapshot {
  title: string;
  status: string;
  videoUrl: string;
  videoType: string | null;
  videoFileEntryId: number | null;
  content: string;
  contentType: string;
  resourceIds: number[];
  quizJson: string | null;
}

// P1-C: a lesson may only be published with content. Shared by the
// curriculum Publish toggle, the editor save, and the submit gate — the
// server mirrors this in Lesson::publishBlockReason(), so client and
// server agree on what counts.
export interface LessonContentInput {
  title?: string | null;
  content?: string | null;
  content_type?: 'video' | 'readable' | null;
  video_file_entry_id?: number | null;
  video_url?: string | null;
}

/** Plain text of lesson HTML: tags stripped, entities flattened, trimmed. */
export function stripLessonHtmlToText(html: string): string {
  return html
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .trim();
}

/**
 * Why this lesson cannot be published, or null when it can. A video lesson
 * counts with a video (upload or URL) or a written summary; a readable
 * lesson needs body text. A quiz or attachments never count as content.
 */
export function lessonPublishBlockReason(
  lesson: LessonContentInput,
): 'title' | 'content' | 'video' | null {
  if (!lesson.title?.trim()) return 'title';
  const body = stripLessonHtmlToText(lesson.content ?? '');
  if (lesson.content_type === 'video') {
    if (lesson.video_file_entry_id) return null;
    if (lesson.video_url?.trim()) return null;
    return body ? null : 'video';
  }
  return body ? null : 'content';
}

export function isLessonPublishable(lesson: LessonContentInput): boolean {
  return lessonPublishBlockReason(lesson) === null;
}

export function normalizeQuizForCompare(quiz: unknown): string | null {
  if (!quiz || typeof quiz !== 'object') return null;
  return JSON.stringify(quiz, (key, value) =>
    key === 'key' ? undefined : value,
  );
}

export function isLessonEditorDirty(
  current: LessonDirtySnapshot,
  original: LessonDirtySnapshot,
): boolean {
  return JSON.stringify(current) !== JSON.stringify(original);
}
