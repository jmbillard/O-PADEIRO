/*

---------------------------------------------------------------
> BARRA: abre do tamanho que precisa (todos os botões à vista) e o tour sem corte
---------------------------------------------------------------

No navegador (Chromium) com o mock-host.js no lugar do After (não é teste no After de verdade):

  - o manifest: a barra abre em 1400 × 86, com o mínimo de 86 × 86 (o guia manda 86 px no menor lado);
  - no tamanho do manifest cabe tudo (todas as ferramentas, a versão no logo e 12 links), nos dois temas, sem rolar, em
    qualquer época: o enfeite do pãozinho segue a data, e o teste passa pelas três (dia comum, o gorro e os fogos);
  - os fogos não aumentam a barra, também apertada e em pé, e continuam aparecendo;
  - rolada até o fim, a barra apertada deixa o respiro depois do pãozinho, com e sem os fogos (o Chromium 88 comia o padding);
  - encolhida à mão, a barra rola pelo eixo dela e o Tab até um botão fora da tela rola até ele;
  - Copiar output com a fila cheia: 30 comps com dois arquivos cada entram todas, nos dois modos; a 31ª fica de fora com o
    aviso; com 30 arquivos fora do disco, o aviso (um nome e quantos mais) cabe na barra;
  - Copiar output lento: passados 3 s, a contagem no aviso e o clique que cancela;
  - Importar: o .aaf e o .aep, o aviso com o que faltou e o que ficou de fora, e o erro da leitura;
  - o tour (bar.html?mock=nosetup): o texto do passo não fica cortado, as duas linhas dos cliques
    aparecem inteiras nos passos das ferramentas (e, em pé, com
    vão entre elas), o Esc sai (como o "pular" de cada passo) e a
    ferramenta acesa fica à vista.

  NODE_PATH=$(npm root -g) node extension/scripts/test-barra.js
  PAD_CHROMIUM=/caminho/do/chrome NODE_PATH=$(npm root -g) node extension/scripts/test-barra.js   (no Chromium 88)

*/

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const { CLIENT, SIZES, prepareContext, discoEmMemoria } = require('./ui-states');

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
	if ((opcoes || {}).dia) await context.clock.setSystemTime(new Date(opcoes.dia + 'T12:00:00'));
	if ((opcoes || {}).init) await context.addInitScript((opcoes || {}).init);

	const page = await context.newPage();

	await page.goto(CLIENT + url);
	await page.waitForTimeout(1500);

	return page;
}

// o enfeite do pãozinho (bar.js, paintSeason) segue a data do computador
const EPOCAS = { 'dia comum': '2026-07-15', gorro: '2026-12-10', fogos: '2026-12-28' };

(async () => {
	// PAD_CHROMIUM=/caminho/do/chrome roda no Chromium 88 (o do After Effects 2022), se houver um
	const browser = await chromium.launch(process.env.PAD_CHROMIUM ? { executablePath: process.env.PAD_CHROMIUM } : {});

	try {
		await check('manifest: a barra abre em 1400 × 86 e o mínimo é 86 × 86', async () => {
			const xml = fs.readFileSync(path.resolve(__dirname, '../CSXS/manifest.xml'), 'utf8');
			const bloco = xml.match(/<MainPath>\.\/client\/bar\.html<\/MainPath>[\s\S]*?<\/UI>/)[0];

			assert.deepStrictEqual(SIZES['bar.html'], { width: 1400, height: 86 });
			assert.ok(/<MinSize>\s*<Width>86<\/Width>\s*<Height>86<\/Height>/.test(bloco), 'MinSize da barra: ' + bloco.match(/<MinSize>[\s\S]*?<\/MinSize>/));
		});

		for (const modo of ['light', 'dark']) for (const epoca of Object.keys(EPOCAS)) {
			await check('1400 × 86, tema ' + modo + ', ' + epoca + ': cabe tudo (a versão no logo e 12 links), sem rolar', async () => {
				const page = await open(browser, 'bar.html?mock=localfiles', SIZES['bar.html'].width, SIZES['bar.html'].height, { dia: EPOCAS[epoca] });
				const r = await page.evaluate((m) => {
					const t = { mode: m, background: 'gradient', accent: '#5184f8', gradientStart: '#67b7ff', gradientEnd: '#5649e9', font: 'inter', logo: '' };
					PAD_THEME.apply(t);
					const L = document.getElementById('links');
					const base = [].slice.call(L.querySelectorAll('.bar-link'));

					for (let i = 0; base.length && i < 12 - base.length + 0; i++) L.appendChild(base[i % base.length].cloneNode(true));

					return new Promise((ok) => setTimeout(() => {
						const bar = document.getElementById('bar');

						ok({ sobra: bar.scrollWidth - bar.clientWidth, versao: getComputedStyle(document.querySelector('.bar-version')).display, links: L.querySelectorAll('.bar-link').length });
					}, 400));
				}, modo);

				assert.ok(r.links >= 12, 'poucos links no teste: ' + r.links);
				assert.notStrictEqual(r.versao, 'none', 'a versão do logo sumiu');
				assert.ok(r.sobra <= 0, 'a barra rola ' + r.sobra + ' px');
				await page.context().close();
			});
		}

		await check('os fogos (26 a 31 de dezembro) aparecem e não aumentam a barra: 1400 × 86, apertada e em pé', async () => {
			for (const [w, h] of [[1400, 86], [800, 84], [86, 900], [200, 900]]) {
				const medir = async (dia) => {
					const page = await open(browser, 'bar.html?mock=localfiles', w, h, { dia });
					const r = await page.evaluate(async () => {
						const bar = document.getElementById('bar');
						const m = { largura: 0, altura: 0, faiscas: 0 };

						// um par de estouros a cada 2,6 s: a medida passa por um inteiro
						for (let i = 0; i < 60; i++) {
							m.largura = Math.max(m.largura, bar.scrollWidth);
							m.altura = Math.max(m.altura, bar.scrollHeight);
							m.faiscas = Math.max(m.faiscas, document.querySelectorAll('.bar-fx-spark').length);
							await new Promise((ok) => setTimeout(ok, 50));
						}

						return m;
					});

					await page.context().close();

					return r;
				};
				const comum = await medir(EPOCAS['dia comum']);
				const fogos = await medir(EPOCAS.fogos);

				assert.strictEqual(comum.faiscas, 0);
				assert.ok(fogos.faiscas > 0, w + ' × ' + h + ': os fogos não apareceram');
				assert.deepStrictEqual([fogos.largura, fogos.altura], [comum.largura, comum.altura], w + ' × ' + h + ': os fogos aumentaram a barra');
			}
		});

		await check('apertada e rolada até o fim, o pãozinho não encosta na borda, em qualquer época', async () => {
			for (const [w, h] of [[800, 84], [500, 86], [86, 500]]) for (const epoca of Object.keys(EPOCAS)) {
				const page = await open(browser, 'bar.html?mock=localfiles', w, h, { dia: EPOCAS[epoca] });
				const r = await page.evaluate(() => {
					const bar = document.getElementById('bar');
					const vert = bar.scrollHeight > bar.clientHeight;
					const s = getComputedStyle(bar);

					bar.scrollLeft = bar.scrollTop = 99999;

					const logo = document.getElementById('logo').getBoundingClientRect();

					return { rolou: bar.scrollLeft + bar.scrollTop, vao: vert ? innerHeight - logo.bottom : innerWidth - logo.right, respiro: parseFloat(vert ? s.paddingBottom : s.paddingRight) };
				});

				assert.ok(r.rolou > 0, w + ' × ' + h + ': não rolou');
				assert.ok(Math.abs(r.vao - r.respiro) <= 1, w + ' × ' + h + ', ' + epoca + ': ' + r.vao + ' px até a borda, e não ' + r.respiro);
				await page.context().close();
			}
		});

		await check('encolhida à mão, a barra rola e o Tab até um botão fora da tela rola até ele', async () => {
			const page = await open(browser, 'bar.html?mock=localfiles', 500, 86);

			assert.ok(await page.evaluate(() => { const b = document.getElementById('bar'); return b.scrollWidth > b.clientWidth; }), 'não passou do tamanho');
			for (let i = 0; i < 9; i++) await page.keyboard.press('Tab');

			const r = await page.evaluate(() => { const e = document.activeElement.getBoundingClientRect(); return { esq: e.left, dir: e.right, pos: document.getElementById('bar').scrollLeft }; });

			assert.ok(r.pos > 0, 'não rolou até o botão focado');
			assert.ok(r.esq >= -0.5 && r.dir <= 500.5, 'o botão focado ficou fora da tela ' + JSON.stringify(r));
			await page.context().close();
		});

		// ---- o tour (U9) ----
		for (const [w, h] of [[1400, 86], [800, 84], [600, 86]]) {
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

		await check('tour 1400 × 86: nos 14 passos das ferramentas, as duas linhas dos cliques aparecem inteiras', async () => {
			const page = await open(browser, 'bar.html?mock=localfiles', 1400, 86, { movimento: 'reduce' });
			const ruins = [];
			let passos = 0;

			await page.evaluate(() => PAD_TOUR.start({}));
			await page.waitForTimeout(600);
			await page.click('[data-go="tool"]');

			while (passos < 20) {
				await page.waitForTimeout(600);
				if (!(await page.$('.tour-lines'))) break;
				passos++;

				const r = await page.evaluate(() => {
					const c = document.querySelector('.tour-card').getBoundingClientRect();
					const linhas = [...document.querySelectorAll('.tour-lines > span')];
					const tool = PAD_UTIL.barTool(document.querySelector('.is-spot').id.replace(/^btn-/, ''));

					return {
						titulo: document.querySelector('.tour-title').textContent,
						linhas: linhas.length,
						esperadas: !tool || tool.rightTip ? 2 : 1, // sem ferramenta no catálogo: o pãozinho, com os dois cliques
						cortadas: linhas.filter((l) => {
							const q = l.getBoundingClientRect();
							const t = l.querySelector('em');

							return q.top < c.top + 0.5 || q.bottom > c.bottom - 0.5 || q.right > c.right || t.scrollWidth > t.clientWidth;
						}).map((l) => l.textContent)
					};
				});

				if (r.linhas !== r.esperadas || r.cortadas.length) ruins.push(r.titulo + ': ' + r.linhas + ' de ' + r.esperadas + ' linhas, cortadas ' + JSON.stringify(r.cortadas));
				await page.click('[data-go="next"]');
			}

			assert.strictEqual(passos, 14, 'passos das ferramentas');
			assert.deepStrictEqual(ruins, []);
			await page.context().close();
		});

		// em pé sobra altura: os apertos do balão deitado não valem
		for (const w of [86, 200]) {
			await check('tour ' + w + ' × 900, em pé: nos passos com dois cliques, há vão entre os textos, o mouse fica na primeira linha e as 14 bolinhas inteiras', async () => {
				const page = await open(browser, 'bar.html?mock=localfiles', w, 900, { movimento: 'reduce' });
				const ruins = [];
				let comDois = 0;

				await page.evaluate(() => PAD_TOUR.start({}));
				await page.waitForTimeout(600);
				await page.click('[data-go="tool"]');

				for (let i = 0; i < 20; i++) {
					await page.waitForTimeout(600);
					if (!(await page.$('.tour-lines'))) break;

					const r = await page.evaluate(() => {
						const q = (e) => e.getBoundingClientRect();
						const c = q(document.querySelector('.tour-card'));
						const title = document.querySelector('.tour-title');
						const linhas = [...document.querySelectorAll('.tour-lines > span')];
						const dots = [...document.querySelectorAll('.tour-dots b')].map(q);

						return {
							titulo: title.textContent,
							linhas: linhas.length,
							vao: linhas[1] ? q(linhas[1].querySelector('em')).top - q(linhas[0].querySelector('em')).bottom : null,
							// o meio do mouse, medido do começo do texto: dentro da primeira linha
							mouse: linhas.filter((l) => {
								const m = q(l.querySelector('svg'));
								const t = l.querySelector('em');

								return m.top + m.height / 2 - q(t).top > parseFloat(getComputedStyle(t).lineHeight);
							}).length,
							bolinhas: dots.filter((d) => d.left >= c.left && d.right <= c.right).length,
							ateOTitulo: q(title).top - Math.max(...dots.map((d) => d.bottom))
						};
					});

					if (r.linhas === 2) {
						comDois++;
						if (r.vao < 5.5) ruins.push(r.titulo + ': ' + r.vao.toFixed(1) + ' px entre os dois textos');
					}
					if (r.mouse) ruins.push(r.titulo + ': o mouse saiu da primeira linha');
					if (r.bolinhas !== 14 || r.ateOTitulo < 3) ruins.push(r.titulo + ': ' + r.bolinhas + ' bolinhas inteiras, a ' + r.ateOTitulo.toFixed(1) + ' px do título');
					await page.click('[data-go="next"]');
				}

				assert.ok(comDois >= 10, 'poucos passos com dois cliques: ' + comDois);
				assert.deepStrictEqual(ruins, []);
				await page.context().close();
			});
		}

		await check('tour: o Esc sai, como o "pular" de cada passo (agora não, pular, sair e o fim)', async () => {
			const fim = async (page) => page.evaluate(() => { const l = document.querySelector('.tour'); return !l || l.hidden; });
			const page = await open(browser, 'bar.html?mock=nosetup', 1400, 86);

			// 1º passo (olá): o Esc é o "agora não" (a barra espera a configuração)
			assert.ok(/oi!/.test(await page.textContent('.tour-title')));
			await page.keyboard.press('Escape');
			await page.waitForTimeout(700);
			assert.ok(/as ferramentas esperam/.test(await page.textContent('.tour-title')), 'o Esc não foi o "agora não"');

			// a turma: o Esc pula para o fim, e outro Esc fecha
			const turma = await open(browser, 'bar.html?mock=localfiles', 1400, 86);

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
			const page = await open(browser, 'bar.html?mock=localfiles', 1400, 86);
			const erros = [];

			page.on('pageerror', (e) => erros.push(e.message));
			await page.keyboard.press('Escape');
			await page.waitForTimeout(200);
			assert.deepStrictEqual(erros, []);
			await page.context().close();
		});

		await check('tour: a ferramenta acesa está inteira à vista, (no tamanho do manifest)', async () => {
			for (const [w, h] of [[1400, 86]]) {
				const page = await open(browser, 'bar.html?mock=localfiles', w, h);

				await page.evaluate(() => PAD_TOUR.start({}));
				await page.waitForTimeout(600);
				await page.click('[data-go="tool"]');

				for (let i = 0; i < 16; i++) {
					await page.waitForTimeout(1400); // a gaveta abre (520 ms) e a ferramenta acesa volta à vista (650 e 1100 ms)

					const r = await page.evaluate(() => {
						const sp = document.querySelector('.is-spot');
						const q = sp && sp.getBoundingClientRect();
						const vert = window.matchMedia('(max-aspect-ratio: 1/1)').matches;
						const L = vert ? innerHeight : innerWidth;

						return { id: sp && sp.id, dentro: !q || (vert ? q.top >= -0.5 && q.bottom <= L + 0.5 : q.left >= -0.5 && q.right <= L + 0.5),
						caixa: q && [q.left, q.right, q.top, q.bottom].map(Math.round), titulo: (document.querySelector('.tour-title') || {}).textContent };
					});

					if (!r.titulo) break;
					assert.strictEqual(r.dentro, true, w + ' × ' + h + ' ' + r.titulo + ': a ferramenta acesa (' + r.id + ') fora da tela ' + JSON.stringify(r.caixa));

					const proximo = await page.$('[data-go="next"]');

					if (!proximo) break;
					await proximo.click();
				}

				await page.context().close();
			}
		});

		await check('Copiar output: 30 comps com dois arquivos entram todas (texto e imagem); a 31ª e os que faltam vão para o aviso', async () => {
			const copiar = async (modo, botao) => {
				const page = await open(browser, 'bar.html?mock=' + modo, 1400, 86);
				const visto = await page.evaluate(async (b) => {
					const C = window.PAD_COPIAR_OUTPUT;
					const saiu = {};

					C.copiarTexto = async (t) => { saiu.texto = t; return 'sistema'; };
					C.copiarImagem = async (c) => { saiu.imagem = [c.width, c.height, c.toDataURL('image/png').length > 1000]; return 'sistema'; };
					document.getElementById('toast').hidden = true;
					document.getElementById('btn-copiar-output').dispatchEvent(new MouseEvent(b === 'direito' ? 'contextmenu' : 'click', { bubbles: true, cancelable: true }));
					for (let i = 0; i < 100 && document.getElementById('toast').hidden; i++) await new Promise((r) => setTimeout(r, 50));
					saiu.aviso = document.querySelector('.toast-text').textContent;
					await Promise.all(document.getElementById('toast').getAnimations().map((a) => a.finished));
					saiu.topo = document.getElementById('toast').getBoundingClientRect().top;

					return saiu;
				}, botao);

				await page.context().close();

				return visto;
			};
			const arquivos = (t) => t.split('\n').filter((l) => /^\/Volumes\//.test(l)).length;
			const trinta = await copiar('fila30', 'esquerdo');

			assert.strictEqual(arquivos(trinta.texto), 60);
			assert.strictEqual(trinta.aviso, 'texto copiado: 30 renders do último lote · 60 arquivos');

			const mais = await copiar('fila31', 'esquerdo');

			assert.strictEqual(arquivos(mais.texto), 60);
			assert.ok(!/DOS FAMOSOS 01/.test(mais.texto), 'a mais antiga entrou');
			assert.ok(/\nmais de 60 arquivos: o render mais antigo ficou de fora$/.test(mais.aviso), mais.aviso);

			assert.deepStrictEqual((await copiar('fila30', 'direito')).imagem, [1600, 3074, true]);
			assert.deepStrictEqual((await copiar('winfila30', 'direito')).imagem, [1600, 3140, true]);

			const faltando = await copiar('filafaltando30', 'esquerdo');

			assert.strictEqual(arquivos(faltando.texto), 30);
			assert.ok(/ e mais 29(?!\d)/.test(faltando.aviso) && / DOMINGÃO COM.*…/.test(faltando.aviso), faltando.aviso);
			assert.ok(faltando.topo >= 0, 'o aviso passa do alto da barra: ' + faltando.topo);
		});

		// a fila e o disco de cada caso: os nomes que faltam, os que não dão para ler e os que estão no disco
		const copiaCom = async (cena, largura) => {
			const page = await open(browser, 'bar.html?mock=fila30', largura || 1400, 86);
			const visto = await page.evaluate(async (c) => {
				const real = window.PAD_MOCK_HOST.call;
				const nomes = c.bons.concat(c.faltam || [], c.presos || []);
				const saiu = {};
				const t = document.getElementById('toast');

				window.PAD_MOCK_HOST.call = async function (method) {
					if (method !== 'ultimoRender') return real.apply(this, arguments);

					const itens = nomes.map((n, i) => ({ indice: i + 1, comp: n.replace(/\.[^.]*$/, ''), feito: true })).slice(0, c.umItem ? 1 : nomes.length);

					return { sistema: 'Mac', item: itens[itens.length - 1], itens: itens, fora: c.fora || 0, semHora: c.semHora || 0, arquivos: nomes.map((n, i) => ({ nome: n, caminho: '/Volumes/V/' + n, mac: '/Volumes/V/' + n, win: '', segundos: 30, fps: 30, item: i + 1 })) };
				};
				window.PAD_NODE.stat = (p) => {
					const n = p.split('/').pop();

					if ((c.presos || []).indexOf(n) >= 0) return Promise.reject(Object.assign(new Error('EACCES: permission denied, ' + p), { code: (c.codigos || ['EACCES'])[c.presos.indexOf(n) % (c.codigos || [1]).length] }));

					return Promise.resolve((c.faltam || []).indexOf(n) >= 0 ? null : { isFile: true, size: 10, birthtimeMs: 5, mtimeMs: 5 });
				};
				window.PAD_COPIAR_OUTPUT.copiarTexto = async (x) => { saiu.texto = x; return 'sistema'; };
				t.hidden = true;
				document.getElementById('btn-copiar-output').click();
				for (let i = 0; i < 100 && t.hidden; i++) await new Promise((r) => setTimeout(r, 50));
				await new Promise((r) => setTimeout(r, 50));
				await Promise.all(t.getAnimations().map((a) => a.finished));
				saiu.aviso = t.querySelector('.toast-text').textContent;
				saiu.tipo = t.className;
				saiu.topo = t.getBoundingClientRect().top;

				return saiu;
			}, cena);

			await page.context().close();

			return visto;
		};
		const LONGO = (n) => 'DOMINGÃO COM HUCK DANÇA DOS FAMOSOS CHAMADA DE ESTREIA COM AÇÃO DE PATROCÍNIO VERSÃO ' + n + '.mov';

		await check('Copiar output: o que não deu para ler fica de fora, com o aviso dele (não é "não existe"); sem nenhum lido, nada é copiado', async () => {
			const um = await copiaCom({ bons: ['A.mov', 'B.mov'], presos: ['C.mov'] });

			assert.ok(/\/A\.mov/.test(um.texto) && /\/B\.mov/.test(um.texto) && !/C\.mov/.test(um.texto), um.texto);
			assert.strictEqual(um.aviso, 'texto copiado: 3 renders do último lote · 2 arquivos\nnão deu para ler (EACCES) e ficou de fora: C.mov · PAD_126');
			assert.ok(/is-warn/.test(um.tipo), um.tipo);

			assert.strictEqual((await copiaCom({ bons: ['A.mov'], semHora: 2 })).aviso, 'texto copiado: A\n2 renders prontos ficaram de fora: não deu para saber a hora deles');

			const nenhum = await copiaCom({ bons: [], presos: ['A.mov'], faltam: ['B.mov'] });

			assert.strictEqual(nenhum.texto, undefined);
			assert.strictEqual(nenhum.aviso, 'nada foi copiado: não deu para ler (EACCES) A.mov; não existe B.mov · PAD_126');
			assert.ok(/is-error/.test(nenhum.tipo), nenhum.tipo);
		});

		await check('Copiar output: o volume que nunca responde não prende o botão: os outros saem com o aviso, e o próximo clique funciona', async () => {
			const page = await open(browser, 'bar.html?mock=lote', 1400, 86);
			const r = await page.evaluate(async () => {
				const real = PAD_NODE.stat;
				const espera = window.setTimeout;
				const t = document.getElementById('toast');
				const b = document.getElementById('btn-copiar-output');
				const saiu = [];
				const clica = async () => {
					t.hidden = true;
					b.click();
					for (let i = 0; i < 100 && (t.hidden || b.classList.contains('is-busy')); i++) await new Promise((x) => espera(x, 30));
					saiu.push(t.hidden ? 'sem aviso' : t.querySelector('.toast-text').textContent, b.classList.contains('is-busy'));
				};

				window.setTimeout = (f, ms, ...a) => espera(f, ms === 3000 ? 30 : ms, ...a); // o relógio do disco()
				PAD_COPIAR_OUTPUT.copiarTexto = async () => 'sistema';
				PAD_NODE.stat = (p) => (/CHAMADA 2/.test(p) ? new Promise(() => { }) : real(p));
				// o que não responde está em outro volume
				const host = PAD_MOCK_HOST.call;
				PAD_MOCK_HOST.call = async function (m) {
					const res = await host.apply(this, arguments);

					if (m === 'ultimoRender') res.arquivos[2].caminho = '/Volumes/MUDO/CHAMADA 2.mov';

					return res;
				};
				await clica();
				PAD_NODE.stat = real;
				await clica();

				return saiu;
			});

			await page.context().close();
			assert.deepStrictEqual(r, ['texto copiado: 2 renders do último lote · 2 arquivos\nnão deu para ler (ETIMEDOUT) e ficou de fora: DOMINGAO COM HUCK CHAMADA 2.mov · PAD_126', false, 'texto copiado: 2 renders do último lote · 3 arquivos', false]);
		});

		await check('Copiar output lento: aos 3 s o aviso conta os renders (ou os quadros), o clique cancela sem copiar e o seguinte começa do zero', async () => {
			for (const [w, h, seq] of [[1400, 86], [360, 86], [86, 900], [360, 86, true], [86, 900, true]]) {
				const onde = w + ' × ' + h + (seq ? ', sequência' : '') + ': ';
				const page = await open(browser, 'bar.html?mock=fila30', w, h);

				await page.evaluate((s) => {
					const host = PAD_MOCK_HOST.call;
					const conta = window.conta = { presos: [], lidos: 0, livres: s ? 1200 : 24, copias: 0, montagens: 0, trocas: 0 };

					if (s) {
						PAD_MOCK_HOST.call = async function (m) {
							const res = await host.apply(this, arguments);

							if (m === 'ultimoRender') {
								res.itens = [res.item];
								res.arquivos = [Object.assign(res.arquivos[0], { nome: 'A_[#####].png', caminho: '/Volumes/V/A_[#####].png', item: res.item.indice })];
							}

							return res;
						};
						PAD_NODE.readdir = async () => Array.from({ length: 5000 }, (x, i) => 'A_' + ('0000' + i).slice(-5) + '.png');
					}
					PAD_NODE.stat = () => new Promise((r) => {
						const vai = () => r({ isFile: true, size: 10, birthtimeMs: 5, mtimeMs: 5 });

						if (conta.lidos++ < conta.livres) vai();
						else conta.presos.push(vai);
					});
					PAD_COPIAR_OUTPUT.copiarTexto = async () => { conta.copias++; return 'sistema'; };
					new MutationObserver((l) => l.forEach((x) => { if (x.target.id === 'toast' && x.addedNodes.length) conta.montagens++; else conta.trocas++; }))
						.observe(document.getElementById('toast'), { childList: true, characterData: true, subtree: true });
				}, !!seq);

				const ve = () => page.evaluate(() => {
					const t = document.getElementById('toast');
					const q = t.getBoundingClientRect();

					return { aviso: t.hidden ? '' : t.querySelector('.toast-text').textContent, cabe: t.hidden || (q.top >= 0 && q.bottom <= innerHeight && q.left >= 0 && q.right <= innerWidth), ocupado: document.getElementById('btn-copiar-output').classList.contains('is-busy'), copias: conta.copias };
				});
				const clica = (detail) => page.evaluate((d) => document.getElementById('btn-copiar-output').dispatchEvent(new MouseEvent('click', { bubbles: true, detail: d })), detail);

				await clica(1);
				await clica(2);
				await page.waitForTimeout(2500);
				await clica(1); // antes do aviso: não cancela
				assert.deepStrictEqual(await ve(), { aviso: '', cabe: true, ocupado: true, copias: 0 }, onde + 'antes dos 3 s');
				await page.waitForFunction(() => !document.getElementById('toast').hidden, null, { polling: 20 });
				await clica(1); // o clique que já vinha
				await page.waitForTimeout(900);

				const texto = (n) => 'lendo os arquivos: ' + n + '\nclique de novo para cancelar';

				assert.deepStrictEqual(await ve(), { aviso: texto(seq ? 'quadro 1.200 de 5.000' : '12 de 30'), cabe: true, ocupado: true, copias: 0 }, onde + 'o aviso');
				if (process.env.CAPTURA) await page.screenshot({ path: process.env.CAPTURA + '/andamento-' + w + 'x' + h + (seq ? '-sequencia' : '') + '.png' });
				assert.strictEqual(await page.evaluate(() => document.querySelector('#toast [aria-hidden]').textContent), seq ? 'quadro 1.200 de 5.000' : '12 de 30', onde + 'o leitor de tela não lê os números');

				// mais leituras: só o número muda
				await page.evaluate(() => { conta.montagens = conta.trocas = 0; conta.livres += 4; conta.presos.splice(0, 4).forEach((f) => f()); });
				await page.waitForTimeout(1200);
				if (!seq) assert.strictEqual((await ve()).aviso, texto('14 de 30'), onde + 'a contagem anda');
				assert.strictEqual(await page.evaluate(() => conta.montagens), 0, onde + 'o aviso foi remontado');

				// o duplo clique que cancela não começa outra; o seguinte, sim. o clique é o do mouse, no lugar do botão: na
				// barra apertada, o aviso está em cima dele
				await page.evaluate(() => document.getElementById('btn-copiar-output').scrollIntoView({ block: 'center', inline: 'center' }));

				const q = await page.evaluate(() => { const r = document.getElementById('btn-copiar-output').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });

				await page.mouse.dblclick(q[0], q[1]);
				await page.waitForTimeout(300);
				assert.deepStrictEqual(await ve(), { aviso: 'cancelado: nada foi copiado.', cabe: true, ocupado: false, copias: 0 }, onde + 'cancelado');

				const antes = await page.evaluate(() => conta.lidos);

				await page.evaluate(() => { conta.livres = Infinity; conta.presos.splice(0).forEach((f) => f()); });
				await page.waitForTimeout(700);
				assert.deepStrictEqual([await page.evaluate(() => conta.lidos), (await ve()).copias], [antes, 0], onde + 'continuou lendo depois do cancelar');
				await clica(1);
				await page.waitForFunction(() => conta.copias === 1);
				await page.waitForTimeout(100);
				assert.ok(/^texto copiado/.test((await ve()).aviso), onde + (await ve()).aviso);
				assert.strictEqual(await page.evaluate(() => conta.lidos) - antes, seq ? 5000 : 60, onde + 'não começou do zero');
				await page.context().close();
			}
		});

		await check('Copiar output: o aviso cabe na barra com nomes longos, com o teto e com tudo junto', async () => {
			const cenas = {
				'um que falta': { bons: ['A.mov'], faltam: [LONGO(1)] },
				'dois que faltam': { bons: ['A.mov'], faltam: [LONGO(1), LONGO(2)] },
				'uma comp só': { bons: [LONGO(1)], faltam: [LONGO(2)], umItem: true },
				'dois e o teto': { bons: ['A.mov'], faltam: [LONGO(1), LONGO(2)], fora: 12 },
				'tudo junto': { bons: [LONGO(5)], faltam: [LONGO(1), LONGO(2)], presos: [LONGO(3), LONGO(4)], fora: 12 },
				'muitos e tudo junto': { bons: ['A.mov'], faltam: [1, 2, 3, 4].map(LONGO), presos: [5, 6, 7, 8].map(LONGO), fora: 12 },
				'tudo, 7 renders': { bons: ['A.mov', 'B.mov'], faltam: [1, 2, 3].map(LONGO), presos: [4, 5].map(LONGO), codigos: ['EACCES', 'ETIMEDOUT'], fora: 12, semHora: 2 },
				'nenhum existe': { bons: [], faltam: [LONGO(1), LONGO(2)] },
				'nenhum lido': { bons: [], faltam: [LONGO(1), LONGO(2)], presos: [LONGO(3), LONGO(4)] },
				'nome sem espaço': { bons: ['A.mov'], faltam: ['X'.repeat(250) + '.mov', 'Y'.repeat(250) + '.mov'], fora: 1 }
			};

			for (const nome of Object.keys(cenas)) {
				for (const largura of [1400, 360]) {
					const r = await copiaCom(cenas[nome], largura);

					assert.ok(r.topo >= 0, nome + ' (' + largura + ' px): o aviso passa do alto da barra: ' + r.topo + '\n' + r.aviso);
					assert.ok(/não existe/.test(r.aviso), nome + ': ' + r.aviso);
					(cenas[nome].codigos || []).forEach((cod) => assert.ok(r.aviso.indexOf(cod) > 0, nome + ': sem o ' + cod + ': ' + r.aviso));
					if (cenas[nome].semHora) assert.ok(/2 (renders )?(sem hora|prontos)/.test(r.aviso), nome + ': ' + r.aviso);
					if (largura === 1400 && !cenas[nome].semHora) assert.ok(/…/.test(r.aviso), nome + ': sem nenhum nome: ' + r.aviso);
					if (cenas[nome].presos) assert.ok(/não deu para ler|sem ler/.test(r.aviso), nome + ': ' + r.aviso);
					if (cenas[nome].fora > 1) assert.ok(/12 renders/.test(r.aviso), nome + ': ' + r.aviso);
					if (process.env.VER) console.log(nome + ' (' + largura + ' px)\n' + r.aviso + '\n'); // VER=1: mostra os avisos
				}
			}
		});

		await check('Importar: o .aaf vira comps, com o que faltou e o que ficou de fora no aviso; o .aep continua como antes; o erro aparece', async () => {
			const page = await open(browser, 'bar.html?mock=localfiles', 1400, 86, { init: discoEmMemoria });
			const importa = (arquivo, aaf, conta) => page.evaluate(async (a) => {
				window.CHAMADAS = [];
				if (!window.REAL) {
					window.REAL = window.PAD_MOCK_HOST.call;
					window.PAD_MOCK_HOST.call = function (m, x) { if (/^(import|aeVersion)/.test(m)) window.CHAMADAS.push([m, x.path, x.name]); const res = window.REAL.call(this, m, x); return m === 'importAaf' ? Promise.resolve(res).then((v) => Object.assign(v, window.CONTA)) : res; };
				}
				window.CONTA = a.conta;
				window.PAD_BRIDGE.pickFile = (titulo, tipos) => { window.PEDIDO = [titulo, tipos.join()]; return a.arquivo; };
				window.PAD_AAF.read = () => { if (!a.aaf) throw new Error('#PAD_196 - importar AAF: o arquivo não é um AAF.'); return a.aaf; };
				document.getElementById('toast').hidden = true;
				document.getElementById('btn-importar').click();
				for (let i = 0; i < 100 && document.getElementById('toast').hidden; i++) await new Promise((r) => setTimeout(r, 30));

				return { chamadas: window.CHAMADAS, pedido: window.PEDIDO, aviso: document.querySelector('.toast-text').textContent, tipo: document.getElementById('toast').className, topo: document.getElementById('toast').getBoundingClientRect().top };
			}, { arquivo, aaf, conta });
			const clipe = { nome: 'A', midia: 0, inicio: 0, duracao: 1, entradas: [{ quadros: 0, taxa: [25, 1] }] };
			const nada = { efeitos: 0, transicoes: 0, velocidades: 0, titulos: 0, som: 0, ilegiveis: 0 };
			const comp = { nome: 'C', taxa: [25, 1], largura: 1920, altura: 1080, duracao: 1, timecode: null, video: [[clipe, clipe]], audio: [] };
			const midia = { nome: 'A.mov', embutida: false, largura: 0, altura: 0, duracao: 0, fontes: [{ caminhos: [] }] };
			const embutida = Object.assign({}, midia, { embutida: true });

			let r = await importa('/vfx/PROJ/' + 'NOME '.repeat(40) + '.aaf', { comps: [comp, comp], midias: [midia, midia, embutida], fora: { efeitos: 300, transicoes: 100, velocidades: 200, titulos: 100, som: 4 } });

			assert.ok(r.topo >= 0, 'o aviso passa do alto da barra: ' + r.topo + '\n' + r.aviso);
			// tudo o que pode faltar, junto: o aviso encolhe, e as contagens ficam
			r = await importa('/vfx/PROJ/' + 'NOME '.repeat(40) + '.aaf', { comps: [comp, comp], midias: [midia], fora: { efeitos: 300, transicoes: 100, velocidades: 200, titulos: 100, som: 4, ilegiveis: 12 } }, { comps: 12, clipes: 1200, faltam: 12, recusadas: 13, embutidas: 14, semMidia: 120, cortados: 130, cortadas: 2, meiaTaxa: 1 });
			assert.strictEqual(r.aviso, 'importado: 1200 clipes em 12 comps. 39 mídias em placeholder. 120 trechos fora da mídia. 130 cortados. 12 ilegíveis. metade da taxa. de fora: efeitos e outros.');
			assert.ok(r.topo >= 0, 'o aviso passa do alto da barra: ' + r.topo + '\n' + r.aviso);
			r = await importa('/vfx/PROJ/CORTE.AAF', { comps: [comp, comp], midias: [midia], fora: { efeitos: 3, transicoes: 1, velocidades: 2, titulos: 1, som: 4 } });

			assert.strictEqual(r.pedido[1], 'aep,aet,aaf');
			assert.deepStrictEqual(r.chamadas, [['importAaf', '/vfx/PROJ/CORTE.AAF', 'CORTE.AAF']]);
			assert.strictEqual(r.aviso, 'importado: CORTE.AAF, 4 clipes em 2 comps. 1 mídia em placeholder. de fora: efeitos, títulos, velocidade, volume. transições viraram corte.');
			assert.ok(/is-warn/.test(r.tipo) && r.topo >= 0, r.tipo + ' ' + r.topo);

			r = await importa('/vfx/PROJ/CORTE.aaf', { comps: [comp], midias: [], fora: nada });
			assert.deepStrictEqual([r.aviso, /is-success/.test(r.tipo)], ['importado: CORTE.aaf, 2 clipes.', true]);

			r = await importa('/vfx/PROJ/RUIM.aaf', null);
			assert.ok(/não é um AAF/.test(r.aviso) && /is-error/.test(r.tipo), r.aviso);
			assert.deepStrictEqual(r.chamadas, [], 'o erro da leitura chegou ao projeto');

			await page.evaluate(() => { window.ARQ('/vfx/PROJ/NOVO.aep', 26); window.ARQ('/vfx/PROJ/IGUAL.aep', 25); });
			r = await importa('/vfx/PROJ/NOVO.aep', null);
			assert.deepStrictEqual(r.chamadas.map((c) => c[0]), ['aeVersion', 'importAep']);
			assert.deepStrictEqual(r.chamadas[1].slice(1), ['/tmp/padeiro-aep/NOVO_AE25.aep', 'NOVO.aep']);
			assert.ok(/^importado \(do AE 26 para o 25\): NOVO\.aep/.test(r.aviso), r.aviso);
			r = await importa('/vfx/PROJ/IGUAL.aep', null);
			assert.strictEqual(r.aviso, 'importado: IGUAL.aep');
			await page.context().close();
		});

		await check('tour: no passo "as ferramentas esperam" o Esc não fecha nem dá erro (esse passo não tem botão discreto)', async () => {
			const page = await open(browser, 'bar.html?mock=nosetup', 1400, 86);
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
