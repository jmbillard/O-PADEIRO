/*

---------------------------------------------------------------
> O PRODUTOR: exportar, o conflito por seção e o rascunho
---------------------------------------------------------------

Os casos da janela de configuração, no navegador com o mock-host.js (não é o After de verdade):

  - exportar a configuração da equipe: o nome sugerido, o aviso, o que fica de fora e o erro.

  NODE_PATH=$(npm root -g) node extension/scripts/test-janela-de-configuracao.js [filtro do nome]

*/

const assert = require('assert');
const { chromium } = require('playwright');
const { CLIENT, prepareContext } = require('./ui-states');

const filtro = process.argv[2] ? new RegExp(process.argv[2]) : null;
let passed = 0;
let failed = 0;

async function check(name, fn) {
	if (filtro && !filtro.test(name)) return;

	try {
		await fn();
		passed++;
		console.log('✓ ' + name);
	} catch (err) {
		failed++;
		console.log('✗ ' + name + '\n    ' + String(err && err.message ? err.message : err).split('\n').slice(0, 6).join('\n    '));
	}
}

async function contexto(browser, init) {
	const context = await browser.newContext({ viewport: { width: 940, height: 700 }, reducedMotion: 'reduce' });

	// nada sai para a internet (os ícones dos links)
	await context.route(/^https?:/, (r) => r.abort());
	await prepareContext(context);
	if (init) await context.addInitScript(init);

	return context;
}

async function abrir(context, query) {
	const page = await context.newPage();

	page.erros = [];
	page.on('pageerror', (e) => page.erros.push(e.message));
	await page.goto(CLIENT + 'productions.html?' + (query || 'mock'));
	await page.waitForFunction(() => window.PAD_JANELA_DE_CONFIGURACAO && PAD_JANELA_DE_CONFIGURACAO.state.available !== undefined);
	await page.waitForTimeout(400);

	return page;
}

const aba = async (page, nome) => {
	await page.click('.tab[data-tab="' + nome + '"]');
	await page.waitForTimeout(100);
};
const aviso = (page) => page.$eval('#toast', (e) => (e.hidden ? '' : (/is-(\w+)/.exec(e.className) || ['', ''])[1] + ': ' + e.querySelector('.toast-text').textContent));

(async () => {
	const browser = await chromium.launch();

	try {
		await check('exportar: o nome com a data, o aviso dos webhooks e as alterações não salvas de fora', async () => {
			const c = await contexto(browser);
			const page = await abrir(c);

			await page.evaluate(() => {
				PAD_BRIDGE.pickSaveFile = (title, name, ext) => {
					window.PEDIDO = { title, name, ext };

					return window.CANCELA ? null : '/Users/x/Desktop/' + name;
				};
			});
			await page.click('#app-menu summary');
			await page.click('#menu-exportar');
			await page.waitForTimeout(300);

			const d = new Date();
			const nome = 'O_PADEIRO_config_' + d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2) + '.json';

			assert.strictEqual((await page.evaluate(() => window.PEDIDO)).name, nome);
			assert.strictEqual(await aviso(page), 'success: configuração da equipe exportada: ' + nome + '. leva os endereços dos webhooks: guarde só na rede da equipe.');
			assert.strictEqual(await page.$eval('#app-menu', (e) => e.open), false, 'o menu continuou aberto');

			await page.locator('#list input').first().fill('MUDADA');
			await page.click('#app-menu summary');
			await page.click('#menu-exportar');
			await page.waitForTimeout(300);
			assert.ok(/as alterações não salvas ficaram de fora/.test(await aviso(page)), await aviso(page));

			await page.click('.toast-close');
			await page.evaluate(() => { window.CANCELA = true; });
			await page.click('#app-menu summary');
			await page.click('#menu-exportar');
			await page.waitForTimeout(300);
			assert.strictEqual(await aviso(page), '', 'cancelar não diz nada');
			assert.deepStrictEqual(page.erros, []);
			await c.close();
		});
	} finally {
		await browser.close();
	}

	console.log('\nO PRODUTOR: ' + passed + ' casos passaram' + (failed ? ', ' + failed + ' falharam.' : '.'));
	process.exit(failed ? 1 : 0);
})();
