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

async function open(browser, existing, tipos) {
	const context = await browser.newContext({ viewport: { width: 440, height: 840 } });

	await prepareContext(context);
	await context.addInitScript((a) => {
		localStorage.setItem('pad.mock.tiposDeProjeto', JSON.stringify(a.tipos));
		window.PAD_MOCK_EXISTING = a.existing;
	}, { tipos: tipos || TIPOS, existing: existing });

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
	const browser = navegador = await chromium.launch();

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

		// a pasta de projetos lida pelo Node (o After): window.DISCO diz o que a rede faz (ok, um código de erro, preso)
		async function openNode(disco, tipos) {
			const page = await open(browser, [], tipos);

			await page.evaluate((d) => {
				const st = window.setTimeout;
				const host = PAD_MOCK_HOST.call;

				window.DISCO = d;
				window.LIDAS = 0;
				window.LISTA = () => [{ name: 'Retrospectiva 2026.aep', isFile: () => true, isDirectory: () => false }];
				window.setTimeout = (f, ms, ...a) => st(f, ms === 5000 ? window.PRAZO || 150 : ms, ...a); // NODE_READ_MS
				PAD_MOCK_HOST.call = async (m, a) => {
					const r = await host(m, a);

					if (m !== 'projectPlan') return r;
					if (a.list) return Object.assign(r, { existing: [{ name: 'PELO HOST', ext: 'aep', sub: '', modified: 1 }] });

					return Object.assign(r, { listed: false, projectsFs: '/Volumes/V/01_PROJETOS', existing: [] });
				};
				PAD_NODE.path = { join: (...a) => a.join('/') };
				PAD_NODE.fs = { promises: {
					readdir: () => {
						window.LIDAS++;
						if (window.DISCO === 'preso') return new Promise((r) => { const antes = window.SOLTA; window.SOLTA = () => { window.DISCO = 'ok'; r(window.LISTA()); if (antes) antes(); }; });
						if (window.DISCO === 'ok') return Promise.resolve(window.LISTA());

						return Promise.reject(Object.assign(new Error(window.DISCO + ': a rede não respondeu'), { code: window.DISCO }));
					},
					stat: async () => ({ mtimeMs: Date.now() })
				} };
			}, disco);

			return page;
		}
		const tela = (page) => page.evaluate(() => ({ go: document.getElementById('criar-go').textContent, off: document.getElementById('criar-go').disabled, files: document.querySelectorAll('#arq-files-list .wz-file').length, status: document.getElementById('proj-status').textContent }));
		const NOVA = { go: 'Criar projeto', off: false, files: 0, status: '' };
		const TEM = { go: 'Abrir projeto', off: false, files: 1, status: '' };

		for (const erro of ['ETIMEDOUT', 'EIO', 'preso']) await check('a rede que não responde (' + erro + ') não vira pasta vazia: o Criar espera, e a leitura volta sozinha', async () => {
			const page = await openNode(erro);

			await novaFimDeAno(page, 'retrospectiva 2026');

			const s = await tela(page);

			assert.ok(s.off, 'o Criar projeto ficou ligado');
			assert.ok(/não respondeu/.test(s.status), 'o botão desligado sem explicação: ' + s.status);
			await page.focus('#arq-what');
			await page.keyboard.press('Enter');
			await page.waitForTimeout(500);
			assert.strictEqual(await page.evaluate(() => window.PAD_MOCK_CREATE || null), null, 'o Enter criou sem saber da pasta');
			await page.evaluate(() => { if (window.SOLTA) window.SOLTA(); else window.DISCO = 'ok'; });
			await page.waitForTimeout(700);
			assert.deepStrictEqual(await tela(page), TEM);

			const lidas = await page.evaluate(() => window.LIDAS);

			await page.waitForTimeout(500);
			assert.strictEqual(await page.evaluate(() => window.LIDAS), lidas, 'lida, a pasta não é relida');
			await page.context().close();
		});

		await check('a leitura que nunca volta não segura a próxima: a rede volta, e o botão com ela; a que só demora vale', async () => {
			let page = await openNode('preso');

			await novaFimDeAno(page, 'retrospectiva 2026');
			assert.ok((await tela(page)).off);
			await page.evaluate(() => { window.DISCO = 'ok'; }); // as presas continuam presas
			await page.waitForTimeout(700);
			assert.deepStrictEqual(await tela(page), TEM);
			// a velha responde depois da nova, com outra lista: não entra
			await page.evaluate(() => { window.LISTA = () => []; window.SOLTA(); });
			await page.waitForTimeout(400);
			assert.deepStrictEqual(await tela(page), TEM);
			await page.context().close();

			// sempre mais lenta que o prazo: a primeira que chega encerra
			page = await openNode('ok');
			await page.evaluate(() => {
				const real = PAD_NODE.fs.promises.readdir;

				PAD_NODE.fs.promises.readdir = async () => { const r = await real(); await new Promise((ok) => setTimeout(ok, 800)); return r; };
			});
			await novaFimDeAno(page, 'retrospectiva 2026');
			await page.waitForTimeout(600);
			assert.deepStrictEqual(await tela(page), TEM);
			await page.context().close();
		});

		await check('Criar com a pasta ainda no ar espera por ela: sem resposta, o host não é chamado e o aviso fica; ela volta, e o projeto que existe aparece', async () => {
			const page = await openNode('preso');

			await page.evaluate(() => {
				const host = PAD_MOCK_HOST.call;
				const st = window.setTimeout;

				window.CRIOU = 0;
				window.setTimeout = (f, ms, ...a) => st(f, ms === 5000 ? 2500 : ms, ...a);
				PAD_MOCK_HOST.call = async (m, a) => { if (m === 'projectCreate') window.CRIOU++; return host(m, a); };
			});
			await novaFimDeAno(page, 'retrospectiva 2026');
			await page.click('#criar-go');
			await page.waitForTimeout(500);
			assert.deepStrictEqual([await page.evaluate(() => window.CRIOU), (await tela(page)).go], [0, 'Criando…']);
			await page.waitForTimeout(3000);

			const s = await tela(page);

			assert.ok(s.off && /PAD_099/.test(s.status), JSON.stringify(s));
			await page.evaluate(() => window.SOLTA());
			await page.waitForTimeout(6000);
			assert.deepStrictEqual(await tela(page), TEM);
			assert.strictEqual(await page.evaluate(() => window.CRIOU), 0);
			await page.context().close();
		});

		await check('o aviso da pasta que não respondeu sai ao trocar para uma que lê bem ou limpar o campo', async () => {
			for (const outra of [true, false]) {
				const page = await openNode('ETIMEDOUT');

				await novaFimDeAno(page, 'retrospectiva 2026');
				assert.ok(/não respondeu/.test((await tela(page)).status));
				await page.evaluate(() => { window.DISCO = 'ok'; window.LISTA = () => []; });
				await page.fill('#claq', '');
				if (outra) await novaFimDeAno(page, 'outra coisa 2026');
				else await page.waitForTimeout(500);
				assert.strictEqual((await tela(page)).status, '');
				await page.context().close();
			}
		});

		await check('a rede lenta e a busca das atrações falhando: cada aviso sai com o que o causou, e o Criar espera a pasta', async () => {
			for (const antes of ['busca', 'pasta']) {
				const page = await openNode('preso');

				await page.evaluate((prazo) => {
					const host = PAD_MOCK_HOST.call;

					window.PRAZO = prazo; // a busca falha antes do prazo da pasta (como no uso), ou depois
					window.FALHA = true;
					// sem cópia do índice neste disco, a busca o baixa a cada vez
					PAD_MOCK_HOST.call = async (m, a) => {
						if (m === 'searchDownload' && window.FALHA) throw new Error('fora do ar');

						return host(m, a);
					};
				}, antes === 'busca' ? 700 : 150);
				await novaFimDeAno(page, 'retrospectiva 2026');

				let s = await tela(page);

				assert.ok(s.off && /PAD_058/.test(s.status), antes + ': ' + JSON.stringify(s));
				// o Esc no campo escolhe a pasta e procura de novo, e as duas falham: na frente, o aviso que explica o botão
				await page.click('#claq');
				await page.press('#claq', 'Escape');
				await page.waitForTimeout(1200);
				s = await tela(page);
				assert.ok(s.off && /não respondeu/.test(s.status), antes + ': ' + JSON.stringify(s));
				if (antes === 'pasta') {
					// a pasta responde, a busca não: o aviso da busca aparece
					await page.evaluate(() => window.SOLTA());
					await page.waitForTimeout(600);
					s = await tela(page);
					assert.ok(!s.off && s.files === 1 && /PAD_058/.test(s.status), JSON.stringify(s));
				}
				// agora a busca responde
				await page.evaluate(() => { window.FALHA = false; });
				await page.focus('#arq-what');
				await page.click('#claq');
				await page.waitForTimeout(300);
				await page.press('#claq', 'Escape');
				await page.waitForTimeout(800);
				s = await tela(page);
				if (antes === 'busca') {
					assert.ok(s.off && /não respondeu/.test(s.status), 'o botão desligado sem explicação: ' + JSON.stringify(s));
					await page.focus('#arq-what');
					await page.keyboard.press('Enter');
					await page.waitForTimeout(500);
					assert.strictEqual(await page.evaluate(() => window.PAD_MOCK_CREATE || null), null, 'criou sem saber da pasta');
					await page.evaluate(() => window.SOLTA());
					await page.waitForTimeout(900);
				}
				assert.deepStrictEqual(await tela(page), TEM, antes);
				await page.context().close();
			}
		});

		await check('sem permissão e com o After ocupado, as tentativas esperam o mesmo pedido', async () => {
			const page = await openNode('EPERM');

			await page.evaluate(() => {
				const host = PAD_MOCK_HOST.call;

				window.PEDIDOS = 0;
				PAD_MOCK_HOST.call = async (m, a) => {
					if (m === 'projectPlan' && a.list) {
						window.PEDIDOS++;
						await new Promise((r) => { window.LIBERA = r; });
					}

					return host(m, a);
				};
			});
			await novaFimDeAno(page, 'retrospectiva 2026');
			await page.waitForTimeout(700);
			assert.strictEqual(await page.evaluate(() => window.PEDIDOS), 1);
			await page.evaluate(() => window.LIBERA());
			await page.waitForTimeout(400);

			const s = await tela(page);

			assert.ok(!s.off && s.files === 1 && !s.status, JSON.stringify(s));
			await page.context().close();
		});

		await check('lida uma vez, a rede que cai depois deixa a última lista; a pasta que não existe é nova; sem permissão, o host lê', async () => {
			let page = await openNode('ok');

			await novaFimDeAno(page, 'retrospectiva 2026');
			assert.deepStrictEqual(await tela(page), TEM);
			await page.evaluate(() => { window.DISCO = 'ETIMEDOUT'; });
			await page.type('#arq-what', 'vt', { delay: 15 });
			await page.waitForTimeout(900);
			assert.deepStrictEqual(await tela(page), { go: 'Criar projeto', off: false, files: 1, status: '' });
			await page.context().close();

			page = await openNode('ENOENT');
			await novaFimDeAno(page, 'retrospectiva 2026');
			assert.deepStrictEqual(await tela(page), NOVA);
			await page.context().close();

			page = await openNode('EPERM');
			await novaFimDeAno(page, 'retrospectiva 2026');
			assert.deepStrictEqual(await tela(page), { go: 'Criar projeto', off: false, files: 1, status: '' });
			await page.context().close();
		});

		for (const falha of ['a lista dos filmes', 'a pasta dos filmes']) await check('com ' + falha + ' sem resposta, a busca não refaz a conferência sem parar', async () => {
			const page = await openNode('ETIMEDOUT', { tipos: [{ name: 'FILME', path: '/Volumes/VFX/FILMES/TITULOS/_{letra}_/{atracao}', output: '/Volumes/OUT/FILMES/TITULOS/_{letra}_/{atracao}', icon: 'pelicula' }] });

			await page.evaluate((semLista) => {
				const host = PAD_MOCK_HOST.call;

				window.CONFERIDAS = 0;
				PAD_ATTRACTIONS.recentFilms = async () => {
					if (!semLista) return [{ name: 'ANNA', year: '2019' }];
					window.CONFERIDAS++;
					throw new Error('sem rede');
				};
				PAD_MOCK_HOST.call = async (m, a) => {
					if (m !== 'projectFilmsParents') return host(m, a);
					window.CONFERIDAS++;

					return { paths: a.parents };
				};
				const now = Date.now;

				Date.now = () => now() + 11 * 60000; // a lista de filmes de antes venceu
			}, falha === 'a lista dos filmes');
			await page.click('#claq');
			await page.type('#claq', 'an', { delay: 15 });
			await page.waitForTimeout(2500);

			const vezes = await page.evaluate(() => window.CONFERIDAS);

			assert.ok(vezes === 1, 'conferidas: ' + vezes);
			await page.context().close();
		});
	} finally {
		await browser.close();
	}

	await check('os filmes: a pasta da letra que não deu para ler fica sem etiqueta, ou com a última leitura; a que não existe, A PRODUZIR', async () => {
		const src = fs.readFileSync(path.join(__dirname, '..', 'client', 'js', 'projetista.js'), 'utf8').replace(/\r\n/g, '\n');
		const body = (name) => (new RegExp('\\t(async )?function ' + name + '\\([\\s\\S]*?\\n\\t}\\n').exec(src) || [''])[0];
		const disk = { F: 'ETIMEDOUT', G: 'ENOENT' };
		const node = { path: path, fs: { promises: { readdir: async (p) => { if (disk[p] !== 'ok') throw Object.assign(new Error(disk[p]), { code: disk[p] }); return [{ name: 'FILME (2020)', isDirectory: () => true }]; } } } };
		const done = new Function('PAD_NODE', 'call', 'aepName', 'state', body('filmKey') + body('filmFolder') + body('isMissing') + body('filmsDone') + 'return filmsDone;')(node, async (m, a) => ({ paths: a.parents }), (s) => String(s).trim().toUpperCase(), { filmFolders: {} });
		const ask = async () => (await done([{ name: 'FILME', year: '2020' }, { name: 'GATO', year: '2021' }], ['F', 'G'])).done;

		assert.deepStrictEqual(await ask(), [null, false]);
		disk.F = 'ok';
		assert.deepStrictEqual(await ask(), [true, false]);
		disk.F = 'EIO';
		assert.deepStrictEqual(await ask(), [true, false]);
	});

	await check('a leitura do JÁ NA PASTA deixa de fora autosave, logs, a "X.aep Logs" e NÃO VALE', async () => {
		const junk = junkFolder();
		const out = ['Adobe After Effects Auto-Save', 'RETROSPECTIVA 2026.aep Logs', 'Logs', 'NÃO VALE', 'NAO VALE', 'nao_vale', 'NÃO USAR', 'OLD', 'Sem título'];
		const stay = ['CHAMADAS', 'VERSOES', 'BLOG', 'CATALOGOS', 'NAO VALE A PENA'];

		out.forEach((n) => assert.ok(junk(n.normalize('NFC')), 'devia ficar de fora: ' + n));
		out.forEach((n) => assert.ok(junk(n.normalize('NFD')), 'devia ficar de fora (NFD, como no macOS): ' + n));
		stay.forEach((n) => assert.ok(!junk(n), 'devia entrar: ' + n));
	});

	console.log('\nJÁ NA PASTA: ' + passed + ' casos passaram.');
	if (failed.length) {
		console.log(failed.length + ' falharam:\n  ' + failed.join('\n  '));
		process.exit(1);
	}
})().catch((err) => {
	console.error('✗ ' + (err && err.message ? err.message : err));
	process.exit(1);
});
