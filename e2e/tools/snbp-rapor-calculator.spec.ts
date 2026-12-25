import { test, expect, type Page } from '@playwright/test';
import { waitForHydration } from '../hydration';

// SNBP report card: averages, paste from a spreadsheet, quota and rank.
async function open(page: Page, path = '/tools/snbp-rapor-calculator/') {
  await page.goto(path);
  await waitForHydration(page.getByTestId('subjects').locator('input').first());
}

test('pasted scores give the averages and the trend', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Paste from a spreadsheet' }).click();
  await page.getByLabel(/Copy rows from Excel/).fill('No\tMapel\t1\t2\t3\t4\t5\n1\tMatematika\t80\t82\t84\t86\t88\n2\tBiologi\t90\t90\t90\t90\tB');
  await page.getByRole('button', { name: 'Use these rows' }).click();
  await expect(page.getByTestId('subjects').locator('li')).toHaveCount(2);
  await expect(page.getByText('1 cells were not a score')).toBeVisible();
  await page.getByLabel('Biologi, Semester 5').fill('90');
  await expect(page.getByTestId('overall')).toHaveText('87');
  await expect(page.getByTestId('subject-avg-1')).toHaveText('84');
  await expect(page.getByTestId('semesters')).toContainText('89');
  await expect(page.getByTestId('trend')).toContainText('Up 4 points from semester 1 to semester 5');
  await page.getByRole('checkbox', { name: 'Biologi' }).check();
  await expect(page.getByTestId('support-avg')).toContainText('90');
  await page.getByLabel('Biologi, Semester 5').fill('190');
  await expect(page.getByRole('alert')).toContainText('not between 0 and 100');
  await page.reload();
  await waitForHydration(page.getByTestId('subjects').locator('input').first());
  await expect(page.getByLabel('Matematika, Semester 1')).toHaveValue('80');
});

test('quota by accreditation and e-Rapor, and whether the rank is inside', async ({ page }) => {
  await open(page);
  await page.getByLabel('Final-year students at your school').fill('123');
  await expect(page.getByTestId('slots')).toHaveText('49');
  await expect(page.getByText('The exact figure is 49.2.')).toBeVisible();
  await page.getByLabel('Your rank at school (optional)').fill('52');
  await expect(page.getByTestId('rank')).toContainText('3 places outside the quota');
  await page.getByLabel(/School completes PDSS with e-Rapor/).check();
  await expect(page.getByTestId('slots')).toHaveText('55');
  await expect(page.getByTestId('rank')).toContainText('within the quota');
  await expect(page.getByTestId('rank')).toContainText('nothing about being admitted');
  await page.getByLabel('School accreditation').selectOption('B');
  await expect(page.getByTestId('slots')).toHaveText('43');
  await page.getByLabel('Your rank at school (optional)').fill('200');
  await expect(page.getByRole('alert')).toContainText('whole number from 1');
});

test('the Indonesian page reads in Bahasa and supports 7 semesters', async ({ page }) => {
  await open(page, '/id/tools/snbp-rapor-calculator/');
  await expect(page.getByTestId('disclaimer')).toContainText('Bukan layanan resmi SNPMB');
  await page.getByLabel('Lama sekolah').selectOption('7');
  await page.getByLabel('Matematika, Semester 7').fill('87,5');
  await expect(page.getByTestId('overall')).toHaveText('87,5');
  await expect(page.getByTestId('dates')).toContainText('2 Februari 2027 – 16 Februari 2027');
  await expect(page.getByTestId('dates')).toContainText('30 Maret 2027');
});
