import {expect, test} from '@playwright/test';
import {loginAsSeededCreator} from './creator-login-helper';

test('course quiz is fetched on first visit and retries locally without losing a quiz draft', async ({page}) => {
  test.skip(process.env.LINKET_ISOLATED_E2E !== '1', 'Requires isolated creator and course fixture');
  await page.setViewportSize({width: 390, height: 844});
  await loginAsSeededCreator(page);
  const courseId = process.env.LINKET_E2E_COURSE_ID;
  if (!courseId || !/^[1-9]\d*$/.test(courseId)) throw new Error('Missing isolated course fixture');
  let requests = 0;
  await page.route(url => /^\/api\/v1\/course-lessons\/\d+\/quiz$/.test(url.pathname), async route => {
    expect(route.request().method()).toBe('GET');
    requests++;
    if (requests === 1) {
      await route.fulfill({status: 503, json: {message: 'Synthetic temporary failure'}});
    } else {
      await route.fulfill({status: 200, json: {data: null}});
    }
  });
  await page.goto(`/dashboard/items/${courseId}/course`);
  await page.getByRole('button', {name: 'Continue editing'}).click();
  await expect(page.getByRole('textbox', {name: 'Lesson title'})).toBeEditable();
  expect(requests).toBe(0);
  const quiz = page.getByRole('tab', {name: 'Quiz', exact: true});
  await quiz.click();
  await expect(page.getByRole('alert').filter({hasText: 'Could not load quiz'})).toBeVisible();
  await page.getByRole('button', {name: 'Retry quiz'}).click();
  await expect(page.getByRole('button', {name: 'Create quiz'})).toBeVisible();
  await page.getByRole('button', {name: 'Create quiz'}).click();
  const passingScore = page.getByRole('spinbutton');
  await expect(passingScore).toBeVisible();
  await passingScore.fill('83');
  await page.getByRole('tab', {name: /^(Summary|Content)$/}).click();
  await quiz.click();
  await expect(passingScore).toHaveValue('83');
  expect(requests).toBe(2);
  // Only GET requests were intercepted. No quiz/lesson mutations.
});
