import { expect, test } from '@playwright/test';

test('works offline after the first visit', async ({ page, context }) => {
  await page.goto('/');
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
  // Make sure the worker controls the page so the reload below is served from its cache.
  await page.reload();
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  expect(await page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);

  const quickAdd = page.getByRole('textbox', { name: 'Item a adicionar' });
  await quickAdd.fill('Arroz');
  await quickAdd.press('Enter');
  await expect(page.getByText('Compras').first()).toBeVisible();
  await expect(page.getByText('Arroz').first()).toBeVisible();
  await page.getByRole('link', { name: /Compras/ }).click();
  await page.waitForURL(/\/lista\//);
  await expect(page.getByText('Arroz', { exact: true })).toBeVisible();

  await context.setOffline(true);
  await page.reload();
  await expect(page.getByText('Arroz', { exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'Adicionar item' }).click();
  const offlineAdd = page.getByRole('textbox', { name: 'Item a adicionar' });
  await offlineAdd.fill('Feijão');
  await offlineAdd.press('Enter');
  await expect(page.getByText('Feijão', { exact: true })).toBeVisible();
});
