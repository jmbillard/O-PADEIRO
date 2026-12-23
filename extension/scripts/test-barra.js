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
  - o tour (bar.html?mock=nosetup): o texto do passo não fica cortado e o Esc sai (como o "pular" de cada passo);
    na ferramenta acesa não há degradê nem seta, e o botão apontado está inteiro à vista;
  - no mínimo (86 × 86) e até uns 200 px: as setas nunca se sobrepõem, a seta aparece só se couber (senão a da frente, e
    no fim a de volta) e sobra um botão inteiro na parte limpa; o degradê é proporcional ao espaço;
  - a faixa apagada não recebe clique, mas a meio-visível (no degradê) recebe; a roda rola também por cima da faixa;
  - o foco do teclado (Tab e Shift+Tab, todos os botões) nunca cai na faixa apagada nem no degradê;
  - o aperto: sem caber, a barra deitada aperta os espaços antes da seta; a largura em que cabe é monotônica; um corte
    de até 24 px não pede seta (a seta é a partir de 25 px escondidos, de cada lado);
  - o que o navegador não avisa: o document.fonts.ready (sem o ResizeObserver) e o reduzir movimento (o clique da seta
    rola de uma vez).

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

async function open(browser, url, width, height, opcoes) {
	const context = await browser.newContext({ viewport: { width, height }, reducedMotion: (opcoes || {}).movimento });

	await prepareContext(context);
	if ((opcoes || {}).init) await context.addInitScript((opcoes || {}).init);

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

// as zonas de cada ponta (a faixa apagada e o degradê: --ini-v + --ini-g, --fim-v + --fim-g) e os botões da barra
const zonas = (page) => page.evaluate(() => {
	const bar = document.getElementById('bar');
	const st = getComputedStyle(document.body);
	const n = (x) => parseFloat(st.getPropertyValue(x)) || 0;
	const vertical = window.matchMedia('(max-aspect-ratio: 1/1)').matches;
	const L = vertical ? bar.clientHeight : bar.clientWidth;
	const seta = (id) => { const b = document.getElementById(id); const r = b.getBoundingClientRect(); return b.hidden ? null : r.toJSON(); };
	const ini = document.body.classList.contains('tem-mais-ini') ? n('--ini-v') + n('--ini-g') : 0;
	const fim = document.body.classList.contains('tem-mais-fim') ? n('--fim-v') + n('--fim-g') : 0;
	const botoes = [...document.querySelectorAll('.bar-btn, .bar-icon, .bar-logo')].filter((b) => b.offsetParent && bar.contains(b)).map((b) => {
		const r = b.getBoundingClientRect();

		return { id: b.id || b.className, a: vertical ? r.top : r.left, b: vertical ? r.bottom : r.right };
	});

	return { vertical, L, ini, fim, iniV: n('--ini-v'), fimV: n('--fim-v'), setaIni: seta('bar-rolar-ini'), setaFim: seta('bar-rolar-fim'), botoes };
});

const sobrepoe = (a, b) => a && b && a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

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

		// ---- o mínimo, o degradê proporcional, o clique, o foco, o aperto ----
		const TAMANHOS = [[86, 86], [86, 130], [86, 160], [86, 200], [160, 86], [200, 86], [300, 86]];

		for (const [w, h] of TAMANHOS) {
			await check('mínimo ' + w + ' × ' + h + ': as setas não se sobrepõem, cabem na janela e sobra um botão inteiro na parte limpa', async () => {
				const page = await open(browser, 'bar.html?mock=localfiles', w, h);

				for (const onde of ['inicio', 'meio', 'fim']) {
					await page.evaluate((onde) => {
						const bar = document.getElementById('bar');
						const v = window.matchMedia('(max-aspect-ratio: 1/1)').matches;
						const max = v ? bar.scrollHeight - bar.clientHeight : bar.scrollWidth - bar.clientWidth;
						const alvo = onde === 'inicio' ? 0 : onde === 'fim' ? max : max / 2;

						if (v) bar.scrollTop = alvo;
						else bar.scrollLeft = alvo;
					}, onde);
					await page.waitForTimeout(250);

					const z = await zonas(page);
					const dentro = (r) => !r || (r.left >= 0 && r.top >= 0 && r.right <= w && r.bottom <= h);

					assert.ok(!sobrepoe(z.setaIni, z.setaFim), onde + ': as setas se sobrepõem');
					assert.ok(dentro(z.setaIni) && dentro(z.setaFim), onde + ': uma seta sai da janela');
					assert.ok(z.setaIni || z.setaFim || onde !== 'inicio', onde + ': sem nenhuma seta, com a barra rolável');
					if (onde === 'inicio') assert.ok(z.setaFim && !z.setaIni, 'no começo, a seta é a da frente');
					if (onde === 'fim') assert.ok(z.setaIni && !z.setaFim, 'no fim, a seta é a de volta');

					// a parte limpa: fora do degradê de cada ponta
					// inteiro fora da faixa apagada e com mais da metade no limpo (o resto, no degradê, ainda se vê)
					const inteiros = z.botoes.filter((b) => b.a >= z.iniV && b.b <= z.L - z.fimV && Math.min(b.b, z.L - z.fim) - Math.max(b.a, z.ini) >= (b.b - b.a) / 2);

					const menor = Math.min(...z.botoes.filter((b) => /^(btn|drawer)-/.test(b.id)).map((b) => b.b - b.a));
					// no meio, com a parte limpa de dois botões, há sempre um inteiro; com menos, só no começo e no fim
					const obrigatorio = onde !== 'meio' || z.L - z.ini - z.fim >= 2 * menor + 10 - 1;

					// a horizontal estreita (87 a ~125 px) não leva nem um botão (78 px) com a folga da barra: o limite é do desenho
					if ((z.vertical || z.L >= 150) && obrigatorio) assert.ok(inteiros.length >= 1, onde + ': nenhum botão inteiro na parte limpa ' + JSON.stringify({ L: z.L, ini: z.ini, fim: z.fim }));
				}

				await page.context().close();
			});
		}

		await check('o degradê é proporcional: nunca mais que o espaço, nem mais comprido que o que falta', async () => {
			const page = await open(browser, 'bar.html?mock=localfiles', 86, 86);
			const z = await zonas(page);
			const g = await page.evaluate(() => parseFloat(getComputedStyle(document.body).getPropertyValue('--fim-g')));

			assert.ok(z.fim < 86 / 2 + 10, 'o degradê toma a barra: ' + z.fim + ' de 86 px');
			assert.ok(g >= 0 && g <= 46);
			await page.context().close();
		});

		await check('800 × 84 inteira: a faixa apagada não recebe clique e a meio-visível recebe', async () => {
			const page = await open(browser, 'bar.html?mock=localfiles', 600, 86);

			await page.evaluate(() => { const b = document.getElementById('bar'); b.scrollLeft = (b.scrollWidth - b.clientWidth) / 2; window.__c = []; document.addEventListener('click', (e) => window.__c.push((e.target.closest('.bar-btn, .bar-icon, .bar-logo') || {}).id || e.target.tagName), true); });
			await page.waitForTimeout(300);

			const z = await zonas(page);
			// o alvo em cada ponta, a x px da borda
			const hit = (lado, d) => page.evaluate(([lado, d]) => {
				const x = lado === 'fim' ? innerWidth - d : d;
				const e = document.elementFromPoint(x, 43);

				return e && (e.closest('.bar-btn, .bar-icon, .bar-logo, .bar-link') || {}).id || (e && e.closest('.bar-btn, .bar-icon, .bar-logo, .bar-link') ? 'botao' : '');
			}, [lado, d]);

			for (const lado of ['ini', 'fim']) {
				const v = lado === 'ini' ? z.iniV : z.fimV;

				for (let d = 1; d < v - 1; d += 3) assert.strictEqual(await hit(lado, d), '', lado + ': um botão recebe o ponteiro na faixa apagada, a ' + d + ' px da borda');
			}

			// logo depois da faixa (no degradê), com botão ali, o clique chega a ele
			let achou = false;

			for (const lado of ['ini', 'fim']) {
				const v = lado === 'ini' ? z.iniV : z.fimV;

				for (let d = v + 2; d < v + 40; d += 2) if (await hit(lado, d)) achou = true;
			}

			assert.ok(achou, 'no degradê nenhum botão recebe o ponteiro');
			await page.mouse.click(600 - 8, 43); // na faixa apagada: nenhum clique chega ao botão
			await page.mouse.click(10, 43);
			assert.deepStrictEqual((await page.evaluate(() => window.__c)).filter((x) => !/^BUTTON$|^bar-rolar/.test(x) && x !== 'BODY' && x !== 'MAIN'), [], 'um botão apagado recebeu o clique');
			await page.context().close();
		});

		await check('a roda rola também com o mouse sobre a faixa apagada (deitada e em pé)', async () => {
			for (const [w, h, y, x] of [[600, 86, 43, 595], [86, 300, 295, 43]]) {
				const page = await open(browser, 'bar.html?mock=localfiles', w, h);

				await page.mouse.move(x, y);
				await page.mouse.wheel(0, 100);
				await page.waitForTimeout(400);
				assert.ok((await estado(page)).pos > 0, w + ' × ' + h + ': a roda não rolou sobre a faixa apagada');
				await page.context().close();
			}
		});

		for (const [w, h] of [[600, 86], [86, 300], [160, 86]]) {
			for (const tecla of ['Tab', 'Shift+Tab']) {
				await check('foco ' + tecla + ' em ' + w + ' × ' + h + ': todo botão focado fica inteiro na parte limpa', async () => {
					const page = await open(browser, 'bar.html?mock=localfiles', w, h);
					const vistos = new Set();
					const ruins = [];

					if (tecla === 'Shift+Tab') {
						await page.evaluate(() => { const b = document.getElementById('bar'); b.scrollLeft = 99999; b.scrollTop = 99999; });
						await page.waitForTimeout(300);
					}

					for (let i = 0; i < 40; i++) {
						await page.keyboard.press(tecla);
						await page.waitForTimeout(120);

						const r = await page.evaluate(() => {
							const a = document.activeElement;
							const bar = document.getElementById('bar');

							if (!a || !bar.contains(a)) return null;

							const st = getComputedStyle(document.body);
							const n = (x) => parseFloat(st.getPropertyValue(x)) || 0;
							const vert = window.matchMedia('(max-aspect-ratio: 1/1)').matches;
							const L = vert ? bar.clientHeight : bar.clientWidth;
							const q = a.getBoundingClientRect();
							const ini = document.body.classList.contains('tem-mais-ini') ? n('--ini-v') + n('--ini-g') : 0;
							const fim = document.body.classList.contains('tem-mais-fim') ? n('--fim-v') + n('--fim-g') : 0;
							const ai = vert ? q.top : q.left;
							const bi = vert ? q.bottom : q.right;

							return { id: a.id || a.className, ok: ai >= ini - 0.5 && bi <= L - fim + 0.5, ai: Math.round(ai), bi: Math.round(bi), ini, fim, L };
						});

						if (r) {
							vistos.add(r.id);
							if (!r.ok) ruins.push(r);
						}
					}

					assert.deepStrictEqual(ruins, [], 'focos no degradê');
					assert.ok(vistos.size >= 10, 'o Tab só passou por ' + vistos.size + ' botões');
					await page.context().close();
				});
			}
		}

		await check('tour: a ferramenta acesa está inteira à vista, sem degradê nem seta (deitada e em pé)', async () => {
			for (const [w, h] of [[600, 86], [800, 84], [86, 520]]) {
				const page = await open(browser, 'bar.html?mock=localfiles', w, h);

				await page.evaluate(() => PAD_TOUR.start({}));
				await page.waitForTimeout(600);
				await page.click('[data-go="tool"]');

				for (let i = 0; i < 16; i++) {
					await page.waitForTimeout(1400); // a gaveta abre (520 ms) e a ferramenta acesa volta à vista (650 e 1100 ms)

					const r = await page.evaluate(() => {
						const sp = document.querySelector('.is-spot');
						const bar = document.getElementById('bar');
						const q = sp && sp.getBoundingClientRect();
						const arrow = (id) => getComputedStyle(document.getElementById(id)).display !== 'none';
						const vert = window.matchMedia('(max-aspect-ratio: 1/1)').matches;
						const L = vert ? innerHeight : innerWidth;

						return { id: sp && sp.id, mascara: getComputedStyle(bar).webkitMaskImage, setas: arrow('bar-rolar-ini') || arrow('bar-rolar-fim'), dentro: !q || (vert ? q.top >= -0.5 && q.bottom <= L + 0.5 : q.left >= -0.5 && q.right <= L + 0.5),
						caixa: q && [q.left, q.right, q.top, q.bottom].map(Math.round), titulo: (document.querySelector('.tour-title') || {}).textContent };
					});

					if (!r.titulo) break;
					assert.strictEqual(r.mascara, 'none', w + ' × ' + h + ' ' + r.titulo + ': o degradê no tour');
					assert.strictEqual(r.setas, false, w + ' × ' + h + ': seta no tour');
					assert.strictEqual(r.dentro, true, w + ' × ' + h + ' ' + r.titulo + ': a ferramenta acesa (' + r.id + ') fora da tela ' + JSON.stringify(r.caixa));

					const proximo = await page.$('[data-go="next"]');

					if (!proximo) break;
					await proximo.click();
				}

				await page.context().close();
			}
		});

		await check('aperto: a largura em que cabe é monotônica (se cabe em 894, cabe em 920)', async () => {
			const page = await open(browser, 'bar.html?mock=localfiles', 1100, 86);
			const cabe = [];

			for (let w = 1060; w >= 780; w -= 5) {
				await page.setViewportSize({ width: w, height: 86 });
				await page.waitForTimeout(110);
				cabe.push([w, (await estado(page)).max <= 1]);
			}

			// descendo, quem coube uma vez cabe em todas as larguras maiores
			let menor = 0;

			cabe.forEach(([w, ok]) => { if (ok) menor = w; });
			assert.ok(menor > 0 && menor < 900, 'a barra não cabe nem a 900 px (menor que coube: ' + menor + ')');
			cabe.forEach(([w, ok]) => { if (w >= menor) assert.ok(ok, 'cabe a ' + menor + ' e não cabe a ' + w); });
			await page.context().close();
		});

		await check('aperto: com um corte de poucos pixels não há seta nem degradê; passando de 24 px escondidos, há', async () => {
			const page = await open(browser, 'bar.html?mock=localfiles', 1100, 86);
			let pouco = null;
			let muito = null;

			for (let w = 880; w >= 760 && !(pouco && muito); w -= 2) {
				await page.setViewportSize({ width: w, height: 86 });
				await page.waitForTimeout(110);

				const e = await estado(page);

				if (e.max >= 6 && e.max <= 20 && !pouco) pouco = { w, e };
				if (e.max >= 30 && !muito) muito = { w, e };
			}

			assert.ok(pouco, 'nenhuma largura com corte de 6 a 20 px');
			assert.ok(muito, 'nenhuma largura com corte de 30 px ou mais');
			await page.setViewportSize({ width: pouco.w, height: 86 });
			await page.waitForTimeout(300);

			let e = await estado(page);

			assert.deepStrictEqual([e.ini, e.fim, e.mascara], [false, false, 'none'], 'corte de ' + e.max + ' px com seta ou degradê: ' + JSON.stringify(e));
			await page.setViewportSize({ width: muito.w, height: 86 });
			await page.waitForTimeout(300);
			e = await estado(page);
			assert.strictEqual(e.fim, true, 'corte de ' + e.max + ' px sem a seta');
			await page.context().close();
		});

		await check('o limiar da seta: 20 px escondidos atrás não pedem a seta de volta; 30 px pedem', async () => {
			const page = await open(browser, 'bar.html?mock=localfiles', 500, 86);

			await page.evaluate(() => { document.getElementById('bar').scrollLeft = 20; });
			await page.waitForTimeout(250);
			assert.strictEqual((await estado(page)).ini, false, 'a seta de volta com 20 px escondidos');
			await page.evaluate(() => { document.getElementById('bar').scrollLeft = 30; });
			await page.waitForTimeout(250);
			assert.strictEqual((await estado(page)).ini, true, 'sem a seta de volta com 30 px escondidos');

			// o fim: faltando 20 px, nenhuma seta da frente; faltando 30, há
			await page.evaluate(() => { const b = document.getElementById('bar'); b.scrollLeft = b.scrollWidth - b.clientWidth - 20; });
			await page.waitForTimeout(250);
			assert.strictEqual((await estado(page)).fim, false, 'a seta da frente com 20 px faltando');
			await page.evaluate(() => { const b = document.getElementById('bar'); b.scrollLeft = b.scrollWidth - b.clientWidth - 30; });
			await page.waitForTimeout(250);
			assert.strictEqual((await estado(page)).fim, true, 'sem a seta da frente com 30 px faltando');
			await page.context().close();
		});

		await check('document.fonts.ready: sem o ResizeObserver, a fonte que chega mede a barra de novo', async () => {
			const init = () => {
				window.ResizeObserver = undefined;
				Object.defineProperty(document, 'fonts', { configurable: true, value: { ready: new Promise((ok) => { window.__fontesProntas = ok; }) } });
			};
			const page = await open(browser, 'bar.html?mock=localfiles', 1000, 86, { init });

			assert.deepStrictEqual([(await estado(page)).ini, (await estado(page)).fim], [false, false]);
			await page.evaluate(() => { document.querySelector('.bar-main').style.minWidth = '1500px'; });
			await page.waitForTimeout(300);
			assert.strictEqual((await estado(page)).fim, false, 'a barra mediu sem ninguém pedir (o teste não vale)');
			await page.evaluate(() => window.__fontesProntas());
			await page.waitForTimeout(300);
			assert.strictEqual((await estado(page)).fim, true, 'a barra não mediu quando a fonte chegou');
			await page.context().close();
		});

		await check('reduzir movimento: o clique da seta rola de uma vez; sem ele, rola suave', async () => {
			const reduzido = await open(browser, 'bar.html?mock=localfiles', 500, 86, { movimento: 'reduce' });

			await reduzido.click('#bar-rolar-fim');
			await reduzido.waitForTimeout(60);

			const salto = (await estado(reduzido)).pos;

			assert.ok(salto > 100, 'com reduzir movimento a barra não pulou: ' + salto);
			await reduzido.context().close();

			const normal = await open(browser, 'bar.html?mock=localfiles', 500, 86, { movimento: 'no-preference' });

			await normal.click('#bar-rolar-fim');
			await normal.waitForTimeout(30);

			const cedo = (await estado(normal)).pos;

			await normal.waitForTimeout(900);
			assert.ok(cedo < (await estado(normal)).pos - 20, 'sem reduzir movimento a barra pulou de uma vez');
			await normal.context().close();
		});

		await check('tour: no passo "as ferramentas esperam" o Esc não fecha nem dá erro (esse passo não tem botão discreto)', async () => {
			const page = await open(browser, 'bar.html?mock=nosetup', 1000, 86);
			const erros = [];

			page.on('pageerror', (e) => erros.push(e.message));
			await page.keyboard.press('Escape');
			await page.waitForTimeout(600);
			assert.ok(/as ferramentas esperam/.test(await page.textContent('.tour-title')));
			assert.strictEqual(await page.locator('.tour-skip').count(), 0, 'o passo ganhou um botão discreto: o Esc tem de fazer o mesmo');
			await page.keyboard.press('Escape');
			await page.waitForTimeout(600);
			assert.ok(/as ferramentas esperam/.test(await page.textContent('.tour-title')), 'o Esc mudou o passo');
			assert.strictEqual(await page.evaluate(() => document.querySelector('.tour').hidden), false, 'o Esc fechou o tour sem configuração');
			assert.deepStrictEqual(erros, []);
			await page.context().close();
		});
	} finally {
		await browser.close();
	}

	console.log('\n' + passed + ' passaram, ' + failed + ' falharam (no navegador, com o After de mentira: não é teste no After)');
	process.exit(failed ? 1 : 0);
})();
