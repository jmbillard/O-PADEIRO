/*

---------------------------------------------------------------
> o JÁ NA PASTA d'O PROJETISTA: o .aep que já existe
---------------------------------------------------------------

O projeto novo com o nome de um .aep que já está na pasta de projetos fica marcado (Abrir projeto), mesmo com outra
caixa de letras (Retrospectiva 2026.aep para RETROSPECTIVA 2026): o macOS e o Windows não diferenciam, e o host
recusaria criar. "criar um novo em vez de abrir" pede ao host o … 2 (mode: increment). E as pastas que a leitura do
JÁ NA PASTA pelo Node deixa de fora (JUNK_FOLDER e junkName do painel): autosave, logs, a "X.aep Logs" do After e
NÃO VALE com ou sem acento.

No navegador, com o mock-host.js (a lista da pasta em window.PAD_MOCK_EXISTING): não é o After de verdade.

  NODE_PATH=$(npm root -g) node extension/scripts/test-ja-na-pasta.js

*/

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const { CLIENT, prepareContext } = require('./ui-states');

const TIPOS = { tipos: [{ name: 'FIM DE ANO', path: '/Volumes/VFX/INSTITUCIONAL/FIM DE ANO/{ano}/{atracao}', output: '/Volumes/OUT/INSTITUCIONAL/FIM DE ANO/{ano}', icon: 'presente' }] };
let passed = 0;

async function check(name, fn) {
	await fn();
	passed++;
	console.log('✓ ' + name);
}

async function open(browser, existing) {
	const context = await browser.newContext({ viewport: { width: 440, height: 840 } });

	await prepareContext(context);
	await context.addInitScript((a) => {
		localStorage.setItem('pad.mock.tiposDeProjeto', JSON.stringify(a.tipos));
		window.PAD_MOCK_EXISTING = a.existing;
	}, { tipos: TIPOS, existing: existing });

	const page = await context.newPage();

	await page.goto(CLIENT + 'projetista.html?mock');
	await page.waitForTimeout(1500);

	return page;
}

// a atração nova no chip FIM DE ANO, com o o que é
async function novaFimDeAno(page, name, what) {
	await page.click('#claq');
	await page.type('#claq', name, { delay: 15 });
	await page.waitForTimeout(1300);
	await page.locator('#atr-list .tipo-chip', { hasText: 'FIM DE ANO' }).click();
	await page.waitForTimeout(1200);
	if (what) {
		await page.type('#arq-what', what, { delay: 15 });
		await page.waitForTimeout(1000);
	}
}

const screen = (page) => page.evaluate(() => ({
	go: document.getElementById('criar-go').textContent,
	on: Array.prototype.map.call(document.querySelectorAll('#arq-files-list .wz-file.is-on .wz-file-name'), (e) => e.textContent)
}));

// a regra das pastas que a leitura pelo Node deixa de fora, tirada do painel: name → true (fica de fora)
function junkFolder() {
	const src = fs.readFileSync(path.join(__dirname, '..', 'client', 'js', 'projetista.js'), 'utf8');
	const start = src.indexOf('var JUNK_FOLDER');
	const end = src.indexOf('async function listAeps');
	const test = new Function('window', src.slice(start, end) + '; return function (n) { return JUNK_FOLDER.test(junkName(n)); };');

	return test({ PAD_PASTA_LIXO: require('../regras/pasta-lixo.js') });
}

(async () => {
	const browser = await chromium.launch();

	try {
		await check('o .aep com outra caixa de letras fica marcado: Abrir projeto', async () => {
			const page = await open(browser, [{ name: 'Retrospectiva 2026' }, { name: 'RETROSPECTIVA 2026 VINHETA' }]);

			await novaFimDeAno(page, 'retrospectiva 2026');
			assert.deepStrictEqual(await screen(page), { go: 'Abrir projeto', on: ['Retrospectiva 2026.aep'] });
			await page.context().close();
		});

		await check('com o o que é: Retrospectiva 2026 Vt.aep fica marcado', async () => {
			const page = await open(browser, [{ name: 'Retrospectiva 2026 Vt' }]);

			await novaFimDeAno(page, 'retrospectiva 2026', 'vt');
			assert.deepStrictEqual(await screen(page), { go: 'Abrir projeto', on: ['Retrospectiva 2026 Vt.aep'] });
			await page.context().close();
		});

		await check('"criar um novo em vez de abrir": o host cria o … 2 (mode: increment)', async () => {
			const page = await open(browser, [{ name: 'Retrospectiva 2026' }]);

			await novaFimDeAno(page, 'retrospectiva 2026');
			await page.click('.wz-files-new');
			await page.waitForTimeout(400);
			assert.strictEqual((await screen(page)).go, 'Criar projeto');
			await page.click('#criar-go');
			await page.waitForTimeout(1500);

			const sent = await page.evaluate(() => window.PAD_MOCK_CREATE || null);

			assert.ok(sent, 'o criar não chegou ao host');
			assert.strictEqual(sent.mode, 'increment');
			await page.context().close();
		});
	} finally {
		await browser.close();
	}

	await check('a leitura do JÁ NA PASTA deixa de fora autosave, logs, a "X.aep Logs" e NÃO VALE', async () => {
		const junk = junkFolder();
		const out = ['Adobe After Effects Auto-Save', 'RETROSPECTIVA 2026.aep Logs', 'Logs', 'NÃO VALE', 'NAO VALE', 'nao_vale', 'NÃO USAR', 'OLD', 'Sem título'];
		const stay = ['CHAMADAS', 'VERSOES', 'BLOG', 'CATALOGOS', 'NAO VALE A PENA'];

		out.forEach((n) => assert.ok(junk(n.normalize('NFC')), 'devia ficar de fora: ' + n));
		out.forEach((n) => assert.ok(junk(n.normalize('NFD')), 'devia ficar de fora (NFD, como no macOS): ' + n));
		stay.forEach((n) => assert.ok(!junk(n), 'devia entrar: ' + n));
	});

	console.log('\nJÁ NA PASTA: ' + passed + ' casos passaram.');
})().catch((err) => {
	console.error('✗ ' + (err && err.message ? err.message : err));
	process.exit(1);
});
