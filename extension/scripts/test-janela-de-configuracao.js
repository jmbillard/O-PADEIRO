/*

---------------------------------------------------------------
> O PRODUTOR: exportar, o conflito por seção e o rascunho
---------------------------------------------------------------

Os casos da janela de configuração, no navegador com o mock-host.js (não é o After de verdade):

  - exportar a configuração da equipe: o nome sugerido, o aviso, o que fica de fora e o erro;
  - o foco ao salvar: quem salva pelo teclado continua digitando onde estava, e nada do que digitou se perde;
  - o conflito por seção: outra pessoa salvou antes. as outras seções são salvas, e a pessoa escolhe a versão da que as
    duas mudaram.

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

// outra pessoa salva na rede: muda({ seções lidas }) → as que ela grava (direto no host de mentira, sem a janela dela)
async function outraPessoa(page, muda) {
	const res = await page.evaluate(async (fn) => {
		const lido = JSON.parse(JSON.stringify(await PAD_MOCK_HOST.call('configuracaoDaEquipe', {})));
		const secoes = eval('(' + fn + ')')(JSON.parse(JSON.stringify(lido)));

		return PAD_MOCK_HOST.call('saveConfiguracaoDaEquipe', { secoes, base: lido });
	}, String(muda));

	assert.deepStrictEqual(res.conflitos, [], 'a outra pessoa não salvou');
}

const naRede = (page) => page.evaluate(() => PAD_MOCK_HOST.call('configuracaoDaEquipe', {}));
const salvar = async (page) => {
	await page.keyboard.press('Control+s');
	await salvou(page);
};
// espera o salvar em andamento acabar
const salvou = async (page) => {
	await page.waitForTimeout(50);
	await page.waitForFunction(() => !document.getElementById('btn-save').disabled);
	await page.waitForTimeout(50);
};
const separador = (page) => page.inputValue('#rename-sep');
// o que a faixa diz (o conflito ou o rascunho), a versão marcada e os pontos das abas
const faixa = (page) => page.$eval('#sec-aviso', (e) => (e.hidden ? '' : e.querySelector('span').textContent));
const versao = (page) => page.$eval('#sec-aviso', (e) => (e.querySelector('.sec-escolha .is-on') || {}).textContent || '');
const escolher = async (page, nome) => {
	await page.click('#sec-aviso .sec-escolha button:text-is("' + nome + '")');
	await page.waitForTimeout(100);
};
const pontos = (page) => page.$$eval('.tab-ponto', (l) => l.filter((e) => !e.hidden).map((e) => e.closest('.tab').getAttribute('data-tab') + (e.classList.contains('is-warn') ? '!' : '')).sort());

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
			await page.waitForTimeout(700);

			const d = new Date();
			const nome = 'O_PADEIRO_config_' + d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2) + '.json';

			assert.strictEqual((await page.evaluate(() => window.PEDIDO)).name, nome);
			assert.strictEqual(await aviso(page), 'success: configuração da equipe exportada: ' + nome + '. leva os endereços dos webhooks: guarde só na rede da equipe.');
			assert.strictEqual(await page.$eval('#app-menu', (e) => e.open), false, 'o menu continuou aberto');

			await page.locator('#list input').first().fill('MUDADA');
			await page.click('#app-menu summary');
			await page.click('#menu-exportar');
			await page.waitForTimeout(700);
			assert.ok(/as alterações não salvas ficaram de fora/.test(await aviso(page)), await aviso(page));

			await page.click('.toast-close');
			await page.evaluate(() => { window.CANCELA = true; });
			await page.click('#app-menu summary');
			await page.click('#menu-exportar');
			await page.waitForTimeout(700);
			assert.strictEqual(await aviso(page), '', 'cancelar não diz nada');
			assert.deepStrictEqual(page.erros, []);
			await c.close();
		});
		await check('foco: Ctrl+S no meio da digitação: o foco, o cursor e o que veio depois ficam no campo, e nada se perde', async () => {
			const c = await contexto(browser);
			const page = await abrir(c);
			const campos = [['tipos-de-projeto', '[aria-label="nome do tipo de projeto 1"]'], ['prods', '#list .prod-row input'], ['links', '#link-list .link-row input'], ['rename', '.rename-prefix'], ['search', '[aria-label="nome do caminho fixo 1"]'], ['fonts', '#fonts-bank'], ['network', '#drive-list .cfg-path input']];

			for (const [tab, sel] of campos) {
				await aba(page, tab);

				const campo = page.locator(sel).first();

				await campo.click();
				await page.keyboard.press('End');
				await page.keyboard.press('ArrowLeft');

				const antes = await campo.inputValue();

				await page.keyboard.type('q');
				await page.keyboard.press('Control+s');
				await page.keyboard.type('w'); // durante o salvar
				await salvou(page);
				await page.keyboard.type('k'); // depois
				await page.waitForTimeout(100);
				assert.strictEqual(await campo.inputValue(), antes.slice(0, -1) + 'qwk' + antes.slice(-1), tab);
				assert.ok((await pontos(page)).includes(tab), tab + ': o que foi digitado durante o salvar parece salvo: ' + await pontos(page));
			}

			await salvar(page);
			assert.deepStrictEqual(await pontos(page), [], 'os pontos, depois de salvar tudo');

			const rede = await naRede(page);

			assert.ok(/QWK.$/i.test(rede.rename.formatos[0].prefix) && /qwk.$/i.test(rede.productions[0].name) && /qwk.$/i.test(rede.links[0].name), 'na rede: ' + JSON.stringify([rede.rename.formatos[0], rede.productions[0].name, rede.links[0].name]));
			assert.deepStrictEqual(page.erros, []);
			await c.close();
		});

		await check('foco: o que é deste computador salva sozinho sem tirar o foco nem o que foi digitado no meio', async () => {
			const c = await contexto(browser);
			const page = await abrir(c);

			await aba(page, 'links');

			const nome = page.locator('#links-deste-computador-list input').first();

			await nome.click();
			await page.keyboard.press('End');
			await page.keyboard.type('a');
			await page.waitForTimeout(1500);
			await page.keyboard.type('b');
			assert.ok(/ab$/.test(await nome.inputValue()), await nome.inputValue());
			await page.waitForTimeout(1500);
			assert.ok(/ab$/.test((await page.evaluate(() => PAD_MOCK_HOST.call('linksDesteComputador', {}))).links[0].name));
			await c.close();
		});

		await check('conflito: a seção que só esta pessoa mudou é salva; a que as duas mudaram espera a escolha', async () => {
			const c = await contexto(browser);
			const page = await abrir(c);

			await aba(page, 'rename');
			await page.fill('#rename-sep', ' + ');
			await aba(page, 'search');
			await page.fill('#search-webhook', 'https://n8n.exemplo.com/webhook/minha');
			await outraPessoa(page, (r) => ({ rename: Object.assign(r.rename, { separator: ' _ ' }), links: [{ name: 'dela', url: 'https://dela.exemplo.com', icon: '' }] }));
			assert.deepStrictEqual(await pontos(page), ['rename', 'search']);
			await salvar(page);

			assert.strictEqual(await aviso(page), 'success: salvo: BUSCAR. falta escolher a versão de RENOMEAR.');
			assert.deepStrictEqual(await pontos(page), ['rename!']);
			assert.strictEqual(await faixa(page), '', 'a faixa só na aba do conflito');

			let rede = await naRede(page);

			assert.deepStrictEqual([rede.rename.separator, rede.search.url, rede.links[0].name], [' _ ', 'https://n8n.exemplo.com/webhook/minha', 'dela'], 'na rede');
			await aba(page, 'links');
			assert.strictEqual(await page.locator('#link-list input').first().inputValue(), 'dela', 'a mudança dela aparece');

			await aba(page, 'rename');
			assert.ok(/^RENOMEAR mudou na rede às \d\d:\d\d, depois que você abriu\. escolha a versão e salve de novo$/.test(await faixa(page)), await faixa(page));
			assert.deepStrictEqual([await versao(page), await separador(page)], ['a minha', ' + ']);

			// salvar sem escolher não grava por cima do que ela salvou
			await salvar(page);
			await salvar(page);
			assert.strictEqual((await naRede(page)).rename.separator, ' _ ', 'gravou sem a escolha');
			assert.ok(/falta escolher a versão de RENOMEAR/.test(await aviso(page)), await aviso(page));

			// vai e volta entre as versões sem perder a minha
			await escolher(page, 'a da rede');
			assert.deepStrictEqual([await versao(page), await separador(page)], ['a da rede', ' _ ']);
			await escolher(page, 'a minha');
			assert.deepStrictEqual([await versao(page), await separador(page)], ['a minha', ' + ']);
			await salvar(page);
			assert.strictEqual((await naRede(page)).rename.separator, ' + ');
			assert.deepStrictEqual([await pontos(page), await faixa(page)], [[], '']);
			assert.ok(/^success: salvo: da equipe/.test(await aviso(page)), await aviso(page));
			assert.deepStrictEqual(page.erros, []);
			await c.close();
		});

		await check('conflito: escolher a da rede não grava nada, e a rede que muda de novo pede outra escolha', async () => {
			const c = await contexto(browser);
			const page = await abrir(c);

			await aba(page, 'rename');
			await page.fill('#rename-sep', ' + ');
			await outraPessoa(page, (r) => ({ rename: Object.assign(r.rename, { separator: ' _ ' }) }));
			await salvar(page);
			await escolher(page, 'a minha');
			await outraPessoa(page, (r) => ({ rename: Object.assign(r.rename, { separator: ' # ' }) }));
			await salvar(page);
			assert.strictEqual((await naRede(page)).rename.separator, ' # ', 'gravou por cima da segunda mudança');
			assert.deepStrictEqual([await pontos(page), await separador(page)], [['rename!'], ' + ']);
			await escolher(page, 'a da rede');
			assert.strictEqual(await separador(page), ' # ');
			await salvar(page);
			assert.deepStrictEqual([await pontos(page), await faixa(page), await separador(page), (await naRede(page)).rename.separator], [[], '', ' # ', ' # ']);
			await c.close();
		});

		await check('conflito: editar em cima da versão da rede e salvar grava a edição', async () => {
			const c = await contexto(browser);
			const page = await abrir(c);

			await aba(page, 'rename');
			await page.fill('#rename-sep', ' + ');
			await outraPessoa(page, (r) => ({ rename: Object.assign(r.rename, { separator: ' _ ' }) }));
			await salvar(page);
			await escolher(page, 'a da rede');
			await page.fill('#rename-sep', ' _. ');
			await escolher(page, 'a minha');
			await escolher(page, 'a da rede');
			assert.strictEqual(await separador(page), ' _. ', 'a edição em cima da versão da rede se perdeu');
			await salvar(page);
			assert.strictEqual((await naRede(page)).rename.separator, ' _. ');
			assert.deepStrictEqual(await pontos(page), []);
			await c.close();
		});

		await check('conflito: duas seções da mesma aba (BUSCAR) escolhem juntas, e a lista de produções também entra na conta', async () => {
			const c = await contexto(browser);
			const page = await abrir(c);

			await page.locator('#list .prod-row input').first().fill('MINHA');
			await aba(page, 'search');
			await page.fill('#search-webhook', 'https://n8n.exemplo.com/webhook/minha');
			await page.fill('#search-promeiro', 'https://minha.exemplo.com');
			await outraPessoa(page, (r) => ({ search: Object.assign(r.search, { url: 'https://n8n.exemplo.com/webhook/dela' }), promeiro: { url: 'https://dela.exemplo.com' }, productions: r.productions.concat([{ name: 'DELA', icon: '', templatesPath: '//s/dela' }]) }));
			await salvar(page);
			assert.ok(/falta escolher a versão de TEMPLATES e BUSCAR\.$/.test(await aviso(page)), await aviso(page));
			assert.deepStrictEqual(await pontos(page), ['prods!', 'search!']);
			await escolher(page, 'a da rede');
			assert.deepStrictEqual([await page.inputValue('#search-webhook'), await page.inputValue('#search-promeiro')], ['https://n8n.exemplo.com/webhook/dela', 'https://dela.exemplo.com']);
			await salvar(page);
			assert.deepStrictEqual(await pontos(page), ['prods!']);
			await aba(page, 'prods');
			assert.strictEqual(await page.locator('#list .prod-row input').first().inputValue(), 'MINHA');
			await escolher(page, 'a da rede');
			assert.strictEqual(await page.locator('#list .prod-row').count(), (await naRede(page)).productions.length);
			await c.close();
		});

		await check('salvar sem a rede: nada foi salvo, e o que a pessoa mudou continua na tela', async () => {
			const c = await contexto(browser);
			const page = await abrir(c);

			await aba(page, 'rename');
			await page.fill('#rename-sep', ' + ');
			await page.evaluate(() => { window.PAD_MOCK_SEM_REDE = true; });
			await salvar(page);
			assert.ok(/^error: sem a rede: nada foi salvo na equipe.* · PAD_185$/.test(await aviso(page)), await aviso(page));
			assert.deepStrictEqual([await pontos(page), await separador(page)], [['rename'], ' + ']);
			await page.evaluate(() => { window.PAD_MOCK_SEM_REDE = false; });
			await salvar(page);
			assert.strictEqual((await naRede(page)).rename.separator, ' + ');
			await c.close();
		});

		await check('abrir e salvar sem mexer em nada não muda o que está na rede, em nenhuma seção', async () => {
			const c = await contexto(browser);
			const page = await abrir(c);
			const antes = JSON.stringify(await naRede(page));

			assert.deepStrictEqual(await pontos(page), []);
			// a volta completa de cada seção: o que a janela mostra, posto de novo, dá a mesma coisa
			const mudou = await page.evaluate(() => {
				const C = PAD_JANELA_DE_CONFIGURACAO;

				return C.CAMPOS.filter((campo) => {
					const v = JSON.stringify(C.valorDoCampo(campo));

					C.porNoCampo(campo, JSON.parse(v));

					return JSON.stringify(C.valorDoCampo(campo)) !== v;
				});
			});

			assert.deepStrictEqual(mudou, []);
			await salvar(page);
			assert.strictEqual(JSON.stringify(await naRede(page)), antes);
			await c.close();
		});
	} finally {
		await browser.close();
	}

	console.log('\nO PRODUTOR: ' + passed + ' casos passaram' + (failed ? ', ' + failed + ' falharam.' : '.'));
	process.exit(failed ? 1 : 0);
})();
