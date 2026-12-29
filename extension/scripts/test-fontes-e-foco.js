#!/usr/bin/env node
/*

---------------------------------------------------------------
> O PADEIRO — o teste do painel que muda com o sistema: as fontes, o foco da barra, as dicas e a lista aberta
---------------------------------------------------------------

No navegador, com o mock-host.js no lugar do After (a parte do host está no test-mac-e-windows.js):

- resolver as fontes (a barra e O TIPÓGRAFO): a fonte da pasta do projeto que já está no sistema, e a que o Windows não
  confirmou, também fazem o After procurar de novo (fontsSync), e a mensagem diz; o aviso com muitos nomes cabe na barra;
- o clique com o mouse num botão da barra não deixa o foco nele (o Enter do teclado numérico clicaria de novo); quem anda
  pelo teclado mantém o foco;
- a dica do botão principal com o atalho (O VERSIONADOR, a configuração);
- a lista aberta (dropdown.js): a seta vira enquanto ela está aberta.
- a lista de sugestões (combo.js): as setas andando, o mouse parado não realça uma segunda linha;
- a lista aberta: o clique duplo vale um só (a opção por cima do botão, o que a lista cobria).

  NODE_PATH=$(npm root -g) node extension/scripts/test-fontes-e-foco.js   (sai com 1 se algum caso falhar)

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
		console.log('✗ ' + name + '\n    ' + String(err.message || err).split('\n').join('\n    '));
	}
}

async function open(browser, url, width, height, motion) {
	const context = await browser.newContext({ viewport: { width, height }, reducedMotion: motion || 'reduce' });

	await prepareContext(context);
	await context.route(/^https?:/, (route) => route.abort()); // nada sai para a rede

	const page = await context.newPage();

	await page.goto(CLIENT + url);
	await page.waitForTimeout(900);

	return page;
}

// uma fonte falta no projeto. answer: o que a pasta do projeto responde; bank: o que o banco responde; seen: o After
// passa a enxergar a fonte depois do fontsSync; notes: os avisos do host
function fakeFonts(page, { answer, seen, notes }) {
	return page.evaluate(([data, sees, msgs]) => {
		let ok = false;
		const calls = window.CHAMADAS = [];
		const before = window.PAD_MOCK_HOST.callComAvisos;
		const timer = window.setTimeout;

		// a espera de 1 s entre um fontsSync e outro
		window.setTimeout = (fn, ms, ...rest) => timer(fn, ms === 1000 ? 5 : ms, ...rest);

		window.PAD_MOCK_HOST.callComAvisos = async (method, args) => {
			if (method === 'fontsSync') calls.push(method);
			if (method === 'fontsProject') return { messages: [], data: { supported: true, bank: '', projectFonts: '', fonts: [{ name: 'MinhaFonte-Bold', family: 'MinhaFonte', style: 'Bold', missing: !ok, layers: 1 }] } };
			if (method === 'fontsSync') {
				ok = ok || sees;

				return { messages: [], data: { supported: true, replaced: ok ? 1 : 0, missing: ok ? [] : ['MinhaFonte-Bold'] } };
			}
			if (method === 'fontsInstall' && args.from === 'projectFolder') return { messages: msgs || [], data: Object.assign({ installed: 0, already: 0, errors: [], unconfirmed: [], none: false }, data) };

			return before(method, args);
		};
		window.PAD_MOCK_HOST.call = async (method, args) => (await window.PAD_MOCK_HOST.callComAvisos(method, args)).data;
	}, [answer, seen, notes]);
}

const syncs = (page) => page.evaluate(() => window.CHAMADAS.length);

// o clique na barra → o texto do aviso
async function naBarra(browser, options) {
	const page = await open(browser, 'bar.html?mock', 900, 120);

	await fakeFonts(page, options);
	await page.evaluate(() => { document.getElementById('btn-fontes').click(); });
	await page.waitForFunction(() => /fonte/.test((document.querySelector('#toast:not([hidden]) .toast-text') || {}).textContent || ''), null, { timeout: 8000 });

	return page;
}

const aviso = (page) => page.$eval('#toast .toast-text', (e) => e.textContent);

async function naJanela(browser, options) {
	const page = await open(browser, 'fonts.html?mock', 560, 640);

	await fakeFonts(page, options);
	await page.evaluate(() => window.dispatchEvent(new Event('focus')));
	await page.waitForTimeout(700);
	await page.evaluate(() => {
		const go = document.getElementById('fw-go');

		go.disabled = false;
		go.click();
	});
	await page.waitForFunction(() => !/resolvendo|esperando/.test(document.getElementById('fw-status').textContent), null, { timeout: 8000 });

	return page;
}

const NOMES = [...Array(300)].map((_, i) => 'FONTE LONGA DO PROJETO ' + i + '.ttf');

(async () => {
	const browser = await chromium.launch();

	try {
		console.log('\nas fontes na barra (bar.js)');

		await check('a que já está no sistema: o After procura de novo e a fonte é resolvida', async () => {
			const page = await naBarra(browser, { answer: { already: 1 }, seen: true });

			assert.ok(await syncs(page) >= 1, 'não chamou o fontsSync');
			assert.strictEqual(await aviso(page), 'a fonte que faltava foi instalada.');
			await page.context().close();
		});

		await check('a que já está no sistema e o After não vê: a mensagem diz, sem dizer que instalou', async () => {
			const page = await naBarra(browser, { answer: { already: 2 }, seen: false });
			const text = await aviso(page);

			assert.ok(/^já instaladas: 2\. 1 fonte não foi achada/.test(text), text);
			assert.ok(!/fontes instaladas\./.test(text), text);
			assert.ok(await syncs(page) <= 4, 'esperou demais: ' + await syncs(page));
			await page.context().close();
		});

		await check('a sem confirmação do Windows: o After confere, e a mensagem diz o nome', async () => {
			let page = await naBarra(browser, { answer: { unconfirmed: ['A.ttf'] }, seen: true });

			assert.strictEqual(await aviso(page), 'a fonte que faltava foi instalada.');
			await page.context().close();

			page = await naBarra(browser, { answer: { unconfirmed: ['A.ttf'] }, seen: false });
			assert.ok(/sem confirmação do Windows: A\.ttf \(confira/.test(await aviso(page)), await aviso(page));
			assert.ok(await syncs(page) > 8, 'só ' + await syncs(page) + ' conferências');
			await page.context().close();
		});

		await check('300 sem confirmação: 3 nomes, e o aviso cabe na barra de 120 px', async () => {
			const page = await naBarra(browser, { answer: { unconfirmed: NOMES }, seen: false });
			const text = await aviso(page);
			const rect = await page.$eval('#toast', (e) => { const r = e.getBoundingClientRect(); return [r.top, r.bottom]; });

			assert.ok(/ 2\.ttf e mais 297 \(confira/.test(text), text);
			assert.ok(rect[0] >= 0 && rect[1] <= 120, 'o aviso vai de ' + rect.join(' a '));
			await page.context().close();
		});

		await check('o aviso do host (o Windows trocou uma fonte) fica no resultado', async () => {
			const page = await naBarra(browser, { answer: { installed: 1 }, seen: true, notes: ['o Windows trocou a fonte X'] });

			assert.ok(/instalada\.\no Windows trocou a fonte X$/.test(await aviso(page)), await aviso(page));
			await page.context().close();
		});

		await check('a do banco: já no sistema, o After confere de novo; o aviso do host fica no resultado', async () => {
			const page = await open(browser, 'bar.html?mock', 900, 120);

			await fakeFonts(page, { answer: { none: true }, seen: true });
			await page.evaluate(() => {
				const before = window.PAD_MOCK_HOST.callComAvisos;

				window.PAD_FONTBANK.available = () => true;
				window.PAD_FONTBANK.check = async (info) => ({ fonts: info.fonts.map((f) => Object.assign({ state: 'install', installFile: '/BANCO/X.ttf' }, f)) });
				window.PAD_MOCK_HOST.callComAvisos = async (method, args) => {
					if (method === 'fontsInstall' && args.from === 'files') return { messages: ['o Windows trocou a fonte X'], data: { installed: 0, already: 1, errors: [], unconfirmed: [] } };

					const res = await before(method, args);

					if (method === 'fontsProject') res.data.bank = '/BANCO';

					return res;
				};
				window.PAD_MOCK_HOST.call = async (method, args) => (await window.PAD_MOCK_HOST.callComAvisos(method, args)).data;
				document.getElementById('btn-fontes').click();
			});
			await page.waitForFunction(() => /fonte/.test((document.querySelector('#toast:not([hidden]) .toast-text') || {}).textContent || ''), null, { timeout: 8000 });
			assert.ok(await syncs(page) >= 1, 'não chamou o fontsSync');
			assert.ok(/instalada\.\no Windows trocou a fonte X$/.test(await aviso(page)), await aviso(page));
			await page.context().close();
		});

		console.log('\nas fontes na janela (fonts.js)');

		await check('a que já está no sistema e a sem confirmação: o After procura de novo, e o rodapé diz', async () => {
			let page = await naJanela(browser, { answer: { already: 1 }, seen: true });

			assert.ok(await syncs(page) >= 1, 'não chamou o fontsSync');
			assert.ok(/já instaladas: 1/.test(await page.textContent('#fw-status')), await page.textContent('#fw-status'));
			await page.context().close();

			page = await naJanela(browser, { answer: { unconfirmed: NOMES }, seen: true });
			assert.ok(await syncs(page) >= 1, 'não chamou o fontsSync');
			assert.ok(/ 2\.ttf e mais 297 \(confira/.test(await page.textContent('#fw-status')), await page.textContent('#fw-status'));
			await page.context().close();
		});

		await check('a do banco sem confirmação e a não instalada também aparecem no rodapé', async () => {
			const page = await open(browser, 'fonts.html?mock', 560, 640);

			await page.evaluate(() => {
				const before = window.PAD_MOCK_HOST.callComAvisos;
				window.PAD_MOCK_HOST.callComAvisos = async (method, args) => {
					// no modo de teste o estado de cada fonte vem pronto do host: uma, para instalar do banco
					if (method === 'fontsProject') return { messages: [], data: { supported: true, bank: '', projectFonts: '', fonts: [{ name: 'X-Bold', family: 'X', style: 'Bold', missing: true, layers: 1, state: 'install', installFile: '/BANCO/DO BANCO.ttf' }] } };
					if (method === 'fontsInstall' && args.from === 'files') return { messages: ['fontes não instaladas: Bold.ttf.'], data: { installed: 0, already: 0, errors: [], others: ['Bold.ttf'], unconfirmed: ['DO BANCO.ttf'] } };
					if (method === 'fontsSync') return { messages: [], data: { supported: true, replaced: 0, missing: [] } };

					return before(method, args);
				};
				window.PAD_MOCK_HOST.call = async (method, args) => (await window.PAD_MOCK_HOST.callComAvisos(method, args)).data;
				window.dispatchEvent(new Event('focus'));
			});
			await page.waitForFunction(() => /Resolver: /.test(document.getElementById('fw-go').textContent), null, { timeout: 8000 });
			await page.evaluate(() => { document.getElementById('fw-go').click(); });
			await page.waitForFunction(() => /não instaladas: Bold\.ttf\..*DO BANCO\.ttf/.test(document.getElementById('fw-status').textContent), null, { timeout: 8000 });
			await page.context().close();
		});

		console.log('\no foco da barra (bar.js)');

		const focado = (page) => page.evaluate(() => (document.activeElement === document.body ? '' : document.activeElement.id || document.activeElement.className));

		await check('o clique do mouse (e o direito) tira o foco do botão; o teclado mantém', async () => {
			const page = await open(browser, 'bar.html?mock', 1400, 120);
			const loose = '#btn-pastas';

			await page.click(loose);
			assert.strictEqual(await focado(page), '');
			await page.click(loose, { button: 'right' });
			assert.strictEqual(await focado(page), '');

			const id = await page.$eval(loose, (e) => { e.focus(); return e.id; });

			await page.keyboard.press('Enter');
			assert.strictEqual(await focado(page), id);
			await page.context().close();
		});

		await check('depois do clique do mouse, as setas partem do botão clicado', async () => {
			const page = await open(browser, 'bar.html?mock', 1400, 120);
			const next = async (key, prepare) => {
				await prepare();
				await page.keyboard.press(key);

				return focado(page);
			};
			const ids = {};

			for (const key of ['ArrowRight', 'ArrowLeft']) {
				ids[key] = await next(key, () => page.focus('#btn-pastas'));
				assert.strictEqual(await next(key, () => page.click('#btn-pastas')), ids[key]);
			}
			assert.notStrictEqual(ids.ArrowRight, ids.ArrowLeft);

			// com um modificador, a seta é do After (ou do leitor de tela), não da barra
			for (const modifier of ['Control', 'Alt', 'Meta']) {
				await page.click('#btn-pastas');
				await page.keyboard.press(modifier + '+ArrowRight');
				assert.strictEqual(await focado(page), '', modifier);
			}

			// um clique fora da barra esquece o botão
			await page.click('#btn-pastas');
			await page.evaluate(() => document.body.dispatchEvent(new MouseEvent('mousedown', { bubbles: true })));
			await page.keyboard.press('ArrowRight');
			assert.strictEqual(await focado(page), '');
			await page.context().close();
		});

		await check('o clique de um leitor de tela (sem mouse) mantém o foco, também depois de um do mouse', async () => {
			const page = await open(browser, 'bar.html?mock', 1400, 120);

			await page.click('#btn-pastas');
			await page.evaluate(() => {
				const button = document.getElementById('btn-pastas');

				button.focus();
				button.click();
			});
			assert.strictEqual(await focado(page), 'btn-pastas');
			await page.context().close();
		});

		await check('a gaveta: aberta pelo mouse, sem foco no puxador; pelo teclado, com ele', async () => {
			let page = await open(browser, 'bar.html?mock', 1400, 120, 'no-preference');

			await page.click('.bar-drawer-btn');
			assert.strictEqual(await page.locator('.bar-drawer.is-open').count(), 1);
			assert.strictEqual(await focado(page), '');
			await page.context().close();

			page = await open(browser, 'bar.html?mock', 1400, 120, 'no-preference');
			await page.focus('.bar-drawer-btn');
			await page.keyboard.press('Enter');
			assert.strictEqual(await focado(page), 'drawer-handle');
			await page.context().close();
		});

		console.log('\nas dicas e a lista aberta');

		await check('O VERSIONADOR: a dica do Salvar tem o atalho depois de a janela desenhar', async () => {
			const page = await open(browser, 'versioner.html?mock', 560, 640);

			assert.strictEqual(await page.getAttribute('#vs-go', 'title') || await page.getAttribute('#vs-go', 'data-tip'), 'Ctrl+Enter');
			await page.context().close();
		});

		await check('a configuração: a dica do Salvar tem o atalho', async () => {
			const page = await open(browser, 'productions.html?mock', 640, 840);

			assert.strictEqual(await page.getAttribute('#btn-save', 'title') || await page.getAttribute('#btn-save', 'data-tip'), 'Salvar (Ctrl+S)');
			await page.context().close();
		});

		await check('a lista aberta vira a seta; fechada, volta', async () => {
			const page = await open(browser, 'productions.html?mock', 640, 840);

			// um <select> à parte, na página de verdade: o mesmo CSS e o mesmo dropdown.js
			await page.evaluate(() => {
				const box = document.createElement('div');

				box.className = 'select';
				box.id = 'caixa';
				box.style.cssText = 'position:fixed;top:40px;left:40px;width:200px;z-index:99';
				box.innerHTML = '<select><option>A</option><option>B</option></select>';
				document.body.appendChild(box);
				PAD_DROPDOWN.enhance(box.firstChild);
			});

			const arrow = async () => {
				await page.waitForTimeout(400);

				return page.evaluate(() => getComputedStyle(document.getElementById('caixa'), '::after').transform);
			};
			const closed = await arrow();

			await page.evaluate(() => document.querySelector('#caixa .dropdown-trigger').click());
			assert.notStrictEqual(await arrow(), closed, 'a seta não virou');
			await page.keyboard.press('Escape');
			assert.strictEqual(await arrow(), closed, 'a seta não voltou');
			await page.context().close();
		});

		await check('a lista aberta: o clique duplo não escolhe a opção que abriu por cima do botão nem aperta o que ela cobria', async () => {
			const page = await open(browser, 'bar.html?mock', 900, 110);

			await page.evaluate(() => {
				const box = document.createElement('div');

				box.id = 'caixa';
				box.style.cssText = 'position:fixed;top:40px;left:40px;width:200px;z-index:99';
				box.innerHTML = '<select><option>A</option><option>B</option><option>C</option><option>D</option></select><button style="position:absolute;top:-40px;left:0;width:200px;height:110px;z-index:-1"></button>';
				box.lastChild.onclick = () => { window.EMBAIXO = true; };
				document.body.appendChild(box);
				PAD_DROPDOWN.enhance(box.firstChild);
			});

			const duplo = async (alvo) => {
				await page.locator(alvo).scrollIntoViewIfNeeded(); // a janela é baixa: a lista rola

				const r = await page.locator(alvo).boundingBox();

				await page.mouse.dblclick(r.x + 40, r.y + r.height / 2, { delay: 40 });
				await page.waitForTimeout(300);
			};
			const estado = () => page.evaluate(() => [document.querySelector('#caixa select').value, document.querySelectorAll('.dropdown-popover').length, !!window.EMBAIXO]);

			await duplo('#caixa .dropdown-trigger');
			assert.deepStrictEqual(await estado(), ['A', 1, false], 'abrir');
			await page.waitForTimeout(600);
			await duplo('.dropdown-item:nth-of-type(3)');
			assert.deepStrictEqual(await estado(), ['C', 0, false], 'escolher');
			await page.context().close();
		});

		await check('a lista de sugestões: com as setas andando, o mouse parado em cima dela não realça uma segunda linha; quando ele se mexe, volta', async () => {
			const page = await open(browser, 'projetista.html?mock', 440, 700);
			const realcadas = () => page.$$eval('#atr-list .combo-item', (l) => l.filter((e) => getComputedStyle(e).backgroundColor !== 'rgba(0, 0, 0, 0)').length);

			await page.click('#claq');
			await page.waitForSelector('#atr-list .recente-row');
			await page.waitForTimeout(600);

			const r = await page.locator('#atr-list .recente-row').nth(3).boundingBox();

			await page.mouse.move(r.x + 30, r.y + 10);
			await page.mouse.move(r.x + 40, r.y + 12);
			await page.waitForTimeout(300);
			assert.strictEqual(await realcadas(), 1, 'o mouse não realçou a linha');
			await page.keyboard.press('ArrowDown');
			await page.waitForTimeout(300);
			assert.strictEqual(await realcadas(), 1, 'duas linhas realçadas');
			assert.ok(await page.locator('#atr-list .recente-row').first().evaluate((e) => e.classList.contains('is-hover')), 'a seta não marcou a primeira');
			await page.mouse.move(r.x + 60, r.y + 14);
			await page.waitForTimeout(300);
			assert.notStrictEqual(await page.locator('#atr-list .recente-row').nth(3).evaluate((e) => getComputedStyle(e).backgroundColor), 'rgba(0, 0, 0, 0)', 'o mouse que se mexeu não realça');
			await page.context().close();
		});
	} finally {
		await browser.close();
	}

	console.log('\nfontes e foco: ' + passed + ' ok, ' + failed + ' com falha (navegador; não é teste no After de verdade).');
	process.exit(failed ? 1 : 0);
})().catch((err) => {
	console.error(err);
	process.exit(1);
});
