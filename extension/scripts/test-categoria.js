/*

---------------------------------------------------------------
> CATEGORIA: a linha da categoria da atração nova (aba TIPOS DE PROJETO)
---------------------------------------------------------------

Os casos da revisão do #79, no navegador com o mock-host.js (não é o After de verdade):

  - R6: a prévia (a categoria do banco, ou o aviso de fora das categorias) só aparece com o campo fora do foco ou
    com a categoria escolhida na lista, nunca no meio da digitação nem com a lista aberta.
  - LM1: a lista que se refaz embaixo do mouse parado não marca nada; só o mouse que se mexe.
  - R9: com o campo perto do fim da janela, a lista abre acima dele e nunca sai do painel (o CEP corta).
  - R11: sem a cópia do índice no primeiro foco, a lista vem no foco seguinte, quando a cópia chegou (a leitura vazia
    não fica guardada).
  - R13: o nome do tipo entra na prévia do caminho ({tipo}) como texto, nunca como HTML.

  NODE_PATH=$(npm root -g) node extension/scripts/test-categoria.js

*/

const assert = require('assert');
const { chromium } = require('playwright');
const { CLIENT, prepareContext } = require('./ui-states');

let passed = 0;
let navegador = null;
const failed = [];

// o caso que falha não para os outros: as falhas são listadas no fim, e o teste sai com 1
async function check(name, fn) {
	try {
		await fn();
		passed++;
		console.log('✓ ' + name);
	} catch (err) {
		failed.push(name);
		console.log('✗ ' + name + '\n    ' + String(err && err.message ? err.message : err).split('\n').join('\n    '));
		// as janelas que o caso deixou abertas não pesam nos seguintes
		for (const c of navegador ? navegador.contexts() : []) await c.close().catch(() => { });
	}
}

async function open(browser, init) {
	const context = await browser.newContext({ viewport: { width: 640, height: 840 } });

	await prepareContext(context);
	if (init) await context.addInitScript(init);

	const page = await context.newPage();

	await page.goto(CLIENT + 'productions.html?mock');
	await page.waitForTimeout(1500);
	await page.locator('.tab[data-tab="tipos-de-projeto"]').click();
	await page.waitForTimeout(500);

	return page;
}

const CAMPO = '[aria-label="categoria da atração nova de PROGRAMAS"]';
// a prévia da linha: o parágrafo logo depois dela, à vista
const previa = (page) => page.$eval(CAMPO, (e) => {
	const p = e.closest('.tipo-line').nextElementSibling;

	return p && !p.hidden ? p.textContent.trim() : '';
});

(async () => {
	const browser = navegador = await chromium.launch();

	try {
		await check('R6: a prévia só fora do foco ou com a categoria escolhida', async () => {
			const page = await open(browser);
			const campo = page.locator(CAMPO);

			await campo.evaluate((e) => e.scrollIntoView({ block: 'center' }));
			await campo.click();
			await campo.fill('');
			await campo.type('jor', { delay: 30 });
			await page.waitForSelector('.tipo-categorias');
			await page.waitForTimeout(300);
			assert.strictEqual(await previa(page), '', 'a prévia apareceu no meio da digitação');

			await page.locator('.tipo-categorias .dropdown-item').first().dispatchEvent('mousedown');
			await page.waitForTimeout(500);
			assert.strictEqual(await page.locator('.tipo-categorias').count(), 0, 'a lista não fechou');
			assert.ok(/entra em/.test(await previa(page)), 'a prévia não veio com a categoria escolhida: ' + await previa(page));

			await campo.type('x', { delay: 30 });
			await page.waitForTimeout(300);
			assert.strictEqual(await previa(page), '', 'a prévia ficou com a digitação');
			await page.locator('.tab[data-tab="tipos-de-projeto"]').click();
			await page.waitForTimeout(500);
			assert.ok(/fora das categorias/.test(await previa(page)), 'fora do foco, o aviso não veio: ' + await previa(page));
			await page.context().close();
		});

		await check('LM1: a lista que se refaz embaixo do mouse parado não marca nada; ele se mexe, marca, e o Enter escolhe', async () => {
			const page = await open(browser);
			const campo = page.locator(CAMPO);
			const marcadas = () => page.$$eval('.tipo-categorias .is-active', (its) => its.map((e) => e.textContent));

			await campo.evaluate((e) => e.scrollIntoView({ block: 'center' }));
			await campo.click();
			await page.waitForSelector('.tipo-categorias');
			await campo.fill('');
			await page.waitForTimeout(400);

			const linha = page.locator('.tipo-categorias .dropdown-item').first();
			const r = await linha.boundingBox();

			await page.mouse.move(r.x + 40, r.y + r.height / 2);
			await campo.type('o', { delay: 30 });
			await page.waitForTimeout(400);
			await page.evaluate(() => document.querySelector('.tipo-categorias .dropdown-item').dispatchEvent(new MouseEvent('mousemove', { bubbles: true })));
			assert.deepStrictEqual(await marcadas(), []);
			await page.mouse.move(r.x + 44, r.y + r.height / 2 + 1);

			const nome = await linha.textContent();

			assert.deepStrictEqual(await marcadas(), [nome]);
			await page.keyboard.press('Enter');
			await page.waitForTimeout(400);
			assert.strictEqual(await campo.inputValue(), nome);
			await page.context().close();
		});

		await check('R9: o campo no fim da janela: a lista abre acima e fica dentro do painel', async () => {
			const page = await open(browser);
			const campo = page.locator(CAMPO);

			await page.setViewportSize({ width: 640, height: 520 });
			await campo.evaluate((e) => e.scrollIntoView({ block: 'end' }));
			await campo.click();
			await page.waitForSelector('.tipo-categorias');
			await page.waitForTimeout(400);

			const r = await page.$eval('.tipo-categorias', (e) => {
				const b = e.getBoundingClientRect();

				return { top: b.top, bottom: b.bottom, left: b.left, right: b.right, w: innerWidth, h: innerHeight };
			});
			const f = await campo.evaluate((e) => e.getBoundingClientRect().top);

			assert.ok(r.bottom <= r.h && r.top >= 0 && r.right <= r.w && r.left >= 0, 'a lista sai do painel: ' + JSON.stringify(r));
			assert.ok(r.bottom <= f, 'a lista não abriu acima do campo: ' + JSON.stringify(r) + ' campo em ' + f);
			await page.context().close();
		});

		await check('R11: a cópia que chega depois aparece no foco seguinte', async () => {
			// sem a cópia desde o começo: o searchCopy do mock responde vazio enquanto PAD_SEM_COPIA
			const page = await open(browser, () => {
				let host;

				window.PAD_SEM_COPIA = true;
				Object.defineProperty(window, 'PAD_MOCK_HOST', {
					configurable: true,
					get: () => host,
					set: (h) => {
						const call = h.call;

						h.call = function (method) {
							if (method === 'searchCopy' && window.PAD_SEM_COPIA) return Promise.resolve({ text: '', modified: 0 });

							return call.apply(this, arguments);
						};
						host = h;
					}
				});
			});
			const campo = page.locator(CAMPO);

			await campo.evaluate((e) => e.scrollIntoView({ block: 'center' }));
			await campo.click();
			await page.waitForTimeout(600);
			assert.strictEqual(await page.locator('.tipo-categorias').count(), 0, 'sem a cópia, a lista abriu');
			await page.locator('.tab[data-tab="tipos-de-projeto"]').click();
			await page.evaluate(() => {
				window.PAD_SEM_COPIA = false;
			});
			await campo.click();
			await page.waitForTimeout(800);
			assert.strictEqual(await page.locator('.tipo-categorias').count(), 1, 'a cópia que chegou depois não apareceu');
			await page.context().close();
		});

		await check('R13: o nome do tipo entra na prévia do caminho ({tipo}) como texto, nunca como HTML', async () => {
			const page = await open(browser);
			const card = page.locator('.tipo-card').first();
			const caminho = card.locator('input[aria-label^="pasta da atração nova em"]');

			await caminho.fill('/Volumes/VFX/{tipo}/{atracao}');
			await card.locator('input[aria-label^="nome do tipo de projeto"]').fill('<img src=x>');
			await page.waitForTimeout(300);

			const previa = await card.locator('.tipo-preview').first().evaluate((e) => ({ img: e.querySelectorAll('img').length, text: e.textContent }));

			assert.strictEqual(previa.img, 0, 'o nome do tipo virou HTML na prévia');
			assert.ok(previa.text.indexOf('<IMG SRC=X>') >= 0, 'o nome não aparece como texto: ' + previa.text);
			await page.context().close();
		});
	} finally {
		await browser.close();
	}

	console.log('\nCATEGORIA: ' + passed + ' casos passaram.');
	if (failed.length) {
		console.log(failed.length + ' falharam:\n  ' + failed.join('\n  '));
		process.exit(1);
	}
})().catch((err) => {
	console.error('✗ ' + (err && err.message ? err.message : err));
	process.exit(1);
});
