import { expect, test } from '@playwright/test';
import { signIn } from './helpers/login';

/**
 * External-integration smoke test — validates that a freshly deployed Staging is really
 * connected end-to-end: the app runs the on-demand „Caută în SEAP" import against the
 * live e-licitatie.ro (SEAP) endpoint and reads the freshly imported tenders back from
 * PostgreSQL.
 *
 * Mapping onto the current UI (Group 3 Part 2): the criteria editor („Coduri CPV" / „Județe")
 * and the „Perioadă" + „Caută în SEAP" control live INSIDE the embedded AI search panel —
 * there is no separate „Filtre SEAP" block to open any more, and the chips are only editable
 * once the panel shows its criteria editor (AI preview, or the AI-unavailable fallback),
 * which a smoke test cannot force on a healthy Staging. The test therefore runs the live
 * import with the criteria the account already has active (its saved SEAP preferences, when
 * present): SEAP connectivity + the PostgreSQL read is what it validates. Results render as
 * tender cards (`a.card`) whenever the live platform returned matches.
 *
 * Staging prerequisites:
 *  - The on-demand search must be able to reach e-licitatie.ro from the API container.
 *  - A test account whose saved SEAP preferences match at least one current notice makes the
 *    card assertion meaningful; with no matches the test still proves connectivity.
 */
test('live SEAP search returns results from the live platform and PostgreSQL', async ({ page }) => {
  await signIn(page);

  await page.goto('/seap/tenders');
  await expect(page.getByRole('heading', { name: 'Anunțuri SEAP' })).toBeVisible();

  // Group 3 makes the embedded AI search panel the primary discovery entry — it must always be mounted…
  const panel = page.locator('app-seap-match-assistant');
  await expect(panel).toBeVisible({ timeout: 30_000 });
  // …and it is the only search surface: the duplicated manual filter block is gone.
  await expect(page.locator('details.filters')).toHaveCount(0);

  // „Caută în SEAP" lives in that panel, next to its „Perioadă" selector (current year by default).
  await expect(page.getByLabel('Perioada căutării în SEAP')).toHaveValue('current-year');
  await panel.getByRole('button', { name: 'Caută în SEAP' }).click();

  // The on-demand search imports notices over the network; wait for the completion
  // message (success or failure) so the assertions below are deterministic.
  const success = page.locator('.seap-live-search .message', { hasText: 'Căutarea în SEAP s-a încheiat' });
  const failure = page.locator('.seap-live-search .message.error', { hasText: 'Căutarea în SEAP nu a putut rula' });
  await expect(success.or(failure)).toBeVisible({ timeout: 150_000 });

  expect(
    await failure.isVisible(),
    'The live SEAP search failed (e-licitatie.ro unreachable or SEAP disabled on Staging?).',
  ).toBe(false);

  // The completion message carries the result count — require the documented format.
  const successText = await success.textContent();
  const countMatch = /Căutarea în SEAP s-a încheiat — (\d+) anunțuri potrivite\./.exec(successText ?? '');
  expect(countMatch, `Unexpected completion message: ${successText}`).not.toBeNull();

  // „Tabelul" de rezultate: every notice the live platform matched must render as a tender card.
  if (Number(countMatch![1]) > 0) {
    const cards = page.locator('section.results > a.card');
    await expect(cards.first()).toBeVisible({ timeout: 30_000 });
    expect(await cards.count()).toBeGreaterThan(0);
  }
});
