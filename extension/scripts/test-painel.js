#!/usr/bin/env node
/*

---------------------------------------------------------------
> O PADEIRO — o teste dos achados da revisão no painel (Node)
---------------------------------------------------------------

Carrega pedaços do painel (client/js) num contexto à parte (vm), com o mínimo do navegador, e confere:

- o índice da busca: a cópia deste computador só é trocada pelo índice no formato da equipe (v: 2); um JSON qualquer
  (a página de erro de um proxy, outra versão) não apaga a cópia boa (search-index.js: writeCopy, o mesmo para o
  acessorista e para a busca das atrações), e o arquivo de passagem é de cada janela, com a sobra velha apagada;
- o vigia periódico (util.js: PAD_UTIL.vigiar): nunca duas voltas ao mesmo tempo, a próxima só depois da resposta, e a
  chamada de fora (o foco) com uma volta em curso roda uma vez quando ela termina; os vigias das janelas usam ele, e
  não o setInterval;
- a leitura do digitado (util.js: PAD_UTIL.leituraDoDigitado), com um relógio de mentira: só a resposta do texto de agora
  entra, e quem espera (o Enter, o copiar) sabe se ela veio, falhou, demorou ou foi largada;
- o banco de fontes (fontbank.js): a pasta criada pela pasta temporária leva o nome como argumento (o nome com $(…)
  não vira comando), e a fonte enviada nunca grava por cima de um arquivo do banco com o mesmo nome;
- a chave do Padeiro (promeiro.js): a fila guardada fica quando a chave está pendente; um 401 passageiro não pede
  outra chave; o 401 confirmado (duas vezes, com o corpo do PROMeiro) pede; a recusa pela chave não tira da fila a
  ação que ninguém espera;
- O ARQUIVISTA (files.js): o lote seguinte só se junta ao registro do desfazer que foi gravado, e a falha aparece;
- os blocos e os campos do input: o número do botão, as prévias do nome e o host de teste seguem a mesma regra;
- a barra (bar.js): os arquivos de código que ela confere saem dos <script src> do bar.html;
- o host de teste (mock-host.js): a fila corta os textos como o host (host/promeiro.jsx: padPromeiroText).

Roda em Node, sem dependências, sem navegador e sem After: não é teste no After de verdade.

uso: node extension/scripts/test-painel.js   (sai com 1 se algum caso falhar)

*/

const fs = require('fs');
const os = require('os');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const EXT = path.resolve(__dirname, '..');
const JS = path.join(EXT, 'client', 'js');

let failed = 0;
let passed = 0;

async function test(name, fn) {
	try {
		await fn();
		passed++;
		console.log('✓ ' + name);
	} catch (err) {
		failed++;
		console.log('✗ ' + name + '\n    ' + String(err && err.message ? err.message : err).split('\n').join('\n    '));
	}
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// um contexto com window = o próprio contexto, como a página (com a ponte e o Node: bridge.js); extra: o que mais a
// página tem
function page(files, extra) {
	const store = {};
	const ctx = vm.createContext(Object.assign({
		console, setTimeout, clearTimeout, Promise, URL, Buffer, require,
		localStorage: { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } },
		document: { write() { }, addEventListener() { }, querySelector() { return null; }, querySelectorAll() { return []; }, documentElement: {} },
		location: { search: '', href: 'file:///padeiro/extension/client/index.html', pathname: '/padeiro/extension/client/index.html', host: '' },
		navigator: { platform: 'MacIntel', userAgent: 'Mac' }
	}, extra || {}));

	vm.runInContext('var window = this; window.addEventListener = window.addEventListener || function () { };', ctx);
	// a ponte e o Node do painel (PAD_BRIDGE, PAD_NODE) vêm antes, como nas páginas; os de mentira do extra ficam no lugar
	vm.runInContext(fs.readFileSync(path.join(EXT, 'client/js/bridge.js'), 'utf8'), ctx, { filename: 'client/js/bridge.js' });
	['PAD_BRIDGE', 'PAD_NODE'].forEach((k) => {
		if (extra && extra[k]) ctx[k] = extra[k];
	});
	files.forEach((f) => vm.runInContext(fs.readFileSync(path.join(EXT, f), 'utf8'), ctx, { filename: f }));

	return ctx;
}

// um pedaço do código de verdade (uma função de dentro da página), para rodar com o resto de mentira
function trecho(file, re) {
	const m = fs.readFileSync(path.join(EXT, file), 'utf8').match(re);

	assert.ok(m, file + ': não achei ' + re);

	return m[0].trim();
}

// os <script src> e as folhas de estilo de uma página, como o document.querySelectorAll
function fakeDoc(html) {
	const nodes = [];
	const re = /<(script)\s[^>]*src="([^"]+)"|<(link)\s[^>]*rel="stylesheet"[^>]*href="([^"]+)"/g;
	let m;

	while ((m = re.exec(html))) {
		const attr = m[1] ? { src: m[2] } : { href: m[4] };

		nodes.push({ getAttribute: (k) => attr[k] || null });
	}

	return { querySelectorAll: () => nodes };
}

(async function () {
	// ---------------------------------------------------------------
	console.log('\no índice da busca (search-index.js: writeCopy)');
	// ---------------------------------------------------------------
	{
		const ctx = page(['client/js/search-index.js']);
		const SI = ctx.PAD_SEARCH_INDEX;
		const files = {};
		const memFs = {
			writeFileSync: (f, t) => { files[f] = t; },
			renameSync: (a, b) => { files[b] = files[a]; delete files[a]; }
		};
		const info = { copia: '/copia.json' };
		const BOA = JSON.stringify({ v: 2, stamp: 's1', teams: [] });

		await test('o índice no formato da equipe troca a cópia (direto e embrulhado pelo n8n)', () => {
			SI.writeCopy(memFs, info, BOA);
			assert.strictEqual(files['/copia.json'], BOA);
			SI.writeCopy(memFs, info, JSON.stringify([{ indice: BOA }]));
			assert.ok(files['/copia.json'].indexOf('indice') > 0);
		});

		await test('um JSON qualquer (sem o v: 2) não troca a cópia boa: lança, e a de antes fica', () => {
			SI.writeCopy(memFs, info, BOA);
			[JSON.stringify({ erro: 'Forbidden' }), JSON.stringify({ v: 1 }), '[]', 'null'].forEach((t) => {
				assert.throws(() => SI.writeCopy(memFs, info, t), /formato inesperado/, t);
			});
			assert.strictEqual(files['/copia.json'], BOA);
		});

		await test('duas janelas gravando a cópia ao mesmo tempo: a que está no meio nunca põe o arquivo pela metade da outra', () => {
			const outra = page(['client/js/search-index.js']).PAD_SEARCH_INDEX;
			const deles = JSON.stringify({ v: 2, stamp: 's2', teams: [] });
			const passagens = [];
			let vez = 0;

			// a outra janela começa a gravar (só o começo foi ao disco) entre o gravar e o trocar desta
			const meio = {
				writeFileSync: (f, t) => { files[f] = t.slice(0, 9); passagens.push(f); throw new Error('no meio'); },
				renameSync: memFs.renameSync
			};
			const fsDesta = {
				writeFileSync: (f, t) => {
					memFs.writeFileSync(f, t);
					passagens.push(f);
					if (!vez++) assert.throws(() => outra.writeCopy(meio, info, deles), /no meio/);
				},
				renameSync: memFs.renameSync
			};

			SI.writeCopy(fsDesta, info, BOA);
			assert.strictEqual(files['/copia.json'], BOA);
			SI.writeCopy(fsDesta, info, BOA);
			assert.strictEqual(new Set(passagens).size, 2, 'um nome por janela, o mesmo em cada gravação dela: ' + passagens);
		});

		await test('a sobra velha da gravação que caiu sai; a de outra janela que ainda grava, e os outros arquivos, ficam; a própria sai se falhar', () => {
			const dir = fs.mkdtempSync(path.join(require('os').tmpdir(), 'pad-copia-'));
			const copia = path.join(dir, 'busca_copia.json');
			const velho = new Date(Date.now() - 3600000);
			const cria = (nome, antiga) => {
				fs.writeFileSync(path.join(dir, nome), '{"v":2');
				if (antiga) fs.utimesSync(path.join(dir, nome), velho, velho);
			};

			try {
				cria('busca_copia.json.part', true);
				cria('busca_copia.json.part-velha', true);
				cria('busca_copia.json.part-agora', false);
				cria('indice_local.json.part', true);
				cria('busca_copia.json.antes', true);
				SI.writeCopy(fs, { copia }, BOA);
				assert.deepStrictEqual(fs.readdirSync(dir).sort(), ['busca_copia.json', 'busca_copia.json.antes', 'busca_copia.json.part-agora', 'indice_local.json.part']);
				assert.strictEqual(fs.readFileSync(copia, 'utf8'), BOA);

				// o disco cheio: lança, a boa fica, e nada sobra
				const cheio = Object.assign({}, fs, { writeFileSync: (f, t) => { fs.writeFileSync(f, t.slice(0, 5)); throw new Error('ENOSPC'); } });

				assert.throws(() => SI.writeCopy(cheio, { copia }, BOA), /ENOSPC/);
				assert.strictEqual(fs.readFileSync(copia, 'utf8'), BOA);
				assert.strictEqual(fs.readdirSync(dir).length, 4, fs.readdirSync(dir).join());
			} finally {
				fs.rmSync(dir, { recursive: true });
			}
		});

		await test('a busca das atrações (attractions.js) grava pela mesma conferência', () => {
			const src = fs.readFileSync(path.join(JS, 'attractions.js'), 'utf8');
			const body = src.slice(src.indexOf('function refreshIndex'), src.indexOf('function folderKeys'));

			assert.ok(/SEARCH_INDEX\.writeCopy\(/.test(body), 'o refreshIndex não grava pelo writeCopy');
		});
	}

	// ---------------------------------------------------------------
	console.log('\no segundo clique, o caminho colado e o Ctrl+Enter (util.js, keys.js)');
	// ---------------------------------------------------------------
	{
		const ctx = page(['client/js/util.js']);
		const U = ctx.PAD_UTIL;

		await test('segundoClique: o clique duplo e o que vem logo depois de armar não valem; depois da pausa, vale', async () => {
			const s = U.segundoClique(40);

			assert.strictEqual(s.vale({ detail: 1 }), true, 'sem armar, o clique vale');
			s.armar();
			assert.strictEqual(s.vale({ detail: 1 }), false, 'logo depois de armar');
			assert.strictEqual(s.vale(), false, 'o Ctrl+Enter (sem evento de clique) logo depois de armar');
			await sleep(60);
			assert.strictEqual(s.vale({ detail: 1 }), true, 'depois da pausa');
			assert.strictEqual(s.vale({ detail: 2 }), false, 'o segundo de um clique duplo, mesmo depois da pausa');
			assert.strictEqual(s.vale({ detail: 0 }), true, 'o clique do teclado (detail 0)');
		});

		await test('segundoClique: a pausa padrão é de 700 ms', () => {
			const s = U.segundoClique();

			s.armar();
			assert.strictEqual(s.vale({ detail: 1 }), false);
			assert.ok(/segundoClique\(pausa\)[\s\S]{0,80}pausa == null \? 700/.test(fs.readFileSync(path.join(JS, 'util.js'), 'utf8')));
		});

		await test('limparCaminho: tira as aspas (duplas, simples, aninhadas) e os espaços das pontas; o miolo fica', () => {
			assert.strictEqual(U.limparCaminho('"L:\\Fileserver_3\\PROGRAMAS"'), 'L:\\Fileserver_3\\PROGRAMAS');
			assert.strictEqual(U.limparCaminho("  '/Volumes/VFX/x y'  "), '/Volumes/VFX/x y');
			assert.strictEqual(U.limparCaminho(' " \'/a/b\' " '), '/a/b');
			assert.strictEqual(U.limparCaminho('/Volumes/VFX/o "meio" certo'), '/Volumes/VFX/o "meio" certo');
			assert.strictEqual(U.limparCaminho('"/a/b'), '"/a/b', 'aspa só de um lado não é de colar');
			assert.strictEqual(U.limparCaminho(null), '');
		});

		await test('a tecla presa não clica: o Enter e o espaço repetidos num botão são barrados, em qualquer janela', () => {
			const ouvintes = [];

			page(['client/js/keys.js'], { document: { write() { }, addEventListener(t, f, captura) { if (t === 'keydown' && captura === true) ouvintes.push(f); }, querySelector() { return null; }, querySelectorAll() { return []; }, documentElement: {} } });
			const barrou = (key, repeat, seletor) => {
				let sim = false;

				ouvintes.forEach((f) => f({ key, repeat, target: { closest: (s) => (s.split(', ').indexOf(seletor) >= 0 ? {} : null) }, preventDefault() { sim = true; } }));

				return sim;
			};

			assert.deepStrictEqual([barrou('Enter', true, 'button'), barrou(' ', true, 'button'), barrou('Enter', true, 'summary')], [true, true, true]);
			assert.deepStrictEqual([barrou('Enter', false, 'button'), barrou(' ', false, 'button'), barrou('ArrowDown', true, 'button')], [false, false, false]);
			assert.deepStrictEqual([barrou(' ', true, 'textarea'), barrou('Enter', true, 'input')], [false, false], 'o campo de texto repete');
		});

		await test('PAD_KEYS.primary: Ctrl+Enter faz o clique; a tecla presa (e.repeat) não', () => {
			let onKey = null;
			const k = page(['client/js/keys.js'], { document: { write() { }, addEventListener(t, f) { if (t === 'keydown') onKey = f; }, querySelector() { return null; }, querySelectorAll() { return []; }, documentElement: {} } });
			let cliques = 0;
			const botao = { title: '', disabled: false, getClientRects: () => [1], hasAttribute: () => false, click: () => { cliques++; } };

			k.PAD_KEYS.primary(botao);
			const tecla = (extra) => Object.assign({ key: 'Enter', ctrlKey: true, metaKey: false, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; } }, extra);

			onKey(tecla());
			assert.strictEqual(cliques, 1, 'o Ctrl+Enter não clicou');
			const presa = tecla({ repeat: true });

			onKey(presa);
			assert.strictEqual(cliques, 1, 'a tecla presa clicou');
			assert.strictEqual(presa.defaultPrevented, true);
		});
	}

	// ---------------------------------------------------------------
	console.log('\no vigia periódico (util.js: PAD_UTIL.vigiar)');
	// ---------------------------------------------------------------
	{
		const ctx = page(['client/js/util.js']);
		const vigiar = ctx.PAD_UTIL.vigiar;

		await test('a resposta lenta (mais que o intervalo) nunca empilha voltas', async () => {
			let now = 0;
			let max = 0;
			let calls = 0;
			const fn = async () => {
				calls++;
				now++;
				max = Math.max(max, now);
				await sleep(60);
				now--;
			};

			const run = vigiar(fn, 10);

			run(); // o foco, logo no começo
			run(); // e de novo: as duas viram uma volta só, depois da de agora
			await sleep(400);
			assert.strictEqual(max, 1, 'duas voltas ao mesmo tempo');
			assert.ok(calls >= 3 && calls <= 7, 'voltas: ' + calls);
		});

		await test('a chamada de fora com uma volta em curso roda depois dela, com os argumentos dela', async () => {
			const seen = [];
			const run = vigiar(async (force) => {
				seen.push(force === true);
				await sleep(40);

				return force === true ? 'forçado' : 'normal';
			}, 100000);

			const first = run();
			const second = run(true);
			const third = run(); // sem argumento: não tira o "força" da que espera

			assert.strictEqual(await first, 'normal');
			assert.strictEqual(await second, 'forçado');
			assert.strictEqual(await third, 'forçado');
			assert.deepStrictEqual(seen, [false, true]);
		});

		await test('o erro de uma volta não para o vigia', async () => {
			let calls = 0;

			vigiar(() => {
				calls++;
				throw new Error('rede fora');
			}, 10);
			await sleep(120);
			assert.ok(calls >= 3, 'voltas: ' + calls);
		});

		await test('os vigias das janelas usam o PAD_UTIL.vigiar, não o setInterval', () => {
			const VIGIAS = {
				'bar.js': ['loadLinks', 'watchProject'],
				'projetista.js': ['watchModo', 'watchPedido'],
				'app.js': ['watchProduction', 'watchPedido'],
				'converter.js': ['watchRequest'],
				'finder.js': ['watchRequestedTab'],
				'janela-de-configuracao.js': ['C.watchRequestedTab'] // a função mora em configuracao/abas.js
			};

			Object.keys(VIGIAS).forEach((file) => {
				const src = fs.readFileSync(path.join(JS, file), 'utf8');

				VIGIAS[file].forEach((fn) => {
					assert.ok(!new RegExp('setInterval\\(\\s*' + fn + '\\b').test(src), file + ': setInterval(' + fn + ')');
					assert.ok(new RegExp('PAD_UTIL\\.vigiar\\(\\s*' + fn + '\\b').test(src), file + ': ' + fn + ' sem o vigia');
				});
			});
		});
	}

	// ---------------------------------------------------------------
	console.log('\na leitura do digitado (util.js: PAD_UTIL.leituraDoDigitado)');
	// ---------------------------------------------------------------
	{
		// a página com um relógio de mentira: anda(ms) roda o que venceu, na ordem. a leitura fica no ar até responde ou erra
		const cena = (opts) => {
			let agora = 0;
			let id = 0;
			let fila = [];
			const saiu = []; // o que o mostrar, o falhou e o apagou receberam, na ordem
			const lidos = []; // as leituras pedidas: { vez, responde, erra }
			const ouvintes = [];
			const ctx = page(['client/js/util.js'], {
				setTimeout: (fn, ms) => { fila.push({ id: ++id, fn, em: agora + (ms || 0) }); return id; },
				clearTimeout: (x) => { fila = fila.filter((t) => t.id !== x); },
				addEventListener: (tipo, fn) => { if (tipo === 'pagehide') ouvintes.push(fn); }
			});
			const respira = () => new Promise((r) => setImmediate(r));
			const cria = (mais) => ctx.PAD_UTIL.leituraDoDigitado(Object.assign({
				pausa: 200,
				ler: (vez) => new Promise((responde, erra) => { lidos.push({ vez, responde, erra }); }),
				mostrar: (valor, vez) => { saiu.push('mostrou ' + vez.texto + '=' + valor); },
				falhou: (err, vez) => { saiu.push('falhou ' + vez.texto + ': ' + err.message); },
				apagou: () => { saiu.push('apagou'); }
			}, mais));

			return {
				l: cria(opts),
				cria, saiu, lidos, ouvintes, respira,
				anda: async (ms) => {
					const fim = agora + ms;

					for (;;) {
						const t = fila.filter((x) => x.em <= fim).sort((a, b) => a.em - b.em || a.id - b.id)[0];

						if (!t) break;
						fila = fila.filter((x) => x !== t);
						agora = t.em;
						t.fn();
						await respira();
					}
					agora = fim;
					await respira();
				},
				responde: (i, valor) => { lidos[i].responde(valor); return respira(); },
				erra: (i, msg) => { lidos[i].erra(new Error(msg)); return respira(); },
				// o que a espera deu: ouve(espera).res ('' enquanto ela não resolve)
				ouve: (p) => { const o = { res: '' }; p.then((r) => { o.res = r; }); return o; },
				relogios: () => fila.length
			};
		};

		await test('leitura: digitar várias letras lê uma vez, depois da pausa, com o texto e o contexto da última; a vez muda na tecla', async () => {
			const c = cena();

			assert.deepStrictEqual([c.l.vez(), c.l.lida(), c.l.noAr()], [null, null, false]);
			c.l.digitou('a', 1);
			await c.anda(199);
			const vez = c.l.digitou('ab', 2);

			assert.ok(c.l.vez() === vez && c.l.noAr() && vez.vale());
			await c.anda(199);
			assert.strictEqual(c.lidos.length, 0);
			await c.anda(1);
			assert.deepStrictEqual(c.lidos.map((x) => [x.vez.texto, x.vez.contexto]), [['ab', 2]]);
			assert.strictEqual(c.l.noAr(), true, 'lendo');
			await c.responde(0, 7);
			assert.deepStrictEqual(c.saiu, ['mostrou ab=7']);
			assert.ok(!c.l.noAr() && c.l.lida() === vez && !vez.falhou);
			assert.strictEqual(c.relogios(), 0);
		});

		await test('leitura: a resposta velha, e o erro velho, somem já na pausa do texto novo, e em qualquer ordem', async () => {
			const c = cena();

			c.l.digitou('a');
			await c.anda(200);
			c.l.digitou('b');
			assert.strictEqual(c.lidos[0].vez.vale(), false);
			await c.responde(0, 1); // na pausa do b
			assert.deepStrictEqual(c.saiu, []);
			await c.anda(200);
			c.l.digitou('c');
			await c.anda(200);
			await c.responde(2, 3);
			await c.erra(1, 'velho');
			assert.deepStrictEqual(c.saiu, ['mostrou c=3']);
		});

		await test('leitura: le() lê já, e tira da pausa a que esperava', async () => {
			const c = cena();

			c.l.digitou('a');
			c.l.le('a', 'de novo');
			assert.strictEqual(c.lidos.length, 1);
			await c.anda(500);
			assert.strictEqual(c.lidos.length, 1, 'a da pausa leu também');
			assert.strictEqual(c.lidos[0].vez.contexto, 'de novo');
		});

		await test('leitura: le() com a pausa: duas releituras seguidas leem uma vez, e o Enter do mesmo texto continua', async () => {
			const c = cena();

			c.l.digitou('a');
			const enter = c.ouve(c.l.espera(0, true));

			c.l.le('a', 1, true);
			await c.anda(150);
			c.l.le('a', 2, true);
			await c.anda(199);
			assert.deepStrictEqual([c.lidos.length, c.l.noAr(), enter.res], [0, true, '']);
			await c.anda(1);
			await c.responde(0, 1);
			assert.deepStrictEqual([c.lidos.length, c.lidos[0].vez.contexto, enter.res], [1, 2, 'pronta']);
		});

		await test('leitura: apagar chama o apagou na hora, sem ler, e o botão que esperava recebe "pronta"', async () => {
			const c = cena();

			c.l.digitou('a');
			await c.anda(200);
			const botao = c.ouve(c.l.espera(5000));
			const enter = c.ouve(c.l.espera(5000, true));

			c.l.digitou('  ');
			assert.deepStrictEqual(c.saiu, ['apagou']);
			await c.responde(0, 1);
			assert.deepStrictEqual([c.saiu, botao.res, enter.res, c.lidos.length, c.relogios()], [['apagou'], 'pronta', 'largada', 1, 0]);
		});

		await test('leitura: vazio() troca o que conta como apagado; sem o apagou, apagar só não lê', async () => {
			const c = cena({ vazio: () => false });

			c.l.le('');
			assert.strictEqual(c.lidos.length, 1);
			const semApagou = c.cria({ apagou: undefined });

			semApagou.digitou('');
			assert.ok(!semApagou.noAr() && semApagou.lida() === semApagou.vez());
		});

		await test('espera: resolve depois do mostrar; sem nada no ar, na hora; o erro dá "falhou"', async () => {
			const c = cena();

			assert.strictEqual(await c.l.espera(0), 'largada', 'nunca leu');
			c.l.digitou('a');
			const e = c.l.espera(5000).then((r) => { c.saiu.push('espera ' + r); });

			await c.anda(200);
			await c.responde(0, 1);
			await e;
			assert.deepStrictEqual(c.saiu, ['mostrou a=1', 'espera pronta']);
			assert.strictEqual(await c.l.espera(0), 'pronta');
			c.l.le('b');
			const erro = c.ouve(c.l.espera(5000));

			await c.erra(1, 'caiu');
			assert.deepStrictEqual([erro.res, c.l.lida().falhou, await c.l.espera(0)], ['falhou', true, 'falhou']);
			assert.strictEqual(c.saiu.pop(), 'falhou b: caiu');
			assert.strictEqual(c.relogios(), 0);
		});

		await test('espera: digitar no meio: a do botão segue até o texto novo; a do Enter é largada; reler o mesmo texto não larga', async () => {
			const c = cena();

			c.l.digitou('a');
			const botao = c.ouve(c.l.espera(5000));
			const enter = c.ouve(c.l.espera(0, true));

			c.l.le('a', 'os filmes chegaram');
			await c.respira();
			assert.deepStrictEqual([botao.res, enter.res], ['', '']);
			c.l.digitou('ab');
			await c.respira();
			assert.deepStrictEqual([botao.res, enter.res], ['', 'largada']);
			await c.anda(200);
			await c.responde(1, 2);
			assert.strictEqual(botao.res, 'pronta');
		});

		await test('espera: o prazo dá "demorou" uma vez, não cancela a leitura, e a resposta atrasada entra', async () => {
			const c = cena();

			c.l.digitou('a');
			const curta = c.ouve(c.l.espera(1000));
			const longa = c.ouve(c.l.espera(3000));
			const semPrazo = c.ouve(c.l.espera(0));

			await c.anda(1000);
			assert.deepStrictEqual([curta.res, longa.res, semPrazo.res], ['demorou', '', '']);
			assert.strictEqual(c.l.noAr(), true);
			await c.responde(0, 1);
			assert.deepStrictEqual([curta.res, longa.res, semPrazo.res, c.saiu], ['demorou', 'pronta', 'pronta', ['mostrou a=1']]);
			assert.strictEqual(c.relogios(), 0, 'o prazo que não venceu ficou no relógio');
		});

		await test('espera: o segundo Enter substitui o primeiro; as dos botões são independentes', async () => {
			const c = cena();

			c.l.le('a');
			const [b1, b2] = [c.ouve(c.l.espera(0)), c.ouve(c.l.espera(0))];
			const e1 = c.ouve(c.l.espera(0, true));
			const e2 = c.ouve(c.l.espera(0, true));

			await c.respira();
			assert.strictEqual(e1.res, 'largada');
			await c.responde(0, 1);
			assert.deepStrictEqual([b1.res, b2.res, e2.res], ['pronta', 'pronta', 'pronta']);
		});

		await test('espera: digitar de novo o mesmo texto (colar por cima) larga a do Enter, e só ela; a releitura da janela, le(), não', async () => {
			const c = cena();

			c.l.digitou('a');
			const botao = c.ouve(c.l.espera(0));
			const enter = c.ouve(c.l.espera(0, true));

			c.l.le('a');
			await c.respira();
			assert.strictEqual(enter.res, '');
			c.l.digitou('a');
			await c.respira();
			assert.deepStrictEqual([botao.res, enter.res], ['', 'largada']);
		});

		await test('espera: desiste() larga só a do Enter; a leitura continua, entra, e o botão recebe "pronta"', async () => {
			const c = cena();

			c.l.desiste(); // sem nada no ar, nada acontece
			c.l.le('a');
			const botao = c.ouve(c.l.espera(0));
			const enter = c.ouve(c.l.espera(5000, true));

			c.l.desiste();
			await c.respira();
			assert.deepStrictEqual([botao.res, enter.res, c.l.noAr(), c.relogios()], ['', 'largada', true, 0]);
			await c.responde(0, 1);
			assert.deepStrictEqual([botao.res, c.saiu], ['pronta', ['mostrou a=1']]);
		});

		await test('vazio que lança conta como falha: a vez é a nova, a resposta velha não entra e ninguém fica preso', async () => {
			for (const faz of ['le', 'digitou']) {
				const c = cena({ vazio: (vez) => { if (vez.texto === 'b') throw new Error('sem contexto'); return false; } });

				c.l.le('a');
				const botao = c.ouve(c.l.espera(0));

				c.l[faz]('b');
				assert.deepStrictEqual([c.saiu, c.l.noAr(), c.l.vez().texto], [[], true, 'b'], 'nunca dentro da chamada');
				await c.responde(0, 1);
				await c.anda(200);
				assert.deepStrictEqual([c.saiu, botao.res, c.l.noAr(), c.lidos.length, c.relogios()], [['falhou b: sem contexto'], 'falhou', false, 1, 0]);
			}
		});

		await test('vazio que chama a leitura de dentro: vale a vez de fora, a última, e quem espera recebe a resposta dela', async () => {
			for (const [dentro, texto] of [[(l) => l.digitou('x'), 'b'], [(l) => l.le('x'), 'b'], [(l) => l.larga(), 'b'], [(l) => l.le('x'), '']]) {
				let c = null;
				let uma = true;

				c = cena({ vazio: (vez) => { if (vez.texto === texto && uma) { uma = false; dentro(c.l); } return !vez.texto; } });
				c.l.le('a');
				const vez = c.l.le(texto);
				const e = c.ouve(c.l.espera(0));

				assert.ok(c.l.vez() === vez, String(dentro));
				for (let i = 0; i < c.lidos.length; i++) await c.responde(i, i);
				await c.anda(500);
				assert.deepStrictEqual([e.res, c.l.noAr(), c.l.lida() === vez], ['pronta', false, true], String(dentro));
				assert.deepStrictEqual(c.saiu, [texto ? 'mostrou b=' + (c.lidos.length - 1) : 'apagou'], String(dentro));
			}
		});

		await test('espera chamada dentro do vazio: é da vez que vai começar, não da de antes', async () => {
			let c = null;
			let e = null;

			c = cena({ vazio: (vez) => { e = c.ouve(c.l.espera(0)); return !vez.texto; } });
			for (const texto of ['a', 'b']) {
				c.l.le(texto);
				await c.respira();
				assert.strictEqual(e.res, '', texto);
				await c.responde(c.lidos.length - 1, 1);
				assert.strictEqual(e.res, 'pronta', texto);
			}
			c.l.le('');
			await c.respira();
			assert.strictEqual(e.res, 'pronta');
		});

		await test('leitura: larga() solta quem espera, a resposta no ar some e a lida volta a ser null', async () => {
			const c = cena();

			c.l.le('a');
			const e = c.ouve(c.l.espera(5000));
			const vez = c.l.larga();

			assert.ok(c.l.vez() === vez && vez.vale());
			await c.responde(0, 1);
			assert.deepStrictEqual([e.res, c.saiu, c.l.noAr(), c.l.lida(), c.relogios()], ['largada', [], false, null, 0]);
			c.l.digitou('b');
			c.l.larga();
			await c.anda(500);
			assert.strictEqual(c.lidos.length, 1, 'a da pausa ainda leu');
		});

		await test('mostrar que começa outra leitura: quem esperava segue até ela, e o noAr() já é false ao entrar', async () => {
			let c = null;
			let aoEntrar = null;
			const visto = [];

			c = cena({
				mostrar: (valor, vez) => {
					if (aoEntrar === null) aoEntrar = c.l.noAr();
					visto.push(valor);
					if (vez.texto === 'a') c.l.le('a/b');
				}
			});
			c.l.le('a');
			const botao = c.ouve(c.l.espera(0));

			await c.responde(0, 1);
			assert.deepStrictEqual([aoEntrar, botao.res, c.l.noAr(), visto], [false, '', true, [1]]);
			await c.responde(1, 2);
			assert.deepStrictEqual([botao.res, visto], ['pronta', [1, 2]]);
		});

		await test('espera chamada dentro do mostrar: também só resolve no fim dele, com o que valer lá', async () => {
			const casos = [
				[() => { }, 'pronta', 'pronta'],
				[(l) => { l.le('b'); }, '', 'pronta'], // outra leitura: espera a dela
				[(l) => { l.larga(); }, 'largada', 'largada'],
				[(l) => { l.digitou(''); }, 'pronta', 'pronta'],
				[() => { throw new Error('quebrou'); }, 'falhou', 'falhou']
			];

			for (const [faz, res, depois] of casos) {
				let c = null;
				let e = null;

				c = cena({
					mostrar: (valor, vez) => {
						if (vez.texto !== 'a') return;
						e = c.ouve(c.l.espera(0));
						faz(c.l);
					}
				});
				c.l.le('a');
				await c.responde(0, 1);
				assert.strictEqual(e.res, res, String(faz));
				if (c.lidos[1]) await c.responde(1, 2);
				assert.strictEqual(e.res, depois, String(faz));
			}

			// pedida depois do larga(), ainda dentro do mostrar: não fica esperando para sempre
			let c = null;
			let e = null;

			c = cena({ mostrar: () => { c.l.larga(); e = c.ouve(c.l.espera(0)); } });
			c.l.le('a');
			await c.responde(0, 1);
			assert.strictEqual(e.res, 'largada');
		});

		await test('ler que lança na hora, ou que devolve o valor sem Promise', async () => {
			const c = cena({ ler: (vez) => { if (vez.texto === 'a') throw new Error('sem host'); return 5; } });

			c.l.le('a');
			assert.deepStrictEqual(c.saiu, [], 'nunca dentro do le()');
			const e = c.ouve(c.l.espera(0));

			await c.respira();
			assert.deepStrictEqual([c.saiu, e.res], [['falhou a: sem host'], 'falhou']);
			c.l.le('b');
			await c.respira();
			assert.strictEqual(c.saiu.pop(), 'mostrou b=5');
		});

		await test('mostrar que lança: o falhou mostra, quem espera recebe "falhou", e o defeito sai como erro da página, não como rejeição', async () => {
			const rejeicoes = [];
			const anota = (err) => rejeicoes.push(err.message);

			process.on('unhandledRejection', anota);
			try {
				let c = cena({ mostrar: () => { throw new Error('quebrou'); } });

				c.l.le('a');
				let e = c.ouve(c.l.espera(0));

				await c.responde(0, 1);
				assert.deepStrictEqual([c.saiu, e.res, c.l.noAr()], [['falhou a: quebrou'], 'falhou', false]);
				await assert.rejects(c.anda(0), /quebrou/);

				// o próprio falhou lança: a espera sai do mesmo jeito, e a leitura seguinte funciona
				c = cena({ falhou: () => { throw new Error('falhou o falhou'); } });
				c.l.le('a');
				e = c.ouve(c.l.espera(0));
				await c.erra(0, 'x');
				assert.strictEqual(e.res, 'falhou');
				await assert.rejects(c.anda(0), /falhou o falhou/);
				c.l.le('b');
				await c.responde(1, 2);
				assert.deepStrictEqual(c.saiu, ['mostrou b=2']);

				// o que lança depois de começar outra leitura não mostra a falha da que já saiu
				c = cena({ mostrar: (valor, vez) => { if (vez.texto === 'a') { c.l.le('b'); throw new Error('quebrou'); } } });
				c.l.le('a');
				await c.responde(0, 1);
				assert.deepStrictEqual([c.saiu, c.l.noAr()], [[], true]);
				await sleep(20);
			} finally {
				process.removeListener('unhandledRejection', anota);
			}
			assert.deepStrictEqual(rejeicoes, []);
		});

		await test('a janela fechando (pagehide) larga o que está no ar, com um ouvinte só para todas as leituras', async () => {
			const c = cena();
			const outra = c.cria();

			for (let i = 0; i < 50; i++) c.cria();
			assert.strictEqual(c.ouvintes.length, 1, 'o seletor refeito deixaria um ouvinte a cada vez');
			c.l.le('a');
			outra.digitou('b');
			const [e1, e2] = [c.ouve(c.l.espera(5000)), c.ouve(outra.espera(5000, true))];

			c.ouvintes[0]();
			await c.responde(0, 1);
			await c.anda(9000);
			assert.deepStrictEqual([e1.res, e2.res, c.saiu, c.lidos.length], ['largada', 'largada', [], 1]);
		});

		await test('sem o falhou, criar a leitura lança: calar a falha é uma escolha escrita', () => {
			assert.throws(() => cena({ falhou: undefined }), /leituraDoDigitado: falta o falhou/);
		});
	}

	// ---------------------------------------------------------------
	console.log('\no banco de fontes (fontbank.js)');
	// ---------------------------------------------------------------
	{
		const TMP = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'pad-painel-')));
		const ctx = page(['regras/texto.js', 'regras/fontes-do-projeto.js', 'client/js/fontbank.js'], { process });
		const FB = ctx.PAD_FONTBANK;
		const FONT = path.join(TMP, 'Teste-Regular.otf');

		fs.writeFileSync(FONT, 'a fonte de agora');

		const font = { name: 'Teste-Regular', family: 'Teste', style: 'Regular', ext: 'otf', location: FONT, md5: 'md5-de-agora', inProject: true, inBank: false };

		await test('a pasta que a rede recusa criar: o nome com $(…) não vira comando (execFile, nunca a linha montada)', async () => {
			if (process.platform === 'win32') return console.log('    (no Windows, o robocopy: o caso é do Mac)');

			const above = path.join(TMP, 'ATRACAO');
			const target = path.join(above, 'X $(touch INVADIU)', 'FONTS');
			const mkdir = fs.mkdir;
			const cwd = process.cwd();

			fs.mkdirSync(above);
			// a rede recusa criar a pasta direto: vai pela pasta temporária (stageDir)
			fs.mkdir = function (dir, opts, cb) {
				if (String(dir).indexOf(above) === 0) return cb(Object.assign(new Error('EACCES'), { code: 'EACCES' }));

				return mkdir.apply(fs, arguments);
			};
			process.chdir(TMP);
			try {
				await FB.upload({ copyToProject: true, copyToBank: false }, Object.assign({}, font, { inProject: false }), { bank: '', projectFonts: target });
			} catch (err) { }
			fs.mkdir = mkdir;
			process.chdir(cwd);

			assert.ok(!fs.existsSync(path.join(TMP, 'INVADIU')) && !fs.existsSync(path.join(above, 'INVADIU')), 'o $(touch …) do nome rodou');
			assert.ok(fs.existsSync(target), 'a pasta não foi criada pela pasta temporária');
		});

		await test('a fonte do banco nunca grava por cima: o nome já existe (outra pessoa mandou agora), vai com a data', async () => {
			const bank = path.join(TMP, 'BANCO');

			fs.mkdirSync(bank);
			// outra pessoa copiou a versão dela com o mesmo nome e ainda não gravou o registro
			fs.writeFileSync(path.join(bank, 'Teste-Regular.otf'), 'a fonte da outra pessoa');
			await FB.upload({ copyToProject: false, copyToBank: true, sigla: 'T', machine: 'M', project: 'P' }, font, { bank: bank, bankOk: true, projectFonts: '' });

			assert.strictEqual(fs.readFileSync(path.join(bank, 'Teste-Regular.otf'), 'utf8'), 'a fonte da outra pessoa');

			const entry = JSON.parse(fs.readFileSync(path.join(bank, '_registro', 'Teste-Regular.json'), 'utf8'));
			const file = entry.versions[0].file;

			assert.ok(/^Teste-Regular@\d{8}-\d{4}\.otf$/.test(file), file);
			assert.strictEqual(fs.readFileSync(path.join(bank, file), 'utf8'), 'a fonte de agora');
			assert.deepStrictEqual(fs.readdirSync(bank).filter((f) => /\.part$/.test(f)), [], 'sobrou o .part');
		});

		// vários computadores: cada um com o seu fontbank.js e o seu processo, na mesma pasta de rede
		const pessoa = (n) => {
			const FBn = page(['regras/texto.js', 'regras/fontes-do-projeto.js', 'client/js/fontbank.js'], { process: { pid: 1000 + n, platform: process.platform } }).PAD_FONTBANK;
			const file = path.join(TMP, 'pessoa' + n + '.otf');

			fs.writeFileSync(file, 'a versão da pessoa ' + n);

			return { FB: FBn, font: Object.assign({}, font, { location: file, md5: 'md5-' + n }) };
		};
		const naRede = { copyToProject: false, copyToBank: true, sigla: 'T', machine: 'M', project: 'P' };

		await test('várias pessoas enviando a mesma fonte ao mesmo tempo: nenhuma versão some do registro, e nada sobra', async () => {
			for (let volta = 0; volta < 10; volta++) {
				const bank = path.join(TMP, 'BANCO-JUNTOS-' + volta);
				const todas = [1, 2, 3, 4].map(pessoa);

				fs.mkdirSync(bank);
				await Promise.all(todas.map((x) => x.FB.upload(naRede, x.font, { bank: bank, bankOk: true, projectFonts: '' })));
				await Promise.all(todas.map((x, i) => x.FB.rememberSwaps(bank, [{ from: 'F' + i, to: 'T' + i }])));

				const entry = JSON.parse(fs.readFileSync(path.join(bank, '_registro', 'Teste-Regular.json'), 'utf8'));

				assert.deepStrictEqual(entry.versions.map((v) => v.md5).sort(), ['md5-1', 'md5-2', 'md5-3', 'md5-4']);
				entry.versions.forEach((v) => assert.ok(fs.existsSync(path.join(bank, v.file)), v.file));
				assert.strictEqual(Object.keys(await todas[0].FB.readSwaps(bank)).length, 4, 'as trocas');
				assert.deepStrictEqual(fs.readdirSync(path.join(bank, '_registro')).sort(), ['Teste-Regular.json', '_trocas.json']);
			}
		});

		await test('a vez que ficou de quem caiu (ou que a rede não deixa criar) não prende o envio', async () => {
			const bank = path.join(TMP, 'BANCO-CAIU');
			const enviadas = () => JSON.parse(fs.readFileSync(path.join(bank, '_registro', 'Teste-Regular.json'), 'utf8')).versions.length;
			const vez = path.join(bank, '_registro', 'Teste-Regular.json.vez');

			fs.mkdirSync(path.dirname(vez), { recursive: true });
			fs.writeFileSync(vez, '');

			const antes = Date.now();

			await pessoa(1).FB.upload(naRede, pessoa(1).font, { bank: bank, bankOk: true, projectFonts: '' });
			assert.ok(Date.now() - antes < 7000, 'esperou ' + (Date.now() - antes) + ' ms');
			assert.deepStrictEqual([enviadas(), fs.existsSync(vez)], [1, false]);

			const writeFile = fs.writeFile;

			fs.writeFile = function (file, data, opts, cb) {
				if (/\.vez$/.test(file)) return cb(Object.assign(new Error('EACCES'), { code: 'EACCES' }));

				return writeFile.apply(fs, arguments);
			};
			try {
				await pessoa(2).FB.upload(naRede, pessoa(2).font, { bank: bank, bankOk: true, projectFonts: '' });
			} finally {
				fs.writeFile = writeFile;
			}
			assert.strictEqual(enviadas(), 2);
		});

		// a rede com demora em cada ida (ou com a falha que o caso manda: falha(nome, caminho) → código)
		const comRede = async (ms, falha, fn) => {
			const real = {};

			['readFile', 'writeFile', 'rename', 'unlink'].forEach((n) => {
				real[n] = fs[n];
				fs[n] = function (...a) {
					const code = falha && falha(n, a[0]);

					setTimeout(() => (code ? a.pop()(Object.assign(new Error(code), { code })) : real[n].apply(fs, a)), ms * (0.5 + Math.random()));
				};
			});
			try {
				return await fn();
			} finally {
				Object.assign(fs, real);
			}
		};

		await test('a vez de quem caiu, com três pessoas esperando numa rede lenta: uma só a tira, e nenhuma versão some', async () => {
			const bancos = [1, 2, 3, 4, 5, 6].map((n) => path.join(TMP, 'BANCO-CAIU-3-' + n));

			bancos.forEach((b) => {
				fs.mkdirSync(path.join(b, '_registro'), { recursive: true });
				fs.writeFileSync(path.join(b, '_registro', 'Teste-Regular.json.vez'), 'de quem caiu');
			});
			await comRede(100, null, () => Promise.all(bancos.map((bank) => Promise.all([1, 2, 3].map(pessoa).map((x) => x.FB.upload(naRede, x.font, { bank: bank, bankOk: true, projectFonts: '' }))))));
			bancos.forEach((b) => {
				assert.strictEqual(JSON.parse(fs.readFileSync(path.join(b, '_registro', 'Teste-Regular.json'), 'utf8')).versions.length, 3, b);
				assert.deepStrictEqual(fs.readdirSync(path.join(b, '_registro')), ['Teste-Regular.json']);
			});
		});

		// a pasta com a vez de alguém, e o envio da pessoa n
		const comVez = (nome, dono) => {
			const bank = path.join(TMP, nome);
			const vez = path.join(bank, '_registro', 'Teste-Regular.json.vez');

			fs.mkdirSync(path.dirname(vez), { recursive: true });
			if (dono) fs.writeFileSync(vez, dono);

			return { bank, vez, ler: () => (fs.existsSync(vez) ? fs.readFileSync(vez, 'utf8') : ''), envia: (n, lote) => pessoa(n).FB.upload(naRede, pessoa(n).font, lote || { bank: bank, bankOk: true, projectFonts: '' }) };
		};

		await test('a vez que outro pegou bem na hora de tirar a de quem caiu volta para ele, sem passar por cima de quem entrou no lugar', async () => {
			for (const entrou of [false, true]) {
				const b = comVez('BANCO-DEVOLVE-' + entrou, 'de quem caiu');
				let visto = null;

				const envio = comRede(0, (n, p) => {
					if (visto !== null) return '';
					// o de quem caiu saiu, e B pegou a vez logo antes do rename; entrou: C a pega antes da devolução
					if (n === 'rename' && p === b.vez) fs.writeFileSync(b.vez, 'B');
					if (n === 'readFile' && p.indexOf(b.vez + '-') === 0) {
						if (entrou) fs.writeFileSync(b.vez, 'C');
						visto = '';
						setTimeout(() => {
							visto = b.ler();
							fs.unlinkSync(b.vez);
						}, 1000);
					}

					return '';
				}, () => b.envia(1));

				await envio;
				assert.strictEqual(visto, entrou ? 'C' : 'B');
				assert.deepStrictEqual(fs.readdirSync(path.dirname(b.vez)), ['Teste-Regular.json']);
			}
		});

		await test('no fim, a vez que já é de outro não é apagada', async () => {
			const b = comVez('BANCO-FIM', '');

			await comRede(0, (n, p) => {
				if (n === 'rename' && /\.part$/.test(p) && /_registro/.test(p)) fs.writeFileSync(b.vez, 'de outro');

				return '';
			}, () => b.envia(1));
			assert.strictEqual(b.ler(), 'de outro');
		});

		await test('a rede lenta: o dono parado há mais de 5 s ainda está vivo, e a vez dele fica', async () => {
			const b = comVez('BANCO-LENTO', 'dono lento');
			let primeira = true;
			let visto = '';

			setTimeout(() => {
				visto = b.ler();
				fs.unlinkSync(b.vez);
			}, 7500);

			const writeFile = fs.writeFile;

			fs.writeFile = function (...a) {
				const demora = primeira && a[0] === b.vez ? 800 : 0;

				if (demora) primeira = false;
				setTimeout(() => writeFile.apply(fs, a), demora);
			};
			try {
				await b.envia(1);
			} finally {
				fs.writeFile = writeFile;
			}
			assert.strictEqual(visto, 'dono lento');
		});

		await test('a espera tem um teto por envio, não por fonte: com outros sempre na frente, uns 30 s no total', async () => {
			const b = comVez('BANCO-CHEIO', 'dono');
			const lote = { bank: b.bank, bankOk: true, projectFonts: '', espera: 28000 };
			const antes = Date.now();

			await b.envia(1, lote);
			await b.envia(2, lote);
			assert.ok(Date.now() - antes < 4000, 'esperou ' + (Date.now() - antes) + ' ms');
			assert.strictEqual(b.ler(), 'dono');
		});

		await test('a vez que muda de dono, sempre viva, não é tirada; e o registro só leitura espera uma vez só, não por fonte', async () => {
			const bank = path.join(TMP, 'BANCO-VIVO');
			const vez = path.join(bank, '_registro', 'Teste-Regular.json.vez');
			let dono = 0;

			fs.mkdirSync(path.dirname(vez), { recursive: true });
			fs.writeFileSync(vez, 'dono 0');

			// um dono depois do outro, cada um por 3 s; o último sai aos 9 s
			const troca = setInterval(() => {
				assert.strictEqual(fs.readFileSync(vez, 'utf8'), 'dono ' + dono, 'tirou a vez de um dono vivo');
				if (++dono === 3) {
					clearInterval(troca);
					fs.unlinkSync(vez);
				} else fs.writeFileSync(vez, 'dono ' + dono);
			}, 3000);

			await pessoa(1).FB.upload(naRede, pessoa(1).font, { bank: bank, bankOk: true, projectFonts: '' });
			assert.strictEqual(dono, 3, 'não esperou os donos vivos');

			const so = pessoa(2);
			const tempos = [];

			const falhas = [
				(n, p) => (n === 'writeFile' && /\.(vez|part)$/.test(p) && /_registro/.test(p) ? 'EPERM' : ''),
				(n, p) => (/\.vez$/.test(p) ? (n === 'writeFile' ? 'EEXIST' : 'EACCES') : '') // a vez que não se lê
			];

			for (const falha of falhas) {
				const lote = { bank: bank, bankOk: true, projectFonts: '' };

				tempos.length = 0;
				await comRede(0, falha, async () => {
					for (const nome of ['F1', 'F2', 'F3']) {
						const t = Date.now();

						await so.FB.upload(naRede, Object.assign({}, so.font, { name: nome }), lote).catch(() => {});
						tempos.push(Date.now() - t);
					}
				});
				assert.ok(tempos[0] < 8000 && tempos[1] < 1500 && tempos[2] < 1500, 'esperou de novo: ' + tempos);
			}
		});

		fs.rmSync(TMP, { recursive: true, force: true });
	}

	// ---------------------------------------------------------------
	console.log('\na chave do Padeiro e a fila (promeiro.js)');
	// ---------------------------------------------------------------
	{
		// o host (a chave e a fila deste computador) e o PROMeiro de mentira; respostas: a fila do que ele responde
		function promeiro(saved, respostas) {
			const host = { saved: Object.assign({ url: 'http://promeiro.teste', local: false }, saved), fila: [], cadastros: 0, pedidos: [] };
			const call = async (name, a) => {
				if (name === 'promeiroInfo') return Object.assign({}, host.saved);
				if (name === 'promeiroSave') return Object.assign(host.saved, a);
				if (name === 'promeiroQueue') return { itens: host.fila.slice() };
				if (name === 'promeiroQueueDrop') {
					host.fila = host.fila.filter((x) => a.avisos.indexOf(x.aviso) < 0);

					return { itens: host.fila.length };
				}
				if (name === 'promeiroQueueAdd') {
					host.fila.push(Object.assign({ url: host.saved.url }, a));

					return { queued: true, itens: host.fila.length };
				}
				throw new Error('chamada fora do teste: ' + name);
			};
			const ctx = page(['client/js/promeiro.js'], {
				crypto: require('crypto').webcrypto,
				PAD_BRIDGE: { call },
				// a rede: o PROMeiro de mentira responde (como o do mock-host.js)
				PAD_NODE: {
					request: async (url, o) => {
						const p = url.replace('http://promeiro.teste', '');
						let r;

						host.pedidos.push((o.method || 'GET') + ' ' + p);
						if (p === '/api/padeiro/cadastro') {
							host.cadastros++;
							r = { status: 201, body: { chave: 'chave-nova', estado: 'pendente' } };
						} else {
							r = (respostas[p] || []).shift() || { status: 500, body: null };
						}

						return { status: r.status, headers: {}, text: () => (r.body === null ? '' : JSON.stringify(r.body)) };
					}
				}
			});

			return { host, P: ctx.PAD_PROMEIRO };
		}

		const DESCONHECIDA = { status: 401, body: { erro: 'Chave do Padeiro desconhecida: faça o cadastro de novo.' } };
		const LIGADA = { status: 200, body: { estado: 'ligada', designer: { nome: 'DESIGNER' } } };
		const item = (aviso) => ({ aviso: aviso, abertoEm: '2026-01-01T00:00:00Z', producao: 'rec1', card: '', filme: '', url: 'http://promeiro.teste' });

		await test('com a chave pendente, a fila guardada fica e espera a chave ser ligada', async () => {
			const { host, P } = promeiro({ chave: 'k', estado: 'pendente' }, { '/api/padeiro/eu': [{ status: 200, body: { estado: 'pendente' } }] });

			host.fila = [item('a1'), Object.assign(item('a2'), { rota: 'arte', dados: { arte: 'x' } })];
			await P.flush();
			assert.deepStrictEqual(host.fila.map((x) => x.aviso), ['a1', 'a2']);
		});

		await test('um 401 passageiro não pede outra chave nem desliga a aprovada', async () => {
			const { host, P } = promeiro({ chave: 'k', estado: 'ligada' }, { '/api/padeiro/eu': [DESCONHECIDA, LIGADA] });
			const s = await P.state(true);

			assert.strictEqual(host.cadastros, 0, 'pediu outra chave');
			assert.strictEqual(s.estado, 'ligada');
			assert.strictEqual(host.saved.chave, 'k');
		});

		await test('o 401 sem o corpo do PROMeiro (a tela de login, um proxy) não pede outra chave', async () => {
			const { host, P } = promeiro({ chave: 'k', estado: 'ligada' }, { '/api/padeiro/eu': [{ status: 401, body: null }, { status: 401, body: null }] });
			const s = await P.state(true);

			assert.strictEqual(host.cadastros, 0, 'pediu outra chave');
			assert.strictEqual(s.estado, 'fora');
			assert.strictEqual(s.ultimo, 'ligada');
			assert.strictEqual(host.saved.estado, 'ligada');
		});

		await test('o 401 confirmado (duas vezes, do PROMeiro) pede outra chave', async () => {
			const { host, P } = promeiro({ chave: 'k', estado: 'ligada' }, { '/api/padeiro/eu': [DESCONHECIDA, DESCONHECIDA] });
			const s = await P.state(true);

			assert.strictEqual(host.cadastros, 1);
			assert.strictEqual(s.estado, 'pendente');
			assert.strictEqual(host.saved.chave, 'chave-nova');
		});

		await test('a recusa pela chave no envio da fila não tira o aviso que ninguém espera', async () => {
			const { host, P } = promeiro({ chave: 'k', estado: 'ligada' }, {
				'/api/padeiro/eu': [LIGADA],
				'/api/padeiro/aviso': [DESCONHECIDA]
			});

			host.fila = [item('a1')];
			await P.flush();
			assert.deepStrictEqual(host.fila.map((x) => x.aviso), ['a1']);
		});

		await test('a recusa de vez da ação (403 sem o estado da chave) ainda tira da fila', async () => {
			const { host, P } = promeiro({ chave: 'k', estado: 'ligada' }, {
				'/api/padeiro/eu': [LIGADA],
				'/api/padeiro/arte': [{ status: 403, body: { erro: 'Só o designer da Produção.' } }]
			});

			host.fila = [Object.assign(item('a1'), { rota: 'arte', dados: { arte: 'x' } })];
			await P.flush();
			assert.deepStrictEqual(host.fila, []);
		});
	}

	// ---------------------------------------------------------------
	console.log('\na barra (bar.js): os arquivos de código que ela confere');
	// ---------------------------------------------------------------
	{
		const ctx = page(['client/js/util.js']);
		const html = fs.readFileSync(path.join(EXT, 'client', 'bar.html'), 'utf8');

		await test('todo <script src> do bar.html entra na conferência (com o caminho a partir da pasta extension)', () => {
			const files = ctx.PAD_UTIL.codeFilesOf(fakeDoc(html), 'file:///servidor/padeiro/extension/client/bar.html');
			const scripts = (html.match(/<script\s[^>]*src="[^"]+"/g) || []).map((s) => path.posix.normalize('client/' + s.match(/src="([^"]+)"/)[1]));

			assert.ok(scripts.length > 10, 'poucos scripts no bar.html');
			scripts.forEach((s) => assert.ok(files.indexOf(s) >= 0, 'falta ' + s));
			['client/js/promeiro.js', 'regras/fontes-do-projeto.js', 'client/css/bar.css'].forEach((s) => assert.ok(files.indexOf(s) >= 0, 'falta ' + s));
		});

		await test('a barra monta a lista pela página, não à mão', () => {
			const src = fs.readFileSync(path.join(JS, 'bar.js'), 'utf8');

			assert.ok(/PAD_UTIL\.codeFilesOf\(document, location\.href\)/.test(src));
			assert.ok(!/'client\/js\/bar\.js'/.test(src), 'a lista à mão ainda tem os scripts da página');
		});
	}

	// ---------------------------------------------------------------
	console.log('\nos blocos e os campos (app.js, config-editor.js, confeiteiro.js, mock-host.js)');
	// ---------------------------------------------------------------
	{
		const REGRAS = ['regras/texto.js', 'regras/config-do-template.js'];
		const no = () => ({ filhos: [], set textContent(t) { this.filhos = []; }, appendChild(x) { this.filhos.push(x); } });
		const el = (tag, cls, t) => t;
		const LIMPO = (t) => t.trim();
		const casos = [['ANA\n\nBIA', 2], ['ANA\n\n', 1], ['\n\nANA\n\nBIA\n\n \n\n', 2], ['\n \n\n', 0], ['', 0]];

		await test('o número do botão conta os blocos, sem as linhas vazias das pontas', () => {
			const src = trecho('client/js/app.js', /\tfunction countInputs\(\) \{[\s\S]*?\n\t\}/);

			casos.forEach(([texto, n]) => {
				const ctx = page(REGRAS, { $: () => ({ value: texto }) });

				assert.strictEqual(vm.runInContext('(' + src + ')()', ctx), n, JSON.stringify(texto));
			});
		});

		await test('o preenchimento do host de teste cria o mesmo número de versões', async () => {
			const ctx = page(REGRAS.concat(['regras/tokens-do-caminho.js', 'regras/configuracao.js', 'client/js/mock-host.js']), { location: { search: '?mock', href: 'file:///x/client/index.html', pathname: '/x/client/index.html', host: '' } });

			for (const [texto, n] of casos.filter((c) => c[1])) assert.strictEqual((await ctx.PAD_MOCK_HOST.call('fillBegin', { uri: '/mock/x.aep', text: texto })).total, n, JSON.stringify(texto));
		});

		await test('a prévia do nome (o editor da config e O CONFEITEIRO) divide pelo separador literal, como o host', () => {
			const editor = trecho('client/js/config-editor.js', /\t\tfunction updatePreview\(\) \{[\s\S]*?\n\t\t\}/);
			const conf = ['getSeparator', 'applyTextCase', 'firstExampleBlock', 'exampleInputs', 'finalName'].map((f) => trecho('client/js/confeiteiro.js', new RegExp('\\tfunction ' + f + '\\(.*\\) \\{[\\s\\S]*?\\n\\t\\}'))).join('\n');

			['|', '.', '+', '(', '---', '\\n'].forEach((sep) => {
				const exemplo = '\n\nANA' + (sep === '\\n' ? '\n' : sep) + 'ATRIZ\n\nOUTRO';
				const campos = { exemple: exemplo, separator: sep, textCase: 'upperCase', prefix: 'TARJA', 'f-separator': sep, 'f-case': 'upperCase', 'f-example': exemplo, 'f-prefix': 'TARJA' };
				const ed = { namePreview: no() };
				const ctx = page(REGRAS, { text: (k) => campos[k], $: (id) => ({ value: campos[id] }), ed, el, normalizeBreaks: (t) => t, cleanName: LIMPO, RENAME_SEPARATOR: ' - ', state: { layers: [1, 2] } });

				vm.runInContext('(' + editor + ')()', ctx);
				assert.strictEqual(ed.namePreview.filhos[1], 'TARJA - ANA ATRIZ', 'o editor, com ' + sep);
				assert.strictEqual(vm.runInContext(conf + '\nfinalName()', ctx), 'TARJA - ANA ATRIZ', 'O CONFEITEIRO, com ' + sep);
			});
		});
	}

	// ---------------------------------------------------------------
	console.log('\no host de teste (mock-host.js) × o host: a fila dos avisos');
	// ---------------------------------------------------------------
	{
		const ctx = page(['regras/texto.js', 'regras/tokens-do-caminho.js', 'regras/configuracao.js', 'client/js/mock-host.js'], { location: { search: '?mock=janela', href: 'file:///x/client/promeiro.html', pathname: '/x/client/promeiro.html', host: '' } });
		const H = ctx.PAD_MOCK_HOST;

		await test('a ação na fila sai cortada como no host: arte em 200, produção e desfaz em 100, claquete em 120', async () => {
			await H.call('promeiroQueueAdd', { aviso: 'a1', producao: ' ' + 'p'.repeat(150), rota: 'arte', claq: 'c'.repeat(200), dados: { arte: 'x'.repeat(300), desfaz: 'd'.repeat(150), nivel: '2' } });

			const x = (await H.call('promeiroQueue')).itens[0];

			assert.strictEqual(x.producao.length, 100);
			assert.strictEqual(x.producao.charAt(0), 'p', 'sem aparar');
			assert.strictEqual(x.claq.length, 120);
			assert.strictEqual(x.dados.arte.length, 200);
			assert.strictEqual(x.dados.desfaz.length, 100);
			assert.strictEqual(x.dados.nivel, 2, 'o nível em texto, como o host aceita');
		});
	}

	console.log('');
	if (failed) {
		console.log(failed + ' de ' + (failed + passed) + ' casos falharam.');
		process.exit(1);
	}
	console.log('painel: ' + passed + ' casos passaram (Node; não é teste no After de verdade).');
	process.exit(0); // os vigias do teste continuam marcando a próxima volta
})();
