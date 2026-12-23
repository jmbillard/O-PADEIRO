#!/usr/bin/env node
/*

---------------------------------------------------------------
> O PADEIRO — o teste do desempenho do painel (Node e navegador)
---------------------------------------------------------------

Conta, nunca mede o tempo (uma máquina lenta não pode fazer o teste falhar): as chamadas ao host, as idas ao disco e os
pedidos empilhados. Confere:

- a ponte (bridge.js: poll): com o After ocupado, a consulta repetida de um relógio fica uma só na fila; uma ação encerra
  o aproveitamento, e nunca é aproveitada; os relógios das janelas não usam o setInterval com o host;
- a carga do host (loader.jsx): com a assinatura do Node, o host não vai à rede; as duas assinaturas (a do Node e a do
  host) convivem; uma mudança em regras/ também recarrega; no meio de um fluxo, não recarrega;
- os pedidos entre as janelas (bridge.js: pedido): pelo Node, sem o host, com a mesma resposta do PADX.promeiroPedido;
- a árvore de templates (arvore-de-templates.js): a mesma lista do PADX.listDir de verdade, sobre um disco temporário,
  em vários jeitos de o host escrever os nomes, e com quase nenhuma chamada ao host;
- os ícones (util.js): nenhuma leitura que trave a janela ao abrir, e só o que mudou na pasta é lido;
- as listas: uma montagem por busca, e não uma por letra; a linha que não mudou é a mesma;
- o host de teste (mock-host.js) não é nem pedido dentro do After.

Nada disso é teste no After de verdade.

uso: NODE_PATH=$(npm root -g) node extension/scripts/test-desempenho.js   (sai com 1 se algum caso falhar)

*/

const fs = require('fs');
const os = require('os');
const path = require('path');
const vm = require('vm');
const assert = require('assert');
const { readText } = require('./read-source');

const EXT = path.resolve(__dirname, '..');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'pad-desempenho-'));
const read = (f) => readText(path.join(EXT, f)).replace(/^\uFEFF/, '');
const tick = (ms) => new Promise((resolve) => setTimeout(resolve, ms || 0));

let failed = 0;
let passed = 0;

async function test(name, fn) {
	try {
		await fn();
		passed++;
		console.log('✓ ' + name);
	} catch (err) {
		failed++;
		console.log('✗ ' + name + '\n    ' + String(err && err.message ? err.message : err).split('\n').slice(0, 14).join('\n    '));
	}
}

async function until(fn, what) {
	for (let i = 0; i < 400; i++) {
		if (fn()) return;
		await tick(5);
	}
	throw new Error('não aconteceu: ' + what);
}

// um fs que conta as idas ao disco e, se pedido, nega a leitura de uma pasta
function countingFs(denied) {
	const n = { sync: 0, reads: [], stats: 0, dirs: 0 };
	const no = (p) => {
		if (denied && String(p).startsWith(denied)) throw Object.assign(new Error('EACCES'), { code: 'EACCES' });
	};
	const promises = {
		stat: async (p) => { n.stats++; no(p); return fs.promises.stat(p); },
		readFile: async (p, e) => { n.reads.push(path.basename(p)); no(p); return fs.promises.readFile(p, e); },
		readdir: async (p, o) => { n.dirs++; no(p); return fs.promises.readdir(p, o); },
		opendir: async (p, o) => { n.dirs++; no(p); return fs.promises.opendir(p, o); }
	};
	const it = Object.assign({}, fs, { promises: promises });

	['readFileSync', 'readdirSync', 'statSync', 'existsSync'].forEach((k) => {
		it[k] = (...a) => { n.sync++; return fs[k](...a); };
	});

	return { fs: it, n: n };
}

// uma página com a ponte de verdade: evalScript(código) → a resposta do host de mentira (undefined = preso)
function page(files, opt) {
	const store = opt.store || {};
	const sent = [];
	const ctx = vm.createContext({
		console, setTimeout, clearTimeout, Promise, URL, Buffer,
		require: opt.fs ? (m) => (m === 'fs' ? opt.fs : require(m)) : undefined,
		localStorage: { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } },
		document: { write() { }, hidden: false, addEventListener() { }, querySelector: () => null, querySelectorAll: () => [], documentElement: {} },
		location: { search: '', href: 'file://' + opt.root + '/client/bar.html', pathname: encodeURI(opt.root + '/client/bar.html'), host: '' },
		navigator: { platform: 'MacIntel', userAgent: 'Mac' },
		__adobe_cep__: { evalScript: (code, cb) => { sent.push({ code: code, cb: cb }); const out = opt.host(code); if (out !== undefined) setTimeout(cb, 0, out); } }
	});

	vm.runInContext('var window = this; window.addEventListener = function () { };', ctx);
	files.forEach((f) => vm.runInContext(read(f), ctx, { filename: f }));
	ctx.sent = sent;
	ctx.methods = () => sent.map((s) => (/^PADX_call\("(\w+)"/.exec(s.code) || [])[1]).filter(Boolean);

	return ctx;
}

// File e Folder do ExtendScript sobre o disco. style: como o host escreve os nomes
function extendScript(n, style) {
	const s = Object.assign({ uri: encodeURI, name: (x) => x, sort: null, hidden: true, denied: '' }, style || {});

	class Entry {
		constructor(p) { this.fsName = s.name(p.indexOf('uri:') === 0 ? s.paths[p] : p); this.real = p.indexOf('uri:') === 0 ? s.paths[p] : p; }
		get displayName() { return path.basename(this.fsName); }
		get name() { return encodeURI(this.displayName); }
		get path() { return path.dirname(this.real); }
		get parent() { return new Folder(path.dirname(this.real)); }
		get exists() { return fs.existsSync(this.real); }
		get modified() { n.dates++; return fs.statSync(this.real).mtime; }
		get created() { return fs.statSync(this.real).birthtime; }
		get absoluteURI() { const u = 'uri:' + this.real.split('/').map((x) => s.uri(x)).join('/'); s.paths[u] = this.real; return u; }
	}
	class File extends Entry { }
	class Folder extends Entry {
		getFiles() {
			n.lists++;
			if (s.denied && this.real.startsWith(s.denied)) return [];

			const dir = fs.opendirSync(this.real);
			let items = [];
			let d;

			while ((d = dir.readSync())) items.push(d);
			dir.closeSync();
			if (!s.hidden) items = items.filter((x) => x.name.charAt(0) !== '.');
			if (s.sort) items.sort((a, b) => s.sort(a.name, b.name));

			return items.map((x) => new (fs.statSync(path.join(this.real, x.name)).isDirectory() ? Folder : File)(path.join(this.real, x.name)));
		}
	}
	s.paths = {};

	// a uri de cada pasta do disco de teste volta a ser o caminho dela (também a que o painel montou, sem o host listar)
	if (s.tree) (function walk(p) {
		new Folder(p).absoluteURI;
		fs.readdirSync(p, { withFileTypes: true }).forEach((d) => { if (d.isDirectory()) walk(path.join(p, d.name)); });
	})(s.tree);

	File.decode = decodeURIComponent;

	return { File, Folder };
}

const calls = (list, name) => list.filter((m) => m === name).length;

(async function () {
	console.log('\na ponte (bridge.js: poll)');
	{
		const okHost = (code) => (/PADX_call/.test(code) ? undefined : 'ok');
		const open = () => page(['client/js/bridge.js'], { root: EXT, host: okHost });

		await test('com o After preso, 20 consultas iguais são um pedido só na fila; com outros argumentos, outro', async () => {
			const ctx = open();

			for (let i = 0; i < 20; i++) ctx.PAD_BRIDGE.poll('projectCurrent').catch(() => { });
			ctx.PAD_BRIDGE.poll('coletarStatus', { force: true });
			ctx.PAD_BRIDGE.poll('coletarStatus', { force: false });
			await until(() => ctx.methods().length >= 3, 'as consultas chegarem');
			await tick(20);
			assert.deepStrictEqual(ctx.methods(), ['projectCurrent', 'coletarStatus', 'coletarStatus']);
		});

		await test('a ação nunca é aproveitada, e a consulta depois dela é um pedido novo, atrás dela na fila', async () => {
			const ctx = open();

			ctx.PAD_BRIDGE.poll('projectCurrent');
			ctx.PAD_BRIDGE.call('projectSave');
			ctx.PAD_BRIDGE.call('projectSave');
			ctx.PAD_BRIDGE.poll('projectCurrent');
			ctx.PAD_BRIDGE.callComAvisos('coletarEnd');
			ctx.PAD_BRIDGE.poll('projectCurrent');
			await until(() => ctx.methods().length >= 6, 'os pedidos chegarem');
			assert.deepStrictEqual(ctx.methods(), ['projectCurrent', 'projectSave', 'projectSave', 'projectCurrent', 'coletarEnd', 'projectCurrent']);
		});

		await test('respondida, a consulta seguinte pergunta de novo', async () => {
			let n = 0;
			const ctx = page(['client/js/bridge.js'], { root: EXT, host: (c) => (/PADX_call/.test(c) ? JSON.stringify({ ok: true, data: ++n }) : 'ok') });

			assert.strictEqual(await ctx.PAD_BRIDGE.poll('x'), 1);
			assert.strictEqual(await ctx.PAD_BRIDGE.poll('x'), 2);
		});

		await test('os relógios das janelas não chamam o host pelo setInterval', () => {
			const left = [];

			(function walk(dir) {
				fs.readdirSync(path.join(EXT, dir), { withFileTypes: true }).forEach((d) => {
					if (d.isDirectory()) return walk(dir + '/' + d.name);
					if (/\.js$/.test(d.name) && d.name !== 'mock-host.js') read(dir + '/' + d.name).split('\n').forEach((l, i) => {
						if (/\bsetInterval\(/.test(l) && !/^\s*\/\//.test(l)) left.push(d.name + ': ' + l.trim());
					});
				});
			})('client/js');
			// os que sobram só desenham (as folhas da estação, as formas)
			left.forEach((l) => assert.ok(/^(shape-anim|bar)\.js: /.test(l) && !/watch|load|refresh|poll/.test(l), l));
		});

		await test('só leituras são pedidas pelo poll (a lista é declarada aqui)', () => {
			const READS = ['appearance', 'barLinks', 'coletarList', 'coletarStatus', 'duplicarRead', 'fontsProject', 'migrateState', 'projectCurrent', 'projectStatus', 'promeiroPedido', 'selectedProducao', 'tagsSelection', 'versionInfo'];
			const used = {};

			fs.readdirSync(path.join(EXT, 'client/js')).filter((f) => /\.js$/.test(f)).forEach((f) => {
				read('client/js/' + f).replace(/\bpoll\('(\w+)'/g, (all, m) => { used[m] = f; });
			});
			assert.deepStrictEqual(Object.keys(used).filter((m) => READS.indexOf(m) < 0), []);
			assert.ok(Object.keys(used).length >= 10, 'os relógios não usam o poll');
		});
	}

	console.log('\na carga do host (loader.jsx)');
	{
		const root = path.join(TMP, 'ext');

		fs.mkdirSync(root);
		['host', 'regras'].forEach((d) => fs.cpSync(path.join(EXT, d), path.join(root, d), { recursive: true }));

		const n = { dates: 0, lists: 0 };
		const ES = extendScript(n);
		const host = vm.createContext({ File: ES.File, Folder: ES.Folder, scriptPreferencesPath: TMP });
		const count = countingFs();
		const run = (c) => vm.runInContext(c, host);
		let runs = 0;

		host.$ = { global: host, evalFile: (f) => {
			if (/loader\.jsx$/.test(f.real)) run(readText(f.real).replace(/^\uFEFF/, ''));
			else { runs++; run('var PADX_run = null; function PADX_call(m) { if (m == "fillBegin") PADX_run = {}; if (m == "fillFinish") PADX_run = null; return JSON.stringify({ ok: true, data: null }); }'); }
		} };

		const win = (node) => page(['client/js/bridge.js'], { root: root, fs: node ? count.fs : null, host: (c) => String(run(c)) });
		const touch = (f, s) => fs.utimesSync(path.join(root, f), new Date(), new Date(Date.now() + s * 1000));

		await test('com o Node, o host não lê nenhuma data nem lista pasta; a segunda janela não recarrega', async () => {
			await win(true).PAD_BRIDGE.call('x');
			await win(true).PAD_BRIDGE.call('x');
			assert.deepStrictEqual([n.dates, n.lists, runs, count.n.sync], [0, 0, 1, 0]);
		});
		await test('uma janela sem o Node confere pelo host e não recarrega à toa (nem a seguinte, com o Node)', async () => {
			await win(false).PAD_BRIDGE.call('x');
			await win(true).PAD_BRIDGE.call('x');
			assert.strictEqual(runs, 1);
			assert.ok(n.dates > 60, 'o plano B não leu host/ e regras/');
		});
		await test('mudou um arquivo de regras/ (ou de host/): recarrega, pelos dois jeitos', async () => {
			touch('regras/texto.js', 50);
			await win(true).PAD_BRIDGE.call('x');
			assert.strictEqual(runs, 2, 'Node, regras/');
			touch('regras/curl.js', 90);
			await win(false).PAD_BRIDGE.call('x');
			assert.strictEqual(runs, 3, 'host, regras/');
			touch('host/env.jsx', 130);
			await win(true).PAD_BRIDGE.call('x');
			assert.strictEqual(runs, 4, 'Node, host/');
		});
		await test('no meio de um preenchimento não recarrega; terminado, sim', async () => {
			const w = win(true);

			await w.PAD_BRIDGE.call('fillBegin');
			touch('host/env.jsx', 200);
			await win(true).PAD_BRIDGE.call('x');
			assert.strictEqual(runs, 4);
			assert.ok(run('PADX_run'), 'o preenchimento se perdeu');
			await w.PAD_BRIDGE.call('fillFinish');
			await win(true).PAD_BRIDGE.call('x');
			assert.strictEqual(runs, 5);
		});
		await test('no meio de um coletar também não; parado há mais de meia hora, foi abandonado', async () => {
			await win(true).PAD_BRIDGE.call('coletarStep');
			touch('host/env.jsx', 260);
			await win(true).PAD_BRIDGE.call('x');
			assert.strictEqual(runs, 5);
			run('PADX_FLOWS.coletar.at -= 31 * 60 * 1000');
			await win(true).PAD_BRIDGE.call('x');
			assert.strictEqual(runs, 6);
		});
	}

	console.log('\nos pedidos entre as janelas (bridge.js: pedido)');
	{
		const file = path.join(TMP, 'promeiro-pedido-projetista.json');
		const count = countingFs();
		const ctx = page(['client/js/bridge.js'], { root: EXT, fs: count.fs, host: (c) => (/PADX_dataFolder/.test(c) ? TMP : /PADX_call/.test(c) ? JSON.stringify({ ok: true, data: { stamp: 7, dados: {}, atendido: false, now: 1 } }) : 'ok') });
		const ask = async () => { const r = await ctx.PAD_BRIDGE.pedido('projetista'); return JSON.parse(JSON.stringify([r.stamp, r.dados, r.atendido, r.now > 0])); };

		await test('sem pedido, com pedido, atendido e o arquivo pela metade: a mesma resposta do host, sem chamar o host', async () => {
			assert.deepStrictEqual(await ask(), [0, {}, false, true]);
			fs.writeFileSync(file, JSON.stringify({ stamp: 123, dados: { atr: 'AVIÃO' } }));
			assert.deepStrictEqual(await ask(), [123, { atr: 'AVIÃO' }, false, true]);
			fs.writeFileSync(file, JSON.stringify({ stamp: 123, dados: { atr: 'AVIÃO' }, atendido: true }));
			assert.deepStrictEqual(await ask(), [123, { atr: 'AVIÃO' }, true, true]);
			fs.writeFileSync(file, '{"stamp": 12');
			assert.deepStrictEqual(await ask(), [0, {}, false, true]);
			assert.deepStrictEqual(ctx.methods(), []);
			assert.strictEqual(calls(ctx.sent.map((s) => String(/PADX_dataFolder/.test(s.code))), 'true'), 1, 'a pasta é pedida uma vez');
		});
		await test('o arquivo parado não é lido de novo: 30 voltas, uma leitura', async () => {
			fs.writeFileSync(file, JSON.stringify({ stamp: 9, dados: {} }));
			fs.utimesSync(file, new Date(), new Date(Date.now() - 60000));
			count.n.reads.length = 0;
			for (let i = 0; i < 30; i++) assert.strictEqual((await ask())[0], 9);
			assert.strictEqual(count.n.reads.length, 1);
			assert.strictEqual(count.n.sync, 0);
		});
		await test('sem o Node, ou sem conseguir ler, pergunta ao host', async () => {
			const without = page(['client/js/bridge.js'], { root: EXT, host: (c) => (/PADX_call/.test(c) ? JSON.stringify({ ok: true, data: { stamp: 7 } }) : 'ok') });
			const denied = page(['client/js/bridge.js'], { root: EXT, fs: countingFs(TMP).fs, host: (c) => (/PADX_dataFolder/.test(c) ? TMP : /PADX_call/.test(c) ? JSON.stringify({ ok: true, data: { stamp: 7 } }) : 'ok') });

			assert.strictEqual((await without.PAD_BRIDGE.pedido('projetista')).stamp, 7);
			assert.strictEqual((await denied.PAD_BRIDGE.pedido('projetista')).stamp, 7);
		});
		await test('nenhuma janela pergunta o pedido pelo host direto', () => {
			['projetista', 'app', 'finder', 'converter', 'promeiro-janela', 'configuracao/abas'].forEach((f) => assert.ok(!/call\('promeiroPedido'/.test(read('client/js/' + f + '.js')), f));
		});
	}

	console.log('\na árvore de templates (arvore-de-templates.js × PADX.listDir)');
	{
		const root = path.join(TMP, 'TEMPLATES É');
		const put = (f, text) => { const p = path.join(root, f); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, text || 'x'); };

		put('RAIZ SIMPLES_1-A.aep');
		put('CHAMADAS/AÇÃO.aep');
		put('CHAMADAS/ação_2.aep');
		put('CHAMADAS/ação_2_config.json', '\uFEFF' + JSON.stringify({ atracao: { name: 'MAIS VOCÊ' } }));
		put('CHAMADAS/AVIÃO'.normalize('NFD') + '.aet');
		put('CHAMADAS/._OCULTO.aep');
		put('CHAMADAS/.DS_Store');
		put('CHAMADAS/leia.txt');
		put('CHAMADAS/quebrada.aep');
		put('CHAMADAS/quebrada_config.json', '{');
		put('CHAMADAS/Maiusculo.AEP');
		put('CHAMADAS/FUTEBOL & CIA (2026) [v1] 100% #1.aep');
		put('CHAMADAS/Adobe After Effects Auto-Save/nao entra.aep');
		put('CHAMADAS/LOGS/nao entra.aep');
		put(('SESSÃO DA TARDE/ÚLTIMA').normalize('NFD') + '/vinheta.aep');
		put('b/minusculo.aep');
		put('A/z.aep');
		put('FUNDO/NIVEL 2/NIVEL 3/fundo.aep');
		put('SO TEXTO/leia.txt');
		put('NEGADA/escondida.aep');
		fs.mkdirSync(path.join(root, 'VAZIA'));
		for (let i = 0; i < 30; i++) put('MUITAS/PASTA ' + i + '/TPL ' + i + '.aep');

		const denied = path.join(root, 'NEGADA');
		const pick = (f, name) => {
			const src = read(f);
			const at = src.search(new RegExp('function ' + name + '\\('));

			return src.slice(at, src.indexOf('\n}', at) + 2);
		};
		const templates = read('host/templates.jsx');
		const source = [
			read('regras/pasta-lixo.js'), pick('host/lib/functions/file system lib.js', 'getFileExt'), pick('host/lib/functions/string lib.js', 'deleteFileExt'),
			pick('host/lib/disco.js', 'padLerJson'), pick('host/lib/functions/file system lib.js', 'padLiteralPath'), 'var PADX = {}; function padPath(p) { return p; } function padDisplayPath(p) { return p; }',
			"var PADX_TEMPLATE_EXT = ['.aep', '.aet'];", pick('host/templates.jsx', 'padTemplateFiles'), pick('host/templates.jsx', 'padTemplateAtracao'),
			templates.slice(templates.indexOf('PADX.listDir = '), templates.indexOf('\n};', templates.indexOf('PADX.listDir = ')) + 3)
		].join('\n');

		function newHost(style) {
			const ES = extendScript({ dates: 0, lists: 0 }, Object.assign({ denied: denied, tree: root }, style));
			const ctx = vm.createContext({ File: ES.File, Folder: ES.Folder, readFileContent: (f) => fs.readFileSync(f.real, 'utf8').replace(/^\uFEFF/, '') });

			vm.runInContext(source, ctx);
			let n = 0;

			return { list: (a) => { n++; return JSON.parse(JSON.stringify(ctx.PADX.listDir(a))); }, count: () => n };
		}

		// a árvore inteira, como o app.js a monta
		async function tree(ctx, host) {
			const first = host.list({ path: root });
			const ler = await ctx.PAD_ARVORE_DE_TEMPLATES.leitor(first, async (uri) => host.list({ uri: uri }), () => false);
			const fill = async (l) => (await Promise.all(l.entries.map(async (e) => (e.type === 'item'
				? { name: e.name, uri: e.uri, fsName: e.fsName, created: e.created, atracao: e.atracao }
				: { name: e.name, uri: e.uri, sub: await fill(await ler(e)) }))));

			return fill(first);
		}
		const win = (f) => page(['client/js/bridge.js', 'regras/pasta-lixo.js', 'client/js/arvore-de-templates.js'], { root: EXT, fs: f, host: () => 'ok' });
		const lower = (s) => encodeURIComponent(s).replace(/%[0-9A-F]{2}/g, (x) => x.toLowerCase());
		const alpha = (a, b) => (a.toUpperCase() < b.toUpperCase() ? -1 : 1);
		const STYLES = {
			'encodeURI, na ordem do disco': {},
			'tudo em %, na ordem do alfabeto': { uri: encodeURIComponent, sort: (a, b) => (a < b ? -1 : 1) },
			'o acento junto (NFC), sem olhar a caixa': { uri: (s) => encodeURI(s.normalize('NFC')), name: (s) => s.normalize('NFC'), sort: alpha },
			'o acento separado (NFD) na uri, em minúsculas': { uri: (s) => lower(s.normalize('NFD')), name: (s) => s.normalize('NFC') },
			'sem os ocultos': { hidden: false, sort: alpha },
			'uma ordem que o Node não conhece': { sort: (a, b) => (a < b ? 1 : -1) }
		};

		for (const name of Object.keys(STYLES)) {
			await test('a mesma árvore: ' + name, async () => {
				const byHost = newHost(STYLES[name]);
				const byNode = newHost(STYLES[name]);
				const count = countingFs(denied);
				const expected = await tree(win(null), byHost);
				const ctx = win(count.fs);

				assert.ok(byHost.count() > 40, 'a árvore de teste é pequena');
				assert.ok(/MAIS VOCÊ/.test(JSON.stringify(expected)) && !/nao entra/.test(JSON.stringify(expected)));
				assert.deepStrictEqual(await tree(ctx, byNode), expected);

				const before = byNode.count();

				assert.deepStrictEqual(await tree(ctx, byNode), expected);
				console.log('    chamadas ao host: ' + byHost.count() + ' → ' + before + ' (de novo: ' + (byNode.count() - before) + ')');
				// a raiz, a pasta negada e as que ensinam o que faltava
				if (!/não conhece/.test(name)) assert.ok(before <= 10 && byNode.count() - before <= 3, before + ' chamadas, depois ' + (byNode.count() - before));
				assert.strictEqual(count.n.sync, 0);
			});
		}
	}

	console.log('\nos ícones (util.js: iconList)');
	{
		const root = path.join(TMP, 'icones');

		fs.cpSync(path.join(EXT, 'client/icons'), path.join(root, 'client/icons'), { recursive: true });

		const store = {};
		const open = () => {
			const count = countingFs();
			const ctx = page(['client/js/bridge.js', 'client/icons/_snapshot.js', 'client/js/util.js'], { root: root, fs: count.fs, store: store, host: () => 'ok' });

			return { ctx: ctx, n: count.n, svg: (k) => ctx.PAD_UTIL.iconMarkup(k) };
		};
		const total = fs.readdirSync(path.join(root, 'client/icons')).filter((f) => /\.(svg|json)$/.test(f)).length;

		await test('a janela abre sem nenhuma leitura que a trave, e lê a pasta por trás; a seguinte só confere as datas', async () => {
			const a = open();

			assert.ok(/<svg/.test(a.svg('pasta')));
			assert.strictEqual(a.n.sync, 0);
			await until(() => store['pad.icones'], 'a pasta ser guardada');
			assert.strictEqual(a.n.reads.length, total);

			const b = open();

			assert.strictEqual(b.svg('pasta'), a.svg('pasta'));
			await until(() => b.n.stats >= total, 'as datas');
			await tick(20);
			assert.deepStrictEqual([b.n.sync, b.n.reads.length], [0, 0]);
		});
		await test('um desenho mudado, um ícone novo e um que saiu: a pasta continua a fonte', async () => {
			fs.writeFileSync(path.join(root, 'client/icons/pasta.svg'), '<svg viewBox="0 0 24 24"><path d="M1 2h3" /></svg>');
			fs.writeFileSync(path.join(root, 'client/icons/novinho.svg'), '<svg viewBox="0 0 24 24"><path d="M9 9h9" /></svg>');

			const a = open();

			assert.ok(/M9 9h9/.test(a.svg('novinho')), 'o ícone novo aparece já');
			assert.ok(a.n.sync <= 2, 'só ele é lido na hora');
			await until(() => /M1 2h3/.test(a.svg('pasta')), 'o desenho novo aparecer');
			assert.deepStrictEqual(a.n.reads.sort(), ['novinho.svg', 'pasta.svg']);
			fs.unlinkSync(path.join(root, 'client/icons/novinho.svg'));

			const b = open();

			b.svg('pasta');
			await until(() => !/novinho/.test(store['pad.icones']), 'o ícone apagado sair');
			assert.strictEqual(b.svg('novinho'), '');
		});
	}

	console.log('\nno navegador');
	const { chromium } = require('playwright');
	const browser = await chromium.launch();
	const CLIENT = 'file://' + EXT + '/client/';

	try {
		const open = async (url, init) => {
			const ctx = await browser.newContext({ viewport: { width: 720, height: 840 } });

			await ctx.route(/^https?:/, (r) => r.abort());
			if (init) await ctx.addInitScript(init);

			const p = await ctx.newPage();

			p.asked = [];
			p.on('request', (r) => p.asked.push(r.url()));
			await p.goto(CLIENT + url);

			return p;
		};

		await test('dentro do After, o mock-host.js não é nem pedido (nem com ?mock); no navegador, vem antes do painel', async () => {
			const inAe = await open('index.html?mock', () => { window.__adobe_cep__ = { evalScript() { }, getSystemPath: () => '', getHostEnvironment: () => '{}' }; });

			assert.ok(!inAe.asked.some((u) => /mock-host/.test(u)));

			const web = await open('index.html?mock');
			const order = await web.evaluate(() => [...document.scripts].map((s) => (s.getAttribute('src') || '').split('/').pop()).filter(Boolean));

			assert.ok(order.indexOf('mock-host.js') > 0 && order.indexOf('mock-host.js') < order.indexOf('app.js'));
			await inAe.context().close();
			await web.context().close();
		});

		// conta quantas vezes a lista foi refeita (o esvaziar dela, um textContent = '')
		const watch = (p, sel) => p.evaluate((s) => {
			const node = document.querySelector(s);
			const own = Object.getOwnPropertyDescriptor(Node.prototype, 'textContent');

			window.TURNS = 0;
			Object.defineProperty(node, 'textContent', { set(v) { window.TURNS++; own.set.call(this, v); }, get() { return own.get.call(this); } });
		}, sel);
		// as letras no mesmo instante: a espera não depende da velocidade da máquina
		const type = (p, sel, text) => p.evaluate(([s, t]) => {
			const el = document.querySelector(s);

			el.focus();
			t.split('').forEach((c) => { el.value += c; el.dispatchEvent(new Event('input', { bubbles: true })); });
		}, [sel, text]);

		await test('A FORMA: sete letras na busca, uma lista; o Enter e a seta usam o texto de agora', async () => {
			const p = await open('index.html?mock');

			await p.waitForSelector('.tree-row');
			await watch(p, '#tree');
			await type(p, '#search', 'simples');
			await p.waitForFunction(() => /de/.test(document.querySelector('#picker-total').textContent));
			assert.strictEqual(await p.evaluate(() => window.TURNS), 1);

			const focused = await p.evaluate(() => {
				const el = document.querySelector('#search');

				el.value = 'placar';
				el.dispatchEvent(new Event('input'));
				el.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));

				return document.activeElement.textContent;
			});

			assert.ok(/placar|rodap/i.test(focused), 'a seta foi para ' + focused);
			await p.context().close();
		});

		await test('O ARQUIVISTA: o filtro monta a lista uma vez; no nome novo, só muda a linha digitada', async () => {
			const p = await open('files.html?mock');

			await p.evaluate(() => { PAD_BRIDGE.pickFolder = () => '/x'; });
			await p.click('#fl-pick');
			await p.waitForSelector('.fl-row');
			await watch(p, '#fl-rows');
			await type(p, '#fl-q', 'a');
			await type(p, '#fl-q', 'a');
			await p.evaluate(() => { document.querySelector('#fl-q').value = ''; });
			await type(p, '#fl-q', ' ');
			await p.waitForFunction(() => window.TURNS > 0);
			assert.strictEqual(await p.evaluate(() => window.TURNS), 1);

			const changed = await p.evaluate(async () => {
				const rows = new Set();
				const mo = new MutationObserver((l) => l.forEach((m) => { const r = m.target.closest && m.target.closest('.fl-row'); if (r) rows.add(r.dataset.id); }));
				const input = document.querySelector('.fl-new:not([disabled])');

				mo.observe(document.querySelector('#fl-rows'), { childList: true, subtree: true, attributes: true });
				'ZQX'.split('').forEach((c) => { input.value += c; input.dispatchEvent(new Event('input', { bubbles: true })); });
				await new Promise((r) => setTimeout(r));

				return { rows: [...rows], id: input.dataset.id, all: document.querySelectorAll('.fl-row').length };
			});

			assert.ok(changed.all > 5);
			assert.ok(changed.rows.length <= 2, 'linhas refeitas: ' + changed.rows.length + ' de ' + changed.all);
			assert.ok(changed.rows.indexOf(changed.id) >= 0);
			await p.context().close();
		});

		await test('O CATADOR: ligar e desligar um filtro não refaz as linhas (as miniaturas não são lidas de novo)', async () => {
			const p = await open('catador.html?mock');

			await p.waitForSelector('.cw-row');

			const r = await p.evaluate(() => {
				const before = [...document.querySelectorAll('.cw-row')];

				document.querySelector('.cw-chip[data-filter=net]').click();
				const middle = document.querySelectorAll('.cw-row').length;
				document.querySelector('.cw-chip[data-filter=net]').click();
				const after = [...document.querySelectorAll('.cw-row')];

				return { n: before.length, middle: middle, same: after.filter((x, i) => x === before[i]).length };
			});

			assert.ok(r.middle < r.n, 'o filtro não filtrou');
			assert.strictEqual(r.same, r.n);
			await p.context().close();
		});
	} finally {
		await browser.close();
	}

	fs.rmSync(TMP, { recursive: true, force: true });
	console.log('\ndesempenho: ' + passed + ' casos passaram' + (failed ? ', ' + failed + ' falharam' : '') + ' (não é teste no After de verdade).');
	process.exit(failed ? 1 : 0);
})().catch((err) => {
	console.error(err);
	process.exit(1);
});
