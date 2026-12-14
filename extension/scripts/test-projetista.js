/*

---------------------------------------------------------------
> O PROJETISTA: os casos da auditoria
---------------------------------------------------------------

Cada caso reproduz um achado da auditoria d'O PROJETISTA no navegador, com o mock-host.js (não é o After de verdade):

  - P3: o projeto salvo sem os dados do padeiro, sem nenhuma atração achada: a lista não abre sozinha, o aviso fica
    à vista, e a lista aberta pela digitação fecha com o Esc e com o clique fora.

  NODE_PATH=$(npm root -g) node extension/scripts/test-projetista.js

*/

const assert = require('assert');
const { chromium } = require('playwright');
const { CLIENT, prepareContext } = require('./ui-states');

let passed = 0;

async function check(name, fn) {
	await fn();
	passed++;
	console.log('✓ ' + name);
}

async function open(browser, url, init) {
	const context = await browser.newContext({ viewport: { width: 440, height: 840 } });

	await prepareContext(context);
	if (init) await context.addInitScript(init.fn, init.arg);

	const page = await context.newPage();

	await page.goto(CLIENT + url);
	await page.waitForTimeout(1800);

	return page;
}

const hidden = (page, id) => page.$eval('#' + id, (e) => e.hidden);
const shown = (page, id) => page.$eval('#' + id, (e) => !e.hidden && e.textContent.trim() !== '' && parseFloat(getComputedStyle(e).opacity) > 0.9);

(async () => {
	const browser = await chromium.launch();

	try {
		await check('P3: salvo sem os dados e sem atração achada: a lista fica fechada e o aviso à vista', async () => {
			const page = await open(browser, 'projetista.html?mock=saved');

			await page.waitForTimeout(800);
			assert.strictEqual(await hidden(page, 'ed-atr-list'), true, 'a lista abriu sozinha');
			assert.strictEqual(await shown(page, 'ed-hint'), true, 'o aviso não está à vista');

			// digitar abre; o Esc fecha
			await page.click('#ed-atracao');
			await page.press('#ed-atracao', 'End');
			await page.type('#ed-atracao', 'X', { delay: 15 });
			await page.waitForTimeout(1300);
			assert.strictEqual(await hidden(page, 'ed-atr-list'), false, 'digitar não abriu a lista');
			await page.press('#ed-atracao', 'Escape');
			await page.waitForTimeout(400);
			assert.strictEqual(await hidden(page, 'ed-atr-list'), true, 'o Esc não fechou a lista');

			// digitar de novo abre; o clique fora fecha
			await page.type('#ed-atracao', 'Y', { delay: 15 });
			await page.waitForTimeout(1300);
			assert.strictEqual(await hidden(page, 'ed-atr-list'), false, 'digitar de novo não abriu a lista');
			await page.click('#ed-what');
			await page.waitForTimeout(500);
			assert.strictEqual(await hidden(page, 'ed-atr-list'), true, 'o clique fora não fechou a lista');
			await page.context().close();
		});
	} finally {
		await browser.close();
	}

	console.log('\nO PROJETISTA: ' + passed + ' casos passaram.');
})().catch((err) => {
	console.error('✗ ' + (err && err.message ? err.message : err));
	process.exit(1);
});
