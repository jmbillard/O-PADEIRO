/*

---------------------------------------------------------------
> As janelas de organização: o segundo clique, o caminho colado e o foco depois da ação
---------------------------------------------------------------

Os achados A1, A6 e A9 da auditoria de uso, fora O ARQUIVISTA (o test-arquivista.js cobre o dele), no navegador com o
mock-host.js (não é o After de verdade):

  - A1: o clique duplo na migração do CATADOR e na borracha do CONTRARREGRA só pede a confirmação; uma pausa depois, o
    segundo clique faz. (A configuração, O PRODUTOR, tem a sua checagem na janela dela.)
  - A6: a pasta das cópias do VERSIONADOR colada com aspas vale como a pasta sem elas;
  - A9: depois de agir, o foco fica onde estava: no CATADOR (o resolver desliga o botão enquanto procura), no
    CONTRARREGRA (aplicar uma etiqueta refaz os botões) e no TIPÓGRAFO (escolher a troca refaz o campo; a lista não
    reabre, e o Enter seguinte não troca a fonte);
  - o clique duplo num item de menu (o "⋯" das janelas, a praça do PROMeiro) não chega ao que está embaixo dele;
  - o clique duplo de verdade n'O GARIMPEIRO, n'O CONFEITEIRO e na janela de templates: abre, lê, pergunta e importa uma vez;
  - a leitura atrasada: o copiar e o Enter d'O ADAPTADOR esperam a conversão do caminho de agora; o Enter na atração d'O
    CONFEITEIRO e do editor de config d'A FORMA espera a lista do texto de agora, e não os tipos de projeto (só a nova atração precisa deles); o template que respondeu depois de a pessoa trocar não é o preenchido;
    a conversão que demora avisa, e apagar o caminho limpa o outro campo na hora; o Preencher usa o texto de agora; sem produção, a lista da que saiu não volta;
  - no mesmo seletor, a busca que falha diz que não deu para buscar, com o código, e não que a atração não existe;
  - no mesmo seletor, o Enter vale para a última linha usada, setas ou mouse; só o mouse por cima não escolhe;
  - o Enter preso não atravessa a confirmação da migração; o clique duplo no ↻ d'O CONFEITEIRO não limpa o formulário.

  NODE_PATH=$(npm root -g) node extension/scripts/test-organizacao.js

*/

const assert = require('assert');
const { chromium } = require('playwright');
const { CLIENT, prepareContext, discoEmMemoria } = require('./ui-states');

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

// abre a janela e põe um espião nas chamadas ao host (window.CHAMADAS)
async function abrir(browser, url, size, init) {
	const context = await browser.newContext({ viewport: size });

	await prepareContext(context);
	if (init) await context.addInitScript(init);

	const page = await context.newPage();

	page.setDefaultTimeout(8000);
	await page.goto(CLIENT + url);
	await page.waitForTimeout(1200);
	await page.evaluate(() => {
		const real = window.PAD_MOCK_HOST.call;

		window.CHAMADAS = [];
		window.PAD_MOCK_HOST.call = async function (method, args) {
			window.CHAMADAS.push({ method, args: JSON.parse(JSON.stringify(args || {})) });

			return real.call(this, method, args);
		};

		// o callComAvisos (o Salvar d'O CONFEITEIRO, por exemplo) não passa pelo call
		const comAvisos = window.PAD_MOCK_HOST.callComAvisos;

		window.PAD_MOCK_HOST.callComAvisos = async function (method, args) {
			window.CHAMADAS.push({ method, args: JSON.parse(JSON.stringify(args || {})) });

			return comAvisos.call(this, method, args);
		};
	});

	return page;
}

// o host lento (2,5 s por chamada) ou com erro (#PAD_058) desde a primeira leitura: troca o PAD_MOCK_HOST assim que o mock-host.js o cria
const hostAssim = (modo) => `(() => {
	let v;

	Object.defineProperty(window, 'PAD_MOCK_HOST', { configurable: true, get: () => v, set: (x) => {
		const embrulha = (f) => async function (m, a) {
			if ('${modo}' === 'erro') { await new Promise((r) => setTimeout(r, 100)); throw new Error('#PAD_058 - falhou'); }
			await new Promise((r) => setTimeout(r, 2500));

			return f.call(this, m, a);
		};

		v = { call: embrulha(x.call), callComAvisos: embrulha(x.callComAvisos) };
	} });
})()`;
// a primeira leitura (fontsProject, coletarList) falha uma vez e a seguinte dá certo; e o texto do #fw-empty de cada instante fica em window.VISTOS
const falhaUmaVez = `(() => {
	let v;

	window.VISTOS = [];
	document.addEventListener('DOMContentLoaded', () => {
		new MutationObserver(() => { const e = document.getElementById('fw-empty'); if (e) window.VISTOS.push(e.textContent); }).observe(document.body, { childList: true, characterData: true, subtree: true });
	});
	Object.defineProperty(window, 'PAD_MOCK_HOST', { configurable: true, get: () => v, set: (x) => {
		let falhou = false;
		const embrulha = (f) => async function (m, a) {
			if (/^(fontsProject|coletarList)$/.test(m) && !falhou) { falhou = true; await new Promise((r) => setTimeout(r, 100)); throw new Error('#PAD_058 - falhou'); }

			return f.call(this, m, a);
		};

		v = { call: embrulha(x.call), callComAvisos: embrulha(x.callComAvisos) };
	} });
})()`;

const texto = (page, sel) => page.evaluate((s) => (document.querySelector(s) || { textContent: '' }).textContent.replace(/\s+/g, ' ').trim(), sel);


async function versionador(browser, { projeto, versoes, antes } = {}) {
	const page = await abrir(browser, 'versioner.html?mock', { width: 560, height: 580 }, discoEmMemoria);
	const aberto = projeto || '/vfx/PROJ/X.aep';

	await page.evaluate((p) => {
		window.ARQ(p, 25);
		window.PROJETO = p;
		window.SALVO = null;

		const real = window.PAD_MOCK_HOST.call;

		window.PAD_MOCK_HOST.call = async function (m, a) {
			if (m === 'versionInfo') return { major: 25, version: '25.2x45', path: window.PROJETO, name: window.PROJETO.split('/').pop(), folder: window.PROJETO.split('/').slice(0, -1).join('/'), dirty: false };
			if (m === 'versionSave') { if (window.GANCHO.salvar) window.GANCHO.salvar(); return { path: window.SALVO || window.PROJETO }; }

			return real.call(this, m, a);
		};
		window.dispatchEvent(new Event('focus')); // lê de novo: o projeto de agora
	}, aberto);
	await page.waitForTimeout(400);
	await page.waitForSelector('.vs-row.is-on');
	if (versoes) {
		for (const major of versoes) {
			const marcada = await page.$eval('.vs-row[data-major="' + major + '"]', (r) => r.classList.contains('is-on'));

			if (!marcada) await page.click('.vs-row[data-major="' + major + '"] .fw-head');
		}
	}
	if (antes) await page.evaluate(antes);

	return page;
}

const disco = (page, p) => page.evaluate((x) => (window.DISCO[x] ? Array.from(window.DISCO[x]).slice(32, 42).join(',') : null), p);
const botao = (page) => page.$eval('#vs-go', (e) => e.textContent);
const gravadas = (page) => page.evaluate(() => window.GRAVADAS.filter((p) => !/\.tmp$/.test(p)));
const COLEGA = '/vfx/PROJ/X_AE24.aep';

const chamadas = (page, method) => page.evaluate((m) => window.CHAMADAS.filter((c) => c.method === m), method);
const foco = (page) => page.evaluate(() => (document.activeElement && document.activeElement !== document.body ? document.activeElement.id || document.activeElement.getAttribute('aria-label') || document.activeElement.tagName : 'BODY'));

(async () => {
	const browser = await chromium.launch(process.env.CHROMIUM88 ? { executablePath: process.env.CHROMIUM88 } : {});

	try {
		await check('A1 (CATADOR): o clique duplo em Migrar só pede a confirmação', async () => {
			const page = await abrir(browser, 'catador.html?mock', { width: 460, height: 620 });

			await page.click('#app-menu > summary');
			await page.click('[data-action="migrate"]');
			await page.waitForFunction(() => /^Migrar: \d+/.test(document.getElementById('cw-go').textContent));
			await page.waitForTimeout(2300); // o segurar do fim da leitura (holdUntil) passa
			await page.dblclick('#cw-go');
			await page.waitForTimeout(400);
			assert.strictEqual((await chamadas(page, 'migrateBegin')).length, 0, 'o clique duplo migrou');
			assert.ok(/^Confirmar: mover/.test(await page.$eval('#cw-go', (e) => e.textContent)), await page.$eval('#cw-go', (e) => e.textContent));
			await page.waitForTimeout(800);
			await page.click('#cw-go');
			await page.waitForFunction(() => window.CHAMADAS.some((c) => c.method === 'migrateBegin'));
			assert.strictEqual((await chamadas(page, 'migrateBegin')).length, 1, 'depois da pausa, o segundo clique não migrou');
			await page.context().close();
		});

		await check('CATADOR: os arquivos que não cabem no lugar novo: diz quais e por quê, não "nada para mover", com o nome longo dentro da caixa', async () => {
			const page = await abrir(browser, 'catador.html?mock', { width: 380, height: 440 });

			await page.evaluate(() => {
				const real = window.PAD_MOCK_HOST.call;

				window.PAD_MOCK_HOST.call = async function (method) {
					const res = await real.apply(this, arguments);

					return method === 'migratePlan' ? Object.assign(res, { total: 0, links: [], longos: ['im/' + 'N'.repeat(190) + '.png (o caminho ficaria com 270 caracteres, e o Windows aceita até 259)', 'im/M.png (x)'] }) : res;
				};
			});
			await page.click('#app-menu > summary');
			await page.click('[data-action="migrate"]');
			await page.waitForSelector('.mg-warn.is-warn');

			const texto = await page.evaluate(() => document.body.textContent);

			assert.ok(!/nada para mover/.test(texto) && /nenhum arquivo cabe no lugar novo/.test(texto), 'o rodapé');
			assert.ok(/2 arquivos ficam onde estão: im\/N{190}\.png \(o caminho ficaria com 270 caracteres.* e mais 1\./.test(texto), 'o aviso');
			assert.deepStrictEqual(await page.$$eval('.mg-warn', (l) => l.map((e) => [e.scrollWidth - e.clientWidth, e.lastChild.getBoundingClientRect().right > e.getBoundingClientRect().right]).filter((m) => m[0] > 0 || m[1])), [], 'o texto passa da caixa');
			await page.context().close();
		});

		await check('A1 (CONTRARREGRA): o clique duplo na borracha só pede a confirmação', async () => {
			const page = await abrir(browser, 'labels.html?mock', { width: 520, height: 680 });

			await page.dblclick('#lb-clear');
			await page.waitForTimeout(400);
			assert.strictEqual((await chamadas(page, 'tagsClearAll')).length, 0, 'o clique duplo limpou tudo');
			assert.ok(await page.$eval('#lb-clear', (e) => e.classList.contains('is-confirm')), 'a borracha não ficou pedindo a confirmação');
			await page.waitForTimeout(800);
			await page.click('#lb-clear');
			await page.waitForFunction(() => window.CHAMADAS.some((c) => c.method === 'tagsClearAll'));
			assert.strictEqual((await chamadas(page, 'tagsClearAll')).length, 1);
			await page.context().close();
		});

		await check('A9 (CONTRARREGRA): aplicar uma etiqueta pelo teclado deixa o foco na etiqueta', async () => {
			const page = await abrir(browser, 'labels.html?mock', { width: 520, height: 680 });

			await page.focus('.lb-list button[data-tag]');

			const antes = await foco(page);

			await page.keyboard.press('Enter');
			await page.waitForFunction(() => window.CHAMADAS.some((c) => c.method === 'tagsApply'));
			await page.waitForTimeout(500);
			assert.strictEqual(await foco(page), antes, 'o foco foi para ' + await foco(page));
			await page.context().close();
		});

		await check('A9 (CONTRARREGRA): depois da borracha, o foco fica nela', async () => {
			const page = await abrir(browser, 'labels.html?mock', { width: 520, height: 680 });

			await page.focus('#lb-clear');
			await page.keyboard.press('Enter');
			await page.waitForTimeout(800);
			await page.keyboard.press('Enter');
			await page.waitForFunction(() => window.CHAMADAS.some((c) => c.method === 'tagsClearAll'));
			await page.waitForTimeout(500);
			assert.strictEqual(await foco(page), 'lb-clear', 'o foco foi para ' + await foco(page));
			await page.context().close();
		});

		await check('A9 (CATADOR): depois de procurar os faltando, o foco volta ao botão', async () => {
			const page = await abrir(browser, 'catador.html?mock', { width: 460, height: 620 });

			await page.waitForFunction(() => !document.getElementById('cw-religar').disabled);
			await page.focus('#cw-religar');
			await page.keyboard.press('Enter');
			await page.waitForFunction(() => /achado/.test(document.getElementById('fw-status').textContent), null, { timeout: 15000 });
			await page.waitForTimeout(300);
			assert.strictEqual(await foco(page), 'cw-religar', 'o foco foi para ' + await foco(page));
			await page.context().close();
		});

		await check('A9 (TIPÓGRAFO): escolher a troca deixa o foco no campo da fonte', async () => {
			const page = await abrir(browser, 'fonts.html?mock', { width: 460, height: 520 });

			await page.waitForSelector('.fw-head');
			await page.locator('.fw-head').first().click();
			await page.waitForSelector('.fw-swap input');

			const campo = page.locator('.fw-swap input').first();
			const nome = await campo.getAttribute('aria-label');

			await campo.click();
			await page.waitForSelector('.fw-items .dropdown-item, .fw-items [class*="item"]');
			await page.keyboard.press('Enter');
			await page.waitForTimeout(500);
			assert.strictEqual(await foco(page), nome, 'o foco foi para ' + await foco(page));

			// a lista fica fechada, e o Enter seguinte não escolhe outra; o clique, a seta e digitar abrem
			const abertas = () => page.$$eval('.fw-panel', (l) => l.filter((x) => !x.hidden).length);

			assert.strictEqual(await abertas(), 0, 'a lista reabriu');
			await campo.click();
			assert.strictEqual(await abertas(), 1, 'o clique não abriu a lista');
			await page.locator('.fw-items button').nth(3).click();
			await page.waitForTimeout(300);

			const escolhida = await campo.inputValue();

			await page.keyboard.press('Enter');
			await page.waitForTimeout(300);
			assert.deepStrictEqual([await campo.inputValue(), await abertas()], [escolhida, 0], 'o Enter seguinte trocou a fonte');
			await page.keyboard.press('ArrowDown');
			assert.strictEqual(await abertas(), 1, 'a seta não abriu a lista');
			await page.locator('.fw-items button').nth(1).hover();
			await page.keyboard.press('Escape');
			await page.keyboard.press('Enter');
			await page.waitForTimeout(300);
			assert.strictEqual(await campo.inputValue(), escolhida, 'com a lista fechada pelo Esc, o Enter trocou a fonte');
			await page.context().close();
		});

		await check('A9 (CATADOR): depois de religar os achados, o foco volta ao botão', async () => {
			const page = await abrir(browser, 'catador.html?mock', { width: 460, height: 620 });

			await page.waitForFunction(() => !document.getElementById('cw-religar').disabled);
			await page.click('#cw-religar');
			await page.waitForFunction(() => /^Religar/.test(document.getElementById('cw-go').textContent) && !document.getElementById('cw-go').disabled, null, { timeout: 15000 });
			await page.focus('#cw-go');
			await page.keyboard.press('Enter');
			await page.waitForFunction(() => /religado/.test(document.getElementById('fw-status').textContent), null, { timeout: 15000 });
			await page.waitForTimeout(500);
			assert.strictEqual(await foco(page), 'cw-go', 'o foco foi para ' + await foco(page));
			await page.context().close();
		});

		await check('o Enter preso no Migrar só pede a confirmação', async () => {
			const page = await abrir(browser, 'catador.html?mock', { width: 460, height: 620 });

			await page.click('#app-menu > summary');
			await page.click('[data-action="migrate"]');
			await page.waitForFunction(() => /^Migrar: \d+/.test(document.getElementById('cw-go').textContent));
			await page.waitForTimeout(2300);
			await page.focus('#cw-go');
			for (let i = 0; i < 40; i++) {
				await page.keyboard.down('Enter');
				await page.waitForTimeout(25);
			}
			await page.keyboard.up('Enter');
			assert.strictEqual((await chamadas(page, 'migrateBegin')).length, 0, 'a tecla presa migrou');
			await page.context().close();
		});

		await check('A1 (CONFEITEIRO): o clique duplo no ↻ só pergunta', async () => {
			const page = await abrir(browser, 'confeiteiro.html?mock', { width: 480, height: 760 });
			const perguntando = () => page.$eval('#btn-reset', (e) => e.classList.contains('is-confirm'));

			await page.dblclick('#btn-reset');
			assert.strictEqual(await perguntando(), true, 'o clique duplo limpou o formulário');
			await page.waitForTimeout(800);
			await page.click('#btn-reset');
			assert.strictEqual(await perguntando(), false, 'depois da pausa, o segundo clique não limpou');
			await page.context().close();
		});

		await check('A3 (PROMeiro): a releitura da lista não derruba o foco do card', async () => {
			const page = await abrir(browser, 'promeiro.html?mock=janela', { width: 900, height: 680 });

			await page.focus('.prod-card');

			const antes = await page.evaluate(() => document.activeElement.getAttribute('data-abrir'));

			assert.ok(antes, 'o card não pegou o foco');
			await page.evaluate(() => window.dispatchEvent(new Event('focus'))); // a janela volta a ter o foco: lê de novo
			await page.waitForTimeout(900);
			assert.strictEqual(await page.evaluate(() => document.activeElement.getAttribute('data-abrir')), antes, 'o foco foi para o ' + (await foco(page)));
			await page.keyboard.press('Enter'); // abre a Produção ao lado: o card continua com o foco
			await page.waitForTimeout(600);
			assert.strictEqual(await page.evaluate(() => document.activeElement.getAttribute('data-abrir')), antes, 'depois do Enter o foco foi para o ' + (await foco(page)));
			await page.context().close();
		});

		await check('A4 (CATADOR): a primeira leitura lenta diz que está lendo, e com erro não diz que o projeto está vazio', async () => {
			let page = await abrir(browser, 'catador.html?mock', { width: 460, height: 620 }, hostAssim('lento'));

			assert.ok(/^lendo/.test(await texto(page, '#fw-empty')), 'a janela ficou em branco: ' + (await texto(page, '#fw-empty')));
			await page.context().close();
			page = await abrir(browser, 'catador.html?mock', { width: 460, height: 620 }, hostAssim('erro'));
			assert.ok(/não deu para ler/.test(await texto(page, '#fw-empty')), 'o erro não aparece na lista: ' + (await texto(page, '#fw-empty')));
			assert.ok(!/lendo|0 arquivos/.test(await texto(page, '#fw-file')), 'o topo afirma algo: ' + (await texto(page, '#fw-file')));
			await page.context().close();
		});

		await check('A4 (TIPÓGRAFO): a leitura que falhou não afirma "0 fontes" nem "não usa nenhuma fonte"', async () => {
			let page = await abrir(browser, 'fonts.html?mock', { width: 460, height: 520 }, hostAssim('lento'));

			assert.ok(/^lendo/.test(await texto(page, '#fw-empty')), 'a janela ficou em branco');
			await page.context().close();
			page = await abrir(browser, 'fonts.html?mock', { width: 460, height: 520 }, hostAssim('erro'));
			assert.ok(!/0 fontes/.test(await texto(page, '#fw-file')), 'o topo diz 0 fontes: ' + (await texto(page, '#fw-file')));
			assert.ok(!/nenhuma fonte/.test(await texto(page, '#fw-empty')), 'diz que o projeto não usa fonte: ' + (await texto(page, '#fw-empty')));
			assert.ok(/não deu para ler/.test(await texto(page, '#fw-empty')));
			await page.context().close();
		});

		await check('A4 (PROMeiro e CONTRARREGRA): a primeira leitura lenta não deixa a janela em branco', async () => {
			let page = await abrir(browser, 'promeiro.html?mock=janela', { width: 420, height: 680 }, hostAssim('lento'));

			assert.ok(/lendo/.test(await texto(page, '.pr-lendo')), 'o PROMeiro ficou em branco');
			await page.context().close();
			page = await abrir(browser, 'labels.html?mock', { width: 520, height: 680 }, hostAssim('lento'));
			assert.ok(/lendo as etiquetas/.test(await texto(page, '#fw-status')), 'o CONTRARREGRA ficou em branco');
			await page.context().close();
		});

		await check('A11 (TIPÓGRAFO): as setas andam pela lista de troca, o Enter escolhe a marcada e a troca diz o desfazer', async () => {
			const page = await abrir(browser, 'fonts.html?mock', { width: 460, height: 520 });

			await page.waitForSelector('.fw-head');
			await page.locator('.fw-head').first().click();
			await page.waitForSelector('.fw-swap input');

			const campo = page.locator('.fw-swap input').first();

			await campo.click();
			await page.waitForSelector('.fw-items button');

			const nomes = await page.$$eval('.fw-items button .combo-title', (l) => l.map((x) => x.textContent));
			const realcada = () => page.$$eval('.fw-items button', (l) => l.map((x, i) => (x.classList.contains('is-hover') ? i : -1)).filter((i) => i >= 0));

			assert.deepStrictEqual(await realcada(), [0], 'a primeira não está realçada');
			await page.keyboard.press('ArrowDown');
			await page.keyboard.press('ArrowDown');
			assert.deepStrictEqual(await realcada(), [2], 'as setas não andaram');
			await page.keyboard.press('ArrowUp');
			assert.deepStrictEqual(await realcada(), [1], 'a seta para cima não voltou');
			await page.keyboard.press('Enter');
			await page.waitForTimeout(300);
			assert.strictEqual(await campo.inputValue(), nomes[1], 'o Enter não escolheu a marcada pelas setas');
			await page.click('#fw-go');
			await page.waitForFunction(() => /fonte.? trocada/.test(document.getElementById('fw-status').textContent), null, { timeout: 5000 });
			assert.ok(/ · (Cmd|Ctrl)\+Z desfaz/.test(await page.textContent('#fw-status')), 'a troca não diz o desfazer: ' + (await page.textContent('#fw-status')));
			await page.context().close();
		});

		await check('A12 (CONTRARREGRA): aplicar uma etiqueta diz o desfazer', async () => {
			const page = await abrir(browser, 'labels.html?mock', { width: 520, height: 680 });

			await page.waitForSelector('.lb-tag');
			await page.locator('.lb-tag').first().click();
			await page.waitForFunction(() => /desfaz/.test(document.getElementById('fw-status').textContent), null, { timeout: 4000 });
			await page.context().close();
		});

		await check('A12 (CATADOR): na migração a dica do botão não promete o Ctrl+Enter, que lá não vale', async () => {
			const page = await abrir(browser, 'catador.html?mock', { width: 460, height: 620 });

			assert.ok(/Ctrl\+Enter/.test(await page.getAttribute('#cw-go', 'title')), 'a dica do atalho sumiu da lista');
			await page.click('#app-menu > summary');
			await page.click('[data-action="migrate"]');
			await page.waitForFunction(() => /^Migrar: \d+/.test(document.getElementById('cw-go').textContent));
			assert.ok(!/Ctrl\+Enter/.test(await page.getAttribute('#cw-go', 'title')), 'a migração promete o atalho');
			await page.click('#mg-back');
			assert.ok(/Ctrl\+Enter/.test(await page.getAttribute('#cw-go', 'title')), 'a lista voltou sem a dica');
			await page.context().close();
		});

		await check('A12 (VERSIONADOR): sem projeto salvo, o ano do After e o nome da cópia não são inventados', async () => {
			const page = await abrir(browser, 'versioner.html?mock=unsaved', { width: 560, height: 580 });

			await page.waitForSelector('.vs-row');
			assert.ok(/AE 25 \(2025\)/.test(await texto(page, '#vs-file')), await texto(page, '#vs-file'));
			assert.ok(/^<projeto>_AE24\.aep$/.test(await texto(page, '.vs-out')), await texto(page, '.vs-out'));
			await page.context().close();
		});

		await check('A15 (ACESSORISTA): o clique duplo numa pasta do caminho abre uma vez', async () => {
			const page = await abrir(browser, 'finder.html?mock', { width: 720, height: 480 });

			await page.evaluate(() => {
				const real = window.PAD_MOCK_HOST.callComAvisos; // o openPath passa pelo callComAvisos

				window.PAD_MOCK_HOST.callComAvisos = async function (method, args) {
					window.CHAMADAS.push({ method, args: JSON.parse(JSON.stringify(args || {})) });

					return real.call(this, method, args);
				};
			});
			// o host responde na hora: o botão já saiu do "ocupado" quando o segundo clique do duplo chega (só o e.detail > 1 o barra)
			await page.evaluate(() => {
				const real = window.PAD_MOCK_HOST.callComAvisos;

				window.PAD_MOCK_HOST.callComAvisos = async function (method, args) {
					if (method === 'openPath') { window.CHAMADAS.push({ method, args: {} }); return { messages: [] }; }

					return real.call(this, method, args);
				};
			});
			await page.fill('#q-paths', 'globo reporter');
			await page.waitForSelector('.crumb:visible', { timeout: 6000 });
			await page.waitForTimeout(2500); // a janela se ajusta aos caminhos e as pastas assentam
			await page.locator('.crumb:visible').first().dblclick();
			await page.waitForTimeout(600);
			assert.strictEqual((await chamadas(page, 'openPath')).length, 1, 'abriu mais de uma vez');
			await page.context().close();
		});

		await check('A18 (CONTRARREGRA): o Esc desiste da pergunta da borracha', async () => {
			const page = await abrir(browser, 'labels.html?mock', { width: 520, height: 680 });
			const perguntando = () => page.$eval('#lb-clear', (e) => e.classList.contains('is-confirm'));

			await page.click('#lb-clear');
			assert.strictEqual(await perguntando(), true);
			await page.keyboard.press('Escape');
			assert.strictEqual(await perguntando(), false, 'o Esc não desistiu');
			assert.ok(!/clique de novo/.test(await texto(page, '#fw-status')), 'a pergunta ficou na linha');
			await page.waitForTimeout(800);
			await page.click('#lb-clear'); // pergunta de novo: o Esc não deixou nada armado
			assert.strictEqual((await chamadas(page, 'tagsClearAll')).length, 0, 'limpou sem confirmar');
			await page.context().close();
		});

		await check('A6 (VERSIONADOR): a pasta das cópias colada com aspas vale sem elas', async () => {
			const page = await versionador(browser);

			await page.fill('#vs-folder', '"/vfx/COPIAS"');
			await page.click('#vs-go');
			await page.waitForFunction(() => window.DISCO['/vfx/COPIAS/X_AE24.aep']);
			await page.context().close();
		});

		await check('A7: sem cópia na pasta, Salvar grava direto (a versão do cabeçalho trocada)', async () => {
			const page = await versionador(browser);

			await page.click('#vs-go');
			await page.waitForFunction(() => window.DISCO[window.PROJETO.replace('.aep', '_AE24.aep')]);
			assert.strictEqual(await page.evaluate(() => window.DISCO['/vfx/PROJ/X_AE24.aep'][33]), 0x5b + 4);
			await page.context().close();
		});

		await check('A7: a cópia que já existe pergunta (Substituir: 1, o botão não muda de altura) e só o segundo clique, depois da pausa, substitui', async () => {
			const page = await versionador(browser, { antes: () => window.ARQ('/vfx/PROJ/X_AE24.aep', 24, 7) });
			const altura = await page.$eval('#vs-go', (e) => e.getBoundingClientRect().height);

			await page.click('#vs-go');
			await page.waitForFunction(() => /^Substituir: 1$/.test(document.getElementById('vs-go').textContent));
			assert.deepStrictEqual(await gravadas(page), [], 'substituiu sem perguntar');
			assert.ok(/^X_AE24\.aep já existe/.test(await texto(page, '#fw-status')), await texto(page, '#fw-status'));
			assert.ok(/será substituída/.test(await page.getAttribute('#fw-status', 'title')), 'o texto inteiro não está na dica');
			assert.strictEqual(await page.$eval('#vs-go', (e) => e.getBoundingClientRect().height), altura, 'o botão mudou de altura');
			await page.dblclick('#vs-go'); // o reflexo: o clique duplo não confirma (a pausa)
			await page.waitForTimeout(300);
			assert.deepStrictEqual(await gravadas(page), [], 'o clique duplo substituiu');
			await page.waitForTimeout(800);
			await page.click('#vs-go');
			await page.waitForFunction(() => window.DISCO['/vfx/PROJ/X_AE24.aep'][40] === 0);
			await page.context().close();
		});

		await check('A7: o clique logo depois da pergunta (sem a pausa) não confirma', async () => {
			const page = await versionador(browser, { antes: () => window.ARQ('/vfx/PROJ/X_AE24.aep', 24, 7) });

			await page.click('#vs-go');
			await page.waitForFunction(() => /^Substituir/.test(document.getElementById('vs-go').textContent));
			await page.click('#vs-go');
			await page.waitForTimeout(300);
			assert.deepStrictEqual(await gravadas(page), []);
			await page.context().close();
		});

		await check('A7: trocar a pasta ou as versões cancela a pergunta', async () => {
			const page = await versionador(browser, { antes: () => window.ARQ('/vfx/PROJ/X_AE24.aep', 24, 7) });

			await page.click('#vs-go');
			await page.waitForFunction(() => /^Substituir/.test(document.getElementById('vs-go').textContent));
			await page.click('.vs-row[data-major="23"] .fw-head'); // marca outra versão
			assert.ok(/^Salvar: 2/.test(await botao(page)), 'as versões novas mantiveram a pergunta: ' + (await botao(page)));
			await page.click('#vs-go');
			await page.waitForFunction(() => /^Substituir/.test(document.getElementById('vs-go').textContent));
			await page.fill('#vs-folder', '/vfx/COPIAS');
			assert.ok(/^Salvar/.test(await botao(page)), 'a pasta nova manteve a pergunta');
			await page.context().close();
		});

		await check('A7: com duas versões, a que existe é só a segunda: a pergunta vem (não só a primeira é conferida)', async () => {
			const page = await versionador(browser, { versoes: [24, 23], antes: () => window.ARQ('/vfx/PROJ/X_AE23.aep', 23, 7) });

			await page.click('#vs-go');
			await page.waitForFunction(() => /^Substituir: 1$/.test(document.getElementById('vs-go').textContent));
			assert.deepStrictEqual(await gravadas(page), [], 'gravou a AE24 antes de perguntar da AE23');
			await page.context().close();
		});

		await check('A7 (a): o projeto trocado com a pergunta na tela cancela a pergunta; a de Y é outra', async () => {
			const page = await versionador(browser, { antes: () => { window.ARQ('/vfx/PROJ/X_AE24.aep', 24, 7); window.ARQ('/vfx/PROJ/Y.aep', 25); window.ARQ('/vfx/PROJ/Y_AE24.aep', 24, 9); } });

			await page.click('#vs-go');
			await page.waitForFunction(() => /^Substituir/.test(document.getElementById('vs-go').textContent));
			await page.evaluate(() => { window.PROJETO = '/vfx/PROJ/Y.aep'; window.dispatchEvent(new Event('focus')); });
			await page.waitForFunction(() => /^Salvar/.test(document.getElementById('vs-go').textContent));
			await page.click('#vs-go');
			await page.waitForFunction(() => /^Substituir/.test(document.getElementById('vs-go').textContent));
			assert.ok(/^Y_AE24\.aep já existe/.test(await texto(page, '#fw-status')), await texto(page, '#fw-status'));
			assert.deepStrictEqual(await gravadas(page), []);
			await page.context().close();
		});

		await check('A7 (b): o projeto trocado e o clique antes da releitura: a cópia do outro projeto também pergunta', async () => {
			const page = await versionador(browser, { antes: () => { window.ARQ('/vfx/PROJ/X_AE24.aep', 24, 7); window.ARQ('/vfx/PROJ/Y.aep', 25); window.ARQ('/vfx/PROJ/Y_AE24.aep', 24, 9); } });

			await page.click('#vs-go');
			await page.waitForFunction(() => /^Substituir/.test(document.getElementById('vs-go').textContent));
			await page.waitForTimeout(800);
			await page.evaluate(() => { window.PROJETO = '/vfx/PROJ/Y.aep'; }); // o After já está em Y; a janela ainda mostra X
			await page.click('#vs-go');
			await page.waitForFunction(() => /^Y_AE24\.aep já existe/.test(document.getElementById('fw-status').textContent));
			assert.deepStrictEqual(await gravadas(page), [], 'substituiu Y_AE24 com a confirmação de X_AE24');
			assert.strictEqual(await page.evaluate(() => window.DISCO['/vfx/PROJ/Y_AE24.aep'][40]), 9);
			await page.context().close();
		});

		await check('A7 (c): a cópia de um colega que aparece enquanto o projeto é salvo não é substituída', async () => {
			const page = await versionador(browser, { antes: () => { window.GANCHO.salvar = () => window.ARQ('/vfx/PROJ/X_AE24.aep', 24, 5); } });

			await page.click('#vs-go');
			await page.waitForFunction(() => /^Substituir: 1$/.test(document.getElementById('vs-go').textContent));
			assert.deepStrictEqual(await gravadas(page), []);
			assert.strictEqual(await page.evaluate(() => window.DISCO['/vfx/PROJ/X_AE24.aep'][40]), 5);
			await page.context().close();
		});

		await check('A7 (d): duas versões, a segunda existia; a primeira aparece antes do Confirmar e pergunta de novo', async () => {
			const page = await versionador(browser, { versoes: [24, 23], antes: () => window.ARQ('/vfx/PROJ/X_AE23.aep', 23, 7) });

			await page.click('#vs-go');
			await page.waitForFunction(() => /^Substituir: 1$/.test(document.getElementById('vs-go').textContent));
			await page.evaluate(() => window.ARQ('/vfx/PROJ/X_AE24.aep', 24, 5)); // o colega salvou a AE24 agora
			await page.waitForTimeout(800);
			await page.click('#vs-go');
			await page.waitForFunction(() => /^X_AE24\.aep já existe/.test(document.getElementById('fw-status').textContent));
			assert.strictEqual(await page.evaluate(() => window.DISCO['/vfx/PROJ/X_AE24.aep'][40]), 5, 'a cópia nova do colega foi substituída');
			assert.deepStrictEqual(await gravadas(page), [], 'gravou alguma antes de a pessoa ver a pergunta nova');
			await page.waitForTimeout(800);
			await page.click('#vs-go'); // a AE23 já estava confirmada: só a AE24 foi perguntada de novo
			await page.waitForFunction(() => window.DISCO['/vfx/PROJ/X_AE24.aep'][40] === 0 && window.DISCO['/vfx/PROJ/X_AE23.aep'][40] === 0);
			await page.context().close();
		});

		await check('A7 (e): o disco que não responde não vira "não existe": nada é gravado e o aviso diz que não deu para ler', async () => {
			const page = await versionador(browser, { antes: () => { window.ERROS['/vfx/PROJ/X_AE24.aep'] = 'EACCES'; } });

			await page.click('#vs-go');
			await page.waitForFunction(() => /não deu para ler/.test(document.getElementById('fw-status').textContent));
			assert.deepStrictEqual(await gravadas(page), []);
			await page.context().close();
		});

		await check('A7 (f): o projeto aberto é o próprio X_AE24.aep: a cópia não o substitui', async () => {
			const page = await versionador(browser, { projeto: '/vfx/PROJ/X_AE24.aep' });

			await page.click('#vs-go');
			await page.waitForFunction(() => /próprio projeto aberto/.test(document.getElementById('fw-status').textContent));
			assert.deepStrictEqual(await gravadas(page), []);
			await page.context().close();
		});

		await check('A7: o arquivo que aparece entre a conferência e a gravação não é substituído (gravação exclusiva)', async () => {
			const page = await versionador(browser, { antes: () => { window.GANCHO.link = (b) => { if (!window.DISCO[b]) window.ARQ(b, 24, 6); }; } });

			await page.click('#vs-go');
			await page.waitForFunction(() => /^Substituir: 1$/.test(document.getElementById('vs-go').textContent));
			assert.strictEqual(await page.evaluate(() => window.DISCO['/vfx/PROJ/X_AE24.aep'][40]), 6);
			assert.deepStrictEqual(await gravadas(page), []);
			await page.context().close();
		});

		await check('A4 (CATADOR e TIPÓGRAFO): o texto de vazio não pisca sobre dados bons, e o erro da leitura sai quando ela volta', async () => {
			for (const url of ['catador.html?mock', 'fonts.html?mock']) {
				const page = await abrir(browser, url, { width: 460, height: 620 }, falhaUmaVez);

				assert.ok(/PAD_058/.test(await texto(page, '#fw-status')), url + ': o erro não apareceu');
				await page.evaluate(() => window.dispatchEvent(new Event('focus'))); // a leitura volta
				await page.waitForTimeout(1500);
				assert.ok(!/PAD_058/.test(await texto(page, '#fw-status')), url + ': o erro ficou no rodapé com a leitura certa: ' + (await texto(page, '#fw-status')));
				assert.deepStrictEqual(await page.evaluate(() => window.VISTOS.filter((t) => /nada para mostrar|não tem arquivos|nenhuma fonte|tudo no lugar/.test(t))), [], url + ': a linha de vazio piscou sobre dados bons');
				await page.context().close();
			}
		});

		await check('A3 (PROMeiro): o Enter segurado num card abre uma vez só', async () => {
			const page = await abrir(browser, 'promeiro.html?mock=janela', { width: 900, height: 680 });

			await page.evaluate(() => { window.CLIQUES = 0; document.addEventListener('click', (e) => { if (e.target.closest('[data-abrir]')) window.CLIQUES++; }, true); });
			await page.focus('.prod-card');
			for (let i = 0; i < 8; i++) {
				await page.keyboard.down('Enter');
				await page.waitForTimeout(25);
			}
			await page.keyboard.up('Enter');
			assert.strictEqual(await page.evaluate(() => window.CLIQUES), 1, 'o Enter preso abriu várias vezes');
			await page.context().close();
		});

		await check('A11 (TIPÓGRAFO): o mouse parado não rouba a marca das setas e nunca há duas linhas realçadas', async () => {
			const page = await abrir(browser, 'fonts.html?mock', { width: 460, height: 520 });

			await page.waitForSelector('.fw-head');
			await page.locator('.fw-head').first().click();
			await page.waitForSelector('.fw-swap input');
			await page.locator('.fw-swap input').first().click();
			await page.waitForSelector('.fw-items button');

			const caixa = await page.locator('.fw-items button').nth(4).boundingBox();
			const realcadas = () => page.$$eval('.fw-items button', (l) => l.map((x, i) => (x.classList.contains('is-hover') ? i : -1)).filter((i) => i >= 0));
			const fundoDoMouse = () => page.evaluate(() => { const e = [...document.querySelectorAll('.fw-items button')].filter((b) => b.matches(':hover'))[0]; return e ? [e.classList.contains('is-hover'), getComputedStyle(e).backgroundColor] : null; });

			await page.mouse.move(caixa.x + 20, caixa.y + 6);
			await page.mouse.move(caixa.x + 30, caixa.y + 8, { steps: 4 });
			assert.deepStrictEqual(await realcadas(), [4], 'o mouse que se mexeu não marcou a linha');
			await page.keyboard.press('ArrowUp');
			await page.keyboard.press('ArrowUp');
			await page.waitForTimeout(400); // a linha marcada rola para a vista, por baixo do mouse parado
			assert.deepStrictEqual(await realcadas(), [2], 'o mouse parado roubou a marca: ' + JSON.stringify(await realcadas()));
			const sob = await fundoDoMouse();

			assert.ok(!sob || sob[0] || sob[1] === 'rgba(0, 0, 0, 0)', 'a linha sob o mouse parado também está realçada: ' + JSON.stringify(sob));
			await page.context().close();
		});

		await check('A1 (pausa): o segundo clique logo depois da pergunta (dois cliques separados, sem ser clique duplo) não confirma, no CATADOR e na borracha', async () => {
			let page = await abrir(browser, 'catador.html?mock', { width: 460, height: 620 });

			await page.click('#app-menu > summary');
			await page.click('[data-action="migrate"]');
			await page.waitForFunction(() => /^Migrar: \d+/.test(document.getElementById('cw-go').textContent));
			await page.waitForTimeout(2300);
			await page.click('#cw-go');
			await page.waitForTimeout(150);
			await page.click('#cw-go');
			await page.waitForTimeout(300);
			assert.strictEqual((await chamadas(page, 'migrateBegin')).length, 0, 'o clique dentro da pausa migrou');
			await page.context().close();
			page = await abrir(browser, 'labels.html?mock', { width: 520, height: 680 });
			await page.click('#lb-clear');
			await page.waitForTimeout(150);
			await page.click('#lb-clear');
			await page.waitForTimeout(300);
			assert.strictEqual((await chamadas(page, 'tagsClearAll')).length, 0, 'o clique dentro da pausa limpou tudo');
			await page.context().close();
		});

		await check('A18 (relógio): o Esc da borracha leva o relógio de 4 s junto: a pergunta seguinte não é desfeita por ele', async () => {
			const page = await abrir(browser, 'labels.html?mock', { width: 520, height: 680 });
			const perguntando = () => page.$eval('#lb-clear', (e) => e.classList.contains('is-confirm'));

			await page.click('#lb-clear'); // t0
			await page.waitForTimeout(100);
			await page.keyboard.press('Escape');
			await page.waitForTimeout(400);
			await page.click('#lb-clear'); // t0 + 0,5 s: a pergunta nova vai até t0 + 4,5 s
			await page.waitForTimeout(3600); // t0 + 4,1 s: o relógio do primeiro clique (t0 + 4 s) já passou
			assert.strictEqual(await perguntando(), true, 'o relógio antigo desfez a pergunta nova');
			await page.context().close();
		});

		await check('A4 (TIPÓGRAFO): o After sem o banco de fontes (abaixo do 2024) não deixa o topo em "lendo o projeto…"', async () => {
			const page = await abrir(browser, 'fonts.html?mock', { width: 460, height: 620 }, `(() => {
				let v;
				const troca = (f) => async function (m, a) { const r = await f.call(this, m, a); return m === 'fontsProject' && r && !r.igual ? Object.assign({}, r, { supported: false }) : r; };

				Object.defineProperty(window, 'PAD_MOCK_HOST', { configurable: true, get: () => v, set: (x) => { v = { call: troca(x.call), callComAvisos: troca(x.callComAvisos) }; } });
			})()`);

			await page.waitForTimeout(1200);
			assert.ok(!/lendo o projeto/.test(await texto(page, '#fw-file')), await texto(page, '#fw-file'));
			assert.ok(/2024 ou mais novo/.test(await texto(page, '#fw-empty')), await texto(page, '#fw-empty'));
			await page.context().close();
		});

		await check('A11 (TIPÓGRAFO): girar a roda com o mouse parado marca a linha de baixo do mouse (uma só realçada)', async () => {
			const page = await abrir(browser, 'fonts.html?mock', { width: 460, height: 520 });

			await page.waitForSelector('.fw-head');
			await page.locator('.fw-head').first().click();
			await page.waitForSelector('.fw-swap input');
			await page.locator('.fw-swap input').first().click();
			await page.waitForSelector('.fw-items button');

			const caixa = await page.locator('.fw-items button').nth(1).boundingBox();

			await page.mouse.move(caixa.x + 20, caixa.y + 6);
			await page.mouse.move(caixa.x + 30, caixa.y + 8, { steps: 3 });
			await page.keyboard.press('ArrowDown');
			await page.keyboard.press('ArrowDown');
			await page.mouse.wheel(0, 60);
			await page.waitForTimeout(500);

			const r = await page.evaluate(() => {
				const l = [...document.querySelectorAll('.fw-items button')];
				const marcadas = l.filter((x) => x.classList.contains('is-hover'));
				const sob = l.find((x) => x.matches(':hover'));

				return { n: marcadas.length, igual: !sob || marcadas[0] === sob };
			});

			assert.strictEqual(r.n, 1, 'há ' + r.n + ' linhas realçadas');
			assert.ok(r.igual, 'a linha realçada não é a de baixo do mouse');
			await page.context().close();
		});

		await check('A7 (aepversion): o link que falha (EPERM, comum em SMB) cai na cópia exclusiva; e o arquivo que aparece nesse meio tempo não é substituído', async () => {
			let page = await versionador(browser, { antes: () => { window.GANCHO.link = () => { throw Object.assign(new Error('EPERM'), { code: 'EPERM' }); }; } });

			await page.click('#vs-go');
			await page.waitForFunction(() => window.DISCO['/vfx/PROJ/X_AE24.aep']);
			assert.deepStrictEqual(await page.evaluate(() => Object.keys(window.DISCO).filter((k) => /\.tmp$/.test(k))), [], 'sobrou .tmp');
			await page.context().close();
			page = await versionador(browser, { antes: () => { window.GANCHO.link = (b) => { window.ARQ(b, 24, 6); throw Object.assign(new Error('EPERM'), { code: 'EPERM' }); }; } });
			await page.click('#vs-go');
			await page.waitForFunction(() => /^Substituir: 1$/.test(document.getElementById('vs-go').textContent));
			assert.strictEqual(await page.evaluate(() => window.DISCO['/vfx/PROJ/X_AE24.aep'][40]), 6, 'a cópia do colega foi substituída');
			assert.deepStrictEqual(await page.evaluate(() => Object.keys(window.DISCO).filter((k) => /\.tmp$/.test(k))), [], 'sobrou .tmp');
			await page.context().close();
		});

		await check('A7 (aepversion): o unlink que falha não deixa o .tmp ligado à cópia: o nome é único por gravação', async () => {
			const page = await versionador(browser, { antes: () => { window.ERROS_UNLINK = true; } });

			await page.click('#vs-go');
			await page.waitForFunction(() => window.DISCO['/vfx/PROJ/X_AE24.aep']);
			const nomes = await page.evaluate(() => window.GRAVADAS.concat(Object.keys(window.DISCO)).filter((k) => /\.tmp$/.test(k)));

			assert.ok(nomes.every((n) => n !== '/vfx/PROJ/X_AE24.aep.tmp'), 'o .tmp tem o nome fixo: ' + nomes);
			await page.context().close();
		});

		await check('A7: o foco volta ao botão depois da pergunta (o segundo Enter confirma)', async () => {
			const page = await versionador(browser, { antes: () => window.ARQ('/vfx/PROJ/X_AE24.aep', 24, 7) });

			await page.focus('#vs-go');
			await page.keyboard.press('Enter');
			await page.waitForFunction(() => /^Substituir/.test(document.getElementById('vs-go').textContent));
			assert.strictEqual(await page.evaluate(() => document.activeElement.id), 'vs-go');
			await page.waitForTimeout(800);
			await page.keyboard.press('Enter');
			await page.waitForFunction(() => window.DISCO['/vfx/PROJ/X_AE24.aep'][40] === 0);
			await page.context().close();
		});

		// o clique duplo de verdade: dois cliques no mesmo ponto, o segundo com detail 2
		const duplo = async (page, alvo) => {
			const r = await alvo.boundingBox();

			await page.mouse.move(r.x + r.width / 2, r.y + r.height / 2);
			for (const n of [1, 2]) {
				await page.mouse.down({ clickCount: n });
				await page.mouse.up({ clickCount: n });
				await page.waitForTimeout(150);
			}
			await page.waitForTimeout(500);
		};

		await check('clique duplo (CONTRARREGRA): "Editar as etiquetas", no menu, não aplica a etiqueta de baixo', async () => {
			const page = await abrir(browser, 'labels.html?mock', { width: 500, height: 600 });

			await page.click('#app-menu summary');
			await page.waitForTimeout(400);
			await duplo(page, page.locator('#app-menu [data-action="config"]'));
			assert.strictEqual((await chamadas(page, 'promeiroPedir')).length, 1);
			assert.strictEqual((await chamadas(page, 'tagsApply')).length, 0, 'aplicou a etiqueta de baixo do menu');
			await page.context().close();
		});

		await check('clique duplo (os menus "⋯" de todas as janelas): o segundo não chega ao que está embaixo', async () => {
			for (const janela of ['index', 'catador', 'confeiteiro', 'converter', 'files', 'finder', 'fonts', 'labels', 'light', 'versioner', 'productions', 'projetista']) {
				const page = await abrir(browser, janela + '.html?mock' + (janela === 'projetista' ? '=created' : ''), { width: 900, height: 800 });

				await page.evaluate(() => { PAD_BRIDGE.openUrl = () => { }; });
				await page.locator('.actions-menu summary:visible').first().click();
				await page.waitForTimeout(400);
				await page.evaluate(() => {
					window.CLIQUES = 0;
					window.addEventListener('click', () => { window.CLIQUES++; });
				});
				await duplo(page, page.locator('.menu-popover button[data-action="docs"]:visible').first());
				assert.strictEqual(await page.evaluate(() => window.CLIQUES), 1, janela);
				assert.strictEqual(await page.locator('.actions-menu[open]').count(), 0, janela + ': o menu ficou aberto');
				await page.context().close();
			}
		});

		await check('clique duplo (PROMeiro): escolher a praça no menu não abre o card de baixo', async () => {
			const tamanho = { width: 440, height: 840 };
			let page = await abrir(browser, 'promeiro.html?mock=janela', tamanho);

			await page.click('#pr-praca');

			const n = await page.locator('.pr-menu-item').count();

			await page.context().close();
			assert.ok(n > 1);
			for (let i = 0; i < n; i++) {
				page = await abrir(browser, 'promeiro.html?mock=janela', tamanho);
				await page.click('#pr-praca');
				await page.waitForTimeout(300);
				await duplo(page, page.locator('.pr-menu-item').nth(i));
				assert.strictEqual(await page.getAttribute('body', 'data-tela'), 'lista', 'a praça ' + (i + 1) + ' abriu uma Produção');
				assert.strictEqual(await page.locator('.pr-menu').count(), 0, 'o menu não fechou');
				await page.context().close();
			}
		});

		await check('clique duplo (busca): o card do Trello e a mensagem do Teams abrem uma vez; reler os textos não os repete', async () => {
			const page = await abrir(browser, 'finder.html?mock', { width: 700, height: 1200 });

			await page.evaluate(() => {
				window.URLS = 0;
				PAD_BRIDGE.openUrl = () => { window.URLS++; };
			});
			let links = 0;

			for (const texto of ['globo', 'bbb', 'domingao', 'tela']) {
				await page.fill('#q-paths', texto);
				await page.waitForTimeout(600);
				for (const alvo of ['button.tr-card', 'button.tm-msg']) {
					if (!await page.locator(alvo).count()) continue;
					await page.evaluate(() => { window.URLS = 0; });
					await duplo(page, page.locator(alvo).first());
					assert.strictEqual(await page.evaluate(() => window.URLS), 1, alvo);
					links++;
				}
			}
			assert.ok(links, 'nenhum card nem mensagem para clicar');

			await page.click('#tab-texts');
			await page.waitForTimeout(1200);
			await page.fill('#q-texts', 'a');
			await page.waitForTimeout(500);

			const n = await page.locator('.text-row').count();

			assert.ok(n);
			await duplo(page, page.locator('.finder-refresh:visible'));
			await page.waitForTimeout(1200);
			assert.strictEqual(await page.locator('.text-row').count(), n, 'clique duplo');
			// duas leituras seguidas, a segunda no meio da primeira (dois cliques com uma pausa, na rede lenta)
			await page.evaluate(() => {
				const real = window.PAD_MOCK_HOST.call;

				window.PAD_MOCK_HOST.call = async function (method) {
					const res = await real.apply(this, arguments);

					if (method === 'textIndexChunk') await new Promise((r) => setTimeout(r, 700));

					return res;
				};
			});
			await page.click('.finder-refresh:visible');
			await page.waitForTimeout(400);
			await page.click('.finder-refresh:visible');
			await page.waitForTimeout(6000);
			assert.strictEqual(await page.locator('.text-row').count(), n, 'os textos se repetiram');
			await page.context().close();
		});

		await check('clique duplo (CONFEITEIRO): o Salvar sem layers só pergunta, e o "+ efeito" não acrescenta uma opção', async () => {
			const page = await abrir(browser, 'confeiteiro.html?mock', { width: 1260, height: 1500 });

			await duplo(page, page.locator('#btn-fx'));
			assert.strictEqual(await page.locator('.fx-opt').count(), 2);
			await page.waitForTimeout(700);
			await duplo(page, page.locator('.fx-line .row-del').first());
			await page.waitForTimeout(700);
			assert.strictEqual(await page.locator('.fx-opt').count(), 0);

			await page.fill('#atr-picker input', 'domingao');
			await page.waitForTimeout(900);
			await page.press('#atr-picker input', 'Enter');
			await page.fill('#f-config', 'SERVICO');
			for (let i = 0; i < 20 && await page.locator('#layers .row-del').count(); i++) {
				await page.locator('#layers .row-del').first().click();
				await page.waitForTimeout(700);
			}
			assert.strictEqual(await page.locator('#layers .row-del').count(), 0, 'a cena ainda tem layers');
			await duplo(page, page.locator('#btn-save'));
			await page.waitForTimeout(400);
			assert.ok(!await page.evaluate(() => !!window.PAD_MOCK_SAVED), 'salvou sem a confirmação');
			assert.ok(/clique de novo/.test(await page.textContent('#save-hint')), await page.textContent('#save-hint'));
			await page.waitForTimeout(1000);
			await duplo(page, page.locator('#btn-save'));
			await page.waitForTimeout(400);
			assert.ok(await page.evaluate(() => !!window.PAD_MOCK_SAVED), 'a confirmação não salvou');
			await page.context().close();
		});

		await check('nome de outro template (CONFEITEIRO): o Salvar pergunta qual e o que troca, e só o segundo clique salva', async () => {
			const preencher = async (qual) => {
				const page = await abrir(browser, 'confeiteiro.html?mock=' + qual, { width: 1260, height: 1000 });

				await page.fill('#atr-picker input', 'domingao');
				await page.waitForTimeout(900);
				await page.press('#atr-picker input', 'Enter');
				await page.fill('#f-config', 'SERVICO');

				return page;
			};
			const salvou = (page) => page.evaluate(() => !!window.PAD_MOCK_SAVED);
			const dica = (page) => page.evaluate(() => (document.querySelector('#save-hint .confeiteiro-dica') || {}).textContent || '');

			let page = await preencher('mesmo-nome');

			await duplo(page, page.locator('#btn-save'));
			assert.ok(!await salvou(page), 'o clique duplo salvou por cima');
			assert.strictEqual(await dica(page), 'clique de novo: troca a configuração e o preview de TARJA TEMPLATE.aep');
			assert.ok(await page.evaluate(() => document.querySelector('#toast').hidden || !/cancelado/.test(document.querySelector('#toast').textContent)), 'disse que foi cancelado');

			// a tecla presa não confirma
			await page.waitForTimeout(900);
			await page.evaluate(() => document.dispatchEvent(new KeyboardEvent('keydown', { key: 's', ctrlKey: true, metaKey: true, repeat: true, bubbles: true })));
			await page.waitForTimeout(400);
			assert.ok(!await salvou(page), 'a tecla presa confirmou');

			// mexeu no formulário: a pergunta some e o próximo clique pergunta de novo, sem a confirmação
			await page.fill('#f-config', 'CONVIDADO');
			assert.strictEqual(await dica(page), '');
			await page.click('#btn-save');
			await page.waitForTimeout(500);
			assert.ok(!await salvou(page), 'o nome novo valeu como confirmado');
			assert.deepStrictEqual((await chamadas(page, 'confeiteiroSave')).map((c) => !!c.args.confirmado), [false, false], 'mandou a confirmação');

			// tirar um layer, mudar o jeito dele, pôr uma variação ou capturar de novo também tira a pergunta da tela
			for (const [o, mexer] of [
				['um layer a menos', () => page.locator('#layers .row-del').last().click()],
				['um layer a mais', () => page.click('#btn-layers')],
				['uma variação', () => page.click('#btn-fx')],
				['outra atração', () => page.fill('#atr-picker input', 'x')]
			]) {
				if (!await dica(page)) {
					await page.waitForTimeout(900);
					await page.click('#btn-save');
					await page.waitForTimeout(500);
				}
				assert.ok(await dica(page), 'sem a pergunta para tirar: ' + o);
				await mexer();
				await page.waitForTimeout(700);
				assert.strictEqual(await dica(page), '', o + ': a pergunta ficou na tela');
				if (o === 'uma variação') await page.locator('#fx-box .fx-line .row-del').first().click();
			}
			await page.fill('#atr-picker input', 'domingao');
			await page.waitForTimeout(900);
			await page.press('#atr-picker input', 'Enter');
			await page.waitForTimeout(900);
			await page.click('#btn-save');
			await page.waitForTimeout(500);
			assert.ok(await dica(page));
			assert.ok(!await salvou(page));

			// a pasta mudou no meio: outra pergunta, com a mesma pausa
			await page.evaluate(() => { window.PAD_MOCK_PERGUNTA = { chave: 'depois' }; });
			await page.waitForTimeout(900);
			await duplo(page, page.locator('#btn-save'));
			assert.ok(!await salvou(page), 'salvou o que não foi perguntado');
			assert.ok(/clique de novo/.test(await dica(page)));
			await page.waitForTimeout(900);
			await page.click('#btn-save');
			await page.waitForTimeout(500);
			assert.ok(await salvou(page), 'o segundo clique não salvou');
			assert.strictEqual(await dica(page), '');
			await page.context().close();

			// sem layers: a pergunta dos layers e a do nome, uma de cada vez; e sem o template
			page = await preencher('sem-template');
			for (let i = 0; i < 20 && await page.locator('#layers .row-del').count(); i++) {
				await page.locator('#layers .row-del').first().click();
				await page.waitForTimeout(700);
			}
			for (const texto of [/nenhum layer/, /^clique de novo: troca a configuração e o preview de TARJA TEMPLATE, que ficou sem o template$/]) {
				await page.click('#btn-save');
				await page.waitForTimeout(1000);
				assert.ok(texto.test(await dica(page)), await dica(page));
				assert.ok(!await salvou(page));
			}
			await page.waitForTimeout(500);
			await page.keyboard.press('Control+s');
			await page.waitForTimeout(600);
			assert.ok(await salvou(page), 'o atalho não confirmou');
			await page.context().close();
		});

		await check('nome de outro template (CONFEITEIRO): a dica cabe em duas linhas, diz o que troca e o que fica, e não move os botões', async () => {
			const page = await abrir(browser, 'confeiteiro.html?mock=mesmo-nome', { width: 1150, height: 820 });
			const caixas = () => page.evaluate(() => ['#btn-test', '#btn-save'].map((q) => JSON.stringify(document.querySelector(q).getBoundingClientRect())).join());

			await page.fill('#atr-picker input', 'domingao');
			await page.waitForTimeout(900);
			await page.press('#atr-picker input', 'Enter');
			await page.fill('#f-config', 'SERVICO');
			await page.waitForTimeout(500);

			const antes = await caixas();
			const C = ['configuracao'];
			const CP = ['configuracao', 'preview'];
			const casos = [];

			for (const troca of [CP, C, ['preview'], []]) for (const fica of ['video', 'preview', '']) for (const script of [true, false]) for (const template of [true, false]) {
				const herda = (fica ? [fica] : []).concat(script ? ['script'] : []);

				if (fica === 'preview' && troca.includes('preview')) continue; // o preview fica ou é trocado
				if (!template && !troca.length && !herda.length) continue;
				casos.push({ template, troca, herda, passaAUsar: template && !troca.includes('configuracao') ? (troca.includes('preview') || fica === 'preview' ? C : CP) : [] });
			}
			assert.ok(casos.length > 25);

			for (const caso of casos) for (const nome of ['X', 'TARJA TEMPLATE', 'A'.repeat(224), 'PALAVRAS '.repeat(24).trim()]) {
				const lido = await page.evaluate(async (a) => {
					window.PAD_MOCK_PERGUNTA = Object.assign({}, a.caso, { nome: a.nome, template: a.caso.template ? a.nome + '.aep' : '', chave: 'c' + Math.random() });
					document.querySelector('#btn-save').click();
					for (let i = 0; i < 60; i++) {
						await new Promise((r) => setTimeout(r, 25));
						if (!document.querySelector('#btn-save').disabled) break;
					}

					const box = document.querySelector('#save-hint');
					const e = box.querySelector('.confeiteiro-dica');

					return { texto: e.textContent, cortou: e.scrollHeight > e.clientHeight + 1, linhas: Math.round(e.clientHeight / parseFloat(getComputedStyle(e).lineHeight)), title: box.title || box.getAttribute('data-tip'), leitor: box.querySelector('.confeiteiro-dica-inteira').textContent, oculto: e.getAttribute('aria-hidden') };
				}, { caso, nome });
				const onde = JSON.stringify(caso) + ' ' + nome.slice(0, 14) + ': ' + lido.texto;

				if (process.env.TEXTOS && nome === 'TARJA TEMPLATE') console.log(JSON.stringify([caso, lido.texto, lido.title]));
				assert.ok(lido.linhas <= 2 && !lido.cortou, 'não coube: ' + onde);
				assert.strictEqual(await caixas(), antes, 'moveu os botões: ' + onde);
				assert.ok(/^clique de novo/.test(lido.texto), onde);
				assert.strictEqual(/script/.test(lido.texto), caso.herda.includes('script'), onde);
				assert.strictEqual(/vídeo/.test(lido.texto), caso.herda.includes('video'), onde);
				assert.strictEqual(/troca/.test(lido.texto), caso.troca.length > 0, onde);
				assert.ok(lido.title.includes(nome) && lido.leitor === lido.title && lido.oculto === 'true', 'o nome inteiro sumiu: ' + onde);
				if (nome.length < 15) assert.ok(lido.texto.includes(nome.slice(0, 5)), onde);
				await page.evaluate(() => { document.querySelector('#f-tip').value += '.'; document.querySelector('#f-tip').dispatchEvent(new Event('input', { bubbles: true })); });
				await page.waitForTimeout(40);
				assert.strictEqual(await page.evaluate(() => document.querySelector('#save-hint').textContent + (document.querySelector('#save-hint').title || document.querySelector('#save-hint').getAttribute('data-tip') || '')), '', 'sobrou da dica: ' + onde);
			}
			await page.context().close();
		});

		await check('leitura atrasada (CONFEITEIRO): o Enter logo depois de trocar a atração escolhe a do texto de agora', async () => {
			const page = await abrir(browser, 'confeiteiro.html?mock', { width: 1260, height: 1200 });
			const campo = '#atr-picker input';

			for (const [antes, texto, nome] of [['domingao', 'premio rede', /PR[EÊ]MIO REDE GLOBO/], ['', 'domingao com', /DOMING[AÃ]O COM HUCK/]]) {
				await page.fill(campo, antes);
				await page.waitForTimeout(900);
				await page.fill(campo, texto);
				await page.press(campo, 'Enter');
				assert.strictEqual(await page.inputValue(campo), texto, 'escolheu a da lista de antes');
				await page.waitForTimeout(1200);
				assert.ok(nome.test(await page.inputValue(campo)), await page.inputValue(campo));
			}
			await page.context().close();
		});

		// o mesmo seletor da atração nas duas janelas: O CONFEITEIRO e o editor de config d'A FORMA
		const SELETORES = {
			CONFEITEIRO: () => abrir(browser, 'confeiteiro.html?mock', { width: 1260, height: 1200 }),
			'editor de config': async () => {
				const page = await abrir(browser, 'index.html?mock', { width: 560, height: 1100 });

				await page.locator('.tree-row:visible', { hasText: 'LETTERING SOLTO' }).first().click();
				await page.waitForTimeout(500);
				await page.click('#btn-edit-config');
				await page.waitForSelector('#cfg-atracao');
				await page.waitForTimeout(500);

				return page;
			}
		};
		// na página: as buscas (projectLookup) e, com tipos, a leitura dos tipos de projeto ficam presas em window.PRESAS até o
		// teste soltar; ESCREVE(texto), ENTER(), ESPERA(ms) e VALOR() mexem no campo do seletor
		const prende = (page) => page.evaluate(() => {
			const real = window.PAD_MOCK_HOST.call;
			const campo = document.querySelector('.atr-picker input, #atr-picker input');

			window.PRESAS = [];
			window.PAD_MOCK_HOST.call = async function (method, args) {
				if (method === 'projectLookup' || (method === 'projectTypes' && window.PRENDE_TIPOS)) await new Promise((solta, erra) => window.PRESAS.push({ method, solta, erra: () => erra(new Error('#PAD_058 - caiu')) }));

				const res = await real.call(this, method, args);

				// o tipo da atração, como no índice de verdade (o mock não dá): o ícone dela depende dos tipos
				if (method === 'projectLookup') (res.matches || []).forEach((m) => { m.tipo = m.tipo || 'PROGRAMAS'; });

				return res;
			};
			window.ESPERA = (ms) => new Promise((r) => setTimeout(r, ms));
			window.ESCREVE = (t) => {
				campo.focus();
				campo.value = t;
				campo.dispatchEvent(new Event('input', { bubbles: true }));
			};
			window.ENTER = () => campo.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
			window.VALOR = () => campo.value;
			// pelo .hidden, que já é true enquanto a lista some (motion.js), e não pelo atributo, que espera a animação
			window.LISTA = () => Array.from(document.querySelectorAll('.atr-list .combo-title')).filter((n) => !n.closest('.atr-list').hidden).map((n) => n.textContent);
		});

		for (const janela of Object.keys(SELETORES)) {
			await check('leitura atrasada (' + janela + '): o Enter espera a lista do texto de agora, e só ela, também na primeira busca, e a do texto de antes não entra', async () => {
				const page = await SELETORES[janela]();

				await prende(page);
				const visto = await page.evaluate(async () => {
					const out = [];

					// a primeira busca do seletor: o Enter depois da resposta escolhe, com os tipos ainda no ar
					window.PRENDE_TIPOS = true;
					ESCREVE('domingao');
					await ESPERA(200);
					PRESAS[0].solta();
					await ESPERA(300);
					ENTER();
					await ESPERA(300);
					out.push([PRESAS.length, PRESAS[1] && PRESAS[1].method, VALOR()]);
					PRESAS[1].solta();
					await ESPERA(300);
					out.push(VALOR());

					// a resposta do texto de antes, na pausa e depois da de agora
					ESCREVE('chef');
					await ESPERA(200);
					ESCREVE('premio');
					ENTER();
					PRESAS[2].solta();
					await ESPERA(300);
					out.push([VALOR(), LISTA().some((t) => /CHEF/.test(t))]);
					PRESAS[3].solta();
					await ESPERA(300);
					out.push(VALOR());

					// digitar depois do Enter larga o Enter: só a lista aparece
					ESCREVE('chef');
					ENTER();
					ESCREVE('vem ai');
					await ESPERA(200);
					PRESAS[4].solta();
					await ESPERA(300);
					out.push([VALOR(), LISTA()[0]]);

					return out;
				});

				assert.deepStrictEqual(visto, [[2, 'projectTypes', 'DOMINGÃO COM HUCK'], 'DOMINGÃO COM HUCK', ['premio', false], 'PRÊMIO REDE GLOBO', ['vem ai', 'VEM AÍ']]);
				await page.context().close();
			});

			await check('leitura atrasada (' + janela + '): o Enter não escolhe se a busca falhou, se o texto foi apagado ou se o foco saiu; o clique vale por cima dele', async () => {
				const page = await SELETORES[janela]();

				await prende(page);
				const visto = await page.evaluate(async () => {
					const out = [];

					ESCREVE('chef');
					ENTER();
					await ESPERA(200);
					PRESAS[0].erra();
					await ESPERA(300);
					out.push([VALOR(), LISTA(), !!document.querySelector('.atr-nova.is-open')]);

					ESCREVE('chef');
					ENTER();
					await ESPERA(200);
					ESCREVE('');
					PRESAS[1].solta();
					await ESPERA(300);
					out.push([VALOR(), LISTA()]);

					ESCREVE('chef');
					ENTER();
					await ESPERA(200);
					document.activeElement.blur();
					await ESPERA(200);
					PRESAS[2].solta();
					await ESPERA(300);
					out.push([VALOR(), document.activeElement === document.body]);

					// com a lista de antes à vista, o Enter e depois o clique numa linha dela
					ESCREVE('domingao');
					await ESPERA(200);
					PRESAS[3].solta();
					await ESPERA(300);
					ESCREVE('premio');
					ENTER();
					await ESPERA(200);
					document.querySelector('.atr-list .combo-item').click();
					PRESAS[4].solta();
					await ESPERA(300);
					out.push([VALOR(), LISTA()]);

					return out;
				});

				assert.deepStrictEqual(visto, [['chef', ['nova atração'], false], ['', []], ['chef', true], ['DOMINGÃO COM HUCK', []]]);
				await page.context().close();
			});

			await check('a última linha usada (' + janela + '): a seta marca, o mouse que anda leva a marca, e o Enter escolhe essa; só o mouse por cima não escolhe', async () => {
				for (const seta of [true, false]) {
					const page = await SELETORES[janela]();

					await prende(page);
					await page.evaluate(async () => {
						const presa = window.PAD_MOCK_HOST.call;

						window.PAD_MOCK_HOST.call = async function (method) {
							const res = await presa.apply(this, arguments);

							if (method === 'projectLookup') res.matches = ['SOM', 'SOM BRASIL', 'SOM LIVRE'].map((n) => ({ name: n, path: '/Volumes/VFX/' + n, display: n, tipo: '', score: 9, out: '' }));

							return res;
						};
						ESCREVE('som');
						await ESPERA(200);
						PRESAS[0].solta();
						await ESPERA(600);
					});

					const nomes = await page.evaluate(() => LISTA());
					const linha = page.locator('.atr-list .combo-item').nth(2);

					assert.ok(nomes.length >= 4, 'poucas linhas: ' + nomes);
					if (seta) await page.keyboard.press('ArrowDown');
					await linha.scrollIntoViewIfNeeded();

					const r = await linha.boundingBox();

					await page.mouse.move(r.x + 40, r.y + r.height / 2 - 3);
					await page.mouse.move(r.x + 44, r.y + r.height / 2);
					assert.strictEqual(await page.evaluate(() => document.querySelectorAll('.atr-list .is-hover').length), seta ? 1 : 0);
					await page.keyboard.press('Enter');
					await page.waitForTimeout(400);
					assert.strictEqual(await page.evaluate(() => VALOR()), nomes[seta ? 2 : 0]);
					await page.context().close();
				}
			});

			await check('leitura atrasada (' + janela + '): sair do seletor e voltar larga o Enter, colar por cima o mesmo texto também, e a busca superada não lê os tipos', async () => {
				const page = await SELETORES[janela]();

				await prende(page);
				const visto = await page.evaluate(async () => {
					const out = [];

					// a primeira busca, superada pelo texto seguinte: só a de agora pede os tipos
					window.PRENDE_TIPOS = true;
					ESCREVE('chef');
					await ESPERA(200);
					ESCREVE('domingao');
					await ESPERA(200);
					PRESAS[0].solta();
					await ESPERA(300);
					out.push(PRESAS.map((x) => x.method));
					window.PRENDE_TIPOS = false;
					PRESAS.slice(1).forEach((x) => x.solta());
					await ESPERA(800);
					window.PRESAS = [];

					// sai, passa dos 120 ms e volta antes da resposta: a lista aparece, sem escolher
					ESCREVE('premio');
					ENTER();
					await ESPERA(200);
					const daBusca = document.activeElement;

					daBusca.blur();
					await ESPERA(200);
					daBusca.focus();
					PRESAS[0].solta();
					await ESPERA(300);
					out.push([VALOR(), LISTA()[0]]);

					// o mesmo texto de novo, depois do Enter
					ESCREVE('chef');
					ENTER();
					ESCREVE('chef');
					await ESPERA(200);
					PRESAS[1].solta();
					await ESPERA(300);
					out.push([VALOR(), LISTA()[0]]);

					return out;
				});

				assert.deepStrictEqual(visto, [['projectLookup', 'projectLookup'], ['premio', 'PRÊMIO REDE GLOBO'], ['chef', 'CHEF DE ALTO NÍVEL']]);
				await page.context().close();
			});

			await check('a atração repetida (' + janela + '): o ano da pasta ao lado do tipo; a que não repete, sem ele', async () => {
				const page = await SELETORES[janela]();

				await prende(page);
				const visto = await page.evaluate(async () => {
					const presa = window.PAD_MOCK_HOST.call;

					window.PAD_MOCK_HOST.call = async function (method) {
						const res = await presa.apply(this, arguments);

						if (method === 'projectLookup') res.matches = [['SOM', 'SOM 2026'], ['SOM', 'SOM 2027'], ['SOM LIVRE', 'SOM LIVRE 2027']].map((x) => ({ name: x[0], tipo: 'SHOWS', path: '/Volumes/VFX/SHOWS/' + x[1], out: '', display: x[1] }));

						return res;
					};
					ESCREVE('som');
					await ESPERA(200);
					PRESAS[PRESAS.length - 1].solta();
					await ESPERA(300);

					return [...document.querySelectorAll('.atr-list .combo-item')].slice(0, 3).map((e) => e.querySelector('.combo-meta').textContent.replace(/\u00a0/g, ' '));
				});

				assert.deepStrictEqual(visto, ['SHOWS · 2026', 'SHOWS · 2027', 'SHOWS']);
				await page.context().close();
			});

			await check('a busca que falha (' + janela + '): a lista diz que não deu para buscar, com o código, e não que a atração não existe', async () => {
				const page = await SELETORES[janela]();

				await prende(page);
				const visto = await page.evaluate(async () => {
					const out = [];
					const titulo = () => document.querySelector('.atr-list .combo-group').textContent;

					for (const cai of [true, false, true]) {
						ESCREVE('zzz' + PRESAS.length);
						await ESPERA(200);
						PRESAS[PRESAS.length - 1][cai ? 'erra' : 'solta']();
						await ESPERA(300);
						out.push(titulo());
					}

					return out;
				});

				assert.deepStrictEqual(visto, ['não deu para buscar as atrações · PAD_058', 'nenhuma atração com esse nome', 'não deu para buscar as atrações · PAD_058']);
				await page.context().close();
			});

			for (const falha of [false, true]) {
				await check('os tipos que não chegam (' + janela + (falha ? ', com a busca falhando' : '') + '): ' + (falha ? 'a nova atração aparece, são pedidos uma vez só, e abrem a escolhida quando chegam' : 'a lista entra e o Enter escolhe; quando chegam, só trocam os ícones, sem mexer no realce nem no foco'), async () => {
					const page = await SELETORES[janela]();

					await prende(page);
					const visto = await page.evaluate(async (caiu) => {
						const out = [];
						const tipos = () => PRESAS.filter((x) => x.method === 'projectTypes');
						const buscas = () => PRESAS.filter((x) => x.method === 'projectLookup');
						const campo = document.querySelector('.atr-picker input, #atr-picker input');
						const nova = () => [!!document.querySelector('.atr-nova.is-open'), document.activeElement === campo ? 'campo' : document.activeElement.getAttribute('aria-label')];
						const busca = async (t) => {
							ESCREVE(t);
							await ESPERA(200);
							buscas().pop()[caiu ? 'erra' : 'solta']();
							await ESPERA(400);
						};

						window.PRENDE_TIPOS = true;
						if (!caiu) {
							// o Enter pedido antes da resposta também não espera os tipos
							ESCREVE('chef');
							ENTER();
							await ESPERA(200);
							buscas()[0].solta();
							await ESPERA(400);
							out.push(VALOR());

							// o realce e o foco ficam quando os tipos chegam, e os ícones das linhas trocam
							await busca('domingao');
							campo.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }));

							const linha = document.querySelector('.atr-list .combo-item');
							const icone = linha.querySelector('svg').outerHTML;

							out.push([linha.classList.contains('is-hover'), tipos().length]);
							tipos()[0].solta();
							await ESPERA(500);
							out.push([document.querySelector('.atr-list .combo-item') === linha, linha.classList.contains('is-hover'), linha.querySelectorAll('svg').length, linha.querySelector('svg').outerHTML !== icone, nova()]);
							ENTER();
							await ESPERA(50);
							out.push(VALOR());

							return out;
						}

						await busca('zzz');
						out.push(LISTA());
						// a nova atração precisa dos tipos: sem eles, nada abre; digitar ou sair larga a escolha
						ENTER();
						await busca('zzzz');
						ENTER();
						campo.blur();
						await ESPERA(200);
						campo.focus();
						out.push([nova(), LISTA().length]);
						await busca('novela');
						document.querySelector('.atr-list .combo-item:last-of-type').click();
						await ESPERA(50);
						out.push([nova(), tipos().length]);
						tipos()[0].solta();
						await ESPERA(500);
						out.push([nova(), document.querySelector('.atr-nova input').value]);

						return out;
					}, falha);

					assert.deepStrictEqual(visto, falha
						? [['nova atração'], [[false, 'campo'], 0], [[false, 'campo'], 1], [[true, 'Nome da atração nova'], 'NOVELA']]
						: ['CHEF DE ALTO NÍVEL', [true, 1], [true, true, 1, true, [false, 'campo']], 'DOMINGÃO COM HUCK']);

					// largada antes de eles chegarem (a pessoa digitou outra coisa ou saiu), a nova atração não abre sozinha
					if (falha) {
						const outra = await SELETORES[janela]();

						await prende(outra);
						assert.deepStrictEqual(await outra.evaluate(async () => {
							window.PRENDE_TIPOS = true;
							ESCREVE('zzz');
							await ESPERA(200);
							PRESAS[0].solta();
							await ESPERA(400);
							ENTER();
							ESCREVE('chef');
							await ESPERA(200);
							PRESAS.filter((x) => x.method === 'projectLookup').pop().solta();
							await ESPERA(400);
							PRESAS.filter((x) => x.method === 'projectTypes')[0].solta();
							await ESPERA(500);

							return [!!document.querySelector('.atr-nova.is-open'), VALOR(), LISTA()[0]];
						}), [false, 'chef', 'CHEF DE ALTO NÍVEL']);
						await outra.context().close();
					}
					await page.context().close();
				});
			}
		}

		await check('leitura atrasada (CONFEITEIRO): recomeçar com a busca no ar larga o Enter, e a lista dela não aparece', async () => {
			const page = await SELETORES.CONFEITEIRO();

			await prende(page);
			assert.deepStrictEqual(await page.evaluate(async () => {
				ESCREVE('chef');
				ENTER();
				await ESPERA(200);
				// o clique por código deixa o foco no campo: o que larga o Enter é o recomeço
				document.getElementById('btn-reset').click();
				await ESPERA(800);
				document.getElementById('btn-reset').click();
				PRESAS[0].solta();
				await ESPERA(100);

				return [VALOR(), LISTA()];
			}), ['', []]);
			await page.context().close();
		});

		await check('leitura atrasada (ADAPTADOR): copiar e abrir logo depois de digitar usam o caminho de agora', async () => {
			const page = await abrir(browser, 'converter.html?mock', { width: 720, height: 400 });

			await page.evaluate(() => {
				const real = window.PAD_MOCK_HOST.call;

				window.PAD_MOCK_HOST.call = async function (method, args) {
					if (method === 'convertPaths') await new Promise((r) => setTimeout(r, 600));

					return real.call(this, method, args);
				};
				window.COPIADO = [];
				document.execCommand = () => {
					window.COPIADO.push(document.activeElement.value);

					return true;
				};
			});
			await page.fill('#cv-win', '\\\\srv\\ARTE\\ANTES');
			await page.waitForTimeout(1200);
			await page.fill('#cv-win', '\\\\srv\\ARTE\\AGORA');
			await page.press('#cv-win', 'Enter');
			await page.click('#cv-copy-mac');
			await page.waitForTimeout(1500);
			assert.deepStrictEqual(await page.evaluate(() => window.COPIADO), ['/Volumes/ARTE/AGORA']);
			assert.deepStrictEqual((await chamadas(page, 'openConvertedPath')).map((c) => c.args.text), ['/Volumes/ARTE/AGORA']);
			await page.context().close();
		});

		await check('leitura atrasada (ADAPTADOR): a conversão que passa de 5 s avisa que nada foi copiado nem aberto, e depois copia o de agora', async () => {
			const page = await abrir(browser, 'converter.html?mock', { width: 720, height: 400 });

			await page.evaluate(() => {
				const real = window.PAD_MOCK_HOST.call;

				window.PAD_MOCK_HOST.call = async function (method, args) {
					if (method === 'convertPaths') await new Promise((r) => { window.SOLTA = r; });

					return real.call(this, method, args);
				};
				window.COPIADO = [];
				document.execCommand = () => {
					window.COPIADO.push(document.activeElement.value);

					return true;
				};
			});
			await page.fill('#cv-win', '\\\\srv\\ARTE\\AGORA');
			for (const [faz, texto] of [[() => page.click('#cv-copy-mac'), 'copiado'], [() => page.press('#cv-win', 'Enter'), 'aberto']]) {
				await faz();
				await page.waitForTimeout(5400);
				assert.strictEqual(await page.textContent('#cv-status'), 'a conversão demorou: nada foi ' + texto + '. tente de novo · PAD_195');
			}
			assert.deepStrictEqual([await page.evaluate(() => window.COPIADO), (await chamadas(page, 'openConvertedPath')).length], [[], 0]);
			await page.evaluate(() => window.SOLTA());
			await page.waitForTimeout(300);
			await page.click('#cv-copy-mac');
			await page.waitForTimeout(300);
			assert.deepStrictEqual(await page.evaluate(() => window.COPIADO), ['/Volumes/ARTE/AGORA']);
			await page.context().close();
		});

		await check('leitura atrasada (ADAPTADOR): a conversão que chega depois do "demorou" tira esse aviso, e nenhum outro', async () => {
			for (const outro of [false, true]) {
				const page = await abrir(browser, 'converter.html?mock', { width: 720, height: 400 });

				await page.fill('#cv-win', '\\\\srv\\ARTE\\ANTES');
				await page.waitForTimeout(1000);
				await page.evaluate(() => {
					const real = window.PAD_MOCK_HOST.call;

					window.PAD_MOCK_HOST.call = async function (method, args) {
						if (method === 'convertPaths') await new Promise((r) => { window.SOLTA = r; });
						if (method === 'openConvertedPath') return Promise.reject(new Error('#PAD_099 - outro aviso.'));

						return real.call(this, method, args);
					};
				});
				await page.fill('#cv-win', '\\\\srv\\ARTE\\AGORA');
				await page.click('#cv-copy-mac');
				await page.waitForTimeout(5400);
				assert.ok(/a conversão demorou/.test(await page.textContent('#cv-status')), await page.textContent('#cv-status'));
				if (outro) {
					await page.evaluate(() => document.querySelector('#cv-crumbs .crumb.is-last').click());
					await page.waitForTimeout(200);
				}
				await page.evaluate(() => window.SOLTA());
				await page.waitForTimeout(300);
				assert.strictEqual(await page.inputValue('#cv-mac'), '/Volumes/ARTE/AGORA');
				assert.strictEqual(await page.textContent('#cv-status'), outro ? 'outro aviso · PAD_099' : '');
				await page.context().close();
			}
		});

		await check('leitura atrasada (ADAPTADOR): a digitação invalida na hora a conversão no ar (o copiar logo depois, e o outro campo digitado)', async () => {
			const lento = () => {
				const real = window.PAD_MOCK_HOST.call;

				window.PAD_MOCK_HOST.call = async function (method, args) {
					if (method === 'convertPaths') await new Promise((r) => setTimeout(r, 800));

					return real.call(this, method, args);
				};
				window.COPIADO = [];
				document.execCommand = () => {
					window.COPIADO.push(document.activeElement.value);

					return true;
				};
			};
			// a resposta de AAA (220 + 800 ms) chega na pausa da digitação de BBB
			let page = await abrir(browser, 'converter.html?mock', { width: 720, height: 400 });

			await page.evaluate(lento);
			await page.evaluate(async () => {
				const digita = (id, t) => {
					const i = document.getElementById(id);

					i.value = t;
					i.dispatchEvent(new Event('input', { bubbles: true }));
				};

				digita('cv-mac', '/Volumes/VFX/AAA');
				await new Promise((r) => setTimeout(r, 930));
				digita('cv-mac', '/Volumes/VFX/BBB');
				await new Promise((r) => setTimeout(r, 150));
				document.getElementById('cv-copy-win').click();
			});
			await page.waitForTimeout(1600);
			assert.deepStrictEqual((await page.evaluate(() => window.COPIADO)).map((t) => t.split('\\').pop()), ['BBB']);
			await page.context().close();

			// digitando no Windows com a conversão do Mac no ar: o digitado fica
			page = await abrir(browser, 'converter.html?mock', { width: 720, height: 400 });
			await page.evaluate(lento);

			const campos = await page.evaluate(async () => {
				const win = document.getElementById('cv-win');
				const mac = document.getElementById('cv-mac');
				const digita = (i, t) => {
					i.value = t;
					i.dispatchEvent(new Event('input', { bubbles: true }));
				};

				digita(mac, '/Volumes/VFX/AAA');
				await new Promise((r) => setTimeout(r, 930));
				digita(win, '\\\\srv\\ARTE\\DIGITADO');
				await new Promise((r) => setTimeout(r, 1600));

				return [win.value, mac.value];
			});

			assert.deepStrictEqual(campos, ['\\\\srv\\ARTE\\DIGITADO', '/Volumes/ARTE/DIGITADO']);
			await page.context().close();
		});

		await check('leitura atrasada (ADAPTADOR): apagar limpa o outro campo na hora; o campo do copiar, digitado durante a espera, copia o texto final', async () => {
			const page = await abrir(browser, 'converter.html?mock', { width: 720, height: 400 });

			const visto = await page.evaluate(async () => {
				const real = window.PAD_MOCK_HOST.call;
				const espera = (ms) => new Promise((r) => setTimeout(r, ms));
				const [mac, win] = ['cv-mac', 'cv-win'].map((id) => document.getElementById(id));
				const digita = (i, t) => {
					i.value = t;
					i.dispatchEvent(new Event('input', { bubbles: true }));
				};
				const copiado = [];

				window.PAD_MOCK_HOST.call = async function (method, args) {
					if (method === 'convertPaths') await espera(500);

					return real.call(this, method, args);
				};
				document.execCommand = () => copiado.push(document.activeElement.value) > 0;

				digita(mac, '/Volumes/VFX/AAA');
				await espera(900);

				const antes = win.value;

				digita(mac, '');

				const apagado = [antes !== '', win.value, document.getElementById('cv-crumbs').textContent];

				// o copiar do Windows espera a conversão do Mac, e a pessoa passa a digitar no próprio Windows
				digita(mac, '/Volumes/VFX/BBB');
				document.getElementById('cv-copy-win').click();
				await espera(100);
				digita(win, '\\\\srv\\ARTE\\PEL');
				await espera(100);
				digita(win, '\\\\srv\\ARTE\\PELICULA');
				await espera(1000);

				return { apagado, copiado, mac: mac.value };
			});

			assert.deepStrictEqual(visto, { apagado: [true, '', ''], copiado: ['\\\\srv\\ARTE\\PELICULA'], mac: '/Volumes/ARTE/PELICULA' });
			await page.context().close();
		});

		await check('leitura atrasada (ADAPTADOR): o campo a copiar que passa a ser o digitado não espera a conversão nem dá o "demorou", e só vale quando a pessoa para', async () => {
			const page = await abrir(browser, 'converter.html?mock', { width: 720, height: 400 });

			const visto = await page.evaluate(async () => {
				const espera = (ms) => new Promise((r) => setTimeout(r, ms));
				const real = window.PAD_MOCK_HOST.call;
				const [mac, win] = ['cv-mac', 'cv-win'].map((id) => document.getElementById(id));
				const digita = (i, t) => {
					i.value = t;
					i.dispatchEvent(new Event('input', { bubbles: true }));
				};
				const copiado = [];
				const status = () => document.getElementById('cv-status').textContent;
				const out = [];

				window.PAD_MOCK_HOST.call = function (method, args) {
					return method === 'convertPaths' ? new Promise(() => { }) : real.call(this, method, args); // a conversão nunca chega
				};
				document.execCommand = () => copiado.push(document.activeElement.value) > 0;

				// parou de digitar: copia logo, sem a conversão
				digita(mac, '/Volumes/VFX/AAA');
				document.getElementById('cv-copy-win').click();
				await espera(100);
				digita(win, '\\\\srv\\ARTE\\P');
				await espera(400);
				out.push(copiado.splice(0), status());

				// ainda digitando quando os 5 s passam: nem o "demorou" nem o meio do texto
				digita(mac, '/Volumes/VFX/BBB');
				document.getElementById('cv-copy-win').click();
				await espera(300);
				for (let i = 0; i < 52; i++) {
					digita(win, '\\\\srv\\ARTE\\' + 'Q'.repeat(i + 1));
					await espera(100);
				}
				out.push(copiado.slice(), status());
				await espera(400);
				out.push(copiado.map((t) => t.length), status());

				return out;
			});

			assert.deepStrictEqual(visto, [['\\\\srv\\ARTE\\P'], 'caminho Windows copiado.', [], '', [63], 'caminho Windows copiado.']);
			await page.context().close();
		});

		await check('ADAPTADOR: sem conversão no ar, o copiar acontece dentro do próprio clique; o Esc durante a espera não copia nem abre', async () => {
			const page = await abrir(browser, 'converter.html?mock', { width: 720, height: 400 });

			const visto = await page.evaluate(async () => {
				const espera = (ms) => new Promise((r) => setTimeout(r, ms));
				const mac = document.getElementById('cv-mac');
				const digita = (t) => {
					mac.value = t;
					mac.dispatchEvent(new Event('input', { bubbles: true }));
				};
				const copiado = [];

				document.execCommand = () => copiado.push(document.activeElement.value) > 0;
				digita('/Volumes/VFX/AAA');
				await espera(800);
				document.getElementById('cv-copy-win').click();

				const noClique = copiado.length; // o execCommand('copy') só vale com o gesto do clique

				digita('/Volumes/VFX/BBB');
				document.getElementById('cv-copy-win').click();
				document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
				await espera(800);

				return [noClique, copiado.length, document.getElementById('cv-win').value, document.getElementById('cv-status').textContent];
			});

			assert.deepStrictEqual(visto, [1, 1, '', '']);
			await page.context().close();
		});

		await check('templates: o Preencher usa o texto que está no campo quando a conferência das fontes termina', async () => {
			const page = await abrir(browser, 'index.html?mock', { width: 1100, height: 900 });
			const linha = page.locator('.tree-item > .tree-row:visible', { hasText: 'TARJA SIMPLES' }).first();

			for (let i = 0; i < 8 && !await linha.count(); i++) {
				await page.locator('.tree-folder:not(.is-open) > .tree-row:visible').first().click();
				await page.waitForTimeout(500);
			}
			await linha.click();
			await page.waitForTimeout(900);
			await page.fill('#input', 'ANTES');
			await page.evaluate(() => {
				const real = window.PAD_MOCK_HOST.call;

				window.PAD_MOCK_HOST.call = async function (method, args) {
					if (method === 'templateFonts') await new Promise((r) => setTimeout(r, 900));

					return real.call(this, method, args);
				};
			});
			// apagado durante a conferência: não há o que preencher
			await page.click('#btn-fill');
			await page.fill('#input', '');
			await page.waitForTimeout(1500);
			assert.strictEqual((await chamadas(page, 'fillBegin')).length, 0, 'preencheu o texto apagado');
			await page.fill('#input', 'ANTES');
			await page.click('#btn-fill');
			await page.waitForTimeout(200);
			await page.fill('#input', 'AGORA');
			await page.waitForTimeout(1500);
			assert.deepStrictEqual((await chamadas(page, 'fillBegin')).map((c) => c.args.text), ['AGORA']);
			await page.context().close();
		});

		await check('templates: sem nenhuma produção, a leitura que estava no ar não repõe a lista da que saiu', async () => {
			const page = await abrir(browser, 'index.html?mock', { width: 1100, height: 900 });

			// vai a outra produção e volta: a lista vem da cópia na hora, e a pasta é relida por trás
			const troca = (n) => page.evaluate((i) => {
				const sel = document.getElementById('production');

				sel.value = Array.from(sel.options).filter((o) => o.value)[i].value;
				sel.dispatchEvent(new Event('change', { bubbles: true }));
			}, n);

			await page.waitForTimeout(3000);
			await troca(1);
			await page.waitForTimeout(4000);
			await page.evaluate(() => {
				const real = window.PAD_MOCK_HOST.call;

				window.LIDAS = 0;
				window.SOLTA = false;
				window.PAD_MOCK_HOST.call = async function (method, args) {
					const res = await real.call(this, method, args);

					if (method === 'listDir') {
						// presa até a lista da produção sair
						while (!window.SOLTA) await new Promise((r) => setTimeout(r, 40));
						window.LIDAS++;
						// a pasta mudou desde a cópia: a lista é redesenhada
						if (res.entries && res.entries.length) res.entries = res.entries.slice(0, -1);
					}
					if (method === 'configuracaoDaEquipe') return Object.assign({}, res, { productions: [], localProductions: [] });

					return res;
				};
			});
			await troca(0);
			await page.waitForSelector('#btn-refresh.is-refreshing');
			assert.ok(await page.locator('#tree .tree-row').count(), 'sem a lista da cópia');
			await page.evaluate(() => { window.PAD_MOCK_LIST = { stamp: 2000 }; }); // a configuração mudou: nenhuma produção
			await page.waitForFunction(() => !document.querySelectorAll('#tree .tree-row').length, null, { timeout: 15000 });
			await page.evaluate(() => { window.SOLTA = true; });
			await page.waitForTimeout(4000);
			assert.ok(await page.evaluate(() => window.LIDAS) > 0, 'nenhuma leitura estava no ar');
			assert.strictEqual(await page.locator('#tree .tree-row').count(), 0, 'a lista da produção que saiu voltou');
			assert.ok(!await page.locator('#btn-refresh.is-refreshing').count(), 'o atualizar continuou girando');
			await page.context().close();
		});

		await check('templates: a resposta de um template já trocado não vira a do Preencher, e o clique duplo importa uma vez', async () => {
			const page = await abrir(browser, 'index.html?mock', { width: 1100, height: 900 });

			// abre as pastas até o template com texto aparecer, com outro à vista
			const comTexto = page.locator('.tree-item > .tree-row:visible', { hasText: 'TARJA SIMPLES' }).first();
			const outro = page.locator('.tree-item > .tree-row:visible').filter({ hasNotText: 'TARJA SIMPLES' }).first();

			for (let i = 0; i < 8 && !(await comTexto.count() && await outro.count()); i++) {
				await page.locator('.tree-folder:not(.is-open) > .tree-row:visible').first().click();
				await page.waitForTimeout(500);
			}
			assert.ok(await comTexto.count() && await outro.count(), 'sem dois templates à vista');
			// o segundo demora mais que o primeiro: entre as duas respostas, a do primeiro já chegou
			await page.evaluate(() => {
				const real = window.PAD_MOCK_HOST.call;
				let n = 0;

				window.PAD_MOCK_HOST.call = async function (method, args) {
					if (method === 'templateInfo') await new Promise((r) => setTimeout(r, n++ ? 2500 : 400));

					return real.call(this, method, args);
				};
			});
			await comTexto.click();
			await page.waitForTimeout(150);
			await outro.click();
			await page.waitForTimeout(900);
			await page.evaluate(() => {
				document.getElementById('input').value = 'FULANO';
				document.getElementById('btn-fill').disabled = false;
				document.getElementById('btn-fill').click();
			});
			await page.waitForTimeout(700);
			assert.strictEqual((await chamadas(page, 'fillBegin')).length, 0, 'preencheu o template de antes');
			await page.waitForTimeout(1800);
			await duplo(page, page.locator('#btn-import:visible, #btn-import-readonly:visible').first());
			assert.strictEqual((await chamadas(page, 'importTemplate')).length, 1);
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
	console.log('organização: ' + passed + ' casos passaram (navegador com o mock-host.js; não é teste no After de verdade).');
})();
