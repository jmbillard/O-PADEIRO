/*

---------------------------------------------------------------
> O ARQUIVISTA: parar no meio, o segundo clique, o caminho colado e o foco
---------------------------------------------------------------

Os casos da tela 7 (o Parar) e dos achados A1, A6, A8 e A9 da auditoria de uso, no navegador com o mock-host.js (não é
o After de verdade; o religar no projeto aberto só o After confirma):

  - A1: o segundo clique do Renomear não vale no clique duplo, nem no Ctrl+Enter apertado duas vezes, nem na tecla
    presa (e.repeat); uma pausa depois, o segundo clique renomeia;
  - A6: o caminho colado com aspas (duplas ou simples) e espaços nas pontas vale como o caminho sem elas;
  - A8: renomeando, a seta de voltar some, o desfazer, a pasta, as chaves, os filtros e as linhas ficam travados; o
    Enter na pasta não lê outra no meio;
  - tela 7: o botão principal vira Parar; um clique no primeiro instante não para (o clique duplo no Confirmar); o
    Parar termina o lote em andamento e para ("Parando…"); o que foi renomeado é religado no projeto de uma vez, também
    quando para; a tela diz quantos foram e quantos faltam; Renomear: N continua e o desfazer volta os que foram;
  - tela 7 (erro no meio): a mesma tela, com o motivo, e o religar dos que foram;
  - A9: depois de renomear, parar ou desfazer, o foco volta ao botão de onde saiu (nunca fica no body); numa linha, volta
    para o mesmo arquivo, mesmo que ele mude de lugar;
  - o Enter preso não atravessa a confirmação; os cliques aflitos no Parar param; desfazendo, a janela trava igual.

O que acontece com os arquivos e os itens do projeto (a rede caindo, continuar, desfazer): test-arquivista-no-host.js.

  NODE_PATH=$(npm root -g) node extension/scripts/test-arquivista.js

*/

const assert = require('assert');
const { chromium } = require('playwright');
const { CLIENT, prepareContext } = require('./ui-states');

let passed = 0;
let failed = 0;

async function check(name, fn) {
	try {
		await fn();
		passed++;
		console.log('✓ ' + name);
	} catch (err) {
		failed++;
		console.log('✗ ' + name + '\n    ' + String(err && err.message ? err.message : err).split('\n').join('\n    '));
	}
}

const PASTA = '/Volumes/VFX/SHOWS/PREMIO MULTISHOW/2026/_serviço';
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// cem arquivos que mudam de nome (um em cada oito é usado no projeto aberto): a mesma pasta da tela 7 do mockup
function cem() {
	const n = ['convidado', 'abertura', 'fundo palco', 'tarja_nome', 'crédito_final', 'vinheta'];

	window.PAD_MOCK_FILES = Array.from({ length: 100 }, (_, i) => ({ dir: '', name: '_' + n[i % 6] + '_' + String(i + 1).padStart(3, '0'), ext: i % 5 ? 'mov' : 'png', kind: 'file', use: i % 8 === 0 }));
}

// opts: lento (ms por lote do filesRename e pelo filesUndo), falhaNoLote (o lote que lança, contando de 1)
async function abrir(browser, opts) {
	const o = opts || {};
	const context = await browser.newContext({ viewport: { width: 720, height: 720 } });

	await prepareContext(context);
	await context.addInitScript(cem);

	const page = await context.newPage();

	page.setDefaultTimeout(8000);
	page.erros = [];
	page.on('pageerror', (e) => page.erros.push(e.message));
	await page.goto(CLIENT + 'files.html?mock');
	await page.waitForTimeout(900);
	await page.evaluate((o) => {
		const real = window.PAD_MOCK_HOST.call;

		window.CHAMADAS = [];
		window.LOTES = 0;
		window.PAD_MOCK_HOST.call = async function (method, args) {
			window.CHAMADAS.push({ method, args: JSON.parse(JSON.stringify(args || {})) });
			if (method === 'filesRename') {
				window.LOTES++;
				if (o.lento) await new Promise((r) => setTimeout(r, o.lento));
				if (o.falhaNoLote && window.LOTES === o.falhaNoLote) throw new Error('#PAD_058 - a rede caiu');
			}

			if (method === 'filesUndo' && o.lento) await new Promise((r) => setTimeout(r, o.lento));

			return real.call(this, method, args);
		};
	}, { lento: o.lento || 0, falhaNoLote: o.falhaNoLote || 0 });
	await page.fill('#fl-path', o.caminho || PASTA);
	await page.press('#fl-path', 'Enter');
	await page.waitForSelector('.fl-row');
	await page.waitForTimeout(200);

	return page;
}

const chamadas = (page, method) => page.evaluate((m) => window.CHAMADAS.filter((c) => c.method === m), method);
const texto = (page, sel) => page.$eval(sel, (e) => e.textContent.trim());
const foco = (page) => page.evaluate(() => (document.activeElement && document.activeElement !== document.body ? document.activeElement.id || document.activeElement.tagName : 'BODY'));
// quantos itens já foram renomeados: a soma dos lotes que o host recebeu
const renomeados = async (page) => (await chamadas(page, 'filesRename')).reduce((s, c) => s + c.args.items.length, 0);

(async () => {
	const browser = await chromium.launch(process.env.CHROMIUM88 ? { executablePath: process.env.CHROMIUM88 } : {});

	try {
		await check('A1: o clique duplo no Renomear só pede a confirmação (não renomeia)', async () => {
			const page = await abrir(browser);

			await page.dblclick('#fl-go');
			await page.waitForTimeout(400);
			assert.strictEqual((await chamadas(page, 'filesRename')).length, 0, 'o clique duplo renomeou');
			assert.ok(/^Confirmar/.test(await texto(page, '#fl-go')), 'o botão não ficou pedindo a confirmação: ' + await texto(page, '#fl-go'));
			await page.waitForTimeout(800);
			await page.click('#fl-go');
			await page.waitForFunction(() => /renomeados/.test(document.getElementById('fw-status').textContent));
			assert.strictEqual(await renomeados(page), 100, 'depois da pausa, o segundo clique não renomeou');
			await page.context().close();
		});

		await check('A1: o Ctrl+Enter apertado duas vezes seguidas não atravessa a confirmação', async () => {
			const page = await abrir(browser);

			await page.press('#fl-q', 'Control+Enter');
			await page.press('#fl-q', 'Control+Enter');
			await page.waitForTimeout(300);
			assert.strictEqual((await chamadas(page, 'filesRename')).length, 0, 'o segundo Ctrl+Enter renomeou');
			assert.ok(/^Confirmar/.test(await texto(page, '#fl-go')));
			await page.context().close();
		});

		await check('A1: a tecla presa (e.repeat) no Ctrl+Enter não confirma, mesmo depois da pausa', async () => {
			const page = await abrir(browser);

			await page.press('#fl-q', 'Control+Enter');
			await page.waitForTimeout(900);
			await page.evaluate(() => document.getElementById('fl-q').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', ctrlKey: true, repeat: true, bubbles: true, cancelable: true })));
			await page.waitForTimeout(300);
			assert.strictEqual((await chamadas(page, 'filesRename')).length, 0, 'a tecla presa confirmou');
			assert.ok(/^Confirmar/.test(await texto(page, '#fl-go')));
			await page.press('#fl-q', 'Control+Enter');
			await page.waitForFunction(() => /renomeados/.test(document.getElementById('fw-status').textContent));
			assert.strictEqual(await renomeados(page), 100, 'o Ctrl+Enter solto, depois da pausa, não renomeou');
			await page.context().close();
		});

		await check('A6: o caminho colado com aspas e espaços nas pontas vale como o caminho', async () => {
			for (const colado of ['"' + PASTA + '"', "'" + PASTA + "'", '  "' + PASTA + '"  ']) {
				const page = await abrir(browser);

				await page.fill('#fl-path', colado);
				await page.press('#fl-path', 'Enter');
				await page.waitForTimeout(500);

				const lidas = await chamadas(page, 'filesList');

				assert.strictEqual(lidas[lidas.length - 1].args.path, PASTA, 'o host recebeu ' + JSON.stringify(lidas[lidas.length - 1].args.path));
				assert.strictEqual(await page.$eval('#fl-path', (e) => e.value), PASTA, 'o campo ficou com as aspas');
				await page.context().close();
			}
		});

		await check('tela 7: renomeando, o botão é Parar e o resto fica travado (A8)', async () => {
			const page = await abrir(browser, { lento: 250 });

			await page.click('#fl-go');
			await page.waitForTimeout(800);
			await page.click('#fl-go');
			await page.waitForTimeout(700);

			assert.strictEqual(await texto(page, '#fl-go'), 'Parar');
			assert.strictEqual(await page.$eval('#fl-go', (e) => e.disabled), false, 'o Parar está desabilitado');
			assert.ok(await page.$eval('#fl-go', (e) => e.classList.contains('button-secondary') && !e.classList.contains('button-primary')), 'o Parar não é o botão secundário');
			assert.ok(/^renomeando… \d+ de 100 itens$/.test(await texto(page, '#fw-status')), await texto(page, '#fw-status'));
			assert.strictEqual(await page.$eval('#fl-back', (e) => e.hidden || !e.getClientRects().length), true, 'a seta de voltar ficou à vista');
			assert.strictEqual(await page.$eval('#fl-undo', (e) => e.disabled), true, 'o desfazer ficou ligado');
			assert.strictEqual(await page.$eval('#fl-progress', (e) => e.hidden), false, 'sem a barra de progresso');
			assert.ok(await page.$eval('.fl-row .fl-cb', (e) => e.disabled), 'a caixa da linha não travou');
			assert.ok(await page.$eval('#fl-all', (e) => e.disabled), 'a caixa do título não travou');
			assert.ok(await page.$eval('#files', (e) => e.classList.contains('is-busy')), 'a janela não marcou o ocupado');
			for (const sel of ['.fl-path', '.fl-opts', '.fl-tools']) assert.strictEqual(await page.$eval(sel, (e) => getComputedStyle(e).pointerEvents), 'none', sel + ' ainda recebe o clique');
			assert.deepStrictEqual(await page.$$eval('#app-menu button[data-action]', (l) => l.filter((b) => !b.disabled).map((b) => b.textContent)), [], 'o menu ficou ligado');
			for (const sel of ['#fl-path', '#fl-pick', '#fl-o-files', '#fl-o-sub', '.fl-chip[data-filter="chg"]', '#fl-q']) {
				assert.strictEqual(await page.$eval(sel, (e) => e.tabIndex), -1, sel + ' continua no Tab');
			}

			// o Enter na pasta, no meio da renomeação, não lê outra pasta
			const antes = (await chamadas(page, 'filesList')).length;

			await page.evaluate(() => { document.getElementById('fl-path').value = '/Volumes/VFX/outra'; document.getElementById('fl-path').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })); });
			await page.waitForTimeout(100);
			assert.strictEqual((await chamadas(page, 'filesList')).length, antes, 'trocou de pasta no meio da renomeação');
			// a pastinha e o "Reler a pasta", nem se o clique chegar
			await page.evaluate(() => {
				const reler = document.querySelector('[data-action="reread"]');

				window.ESCOLHAS = 0;
				PAD_BRIDGE.pickFolder = () => { window.ESCOLHAS++; return '/Volumes/VFX/outra'; };
				document.getElementById('fl-pick').click();
				reler.disabled = false;
				reler.click();
				reler.disabled = true;
			});
			await page.waitForTimeout(100);
			assert.deepStrictEqual([await page.evaluate(() => window.ESCOLHAS), (await chamadas(page, 'filesList')).length], [0, antes], 'a pastinha ou o Reler leram no meio');
			await page.waitForFunction(() => /renomeados/.test(document.getElementById('fw-status').textContent), null, { timeout: 15000 });
			assert.strictEqual(await page.$eval('#fl-path', (e) => e.value), PASTA, 'a pasta mudou');
			await page.context().close();
		});

		await check('tela 7: o Parar nos primeiros instantes é ignorado (o clique duplo no Confirmar)', async () => {
			const page = await abrir(browser, { lento: 120 });

			await page.click('#fl-go');
			await page.waitForTimeout(800);
			await page.click('#fl-go'); // confirma
			await page.click('#fl-go'); // o segundo do clique duplo cai no Parar: não vale
			await page.waitForFunction(() => /renomeados/.test(document.getElementById('fw-status').textContent), null, { timeout: 15000 });
			assert.strictEqual(await renomeados(page), 100, 'o Parar do primeiro instante parou');
			assert.ok(!/parado/.test(await texto(page, '#fw-status')), await texto(page, '#fw-status'));
			await page.context().close();
		});

		await check('tela 7: o Parar termina o lote e para; religa o que foi; diz quantos foram e quantos faltam', async () => {
			const page = await abrir(browser, { lento: 250 });

			await page.click('#fl-go');
			await page.waitForTimeout(800);
			await page.click('#fl-go');
			await page.waitForTimeout(1000);
			await page.click('#fl-go'); // Parar
			assert.strictEqual(await texto(page, '#fl-go'), 'Parando…');
			assert.strictEqual(await page.$eval('#fl-go', (e) => e.disabled), true);
			assert.ok(/^terminando este lote… \d+ de 100 itens$/.test(await texto(page, '#fw-status')), await texto(page, '#fw-status'));
			await page.waitForFunction(() => /^parado/.test(document.getElementById('fw-status').textContent), null, { timeout: 15000 });
			await page.waitForTimeout(300);

			const n = await renomeados(page);
			const religar = await chamadas(page, 'filesReligar');
			const usados = Math.floor((n - 1) / 8) + 1;

			assert.ok(n >= 10 && n < 100 && n % 10 === 0, 'foram ' + n + ' (só lotes inteiros, e não todos)');
			assert.strictEqual(await texto(page, '#fw-status'), 'parado: ' + n + ' renomeados · ' + usados + ' religados · faltam ' + (100 - n));
			assert.strictEqual(religar.length, 1, 'o religar não foi um passo só');
			assert.strictEqual(religar[0].args.ops.length, n, 'o religar não levou todos os renomeados');
			assert.strictEqual(await texto(page, '#fl-go'), 'Renomear: ' + (100 - n));
			assert.strictEqual(await page.$eval('#fl-go', (e) => e.disabled), false);
			assert.strictEqual(await page.$eval('#fl-undo', (e) => e.disabled), false, 'o desfazer não voltou');
			assert.strictEqual(await page.$eval('#fl-back', (e) => e.hidden), true);
			assert.strictEqual(await page.$eval('#fl-progress', (e) => e.hidden), true);
			assert.strictEqual(await page.$eval('#files', (e) => e.classList.contains('is-busy')), false);
			assert.strictEqual(await page.$eval('#fl-path', (e) => e.tabIndex), 0, 'a pasta ficou fora do Tab');
			assert.strictEqual(await foco(page), 'fl-go', 'o foco foi para ' + await foco(page));
			assert.strictEqual(await page.$eval('#fw-status', (e) => /is-error/.test(e.className)), false);

			// continua: o Renomear: N pede a confirmação e renomeia só o que faltava (depois da pausa: não é mais quem clicava no Parar)
			await page.waitForTimeout(1600);
			await page.click('#fl-go');
			await page.waitForTimeout(800);
			await page.click('#fl-go');
			await page.waitForFunction(() => /^\d+ renomeados/.test(document.getElementById('fw-status').textContent), null, { timeout: 15000 });
			assert.strictEqual(await renomeados(page), 100, 'continuar não renomeou o resto sem repetir');
			await page.context().close();
		});

		await check('tela 7: depois de parar, o desfazer volta os que foram', async () => {
			const page = await abrir(browser, { lento: 250 });

			await page.click('#fl-go');
			await page.waitForTimeout(800);
			await page.click('#fl-go');
			await page.waitForTimeout(1000);
			await page.click('#fl-go');
			await page.waitForFunction(() => /^parado/.test(document.getElementById('fw-status').textContent), null, { timeout: 15000 });

			const n = await renomeados(page);

			await page.click('#fl-undo');
			await page.waitForFunction(() => /voltaram/.test(document.getElementById('fw-status').textContent));
			assert.ok(new RegExp('^' + n + ' itens voltaram').test(await texto(page, '#fw-status')), await texto(page, '#fw-status'));
			assert.strictEqual(await texto(page, '#fl-go'), 'Renomear: 100');
			// voltou tudo: o desfazer se desligou, e o foco fica no botão principal
			assert.strictEqual(await foco(page), 'fl-go', 'o foco foi para ' + await foco(page));
			await page.context().close();
		});

		await check('tela 7: o erro no meio mostra o motivo, quantos foram e quantos faltam, e religa os que foram', async () => {
			const page = await abrir(browser, { falhaNoLote: 5 });

			await page.click('#fl-go');
			await page.waitForTimeout(800);
			await page.click('#fl-go');
			await page.waitForFunction(() => /rede caiu/.test(document.getElementById('fw-status').textContent), null, { timeout: 15000 });
			assert.strictEqual(await texto(page, '#fw-status'), 'a rede caiu: 40 renomeados, faltam 60 · PAD_058');
			assert.ok(await page.$eval('#fw-status', (e) => /is-error/.test(e.className)));

			const religar = await chamadas(page, 'filesReligar');

			assert.strictEqual(religar.length, 1);
			assert.strictEqual(religar[0].args.ops.length, 40, 'o religar não levou os 40');
			assert.strictEqual(await texto(page, '#fl-go'), 'Renomear: 60');
			assert.strictEqual(await foco(page), 'fl-go');
			await page.context().close();
		});

		await check('o Enter preso no botão focado só pede a confirmação', async () => {
			const page = await abrir(browser);

			await page.focus('#fl-go');
			for (let i = 0; i < 40; i++) {
				await page.keyboard.down('Enter');
				await page.waitForTimeout(25);
			}
			await page.keyboard.up('Enter');
			assert.strictEqual((await chamadas(page, 'filesRename')).length, 0, 'a tecla presa renomeou');
			assert.ok(/^Confirmar/.test(await texto(page, '#fl-go')), await texto(page, '#fl-go'));
			await page.context().close();
		});

		await check('o Parar com vários cliques seguidos (o navegador conta um clique múltiplo) para', async () => {
			const page = await abrir(browser, { lento: 300 });

			await page.click('#fl-go');
			await page.waitForTimeout(800);
			await page.click('#fl-go');
			await page.waitForTimeout(200);

			const box = await page.locator('#fl-go').boundingBox();

			await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
			for (let i = 1; i < 10 && !/^Parando/.test(await texto(page, '#fl-go')); i++) {
				await page.mouse.down({ clickCount: i });
				await page.mouse.up({ clickCount: i });
				await page.waitForTimeout(130);
			}
			assert.strictEqual(await texto(page, '#fl-go'), 'Parando…');
			await page.context().close();
		});

		await check('o Parar clicado várias vezes, devagar: depois que parou, os cliques da mesma sequência não recomeçam', async () => {
			const page = await abrir(browser, { lento: 500 });

			await page.click('#fl-go');
			await page.waitForTimeout(800);
			await page.click('#fl-go');
			await page.waitForTimeout(1200);

			const box = await page.locator('#fl-go').boundingBox();

			const telas = [];

			await page.mouse.move(box.x + box.width - 25, box.y + 15);
			for (let i = 0; i < 7; i++) {
				await page.mouse.down({ clickCount: 1 });
				await page.mouse.up({ clickCount: 1 });
				await page.waitForTimeout(750);
				telas.push(await texto(page, '#fl-go'));
			}

			const n = await renomeados(page);

			// parou uma vez, e nenhum clique depois disso mudou o botão
			assert.ok(n < 100, 'não parou');
			assert.deepStrictEqual(telas.filter((t, i) => i > 0 && t !== 'Renomear: ' + (100 - n)), [], telas.join(' | '));
			assert.ok(/^parado/.test(await texto(page, '#fw-status')), await texto(page, '#fw-status'));
			assert.strictEqual(await texto(page, '#fl-go'), 'Renomear: ' + (100 - n));
			await page.waitForTimeout(1600);
			await page.click('#fl-go');
			assert.ok(/^Confirmar/.test(await texto(page, '#fl-go')), 'depois da pausa, o clique não valeu');
			await page.context().close();
		});

		await check('fechar a janela no meio da renomeação pede o religar do que já foi; fora dela, não pede nada', async () => {
			const page = await abrir(browser, { lento: 400 });
			const fechar = () => page.evaluate(() => { window.dispatchEvent(new Event('beforeunload')); });

			await fechar();
			assert.strictEqual((await chamadas(page, 'filesReligar')).length, 0);
			await page.click('#fl-go');
			await page.waitForTimeout(800);
			await page.click('#fl-go');
			await page.waitForTimeout(600);
			await fechar();
			assert.strictEqual((await chamadas(page, 'filesReligar')).length, 1, 'não pediu o religar');
			await page.context().close();
		});

		await check('desfazendo, a janela trava como no renomear, e depois solta', async () => {
			const page = await abrir(browser, { lento: 200, falhaNoLote: 2 });

			await page.click('#fl-go');
			await page.waitForTimeout(800);
			await page.click('#fl-go');
			await page.waitForFunction(() => /rede caiu/.test(document.getElementById('fw-status').textContent));
			await page.click('#fl-undo');

			const trava = () => page.evaluate(() => [document.getElementById('files').classList.contains('is-busy'), document.querySelector('.fl-new').disabled, document.getElementById('fl-go').disabled, document.getElementById('fl-o-sub').tabIndex === -1, document.querySelector('[data-action="reload"]').disabled]);

			assert.deepStrictEqual(await trava(), [true, true, true, true, true]);
			await page.waitForFunction(() => /voltaram/.test(document.getElementById('fw-status').textContent));
			assert.deepStrictEqual(await trava(), [false, false, false, false, false]);
			await page.context().close();
		});

		await check('o Ctrl+Enter num campo da lista não perde o foco, e depois de renomear ele volta para o mesmo arquivo', async () => {
			const page = await abrir(browser, { lento: 20, falhaNoLote: 3 });
			const nome = () => page.evaluate(() => (document.activeElement.closest('.fl-row') || { querySelector: () => ({ textContent: 'fora da lista: ' + document.activeElement.id }) }).querySelector('.fl-cur').textContent);

			// a releitura traz a lista em outra ordem
			await page.evaluate(() => {
				const real = window.PAD_MOCK_HOST.call;

				window.PAD_MOCK_HOST.call = async function (m, a) {
					const r = await real.call(this, m, a);

					if (m === 'filesList') r.items.reverse();

					return r;
				};
			});
			await page.fill('#fl-new-1', 'ABERTURA_minha');
			await page.keyboard.press('Control+Enter');
			assert.strictEqual(await foco(page), 'fl-new-1', 'o primeiro Ctrl+Enter levou o foco para ' + await foco(page));
			await page.waitForTimeout(800);
			await page.keyboard.press('Control+Enter');
			await page.waitForFunction(() => /rede caiu/.test(document.getElementById('fw-status').textContent));
			assert.strictEqual(await nome(), 'ABERTURA_minha.mov');
			await page.context().close();
		});

		await check('guardarFoco: se a pessoa já levou o foco para outro campo, ele fica lá', async () => {
			const page = await abrir(browser);

			await page.focus('#fl-go');
			await page.evaluate(() => {
				const voltar = PAD_UTIL.guardarFoco(document.getElementById('fl-go'));

				document.getElementById('fl-q').focus();
				voltar();
			});
			assert.strictEqual(await foco(page), 'fl-q');
			await page.context().close();
		});

		await check('A9: renomear tudo deixa o foco no botão que sobra (o desfazer)', async () => {
			const page = await abrir(browser, { lento: 30 });

			await page.focus('#fl-go');
			await page.keyboard.press('Enter');
			await page.waitForTimeout(800);
			await page.keyboard.press('Enter');
			await page.waitForFunction(() => /^\d+ renomeados/.test(document.getElementById('fw-status').textContent), null, { timeout: 15000 });
			await sleep(100);
			// tudo renomeado: o Renomear se desligou, e o foco vai ao desfazer (a ação que sobra)
			assert.strictEqual(await foco(page), 'fl-undo', 'o foco foi para ' + await foco(page));
			await page.context().close();
		});
	} finally {
		await browser.close();
	}

	console.log('');
	if (failed) {
		console.log(failed + ' de ' + (failed + passed) + ' casos falharam.');
		process.exit(1);
	}
	console.log('arquivista: ' + passed + ' casos passaram (navegador com o mock-host.js; não é teste no After de verdade).');
})();
