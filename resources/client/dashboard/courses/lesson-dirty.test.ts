import {describe, expect, test} from 'vitest';
import {
  isLessonEditorDirty,
  isLessonPublishable,
  lessonPublishBlockReason,
  normalizeQuizForCompare,
  type LessonDirtySnapshot,
} from './lesson-dirty';

const base: LessonDirtySnapshot = {
  title: 'Intro',
  status: 'draft',
  videoUrl: '',
  videoType: null,
  videoFileEntryId: null,
  content: 'hello',
  contentType: 'video',
  resourceIds: [1, 2],
  quizJson: null,
};

describe('normalizeQuizForCompare', () => {
  test('drops randomUUID keys before comparing', () => {
    const quiz = {
      require_pass_to_progress: false,
      passing_score: 70,
      questions: [{key: 'aaa', type: 'multiple_choice', question_text: 'Q?'}],
    };
    expect(normalizeQuizForCompare(quiz)).toBe(
      normalizeQuizForCompare({
        require_pass_to_progress: false,
        passing_score: 70,
        questions: [{key: 'zzz', type: 'multiple_choice', question_text: 'Q?'}],
      }),
    );
  });

  test('null and missing quizzes normalize to null', () => {
    expect(normalizeQuizForCompare(null)).toBeNull();
    expect(normalizeQuizForCompare(undefined)).toBeNull();
  });
});

describe('isLessonEditorDirty', () => {
  test('clean when identical', () => {
    expect(isLessonEditorDirty(base, {...base})).toBe(false);
  });

  test('flags field, resource, and quiz changes', () => {
    expect(isLessonEditorDirty({...base, title: 'Other'}, base)).toBe(true);
    expect(isLessonEditorDirty({...base, resourceIds: [2, 1]}, base)).toBe(true);
    expect(
      isLessonEditorDirty({...base, quizJson: '{"a":1}'}, base),
    ).toBe(true);
  });
});

// P1-C: a lesson may only be published with content. Mirrors
// Lesson::publishBlockReason() server-side — keep both in sync.
describe('lessonPublishBlockReason', () => {
  test('blank title blocks any lesson', () => {
    expect(
      lessonPublishBlockReason({title: '  ', content: '<p>Hello</p>', content_type: 'readable'}),
    ).toBe('title');
    expect(
      lessonPublishBlockReason({title: '', content: '<p>Hello</p>', content_type: 'video', video_url: 'https://example.com/v.mp4'}),
    ).toBe('title');
  });

  test('readable lesson needs body text, not tag-only HTML', () => {
    expect(
      lessonPublishBlockReason({title: 'Intro', content: '<p>Hello</p>', content_type: 'readable'}),
    ).toBeNull();
    expect(
      lessonPublishBlockReason({title: 'Intro', content: '', content_type: 'readable'}),
    ).toBe('content');
    expect(
      lessonPublishBlockReason({title: 'Intro', content: '<p></p>', content_type: 'readable'}),
    ).toBe('content');
    expect(
      lessonPublishBlockReason({title: 'Intro', content: '<p><br></p>', content_type: 'readable'}),
    ).toBe('content');
    expect(
      lessonPublishBlockReason({title: 'Intro', content: '<p>&nbsp;</p>', content_type: 'readable'}),
    ).toBe('content');
  });

  test('video lesson counts with a video or a written summary', () => {
    expect(
      lessonPublishBlockReason({title: 'Intro', content: '', content_type: 'video', video_file_entry_id: 7}),
    ).toBeNull();
    expect(
      lessonPublishBlockReason({title: 'Intro', content: '', content_type: 'video', video_url: 'https://example.com/v.mp4'}),
    ).toBeNull();
    expect(
      lessonPublishBlockReason({title: 'Intro', content: '<p>What this covers</p>', content_type: 'video'}),
    ).toBeNull();
    expect(
      lessonPublishBlockReason({title: 'Intro', content: '', content_type: 'video'}),
    ).toBe('video');
    expect(
      lessonPublishBlockReason({title: 'Intro', content: '<p></p>', content_type: 'video'}),
    ).toBe('video');
  });

  test('isLessonPublishable agrees with the reason', () => {
    expect(
      isLessonPublishable({title: 'Intro', content: '<p>Hello</p>', content_type: 'readable'}),
    ).toBe(true);
    expect(
      isLessonPublishable({title: 'Intro', content: '', content_type: 'readable'}),
    ).toBe(false);
  });
});
