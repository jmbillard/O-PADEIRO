/*

---------------------------------------------------------------
> o output segue a subpasta do projeto (O PROJETISTA)
---------------------------------------------------------------

A pessoa escolhe o tipo (FIM DE ANO), a pasta do projeto vem completa do tipo e ela cria só a subpasta
(FIM DE ANO/RETROSPECTIVA 2026): o output vem com a pasta de output do tipo (ou da atração) mais a mesma subpasta.
O output escolhido à mão fica como está. No navegador, com o mock-host.js (não é o After de verdade). Confere:

  - o projeto novo: o caminho do output no cartão e o output pedido ao criar (com outputCreate: a pasta é criada);
  - o editor (projeto salvo sem os dados do padeiro): o campo do output e o output pedido ao salvar (com
    outputCreate: o host cria a pasta que ainda não existe);
  - o output escolhido à mão, no editor, não muda com a subpasta;
  - o tipo com a {atracao} no caminho e sem ela no output (FIM DE ANO/{ano}/{atracao} → output FIM DE ANO/{ano}): o
    output leva a pasta da atração (e a subpasta), e duas atrações com uma subpasta de mesmo nome não caem na mesma
    pasta de output;
  - o output sem um token do caminho (o {ano} de FIM DE ANO/{ano}/{atracao} com o output FIM DE ANO): o output leva
    também o ano (FIM DE ANO/2026/RETROSPECTIVA 2026).

  NODE_PATH=$(npm root -g) node extension/scripts/test-output-da-subpasta.js

*/

const assert = require('assert');
const { chromium } = require('playwright');
const { CLIENT, prepareContext } = require('./ui-states');

const TIPOS = { tipos: [{ name: 'PROGRAMAS', path: '/Volumes/VFX/PROGRAMAS/{atracao}/{ano}', output: '/Volumes/OUT/PROGRAMAS/{atracao}', icon: 'tv' }, { name: 'FIM DE ANO', path: '/Volumes/VFX/INSTITUCIONAL/FIM DE ANO/{ano}', output: '/Volumes/OUT/INSTITUCIONAL/FIM DE ANO/{ano}', icon: 'presente' }] };
const ANO = new Date().getFullYear();
const PASTA = '/Volumes/VFX/INSTITUCIONAL/FIM DE ANO/' + ANO;
const OUTPUT = '/Volumes/OUT/INSTITUCIONAL/FIM DE ANO/' + ANO;
const SUB = '/RETROSPECTIVA 2026';
// o tipo com a atração no caminho do projeto, mas não no output (como o da equipe)
// o output sem o {ano} que o caminho tem: o output leva o ano também (R13 da revisão do #79)
const TIPOS_SEM_ANO = { tipos: [{ name: 'FIM DE ANO', path: '/Volumes/VFX/INSTITUCIONAL/FIM DE ANO/{ano}/{atracao}', output: '/Volumes/OUT/INSTITUCIONAL/FIM DE ANO', icon: 'presente' }] };
const TIPOS_ATR = { tipos: [{ name: 'FIM DE ANO', path: '/Volumes/VFX/INSTITUCIONAL/FIM DE ANO/{ano}/{atracao}', output: '/Volumes/OUT/INSTITUCIONAL/FIM DE ANO/{ano}', icon: 'presente' }] };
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

const value = (p, id) => p.$eval('#' + id, (e) => (e.value || e.textContent || '').replace(/‎/g, '').trim());

async function open(browser, url, tipos) {
	const context = await browser.newContext({ viewport: { width: 440, height: 840 } });

	await prepareContext(context);
	await context.addInitScript((t) => localStorage.setItem('pad.mock.tiposDeProjeto', JSON.stringify(t)), tipos || TIPOS);

	const page = await context.newPage();

	await page.goto(CLIENT + url);
	await page.waitForTimeout(1500);

	return page;
}

// digita como uma pessoa (a busca responde a cada tecla)
async function type(page, field, text) {
	await page.click(field);
	await page.fill(field, '');
	await page.type(field, text, { delay: 15 });
	await page.waitForTimeout(1400);
}

(async () => {
	const browser = navegador = await chromium.launch();

	await check('projeto novo: o output ganha a subpasta e é criado com o projeto', async () => {
		const p = await open(browser, 'projetista.html?mock');

		await type(p, '#claq', 'fim de ano');
		await p.press('#claq', 'Tab');
		await p.waitForTimeout(1200);
		assert.strictEqual(await value(p, 'out-card-path'), OUTPUT, 'o output do tipo, antes da subpasta');
		await p.type('#claq', SUB.slice(1), { delay: 15 });
		await p.waitForTimeout(1400);
		await p.press('#claq', 'Enter');
		await p.waitForTimeout(1400);
		assert.strictEqual(await value(p, 'out-card-path'), OUTPUT + SUB);
		await p.fill('#arq-what', 'vt');
		await p.waitForTimeout(800);
		await p.evaluate(() => {
			window.PAD_MOCK_CREATE = null;
		});
		await p.click('#criar-go');
		await p.waitForTimeout(800);

		const args = await p.evaluate(() => window.PAD_MOCK_CREATE);

		assert.ok(args, 'o projeto não foi criado');
		assert.strictEqual(args.output, OUTPUT + SUB);
		assert.strictEqual(args.outputCreate, true);
		await p.context().close();
	});

	await check('editor: a pasta completa do tipo, a subpasta e o output com ela, criado ao salvar', async () => {
		const p = await open(browser, 'projetista.html?mock=saved');

		await type(p, '#ed-atracao', 'fim de ano');
		await p.press('#ed-atracao', 'Tab');
		await p.waitForTimeout(1200);
		assert.strictEqual(await value(p, 'ed-root'), PASTA);
		assert.strictEqual(await value(p, 'ed-output'), OUTPUT);
		await p.click('#ed-atracao');
		await p.press('#ed-atracao', 'End');
		await p.type('#ed-atracao', SUB, { delay: 15 });
		await p.waitForTimeout(1400);
		await p.press('#ed-atracao', 'Enter');
		await p.waitForTimeout(1200);
		assert.strictEqual(await value(p, 'ed-root'), PASTA + SUB);
		assert.strictEqual(await value(p, 'ed-output'), OUTPUT + SUB);
		await p.evaluate(() => {
			window.PAD_MOCK_SAVE = null;
		});
		await p.click('#ed-save');
		await p.waitForTimeout(800);

		const args = await p.evaluate(() => window.PAD_MOCK_SAVE);

		assert.ok(args, 'o projeto não foi salvo: ' + await value(p, 'proj-status'));
		assert.strictEqual(args.output, OUTPUT + SUB);
		assert.strictEqual(args.outputCreate, true);
		await p.context().close();
	});

	await check('editor: o output escolhido à mão não muda com a subpasta', async () => {
		const p = await open(browser, 'projetista.html?mock=saved');
		const hand = '/Volumes/OUT/OUTRA PASTA';

		await type(p, '#ed-atracao', 'fim de ano');
		await p.press('#ed-atracao', 'Tab');
		await p.waitForTimeout(1200);
		await p.evaluate((path) => {
			window.PAD_BRIDGE.pickFolder = () => path;
		}, hand);
		await p.click('#ed-output-pick');
		await p.click('#ed-atracao');
		await p.press('#ed-atracao', 'End');
		await p.type('#ed-atracao', SUB, { delay: 15 });
		await p.waitForTimeout(1400);
		await p.press('#ed-atracao', 'Enter');
		await p.waitForTimeout(1200);
		assert.strictEqual(await value(p, 'ed-root'), PASTA + SUB);
		assert.strictEqual(await value(p, 'ed-output'), hand);
		await p.context().close();
	});

	// a atração nova no chip FIM DE ANO; com sub, a subpasta pela barra e o Enter. → o output do cartão e o do criar
	async function novaAtracao(name, sub, tipos) {
		const p = await open(browser, 'projetista.html?mock', tipos || TIPOS_ATR);

		await type(p, '#claq', name);
		await p.locator('#atr-list .tipo-chip', { hasText: 'FIM DE ANO' }).click();
		await p.waitForTimeout(1200);
		if (sub) {
			await p.click('#claq');
			await p.press('#claq', 'End');
			await p.type('#claq', '/' + sub, { delay: 15 });
			await p.waitForTimeout(1400);
			await p.press('#claq', 'Enter');
			await p.waitForTimeout(1400);
		}

		const card = await value(p, 'out-card-path');

		await p.evaluate(() => {
			window.PAD_MOCK_CREATE = null;
		});
		await p.click('#criar-go');
		await p.waitForTimeout(800);

		const args = await p.evaluate(() => window.PAD_MOCK_CREATE);

		await p.context().close();
		assert.ok(args, 'o projeto não foi criado');

		return { card: card, output: args.output };
	}

	await check('o tipo sem a {atracao} no output: o output leva a pasta da atração nova', async () => {
		const res = await novaAtracao('retrospectiva 2026');

		assert.deepStrictEqual(res, { card: OUTPUT + SUB, output: OUTPUT + SUB });
	});

	await check('o tipo sem a {atracao} no output: a atração e a subpasta no output', async () => {
		const res = await novaAtracao('retrospectiva 2026', 'bastidores');

		assert.deepStrictEqual(res, { card: OUTPUT + SUB + '/BASTIDORES', output: OUTPUT + SUB + '/BASTIDORES' });
	});

	await check('duas atrações com uma subpasta de mesmo nome não caem na mesma pasta de output', async () => {
		const a = await novaAtracao('retrospectiva 2026', 'bastidores');
		const b = await novaAtracao('atracao teste', 'bastidores');

		assert.strictEqual(b.output, OUTPUT + '/ATRACAO TESTE/BASTIDORES');
		assert.notStrictEqual(a.output, b.output);
	});

	await check('o output sem o {ano} do caminho: o output leva o ano e a pasta da atração', async () => {
		const res = await novaAtracao('retrospectiva 2026', '', TIPOS_SEM_ANO);

		assert.deepStrictEqual(res, { card: OUTPUT + SUB, output: OUTPUT + SUB });
	});

	await browser.close();
	console.log('\noutput da subpasta: ' + passed + ' casos passaram.');
	if (failed.length) {
		console.log(failed.length + ' falharam:\n  ' + failed.join('\n  '));
		process.exit(1);
	}
})().catch((err) => {
	console.error('✗ ' + err.message);
	process.exit(1);
});
