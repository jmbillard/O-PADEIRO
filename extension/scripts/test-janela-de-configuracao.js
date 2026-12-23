/*

---------------------------------------------------------------
> O PRODUTOR: exportar, o conflito por seção e o rascunho
---------------------------------------------------------------

Os casos da janela de configuração, no navegador com o mock-host.js (não é o After de verdade):

  - exportar a configuração da equipe: o nome sugerido, o aviso, o que fica de fora e o erro;
  - o foco ao salvar: quem salva pelo teclado continua digitando onde estava, e nada do que digitou se perde;
  - o conflito por seção: outra pessoa salvou antes. as outras seções são salvas, e a pessoa escolhe a versão da que as
    duas mudaram;
  - o rascunho: o que não foi salvo volta na próxima abertura, só para o mesmo arquivo da equipe, e some ao salvar ou
    descartar; sem lugar para guardar, a janela avisa; duas janelas não apagam o rascunho uma da outra;
  - o prefixo dos formatos do renomear cabe no campo no tamanho mínimo da janela.

  NODE_PATH=$(npm root -g) node extension/scripts/test-janela-de-configuracao.js [filtro do nome]

*/

const assert = require('assert');
const { chromium } = require('playwright');
const path = require('path');
const { prepareContext } = require('./ui-states');

const EXTENSAO = path.join(__dirname, '..');
const ORIGEM = 'http://painel.exemplo/'; // só no navegador do teste: nada sai para a rede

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
		console.log('✗ ' + name + '\n    ' + String(err && err.message ? err.message : err).split('\n').slice(0, 14).join('\n    '));
	}
}

async function contexto(browser, init) {
	const context = await browser.newContext({ viewport: { width: 940, height: 700 }, reducedMotion: 'reduce' });

	// nada sai para a internet (os ícones dos links)
	await context.route(/^https?:/, (r) => r.abort());
	await prepareContext(context);
	if (init) await context.addInitScript(init);

	// os arquivos do painel numa origem de verdade: em file:// o Chromium novo às vezes zera o localStorage ao recarregar
	// e o separa entre duas janelas (o 88, o do After 2022, não)
	await context.route(ORIGEM + '**', (route) => route.fulfill({ path: path.join(EXTENSAO, decodeURIComponent(new URL(route.request().url()).pathname)) }));

	return context;
}

async function abrir(context, query) {
	const page = await context.newPage();

	page.erros = [];
	page.on('pageerror', (e) => page.erros.push(e.message));
	await page.goto(ORIGEM + 'client/productions.html?' + (query || 'mock'));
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

		// os rascunhos guardados neste computador
		const rascunhos = (page) => page.evaluate(() => Object.keys(localStorage).filter((k) => /^pad\.configuracao\.rascunho\./.test(k)).map((k) => JSON.parse(localStorage.getItem(k))));
		const reabrir = async (page) => {
			await page.waitForTimeout(500); // o rascunho espera a última mudança
			await page.reload();
			await page.waitForFunction(() => window.PAD_JANELA_DE_CONFIGURACAO && PAD_JANELA_DE_CONFIGURACAO.state.available !== undefined);
			await page.waitForTimeout(500);
		};
		const mudarDuas = async (page) => {
			await aba(page, 'search');
			await page.fill('#search-webhook', 'https://n8n.exemplo.com/webhook/minha');
			await aba(page, 'rename');
			await page.fill('#rename-sep', ' + ');
		};
		const botao = async (page, nome) => {
			await page.click('#sec-aviso button:text-is("' + nome + '")');
			await page.waitForTimeout(150);
		};

		await check('rascunho: fechar sem salvar, reabrir e recuperar; some ao salvar e não volta', async () => {
			const c = await contexto(browser);
			const page = await abrir(c);

			await mudarDuas(page);

			await page.keyboard.type(' '); // fecha logo depois da última tecla
			await page.reload();
			await page.waitForTimeout(1200);

			assert.ok(/^rascunho de hoje, \d\d:\d\d · RENOMEAR e BUSCAR mudaram e não foram salvas$/.test(await faixa(page)), await faixa(page));
			assert.deepStrictEqual(await pontos(page), [], 'nada foi posto na janela sem a pessoa pedir');
			await botao(page, 'recuperar');
			assert.strictEqual(await aviso(page), 'success: rascunho recuperado: RENOMEAR e BUSCAR. confira e salve no disquete.');
			assert.deepStrictEqual([await pontos(page), await faixa(page), await separador(page), await page.inputValue('#search-webhook')], [['rename', 'search'], '', ' +  ', 'https://n8n.exemplo.com/webhook/minha']);
			assert.strictEqual((await rascunhos(page)).length, 1, 'o recuperado continua guardado até salvar');

			await page.fill('#rename-sep', ' + ');
			await salvar(page);
			assert.deepStrictEqual([(await naRede(page)).rename.separator, await rascunhos(page)], [' + ', []]);
			await reabrir(page);
			assert.deepStrictEqual([await faixa(page), await pontos(page)], ['', []]);
			assert.deepStrictEqual(page.erros, []);
			await c.close();
		});

		await check('rascunho: descartar pede o segundo clique, some e não volta; recarregar também descarta', async () => {
			const c = await contexto(browser);
			const page = await abrir(c);

			await mudarDuas(page);
			await reabrir(page);
			await botao(page, 'descartar');
			assert.ok(await faixa(page), 'um clique só já descartou');
			assert.ok(/clique de novo/.test(await aviso(page)), await aviso(page));
			await page.waitForTimeout(500);
			await botao(page, 'descartar');
			assert.deepStrictEqual([await faixa(page), await rascunhos(page)], ['', []]);
			await reabrir(page);
			assert.strictEqual(await faixa(page), '');

			await mudarDuas(page);
			await page.waitForTimeout(500);
			assert.strictEqual((await rascunhos(page)).length, 1);
			await page.click('#btn-reload');
			await page.waitForTimeout(500);
			await page.click('#btn-reload');
			await page.waitForTimeout(700);
			assert.deepStrictEqual([await faixa(page), await rascunhos(page), await pontos(page)], ['', [], []]);
			await c.close();
		});

		await check('rascunho: voltar ao que estava apaga o rascunho; o que é deste computador e a chave de acesso nunca entram', async () => {
			const c = await contexto(browser);
			const page = await abrir(c);

			await page.evaluate(() => localStorage.setItem('pad.mock.arquivo.computador_promeiro.json', JSON.stringify({ CHAVE: { chave: 'segredo' } })));
			await aba(page, 'deste-computador');
			await page.fill('#deste-computador-designer', 'ZZZ');
			await aba(page, 'rename');

			const antes = await separador(page);

			await page.fill('#rename-sep', ' + ');
			await page.waitForTimeout(500);

			const l = await rascunhos(page);

			assert.deepStrictEqual([l.length, Object.keys(l[0].minhas), Object.keys(l[0].base)], [1, ['rename'], ['rename']]);
			assert.ok(!/segredo|ZZZ/.test(JSON.stringify(l)));
			await page.fill('#rename-sep', antes);
			await page.waitForTimeout(500);
			assert.deepStrictEqual(await rascunhos(page), []);
			await c.close();
		});

		await check('rascunho: não é oferecido para o arquivo de outra equipe, e continua guardado para o dele', async () => {
			const c = await contexto(browser);
			const page = await abrir(c);

			await mudarDuas(page);
			await page.waitForTimeout(500);
			await page.evaluate(() => {
				Object.keys(localStorage).filter((k) => /rascunho/.test(k)).forEach((k) => {
					const r = JSON.parse(localStorage.getItem(k));

					localStorage.removeItem(k);
					r.equipe = 'rede:outro/share/o_padeiro_global_config.json/';
					localStorage.setItem('pad.configuracao.rascunho.outra', JSON.stringify(r));
				});
				PAD_JANELA_DE_CONFIGURACAO.state.base = null; // a janela fecha sem guardar de novo
			});
			await reabrir(page);
			assert.strictEqual(await faixa(page), '');
			await mudarDuas(page);
			await salvar(page);
			assert.strictEqual((await rascunhos(page)).length, 1, 'o da outra equipe sumiu');
			await c.close();
		});

		await check('rascunho antigo e a rede mudou: a seção que só esta pessoa mudou volta; a outra pede a versão', async () => {
			const c = await contexto(browser);
			const page = await abrir(c);

			await mudarDuas(page);
			await page.waitForTimeout(500);
			await outraPessoa(page, (r) => ({ rename: Object.assign(r.rename, { separator: ' _ ' }) }));
			await reabrir(page);
			await botao(page, 'recuperar');
			assert.ok(/RENOMEAR mudou na rede: escolha a versão/.test(await aviso(page)), await aviso(page));
			assert.deepStrictEqual(await pontos(page), ['rename!', 'search']);
			assert.deepStrictEqual([await versao(page), await separador(page)], ['a minha', ' + ']);
			await salvar(page);
			assert.strictEqual((await naRede(page)).rename.separator, ' _ ', 'gravou por cima sem a escolha');
			assert.strictEqual((await rascunhos(page)).length, 1, 'a minha, à espera da escolha, saiu do rascunho');

			// fecha sem escolher: a minha volta outra vez, e ainda pede a escolha
			await reabrir(page);
			await botao(page, 'recuperar');
			assert.deepStrictEqual(await pontos(page), ['rename!']);
			await escolher(page, 'a minha');
			await salvar(page);
			assert.deepStrictEqual([(await naRede(page)).rename.separator, await rascunhos(page)], [' + ', []]);
			await c.close();
		});

		await check('rascunho: a janela fechou durante o salvar, e o que foi salvo não volta como rascunho', async () => {
			const c = await contexto(browser);
			const page = await abrir(c);

			await mudarDuas(page);
			await page.waitForTimeout(500);

			const guardado = await page.evaluate(() => Object.keys(localStorage).filter((k) => /rascunho/.test(k)).map((k) => [k, localStorage.getItem(k)])[0]);

			await salvar(page);
			await page.evaluate((g) => localStorage.setItem('pad.configuracao.rascunho.fechada', g[1]), guardado);
			await reabrir(page);
			assert.deepStrictEqual([await faixa(page), await rascunhos(page)], ['', []]);
			await c.close();
		});

		await check('rascunho: recuperar não passa por cima do que já foi digitado nesta abertura', async () => {
			const c = await contexto(browser);
			const page = await abrir(c);

			await mudarDuas(page);
			await reabrir(page);
			await aba(page, 'rename');
			await page.fill('#rename-sep', ' # ');
			await botao(page, 'recuperar');
			assert.deepStrictEqual([await separador(page), await page.inputValue('#search-webhook')], [' # ', 'https://n8n.exemplo.com/webhook/minha']);
			assert.ok(/^rascunho de .* · RENOMEAR mudou e não foi salva$/.test(await faixa(page)), 'o que não voltou continua no rascunho: ' + await faixa(page));
			await salvar(page);
			await reabrir(page);
			await botao(page, 'recuperar');
			assert.deepStrictEqual([await pontos(page), await separador(page)], [['rename!'], ' + ']);
			await c.close();
		});

		await check('rascunho: sem lugar para guardar (cheio ou bloqueado), avisa uma vez e a janela continua', async () => {
			const c = await contexto(browser, () => {
				const set = Storage.prototype.setItem;

				Storage.prototype.setItem = function (k) {
					if (/rascunho/.test(k) && !window.LIVRE) throw new DOMException('cheio', 'QuotaExceededError');

					return set.apply(this, arguments);
				};
			});
			const page = await abrir(c);

			await aba(page, 'rename');
			await page.fill('#rename-sep', ' + ');
			await page.waitForTimeout(500);
			assert.ok(/^error: o rascunho não pôde ser guardado.* · PAD_186$/.test(await aviso(page)), await aviso(page));
			await page.click('.toast-close');
			await page.fill('#rename-sep', ' # ');
			await page.waitForTimeout(500);
			assert.strictEqual(await aviso(page), '', 'avisou de novo');
			await page.evaluate(() => { window.PAD_MOCK_SEM_REDE = true; });
			await salvar(page);
			assert.ok(!/rascunho/.test(await aviso(page)), 'diz que guardou: ' + await aviso(page));
			await page.evaluate(() => { window.PAD_MOCK_SEM_REDE = false; });
			await salvar(page);
			assert.strictEqual((await naRede(page)).rename.separator, ' # ');
			await c.close();

			// nem para ler
			const b = await contexto(browser, () => {
				Object.defineProperty(window, 'PAD_SEM_RASCUNHO', { value: 1 });
				Storage.prototype.key = () => { throw new DOMException('bloqueado', 'SecurityError'); };
			});
			const p2 = await abrir(b);

			assert.deepStrictEqual([await faixa(p2), p2.erros], ['', []]);
			await b.close();
		});

		await check('rascunho estragado, de outro formato ou sem seções: a janela abre sem oferecer nada', async () => {
			const c = await contexto(browser, () => {
				['{', 'null', '[]', '{"v":1}', '{"v":1,"equipe":"x","minhas":null,"base":null}', '{"v":99,"equipe":"x"}'].forEach((t, i) => localStorage.setItem('pad.configuracao.rascunho.r' + i, t));
			});
			const page = await abrir(c);

			assert.deepStrictEqual([await faixa(page), page.erros], ['', []]);
			await c.close();
		});

		await check('rascunho: duas janelas abertas: salvar ou descartar numa não apaga o que a outra tem na tela', async () => {
			const c = await contexto(browser);
			const a = await abrir(c);
			// aberta pela outra: as duas no mesmo processo, em que o localStorage do file:// é um só
			const [b] = await Promise.all([c.waitForEvent('page'), a.evaluate(() => { window.open(location.href); })]);

			await b.waitForFunction(() => window.PAD_JANELA_DE_CONFIGURACAO && PAD_JANELA_DE_CONFIGURACAO.state.base);
			await aba(a, 'rename');
			await a.fill('#rename-sep', ' + ');
			await a.waitForTimeout(600);
			await aba(b, 'search');
			await b.fill('#search-webhook', 'https://n8n.exemplo.com/webhook/minha');
			await a.waitForFunction(() => Object.keys(localStorage).filter((k) => /rascunho/.test(k)).length === 2, null, { polling: 200 });

			// o de A apagado por fora (outra janela descartou): A, ainda com a mudança na tela, guarda de novo
			await b.evaluate(() => Object.keys(localStorage).filter((k) => /rascunho/.test(k) && /"rename"/.test(localStorage.getItem(k))).forEach((k) => localStorage.removeItem(k)));
			await b.waitForFunction(() => Object.keys(localStorage).some((k) => /rascunho/.test(k) && /"rename"/.test(localStorage.getItem(k))), null, { polling: 200, timeout: 10000 });

			await b.bringToFront();
			await salvar(b);
			await b.waitForTimeout(500);
			assert.deepStrictEqual((await rascunhos(b)).map((r) => Object.keys(r.minhas)), [['rename']]);
			await c.close();
		});

		await check('rascunho: sem a rede ao salvar, ele fica, e o aviso diz', async () => {
			const c = await contexto(browser);
			const page = await abrir(c);

			await mudarDuas(page);
			await page.evaluate(() => { window.PAD_MOCK_SEM_REDE = true; });
			await salvar(page);
			assert.strictEqual(await aviso(page), 'error: sem a rede: nada foi salvo na equipe. o rascunho ficou neste computador · PAD_185');
			await reabrir(page);
			assert.ok(/RENOMEAR e BUSCAR/.test(await faixa(page)), await faixa(page));
			await c.close();
		});

		await check('rascunho: ligar o modo local (que lê a configuração de novo) com a equipe por salvar não perde nada', async () => {
			const c = await contexto(browser);
			const page = await abrir(c);

			await mudarDuas(page);
			await aba(page, 'deste-computador');
			await page.click('label:has(#deste-computador-local)');
			await page.waitForTimeout(2500);
			assert.ok(/RENOMEAR e BUSCAR/.test(await faixa(page)) || (await pontos(page)).length === 2, 'a faixa: ' + await faixa(page) + ' os pontos: ' + await pontos(page));
			await c.close();
		});

		await check('carregar a lista de um arquivo, com a lista mudada e não salva, pede o segundo clique', async () => {
			const c = await contexto(browser);
			const page = await abrir(c);

			await page.evaluate(() => { PAD_BRIDGE.pickFile = () => { window.PEDIU = (window.PEDIU || 0) + 1; return null; }; });
			await page.locator('#list .prod-row input').first().fill('MUDADA');
			await page.click('#btn-carregar');
			assert.strictEqual(await page.evaluate(() => window.PEDIU || 0), 0);
			assert.ok(/clique de novo/.test(await aviso(page)), await aviso(page));
			await page.waitForTimeout(500);
			await page.click('#btn-carregar');
			assert.strictEqual(await page.evaluate(() => window.PEDIU), 1);
			await c.close();
		});

		await check('renomear: os prefixos cabem no campo em 940 × 700', async () => {
			const c = await contexto(browser);
			const page = await abrir(c);

			await aba(page, 'rename');

			const cortados = await page.$$eval('.rename-prefix', (l) => l.filter((e) => e.scrollWidth > e.clientWidth).map((e) => e.value + ' ' + e.scrollWidth + '/' + e.clientWidth));

			assert.deepStrictEqual(cortados, []);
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
