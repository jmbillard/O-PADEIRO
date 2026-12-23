/*

---------------------------------------------------------------
> BARRA: a barra que não cabe ganha a seta na ponta (tela 4 dos mockups, opção A) e o tour sem corte
---------------------------------------------------------------

No navegador (Chromium) com o mock-host.js no lugar do After (não é teste no After de verdade):

  - o manifest: a barra abre em 1000 × 86, com o mínimo de 86 × 86 (o guia manda 86 px no menor lado);
  - 1000 × 86 (o padrão): cabe tudo, nenhuma seta nem degradê;
  - 800 × 84: o que não cabe some num degradê e a seta aparece na ponta que tem mais; o clique rola; chegando ao fim, a
    seta passa para o começo (e some a do fim);
  - 500 × 86 no meio: as duas setas; em pé (86 × 520): a seta embaixo, e depois a de cima;
  - a roda do mouse rola a barra deitada; Tab até um botão fora da tela rola até ele e a seta se ajusta;
  - mudar o tamanho da janela atualiza as setas (cabendo, elas somem);
  - um aviso (toast) fica fora do degradê;
  - o tour (bar.html?mock=nosetup): o texto do passo não fica cortado e o Esc sai (como o "pular" de cada passo).

  NODE_PATH=$(npm root -g) node extension/scripts/test-barra.js
  PAD_CHROMIUM=/caminho/do/chrome NODE_PATH=$(npm root -g) node extension/scripts/test-barra.js   (no Chromium 88)

*/

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const { CLIENT, SIZES, prepareContext } = require('./ui-states');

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

async function open(browser, url, width, height) {
	const context = await browser.newContext({ viewport: { width, height } });

	await prepareContext(context);

	const page = await context.newPage();

	await page.goto(CLIENT + url);
	await page.waitForTimeout(1500);

	return page;
}

// o que a barra mostra agora: as setas (à vista ou não), a rolagem e o corte
const estado = (page) => page.evaluate(() => {
	const bar = document.getElementById('bar');
	const vis = (id) => {
		const b = document.getElementById(id);

		return !!b && !b.hidden && getComputedStyle(b).display !== 'none' && b.getBoundingClientRect().width > 0;
	};
	const vertical = window.matchMedia('(max-aspect-ratio: 1/1)').matches;

	return {
		ini: vis('bar-rolar-ini'),
		fim: vis('bar-rolar-fim'),
		pos: vertical ? bar.scrollTop : bar.scrollLeft,
		max: vertical ? bar.scrollHeight - bar.clientHeight : bar.scrollWidth - bar.clientWidth,
		mascara: getComputedStyle(bar).webkitMaskImage
	};
});

(async () => {
	// PAD_CHROMIUM=/caminho/do/chrome roda no Chromium 88 (o do After Effects 2022), se houver um
	const browser = await chromium.launch(process.env.PAD_CHROMIUM ? { executablePath: process.env.PAD_CHROMIUM } : {});

	try {
		await check('manifest: a barra abre em 1000 × 86 e o mínimo é 86 × 86', async () => {
			const xml = fs.readFileSync(path.resolve(__dirname, '../CSXS/manifest.xml'), 'utf8');
			const bloco = xml.match(/<MainPath>\.\/client\/bar\.html<\/MainPath>[\s\S]*?<\/UI>/)[0];

			assert.deepStrictEqual(SIZES['bar.html'], { width: 1000, height: 86 });
			assert.ok(/<MinSize>\s*<Width>86<\/Width>\s*<Height>86<\/Height>/.test(bloco), 'MinSize da barra: ' + bloco.match(/<MinSize>[\s\S]*?<\/MinSize>/));
		});

		await check('1000 × 86 (o novo padrão): cabe tudo, sem seta e sem degradê', async () => {
			const page = await open(browser, 'bar.html?mock=localfiles', 1000, 86);
			const e = await estado(page);

			assert.ok(e.max <= 1, 'a barra rola ' + e.max + ' px');
			assert.ok(!e.ini && !e.fim, 'setas à vista: ' + JSON.stringify(e));
			assert.ok(e.mascara === 'none', 'degradê de corte: ' + e.mascara);
			await page.context().close();
		});

		await check('800 × 84: a seta fica na ponta que tem mais, e o clique mostra o resto', async () => {
			const page = await open(browser, 'bar.html?mock=localfiles', 800, 84);
			let e = await estado(page);

			assert.ok(e.max > 1, 'a barra cabe em 800 px: o teste não vale');
			assert.deepStrictEqual([e.ini, e.fim], [false, true], JSON.stringify(e));
			assert.ok(e.mascara !== 'none', 'sem o degradê na ponta');
			assert.strictEqual(await page.getAttribute('#bar-rolar-fim', 'aria-label'), 'mostrar o resto da barra');

			await page.click('#bar-rolar-fim');
			await page.waitForTimeout(900);
			e = await estado(page);
			assert.ok(e.pos >= e.max - 1, 'não chegou ao fim: ' + JSON.stringify(e));
			assert.deepStrictEqual([e.ini, e.fim], [true, false], 'depois do clique: ' + JSON.stringify(e));
			assert.strictEqual(await page.getAttribute('#bar-rolar-ini', 'aria-label'), 'voltar ao começo da barra');

			await page.click('#bar-rolar-ini');
			await page.waitForTimeout(900);
			e = await estado(page);
			assert.ok(e.pos <= 1, 'não voltou ao começo: ' + JSON.stringify(e));
			assert.deepStrictEqual([e.ini, e.fim], [false, true]);
			await page.context().close();
		});

		await check('500 × 86, no meio: as duas setas, e o último botão aparece inteiro no fim', async () => {
			const page = await open(browser, 'bar.html?mock=localfiles', 500, 86);

			await page.evaluate(() => { const b = document.getElementById('bar'); b.scrollLeft = (b.scrollWidth - b.clientWidth) / 2; });
			await page.waitForTimeout(300);

			const e = await estado(page);

			assert.deepStrictEqual([e.ini, e.fim], [true, true], JSON.stringify(e));
			await page.evaluate(() => { document.getElementById('bar').scrollLeft = 99999; });
			await page.waitForTimeout(300);

			const logo = await page.evaluate(() => { const r = document.getElementById('logo').getBoundingClientRect(); return { right: r.right, w: innerWidth }; });

			assert.ok(logo.right <= logo.w + 0.5, 'o logo sai da janela: ' + JSON.stringify(logo));
			await page.context().close();
		});

		await check('em pé (86 × 520): a seta embaixo; depois do clique, a de cima', async () => {
			const page = await open(browser, 'bar.html?mock=localfiles', 86, 520);
			let e = await estado(page);

			assert.ok(e.max > 1, 'a barra em pé cabe em 520 px: o teste não vale');
			assert.deepStrictEqual([e.ini, e.fim], [false, true], JSON.stringify(e));
			assert.ok(e.mascara !== 'none' && !/to (right|left)|90deg|270deg/.test(e.mascara), 'degradê na vertical: ' + e.mascara);

			const caixa = await page.$eval('#bar-rolar-fim', (b) => { const r = b.getBoundingClientRect(); return { cx: r.left + r.width / 2, bottom: r.bottom, w: innerWidth, h: innerHeight }; });

			assert.ok(Math.abs(caixa.cx - caixa.w / 2) <= 1.5, 'a seta não está centrada: ' + JSON.stringify(caixa));
			assert.ok(caixa.bottom <= caixa.h, 'a seta sai da janela');

			await page.click('#bar-rolar-fim');
			await page.waitForTimeout(900);
			e = await estado(page);
			assert.ok(e.pos > 0, 'não rolou: ' + JSON.stringify(e));
			assert.strictEqual(e.ini, true, 'a seta de cima não apareceu: ' + JSON.stringify(e));
			await page.context().close();
		});

		await check('a roda do mouse rola a barra deitada', async () => {
			const page = await open(browser, 'bar.html?mock=localfiles', 800, 84);

			await page.mouse.move(400, 40);
			await page.mouse.wheel(0, 120);
			await page.waitForTimeout(500);

			const e = await estado(page);

			assert.ok(e.pos > 0, 'a barra não rolou: ' + JSON.stringify(e));
			assert.strictEqual(e.ini, true, 'a seta do começo não apareceu');
			await page.context().close();
		});

		await check('Tab até um botão fora da tela rola até ele, e as setas acompanham', async () => {
			const page = await open(browser, 'bar.html?mock=localfiles', 800, 84);

			await page.focus('#logo');
			await page.waitForTimeout(500);

			const e = await estado(page);

			assert.ok(e.pos > 0, 'não rolou até o logo: ' + JSON.stringify(e));
			assert.deepStrictEqual([e.ini, e.fim], [true, false], JSON.stringify(e));
			await page.context().close();
		});

		await check('mudar o tamanho da janela atualiza as setas (cabendo, somem)', async () => {
			const page = await open(browser, 'bar.html?mock=localfiles', 800, 84);

			assert.strictEqual((await estado(page)).fim, true);
			await page.setViewportSize({ width: 1000, height: 86 });
			await page.waitForTimeout(500);

			const e = await estado(page);

			assert.deepStrictEqual([e.ini, e.fim], [false, false], JSON.stringify(e));
			assert.strictEqual(e.mascara, 'none');
			await page.setViewportSize({ width: 600, height: 86 });
			await page.waitForTimeout(500);
			assert.strictEqual((await estado(page)).fim, true, 'estreitando, a seta não voltou');
			await page.context().close();
		});

		await check('com as setas, o botão da ponta continua clicável pela seta e a seta não cobre botão fora do degradê', async () => {
			const page = await open(browser, 'bar.html?mock=localfiles', 800, 84);
			const seta = await page.$eval('#bar-rolar-fim', (b) => b.getBoundingClientRect().toJSON());
			const sobre = await page.evaluate((s) => {
				// os botões que ficam sob a seta têm de estar dentro da faixa do degradê (a metade que some)
				const limite = innerWidth - 92;

				return [...document.querySelectorAll('.bar-btn, .bar-icon, .bar-logo')].filter((b) => {
					const r = b.getBoundingClientRect();

					return r.width && r.right > s.left && r.left < s.right && r.top < s.bottom && r.bottom > s.top && r.left < limite;
				}).map((b) => b.id || b.className);
			}, seta);

			assert.deepStrictEqual(sobre, [], 'a seta cobre botão fora do degradê: ' + sobre.join(', '));
			await page.context().close();
		});

		await check('o aviso (toast) fica fora do degradê da barra', async () => {
			const page = await open(browser, 'bar.html?mock=localfiles', 500, 86);

			assert.strictEqual(await page.evaluate(() => !document.getElementById('bar').contains(document.getElementById('toast'))), true, 'o aviso está dentro da barra, que tem o degradê');
			await page.context().close();
		});

		// ---- o tour (U9) ----
		for (const [w, h] of [[800, 84], [1000, 86], [600, 86]]) {
			await check('tour ' + w + ' × ' + h + ': o texto de cada passo cabe no balão (sem meia linha cortada)', async () => {
				const page = await open(browser, 'bar.html?mock=nosetup', w, h);
				const medir = () => page.evaluate(() => {
					const card = document.querySelector('.tour-card');
					const cr = card.getBoundingClientRect();

					return [...card.querySelectorAll('.tour-kicker, .tour-title, .tour-text, .tour-lines span')].map((t) => {
						const r = t.getBoundingClientRect();

						return { classe: t.className, texto: t.textContent.slice(0, 40), fora: Math.round((r.bottom - (cr.bottom - 1)) * 10) / 10 };
					}).filter((x) => x.fora > 0.5);
				});
				const passo = async (nome, clique) => {
					if (clique) await page.click(clique);
					await page.waitForTimeout(700);
					assert.deepStrictEqual(await medir(), [], 'passo "' + nome + '" (' + (await page.textContent('.tour-title')) + ')');
				};

				await passo('olá');
				await page.keyboard.press('Enter');
				await passo('configuração');
				await passo('achei', '[data-go="local"]');
				await passo('sigla', '[data-go="sigla"]');
				await passo('turma', '[data-go="save-sigla"]');
				await page.context().close();
			});
		}

		await check('tour: o Esc sai, como o "pular" de cada passo (agora não, pular, sair e o fim)', async () => {
			const fim = async (page) => page.evaluate(() => { const l = document.querySelector('.tour'); return !l || l.hidden; });
			const page = await open(browser, 'bar.html?mock=nosetup', 1000, 86);

			// 1º passo (olá): o Esc é o "agora não" (a barra espera a configuração)
			assert.ok(/oi!/.test(await page.textContent('.tour-title')));
			await page.keyboard.press('Escape');
			await page.waitForTimeout(700);
			assert.ok(/as ferramentas esperam/.test(await page.textContent('.tour-title')), 'o Esc não foi o "agora não"');

			// a turma: o Esc pula para o fim, e outro Esc fecha
			const turma = await open(browser, 'bar.html?mock=localfiles', 1000, 86);

			await turma.evaluate(() => PAD_TOUR.start({}));
			await turma.waitForTimeout(600);
			assert.ok(/quer conhecer/.test(await turma.textContent('.tour-title')));
			await turma.keyboard.press('Escape');
			await turma.waitForTimeout(700);
			assert.strictEqual(await fim(turma), false, 'fechou cedo demais');
			await turma.keyboard.press('Escape');
			await turma.waitForTimeout(800);
			assert.strictEqual(await fim(turma), true, 'o Esc não fechou o tour');
			await page.context().close();
			await turma.context().close();
		});

		await check('Esc sem tour não faz nada na barra (nem erro)', async () => {
			const page = await open(browser, 'bar.html?mock=localfiles', 1000, 86);
			const erros = [];

			page.on('pageerror', (e) => erros.push(e.message));
			await page.keyboard.press('Escape');
			await page.waitForTimeout(200);
			assert.deepStrictEqual(erros, []);
			await page.context().close();
		});
	} finally {
		await browser.close();
	}

	console.log('\n' + passed + ' passaram, ' + failed + ' falharam (no navegador, com o After de mentira: não é teste no After)');
	process.exit(failed ? 1 : 0);
})();
