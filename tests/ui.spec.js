import { test, expect } from '@playwright/test';

test('routes, back navigation, library source viewer, unavailable services and API retry', async ({ page }) => {
  let fail = true;
  const doc = { id: 'd1', name: 'Evidence.txt', type: 'txt', size: 80, status: 'ready', passageCount: 1 };
  await page.route('**/api/**', async route => {
    const url = new URL(route.request().url());
    if (url.pathname === '/api/workspace') return route.fulfill({ status: fail ? 500 : 200, json: fail ? { error: 'offline' } : { question: '', documents: [doc], activity: [], results: null } });
    if (url.pathname === '/api/health') return route.fulfill({ json: { analysisAvailable: false, persistence: { mongo: 'disabled', postgres: 'disabled' } } });
    if (url.pathname === '/api/documents/d1') return route.fulfill({ json: { ...doc, passages: [{ id: 'p1', text: 'Exact original evidence.', paragraphStart: 1, paragraphEnd: 1 }] } });
    return route.fulfill({ status: 503, json: { error: 'Optional service unavailable.' } });
  });
  await page.goto('/');
  await expect(page.getByRole('alert')).toContainText('Cannot connect');
  fail = false; await page.getByRole('button', { name: 'Retry', exact: true }).click();
  await page.getByRole('textbox', { name: 'What would you like to explore?' }).fill('evidence');
  await expect(page.getByRole('button', { name: 'Analyze', exact: true })).toBeDisabled();
  await page.getByRole('link', { name: 'Document library' }).click();
  await expect(page).toHaveURL(/\/library$/);
  await page.getByRole('button', { name: 'Inspect source' }).click();
  await expect(page.getByRole('dialog')).toContainText('Exact original evidence.');
  await page.keyboard.press('Escape'); await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByRole('link', { name: 'Project / viva' }).click();
  await page.getByRole('button', { name: 'Load joined session history' }).click();
  await expect(page.getByRole('alert')).toContainText('Optional service unavailable');
  await page.goBack(); await expect(page).toHaveURL(/\/library$/);
  await page.reload(); await expect(page.getByRole('heading', { name: 'Document library' })).toBeVisible();
  await page.goto('/missing'); await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
});

test('analysis consent, loading, citation viewer and stale-result clearing', async ({ page }, testInfo) => {
  let release;
  const pending = new Promise(resolve => { release = resolve; });
  const citation = { passageId: 'p1', documentId: 'd1', filename: 'Demo.txt', paragraphStart: 1, paragraphEnd: 1, quote: 'Fictional tutoring supports practice.', synthetic: true };
  const doc = { id: 'd1', name: 'Demo.txt', type: 'txt', size: 50, status: 'ready', passageCount: 1, synthetic: true };
  await page.route('**/api/**', async route => {
    const url = new URL(route.request().url());
    if (url.pathname === '/api/health') return route.fulfill({ json: { analysisAvailable: true } });
    if (url.pathname === '/api/analyze') {
      expect(route.request().postDataJSON().consent).toBe(true); await pending;
      return route.fulfill({ json: { claims: [{ text: 'A fictional practice example.', synthetic: true, citations: [citation] }], limitations: ['Not empirical research.'], warning: 'Review evidence.', history: { saved: false, reason: 'disabled' } } });
    }
    if (url.pathname === '/api/documents/d1') return route.fulfill({ json: { ...doc, passages: [{ id: 'p1', text: citation.quote, paragraphStart: 1, paragraphEnd: 1 }] } });
    return route.fulfill({ json: { question: 'tutoring', documents: [doc], activity: [], results: null } });
  });
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Analyze', exact: true })).toBeDisabled();
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Analyze', exact: true }).click();
  await expect(page.getByRole('button', { name: /Checking|Analyzing/ })).toBeDisabled(); release();
  await expect(page.getByRole('region', { name: 'AI analysis' })).toContainText('A fictional practice example.');
  await page.getByRole('button', { name: /Demo.txt.*Paragraph 1/ }).click();
  await expect(page.getByRole('dialog')).toContainText(citation.quote);
  await page.keyboard.press('Escape');
  await page.screenshot({ path: testInfo.outputPath('analysis-desktop.png'), fullPage: true });
  await page.getByRole('textbox', { name: 'What would you like to explore?' }).fill('new question');
  await expect(page.getByRole('region', { name: 'AI analysis' })).toHaveCount(0);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('link', { name: 'Document library' }).click();
  await expect(page.getByRole('heading', { name: 'Document library' })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('library-mobile.png'), fullPage: true });
});
