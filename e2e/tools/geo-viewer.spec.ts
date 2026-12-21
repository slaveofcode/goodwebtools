import { test, expect } from '@playwright/test';
import { waitForHydration } from '../hydration';

const POINT = JSON.stringify({
  type: 'FeatureCollection',
  features: [{ type: 'Feature', properties: { name: 'Monas' }, geometry: { type: 'Point', coordinates: [106.8272, -6.1754] } }],
});

test('a loaded GeoJSON point is drawn on the map and can be inspected', async ({ page }) => {
  // Map tiles are not what this test checks; keep it off the network.
  await page.route(/basemaps\.cartocdn\.com/, r => r.fulfill({ status: 404, body: '' }));
  await page.goto('/tools/geo-viewer/');
  const input = page.locator('input[type=file]').first();
  await waitForHydration(input);
  await input.setInputFiles({ name: 'point.geojson', mimeType: 'application/geo+json', buffer: Buffer.from(POINT) });
  const canvas = page.locator('canvas.maplibregl-canvas');
  await expect(canvas).toBeVisible();
  // The cookie banner covers the bottom of the map, where its centre can sit.
  const decline = page.getByRole('button', { name: 'Decline' });
  if (await decline.isVisible()) await decline.click();
  await canvas.scrollIntoViewIfNeeded();
  // Fit to data centres the point (the first fit can run before the map settles its
  // size); keep clicking the centre until the point answers.
  await expect(async () => {
    await page.getByRole('button', { name: 'Fit to data' }).click();
    await page.waitForTimeout(800); // the fit animates for 600 ms
    const box = (await canvas.boundingBox())!;
    await canvas.click({ position: { x: box.width / 2, y: box.height / 2 } });
    await expect(page.getByText('Monas')).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 15_000 });
});
