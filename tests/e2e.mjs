// Real browser on a phone size: write a quiz, try it, save, open, export.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, acceptDownloads: true });
const errors = [], requests = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
page.on('request', (r) => /^https?:/.test(r.url()) && requests.push(r.url()));
page.on('dialog', (d) => d.accept());
await page.goto(new URL('../Quiz-Maker.html', import.meta.url).href);
await page.getByRole('button', { name: 'English' }).click();
await page.getByLabel('Quiz title').fill('Safety <b>');

await page.getByRole('button', { name: '+ Multiple choice', exact: true }).click();
const one = page.getByRole('region', { name: 'Question 1' });
await one.getByLabel('Question', { exact: true }).fill('Which helmet?');
for (const [i, l] of ['A', 'B', 'C', 'D'].entries()) await one.getByLabel('Choice ' + l, { exact: true }).fill('opt' + i);
await one.getByLabel('Correct answer C').check();
await page.getByRole('button', { name: '+ Short answer' }).click();
const two = page.getByRole('region', { name: 'Question 2' });
await two.getByLabel('Question', { exact: true }).fill('How many exits?');
await two.getByLabel('Accepted answers').fill('2\ntwo');
assert.match(await page.locator('#totals').textContent(), /2 questions, 2 points$/);

const grab = async (name) => {
  const [d] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name }).click()]);
  return { name: d.suggestedFilename(), path: await d.path() };
};
const saved = await grab('Save quiz file');
assert.match(saved.name, /\.quiz\.json$/);
for (const b of ['Question paper (Word)', 'Answer key (Word)']) {
  assert.equal(readFileSync((await grab(b)).path).subarray(0, 2).toString(), 'PK');
}

// What would land on the clipboard when each copy button is pressed.
await page.evaluate(() => window.addEventListener('copy', (e) => { window.copied = e.clipboardData.getData('text/html'); }));
for (const [name, hasKey] of [['Copy question paper (Google Docs)', false], ['Copy answer key (Google Docs)', true]]) {
  await page.getByRole('button', { name }).click();
  const html = await page.evaluate(() => window.copied);
  assert.ok(html.includes('Which helmet?') && html.includes('Safety &lt;b&gt;'));
  assert.equal(html.includes('✔'), hasKey, name);
  assert.match(await page.locator('#copystate').textContent(), /^Copied/);
}

await page.getByRole('button', { name: '+ Essay' }).click();
const three = page.getByRole('region', { name: 'Question 3' });
await three.getByText('Suggest', { exact: true }).click();
await three.getByRole('button', { name: 'Explain the steps of [___].' }).click();
assert.match(await three.textContent(), /Fill in the \[___\]/);
await page.keyboard.type('lockout');
assert.equal(await three.getByLabel('Question', { exact: true }).inputValue(), 'Explain the steps of lockout.');
assert.doesNotMatch(await three.textContent(), /Fill in the/);
await three.getByRole('button', { name: 'Delete question' }).click();

await page.getByRole('button', { name: 'Try & check' }).click();
await page.locator('label.pick', { hasText: 'opt2' }).click();
await page.getByLabel('Your answer').fill('Two.');
await page.getByRole('button', { name: 'Submit answers' }).click();
assert.match(await page.locator('#result').textContent(), /PASS.*2 of 2 points \(100%\)/);
await page.getByRole('button', { name: 'Try again' }).click();
await page.getByRole('button', { name: 'Submit answers' }).click();
assert.match(await page.locator('#result').textContent(), /FAIL.*0 of 2/);

// Set B is its own list: empty at first, other questions, other count.
await page.getByRole('button', { name: 'Write questions' }).click();
await page.getByRole('button', { name: '+ Set' }).click();
assert.equal(await page.getByRole('region', { name: 'Question 1' }).count(), 0);
await page.getByRole('button', { name: '+ True / False' }).click();
await one.getByLabel('Question', { exact: true }).fill('A helmet is required.');
await one.getByLabel('True', { exact: true }).check();
assert.match(await page.locator('#totals').textContent(), /Set B: 1 questions, 1 points$/);
if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
const setB = await grab('Question paper (Word)');
assert.match(setB.name, /Set B - questions\.docx$/);
await page.getByRole('button', { name: 'Copy question paper (Google Docs)' }).click();
const copied = await page.evaluate(() => window.copied);
assert.ok(copied.includes('A helmet is required.') && !copied.includes('Which helmet?'));
await page.getByRole('button', { name: 'Try & check' }).click();
await page.locator('label.pick', { hasText: 'True' }).click();
await page.getByRole('button', { name: 'Submit answers' }).click();
assert.match(await page.locator('#result').textContent(), /1 of 1 points/);
await page.getByRole('button', { name: 'Write questions' }).click();
await page.getByRole('button', { name: 'Set A' }).click();
assert.equal(await one.getByLabel('Question', { exact: true }).inputValue(), 'Which helmet?');
// Copy a set, edit the copy, the original stays; then remove the copy.
await page.getByRole('button', { name: 'Copy this set' }).click();
await one.getByLabel('Question', { exact: true }).fill('Changed in C');
await page.getByRole('button', { name: 'Set A' }).click();
assert.equal(await one.getByLabel('Question', { exact: true }).inputValue(), 'Which helmet?');
await page.getByRole('button', { name: 'Set C' }).click();
await page.getByRole('button', { name: 'Remove this set' }).click();
assert.equal(await page.getByRole('button', { name: 'Set C' }).count(), 0);

await page.reload();
assert.equal(await page.getByLabel('Quiz title').inputValue(), 'Safety <b>', 'draft kept');
await page.getByRole('button', { name: 'New quiz' }).click();
assert.equal(await page.getByRole('region', { name: 'Question 1' }).count(), 0);
await page.locator('#picker').setInputFiles({ name: 'q.json', mimeType: 'application/json', buffer: readFileSync(saved.path) });
await page.getByRole('region', { name: 'Question 2' }).waitFor();
const wide = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
assert.ok(!wide, 'sideways scroll on phone');
assert.deepEqual(errors, []);
assert.deepEqual(requests, []);
await browser.close();
console.log('e2e ok');
