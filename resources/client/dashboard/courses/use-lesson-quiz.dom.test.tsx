/** @vitest-environment jsdom */
import {act, renderHook, waitFor} from '@testing-library/react';
import {beforeEach, expect, test, vi} from 'vitest';
import {useLessonQuiz} from './use-lesson-quiz';

const {get} = vi.hoisted(() => ({get: vi.fn()}));
vi.mock('@common/http/query-client', () => ({apiClient: {get}}));

const quiz = {
  id: 17,
  require_pass_to_progress: false,
  passing_score: 70,
  questions: [{id: 3, type: 'true_false', question_text: 'Is this a test?', correct_answer: 'true'}],
};
beforeEach(() => { get.mockReset(); });

test('does not fetch until Quiz is opened and keeps unsaved quiz values on subsequent opens', async () => {
  get.mockResolvedValue({data: {data: quiz}});
  const {result, rerender} = renderHook(() => useLessonQuiz(12));
  expect(get).not.toHaveBeenCalled();
  act(() => result.current.openQuiz());
  await waitFor(() => expect(result.current.quiz?.passing_score).toBe(70));
  const baseline = result.current.quizSnapshotRef.current;
  act(() => result.current.setQuiz(current => current ? {...current, passing_score: 90} : current));
  rerender();
  act(() => result.current.openQuiz());
  expect(result.current.quiz?.passing_score).toBe(90);
  expect(result.current.quizSnapshotRef.current).toBe(baseline);
  expect(get).toHaveBeenCalledTimes(1);
});

test('allows retry of a failed load, then recognizes a confirmed absent quiz', async () => {
  get.mockRejectedValueOnce(new Error('Offline')).mockResolvedValueOnce({data: {data: null}});
  const {result} = renderHook(() => useLessonQuiz(12));
  act(() => result.current.openQuiz());
  await waitFor(() => expect(result.current.quizError).toContain('Unable to load the quiz'));
  act(() => result.current.retryQuiz());
  await waitFor(() => expect(result.current.quizLoading).toBe(false));
  expect(result.current.quizError).toBeNull();
  expect(result.current.quiz).toBeNull();
  expect(get).toHaveBeenCalledTimes(2);
});

test('aborts the request when switching to another keyed lesson editor', async () => {
  let signal: AbortSignal | undefined;
  get.mockImplementation((_url, config) => {
    signal = config.signal;
    return new Promise(() => {});
  });
  const {result, unmount} = renderHook(() => useLessonQuiz(12));
  act(() => result.current.openQuiz());
  await waitFor(() => expect(signal).toBeDefined());
  unmount();
  expect(signal?.aborted).toBe(true);
});
