import {apiClient} from '@common/http/query-client';
import {useEffect, useRef, useState} from 'react';
import {normalizeQuizForCompare} from './lesson-dirty';

export type LessonQuiz = {
  id?: number;
  require_pass_to_progress: boolean;
  passing_score: number;
  questions: Array<{
    id?: number;
    key: string;
    type: 'multiple_choice' | 'true_false';
    question_text: string;
    options?: string[];
    correct_answer: string;
  }>;
};

/**
 * LessonEditor is keyed by lesson ID. Keep quiz data and unsaved quiz edits
 * independent of the lesson's refreshed form payload and of tab visibility.
 */
export function useLessonQuiz(lessonId: number) {
  const [quiz, setQuiz] = useState<LessonQuiz | null>(null);
  const [quizLoading, setQuizLoading] = useState(true);
  const [quizError, setQuizError] = useState<string | null>(null);
  const [requested, setRequested] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const quizSnapshotRef = useRef<string | null>(null);

  useEffect(() => {
    if (!requested) return;
    const controller = new AbortController();
    setQuizLoading(true);
    setQuizError(null);
    void apiClient
      .get<{data: LessonQuiz | null}>(`/api/v1/course-lessons/${lessonId}/quiz`, {signal: controller.signal})
      .then(({data: {data}}) => {
        if (controller.signal.aborted) return;
        setQuiz(data ? {
          ...data,
          questions: (data.questions ?? []).map(question => ({
            ...question,
            key: crypto.randomUUID(),
          })),
        } : null);
        quizSnapshotRef.current = normalizeQuizForCompare(data ?? null);
      })
      .catch(() => {
        if (controller.signal.aborted) return;
        setQuizError('Unable to load the quiz. Check your connection and try again.');
      })
      .finally(() => {
        if (!controller.signal.aborted) setQuizLoading(false);
      });
    return () => controller.abort();
  }, [lessonId, requested, attempt]);

  return {
    quiz, setQuiz, quizLoading, quizError, setQuizError, quizSnapshotRef,
    openQuiz: () => setRequested(true),
    retryQuiz: () => {
      setQuizLoading(true);
      setAttempt(current => current + 1);
    },
  };
}
