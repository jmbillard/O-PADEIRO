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
- as fontes do projeto (fontes.jsx): sem edição no projeto, o host não varre as camadas;
- as listas: uma montagem por busca, e não uma por letra; a linha que não mudou é a mesma;
- a estrela dos fixados: o clique duplo tira um só;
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
		console, clearTimeout, Promise, URL, Buffer,
		// fast: as esperas de meio minuto ou mais viram 40 ms (as da ponte, sem esperar por elas)
		// escala: o relógio inteiro anda mais depressa (100: 1 s em 10 ms)
		setTimeout: (f, ms, ...a) => setTimeout(f, opt.escala ? (ms || 0) / opt.escala : opt.fast && ms >= 30000 && ms < 1e7 ? 40 : ms, ...a),
		process: opt.process,
		require: opt.fs ? (m) => (m === 'fs' ? opt.fs : m === 'os' && opt.os ? opt.os : m === 'child_process' && opt.cp ? opt.cp : require(m)) : undefined,
		localStorage: { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } },
		document: { write() { }, hidden: false, addEventListener() { }, querySelector: () => null, querySelectorAll: () => [], documentElement: {} },
		location: { search: '', href: 'file://' + opt.root + '/client/bar.html', pathname: encodeURI(opt.root + '/client/bar.html'), host: opt.server || '' },
		navigator: { platform: 'MacIntel', userAgent: 'Mac' },
		__adobe_cep__: { evalScript: (code, cb) => { sent.push({ code: code, cb: cb }); const out = opt.host(code); if (out !== undefined) setTimeout(cb, 0, out); } }
	});

	vm.runInContext('var window = this; var onFocus = []; window.addEventListener = function (t, f) { if (t === "focus") onFocus.push(f); }; window.focus = function () { onFocus.forEach(function (f) { f(); }); };', ctx);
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
		await test('o host sabe quando é o relógio: ao abrir e depois do foco, a primeira pergunta de cada método é da pessoa; o call é uma ação', async () => {
			const ctx = page(['client/js/bridge.js'], { root: EXT, host: (c) => (/PADX_call/.test(c) ? '{"ok":true,"data":1}' : 'ok') });
			const B = ctx.PAD_BRIDGE;
			const seen = async (fn) => { ctx.sent.length = 0; await fn(); return ctx.sent.map((s) => /^PADX_call/.test(s.code) && (/,true\)$/.test(s.code) ? 'relogio' : /,false\)$/.test(s.code) ? 'pessoa' : 'acao')).filter(Boolean).join(); };
			const turn = async () => { await B.poll('a'); await B.poll('b', { x: 1 }); };

			assert.strictEqual(await seen(turn), 'pessoa,pessoa', 'ao abrir');
			assert.strictEqual(await seen(turn), 'relogio,relogio', 'as voltas');
			assert.strictEqual(await seen(() => B.call('a')), 'acao', 'o call');
			ctx.focus();
			assert.strictEqual(await seen(turn), 'pessoa,pessoa', 'o foco');
			assert.strictEqual(await seen(turn), 'relogio,relogio', 'depois do foco');
		});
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

		await test('uma resposta que se perde: a pergunta vai de novo, o relógio volta, e ninguém vê erro', async () => {
			let n = 0;
			const ctx = page(['client/js/bridge.js'], { root: EXT, fast: true, host: (c) => (/PADX_call/.test(c) ? (++n === 2 ? undefined : JSON.stringify({ ok: true, data: n })) : 'ok') });
			let turns = 0;
			let lost = 0;

			ctx.PAD_BRIDGE.vigiar(() => ctx.PAD_BRIDGE.poll('projectStatus').then(() => turns++, () => lost++), 5);
			await until(() => turns >= 4, 'o relógio voltar');
			assert.strictEqual(lost, 0);
		});

		await test('a leitura da pessoa que se perde é pedida de novo, sem aproveitar a do relógio; a ação, nunca', async () => {
			const held = [];
			const ctx = page(['client/js/bridge.js'], { root: EXT, fast: true, host: (c) => (/PADX_call/.test(c) ? undefined : 'ok') });
			const B = ctx.PAD_BRIDGE;
			const codes = () => ctx.sent.filter((s) => /^PADX_call/.test(s.code));
			const answer = (i, d) => codes()[i].cb(JSON.stringify({ ok: true, data: d }));

			B.poll('lista').then((d) => held.push(['relogio', d]));
			await until(() => codes().length === 1, 'a do relógio');

			const n = codes().length;

			B.poll('lista', {}, true).then((d) => held.push(['pessoa', d]));
			await until(() => codes().filter((s) => /"\)$/.test(s.code)).length >= 2, 'a da pessoa pedida duas vezes');

			const mine = codes().map((s, i) => (/"\)$/.test(s.code) ? i : -1)).filter((i) => i >= n);

			answer(mine[1], 'nova');
			await until(() => held.length === 1, 'a resposta');
			answer(mine[0], 'velha');
			await tick(5);
			assert.deepStrictEqual(held, [['pessoa', 'nova']], 'a resposta atrasada não vale');

			const acts = () => ctx.methods().filter((m) => m === 'acao').length;

			B.call('acao');
			await tick(200);
			assert.strictEqual(acts(), 1, 'a ação foi repetida');
		});

		await test('a leitura da pessoa que se perde não prende o relógio: ele faz a pergunta dele', async () => {
			const ctx = page(['client/js/bridge.js'], { root: EXT, host: (c) => (/PADX_call/.test(c) ? undefined : 'ok') });

			ctx.PAD_BRIDGE.poll('lista', {}, true);
			await until(() => ctx.methods().length === 1, 'a da pessoa');
			ctx.PAD_BRIDGE.poll('lista');
			await until(() => ctx.methods().length === 2, 'a do relógio');
			// e, com a pessoa já tendo perguntado, ela vai como do relógio: o host não insiste com o servidor que não responde
			assert.ok(/,true\)$/.test(ctx.sent.filter((s) => /^PADX_call/.test(s.code))[1].code));
		});

		await test('num render longo, a consulta espera sem erro e quase sem encher a fila; o erro de verdade do host chega', async () => {
			const waits = [];
			const ctx = page(['client/js/bridge.js'], { root: EXT, host: (c) => (/PADX_call/.test(c) ? undefined : 'ok') });
			let over = false;

			// o relógio da página à mão: cada espera é anotada e só anda quando o teste manda
			ctx.setTimeout = (f, ms) => { waits.push({ f: f, ms: ms }); return waits.length; };
			ctx.clearTimeout = () => {};
			ctx.PAD_BRIDGE.poll('projectStatus').then(() => { over = true; }, () => { over = true; });
			for (let i = 0; i < 4; i++) {
				await until(() => ctx.methods().length === i + 1, 'a pergunta ' + (i + 1));
				waits.filter((w) => w.ms >= 60000).pop().f();
			}
			assert.deepStrictEqual(waits.map((w) => w.ms).filter((ms) => ms >= 60000), [60000, 120000, 240000, 480000, 960000]);
			assert.strictEqual(over, false);

			const bad = page(['client/js/bridge.js'], { root: EXT, host: (c) => (/PADX_call/.test(c) ? '{"ok":false,"error":"#PAD_1 - x"}' : 'ok') });

			await assert.rejects(bad.PAD_BRIDGE.poll('x'), /PAD_1/);
		});

		await test('quatro leituras de rede presas não seguram o arquivo deste computador, e a rede volta quando elas voltam', async () => {
			const stuck = [];
			const net = Object.assign({}, fs.promises, {
				readFile: (p) => new Promise((resolve) => { stuck.push(() => resolve('x')); }),
				stat: (p) => fs.promises.stat(p)
			});
			const ctx = page(['client/js/bridge.js'], { root: EXT, fs: Object.assign({}, fs, { promises: net, readdir: (p, cb) => { stuck.push(() => cb(null, [])); } }), host: () => 'ok' });
			const N = ctx.PAD_NODE;
			let done = 0;

			for (let i = 0; i < 6; i++) N.fs.promises.readFile((i % 2 ? '//servidor/x/' : '/Volumes/VFX/') + i).then(() => done++);
			N.readdir('/Volumes/VFX').then(() => done++);
			await tick(5);
			assert.strictEqual(stuck.length, 3, 'operações de rede ao mesmo tempo');
			assert.ok((await N.fs.promises.stat(TMP)).isDirectory());
			while (stuck.length) { stuck.shift()(); await tick(1); }
			assert.strictEqual(done, 7);
		});

		await test('a leitura de rede que dá erro devolve a vaga (com promessa e com callback); presa, quem espera recebe um erro', async () => {
			const no = () => Object.assign(new Error('EIO'), { code: 'EIO' });
			const ran = [];
			const free = [];
			const own = Object.assign({}, fs, { stat: (p, cb) => setTimeout(cb, 0, no()), readFile: () => { throw no(); }, promises: Object.assign({}, fs.promises, { stat: async (p) => { ran.push(p); throw no(); }, readdir: () => new Promise((r) => free.push(r)) }) });

			const F = page(['client/js/bridge.js'], { root: EXT, fs: own, fast: true, host: () => 'ok' }).PAD_NODE.fs;
			let n = 0;

			for (let i = 0; i < 8; i++) F.promises.stat('/Volumes/VFX/' + i).catch(() => n++);
			await until(() => n === 8, 'os oito erros com promessa');
			for (let i = 0; i < 8; i++) F.stat('/Volumes/VFX/' + i, (err) => { if (err.code === 'EIO') n++; });
			for (let i = 0; i < 8; i++) F.readFile('/Volumes/VFX/' + i, (err) => { if (err.code === 'EIO') n++; });
			await until(() => n === 24, 'os erros com callback');

			for (let i = 0; i < 3; i++) F.promises.readdir('/Volumes/VFX/' + i).catch(() => {});
			await assert.rejects(F.promises.stat('/Volumes/VFX/x'), { code: 'ETIMEDOUT' });
			await new Promise((resolve, reject) => F.stat('/Volumes/VFX/x', (err) => (err && err.code === 'ETIMEDOUT' ? resolve() : reject(new Error('sem o erro')))));

			// a rede volta: a operação que já deu erro não roda mais, e a seguinte roda
			free.forEach((f) => f([]));
			await assert.rejects(F.promises.stat('/Volumes/VFX/y'), { code: 'EIO' });
			assert.deepStrictEqual([ran.indexOf('/Volumes/VFX/x'), ran.indexOf('/Volumes/VFX/y') >= 0], [-1, true]);
		});

		await test('um servidor caído segura no máximo duas vagas: o outro responde, e o disco deste computador também com dois caídos', async () => {
			let on = 0;
			let most = 0;
			const dead = (p) => /PRESA|presa/.test(p);
			const op = (p) => { if (/PRESA|presa|VIVO/.test(p)) most = Math.max(most, ++on); return dead(p) ? new Promise(() => {}) : tick(1).then(() => { if (/VIVO/.test(p)) on--; return 'ok'; }); };
			const N = page(['client/js/bridge.js'], { root: EXT, fs: Object.assign({}, fs, { promises: Object.assign({}, fs.promises, { stat: op, copyFile: (a, b) => op(dead(b) ? b : a) }) }), host: () => 'ok' }).PAD_NODE.fs.promises;
			const quick = (p) => Promise.race([N.stat(p), tick(300).then(() => 'preso')]);

			for (let i = 0; i < 5; i++) N.stat('/Volumes/PRESA/' + i).catch(() => {});
			N.copyFile('/Volumes/VIVO/a', '/Volumes/PRESA/a').catch(() => {});
			assert.deepStrictEqual(await Promise.all([1, 2, 3, 4, 5].map((i) => quick('/Volumes/VIVO/' + i))), ['ok', 'ok', 'ok', 'ok', 'ok']);
			assert.strictEqual(await quick('\\\\srv\\a'), 'ok');
			for (let i = 0; i < 5; i++) N.stat('\\\\presa\\' + i).catch(() => {});
			assert.strictEqual(await quick('/Users/ana/a'), 'ok');
			assert.ok(most <= 3, 'operações de rede ao mesmo tempo: ' + most);
		});

		await test('não deu para ler não é "não existe": a leitura estrita, as fontes do banco e as trocas da equipe', async () => {
			const files = { '/Volumes/B/_registro/X.json': '{"name":"X","versions":[{"md5":"1","file":"X.otf"}]}', '/Volumes/B/_registro/_trocas.json': '{"A":"B"}' };
			const wrote = [];
			let code = 'ETIMEDOUT';
			const no = (c) => Object.assign(new Error(c), { code: c });
			const own = Object.assign({}, fs, {
				existsSync: () => true,
				stat: (p, cb) => (/_registro$|\/B$/.test(p) ? cb(null, { mtimeMs: 1, size: 1, isFile: () => false }) : cb(no(code))),
				readdir: (p, cb) => (/_registro$/.test(p) ? (code ? cb(no(code)) : cb(null, ['X.json'])) : cb(null, [])),
				readFile: (p, e, cb) => (code ? cb(no(code)) : files[p] ? cb(null, files[p]) : cb(no('ENOENT'))),
				writeFile: (p, d, e, cb) => { wrote.push(p + d); cb(null); }, rename: (a, b, cb) => cb(null), mkdir: (p, o, cb) => (cb || o)(null), unlink: (p, cb) => cb(null)
			});
			const store = {};
			const ctx = page(['client/js/bridge.js', 'client/js/fontbank.js'], { root: EXT, fs: own, store: store, host: () => 'ok' });
			const B = ctx.PAD_FONTBANK;

			ctx.process = process;

			assert.strictEqual(await ctx.PAD_NODE.stat('/Volumes/B/x'), null);
			await assert.rejects(ctx.PAD_NODE.stat('/Volumes/B/x', true), { code: 'ETIMEDOUT' });
			await assert.rejects(ctx.PAD_NODE.readdir('/Volumes/B/_registro', true), { code: 'ETIMEDOUT' });
			await assert.rejects(B.bankFonts('/Volumes/B'), { code: 'ETIMEDOUT' });
			assert.ok(/ETIMEDOUT/.test((await B.check({ bank: '/Volumes/B', fonts: [{ name: 'X', missing: true }] })).bankError));
			await B.rememberSwaps('/Volumes/B', [{ from: 'C', to: 'D' }]);
			assert.deepStrictEqual(wrote.filter((w) => !/\.vez/.test(w)), [], 'as trocas da equipe gravadas por cima');
			assert.ok(!store['pad.fontbank.list'], 'a lista pela metade guardada');
			code = 'ENOENT';
			assert.strictEqual(await ctx.PAD_NODE.stat('/Volumes/B/x', true), null);
			code = '';
			assert.strictEqual((await B.bankFonts('/Volumes/B')).length, 1);
			await B.rememberSwaps('/Volumes/B', [{ from: 'C', to: 'D' }]);
			assert.ok(/"A": "B"/.test(wrote.filter((w) => !/\.vez/.test(w))[0]) && /"C": "D"/.test(wrote.filter((w) => !/\.vez/.test(w))[0]), wrote.join());
		});

		await test('o índice local: a rede que cai no meio não troca o índice anterior; a pasta sem permissão só fica de fora', async () => {
			const file = path.join(TMP, 'indice-local.json');
			let code = 'EIO';
			const dir = (n) => ({ name: n, isDirectory: () => true, isFile: () => false });
			const own = Object.assign({}, fs, { readdir: (p, o, cb) => (/\/B$/.test(p) ? cb(Object.assign(new Error(code), { code: code })) : cb(null, /raiz$/.test(p) ? [dir('A'), dir('B')] : [])) });
			const L = page(['client/js/bridge.js', 'client/js/local-index.js'], { root: EXT, fs: own, host: () => 'ok' }).PAD_LOCAL_INDEX;

			fs.writeFileSync(file, 'o de antes');
			await assert.rejects(L.build(file, ['/raiz']), { code: 'EIO' });
			assert.strictEqual(fs.readFileSync(file, 'utf8'), 'o de antes');
			assert.ok(!L.building(file), 'a trava da indexação ficou');
			code = 'EACCES';
			assert.strictEqual((await L.build(file, ['/raiz'])).count, 3);
		});

		await test('o índice local: a raiz que saiu mantém o índice anterior; a subpasta apagada sai dele', async () => {
			const file = path.join(TMP, 'indice-da-raiz.json');
			const dir = (n) => ({ name: n, isDirectory: () => true, isFile: () => false });
			const tree = { '/raiz': ['A', 'B'], '/raiz/A': ['C'], '/raiz/A/C': [], '/raiz/B': [], '/outra': [] };
			let gone = () => false;
			const own = Object.assign({}, fs, { readdir: (p, o, cb) => (gone(p) || !tree[p] ? cb(Object.assign(new Error('ENOENT ' + p), { code: 'ENOENT' })) : cb(null, tree[p].map(dir))) });
			const L = page(['client/js/bridge.js', 'client/js/local-index.js'], { root: EXT, fs: own, host: () => 'ok' }).PAD_LOCAL_INDEX;

			// sem índice de antes, a raiz que não existe só fica de fora
			assert.strictEqual((await L.build(file, ['/raiz', '/nunca'])).count, 5);

			gone = (p) => /^\/raiz/.test(p);

			const only = await L.build(file, ['/raiz']);

			assert.ok(/ENOENT \/raiz/.test(only.error), 'a raiz fora não foi dita');
			assert.strictEqual(L.load(file).count, 4, 'a raiz fora saiu do índice');
			assert.ok(!L.building(file));

			// o volume sai depois de a raiz ser lida: tudo dentro dela some
			let read = 0;

			gone = (p) => /^\/raiz/.test(p) && read++ > 0;
			assert.ok((await L.build(file, ['/raiz'])).error);
			assert.strictEqual(L.load(file).count, 4, 'o índice pela metade trocou o anterior');

			gone = (p) => p === '/raiz/A';
			assert.strictEqual((await L.build(file, ['/raiz', '/nunca'])).count, 4);
		});

		await test('o índice local com mais de uma raiz: a que saiu fica como estava, as outras são atualizadas; uma dentro da outra vale uma vez', async () => {
			const file = path.join(TMP, 'indice-de-raizes.json');
			const dir = (n) => ({ name: n, isDirectory: () => true, isFile: () => false });
			const tree = { '/v/A': ['a1', 'SUB'], '/v/A/SUB': ['s1'], '/v/A/SUB/s1': [], '/v/A/a1': [], '/v/B': ['b1'], '/v/B/b1': [] };
			let gone = () => '';
			const own = Object.assign({}, fs, { readdir: (p, o, cb) => { const c = gone(p) || (tree[p] ? '' : 'ENOENT'); setImmediate(() => (c ? cb(Object.assign(new Error(c + ' ' + p), { code: c })) : cb(null, tree[p].map(dir)))); } });
			const L = page(['client/js/bridge.js', 'client/js/local-index.js'], { root: EXT, fs: own, host: () => 'ok' }).PAD_LOCAL_INDEX;
			const paths = () => Array.from(L.load(file).items, (i) => i.path).sort().join(' ');
			const A = '/v/A /v/A/SUB /v/A/SUB/s1 /v/A/a1';
			const low = (t) => t.toLowerCase().split(' ').sort().join(' '); // a caixa das letras não conta

			for (const code of ['ENOENT', 'EIO']) {
				gone = () => '';
				tree['/v/A'] = ['a1', 'SUB'];
				await L.build(file, ['/v/A', '/v/B']);
				tree['/v/A'] = ['a1', 'SUB', 'NOVA'];
				tree['/v/A/NOVA'] = [];
				gone = (p) => (/^\/v\/B/.test(p) ? code : '');

				const res = await L.build(file, ['/v/A', '/v/B']);

				assert.ok(/\/v\/B/.test(res.error) && !/\/v\/A/.test(res.error), res.error);
				assert.strictEqual(paths(), '/v/A /v/A/NOVA /v/A/SUB /v/A/SUB/s1 /v/A/a1 /v/B /v/B/b1');
				assert.strictEqual(res.count, 7);
				// as raízes gravadas são as escolhidas: a busca aberta de novo não refaz tudo
				assert.strictEqual(JSON.stringify(L.load(file).roots), '["/v/A","/v/B"]');
			}
			// a raiz tirada da configuração sai, mesmo fora do ar
			assert.strictEqual((await L.build(file, ['/v/A'])).error, '');
			assert.ok(!/\/v\/B/.test(paths()));

			// uma dentro da outra, em qualquer ordem, e a mesma pasta escrita de outro jeito
			tree['/v/A'] = ['a1', 'SUB'];
			for (const roots of [['/v/A', '/v/A/SUB'], ['/v/A/SUB', '/v/A'], ['/v/A', '/v/a/sub/', '/v/A/']]) {
				gone = (p) => (/^\/v\/a\/sub/.test(p) ? 'EACCES' : '');
				if (roots.length === 2) {
					await L.build(file, roots);
					assert.strictEqual(paths(), A, 'juntas: ' + roots);
				} else await L.build(file, ['/v/A', '/v/A/SUB']);
				gone = (p) => (/^\/v\/A/i.test(p) ? 'ENOENT' : '');
				assert.ok((await L.build(file, roots)).error);
				assert.strictEqual(low(paths()), low(A), 'fora: ' + roots);
			}
			// fora do ar, a de dentro entra na configuração ou sai dela: nada some nem repete
			await L.build(file, ['/v/A']);
			assert.strictEqual(low(paths()), low(A));
			await L.build(file, ['/v/A', '/v/A/SUB']);
			assert.strictEqual(low(paths()), low(A));
			// o índice gravado antes, com a de dentro repetida
			fs.writeFileSync(file, JSON.stringify({ v: 'local', roots: [], n: [[-1, '/v/A', 0], [-1, '/v/A/SUB', 0], [0, 'a1', 0], [0, 'SUB', 0], [1, 's1', 0], [3, 's1', 0]] }));
			await L.build(file, ['/v/A']);
			assert.strictEqual(paths(), A);
			// só a de dentro fora
			gone = (p) => (/^\/v\/A\/SUB/.test(p) ? 'ENOENT' : '');
			await L.build(file, ['/v/A', '/v/A/SUB']);
			assert.strictEqual(paths(), A);
		});

		await test('o registro ilegível de uma fonte não para as outras, nem é gravado por cima; a rede fora é um erro só', async () => {
			const bank = path.join(TMP, 'banco');
			const reg = (n) => path.join(bank, '_registro', n + '.json');

			fs.mkdirSync(path.join(bank, '_registro'), { recursive: true });
			fs.writeFileSync(reg('F'), '{"name":"F","versions":[{"file":"F-velha.otf","md5":"velha"}]}');
			['F', 'G', 'H'].forEach((n) => fs.writeFileSync(path.join(TMP, n + '.otf'), 'fonte ' + n));

			let bad = (p) => p === reg('F');
			let code = 'EACCES';
			let bankOff = false;
			const no = () => Object.assign(new Error(code + ' F.json'), { code: code });
			const own = Object.assign({}, fs, {
				readFile: (p, ...a) => (bad(p) ? a.pop()(no()) : fs.readFile(p, ...a)),
				stat: (p, cb) => (bankOff && bankOff() && p === bank ? cb(no()) : fs.stat(p, cb))
			});
			const ctx = page(['client/js/bridge.js', 'client/js/fontbank.js'], { root: EXT, fs: own, host: () => 'ok' });
			const B = ctx.PAD_FONTBANK;
			const info = { bank: bank, copyToProject: false, fonts: ['F', 'G', 'H'].map((n) => ({ name: n, family: n, style: 'R', location: path.join(TMP, n + '.otf') })) };

			ctx.process = process;
			ctx.PAD_NODE.crypto = ctx.PAD_NODE.crypto || require('crypto');
			for (code of ['EACCES', 'UNKNOWN']) {
				const checked = await B.check(info);

				assert.strictEqual(checked.fonts.map((f) => f.state + (f.bankError ? '!' : '')).join(), code === 'EACCES' ? 'up!,up,up' : 'up!,ok,ok');
				await assert.rejects(B.upload(info, checked.fonts[0], checked), { code: code });
				if (code === 'EACCES') for (const f of checked.fonts.slice(1)) await B.upload(info, f, checked);
				assert.ok(fs.existsSync(reg('G')) && fs.existsSync(reg('H')), 'as outras não foram');
				assert.ok(/"velha"/.test(fs.readFileSync(reg('F'), 'utf8')));
			}

			// a rede fora, nenhum registro abrindo ou o banco que saiu no meio: um erro só, e a cópia para a pasta do projeto segue
			const project = path.join(TMP, 'fontes-do-projeto');
			let reads = 0;

			fs.mkdirSync(project, { recursive: true });
			Object.assign(info, { copyToProject: true, projectFonts: project });
			for (const caso of ['ETIMEDOUT', 'todos', 'saiu']) {
				fs.readdirSync(project).forEach((n) => fs.unlinkSync(path.join(project, n)));
				code = caso === 'ETIMEDOUT' ? caso : 'EACCES';
				reads = 0;
				bad = caso === 'todos' ? (p) => /_registro/.test(p) : (p) => p === reg('F') && ++reads > 0;
				bankOff = caso === 'saiu' ? () => reads > 0 : false;

				const checked = await B.check(info);

				assert.ok(checked.bankError && !checked.bankOk, caso);
				for (const f of checked.fonts) if (f.state === 'up') await B.upload(info, f, checked); // nenhum erro por fonte
				assert.strictEqual(fs.readdirSync(project).length, 3, caso + ': a cópia para o projeto parou');
				assert.ok(/"velha"/.test(fs.readFileSync(reg('F'), 'utf8')) && !/F\.otf/.test(fs.readFileSync(reg('F'), 'utf8')));
			}
		});

		await test('Copiar output: a rede que cai não é "o arquivo não existe"', async () => {
			let code = 'ETIMEDOUT';
			const no = () => Object.assign(new Error(code), { code: code });
			const own = Object.assign({}, fs, { stat: (p, cb) => cb(no()), readdir: (p, cb) => cb(no()) });
			const ctx = page(['client/js/bridge.js', 'regras/ultimo-render.js', 'client/js/copiar-output.js'], { root: EXT, fs: own, host: () => 'ok' });
			const D = ctx.PAD_COPIAR_OUTPUT;

			for (const p of ['/Volumes/V/a.mov', '/Volumes/V/a_[####].png']) {
				code = 'ETIMEDOUT';
				assert.strictEqual((await D.disco([p]))[0].erro, 'ETIMEDOUT', p);
				code = 'ENOENT';

				const nao = (await D.disco([p]))[0];

				assert.ok(!nao.existe && !nao.erro, p);
			}
		});

		await test('Copiar output: a pasta ou o arquivo que não dá para ler não derruba os outros', async () => {
			const no = (code) => Object.assign(new Error(code), { code: code });
			const dirs = [];
			const own = Object.assign({}, fs, {
				readdir: (p, cb) => { dirs.push(p); if (/PRESA/.test(p)) cb(no('EACCES')); else cb(null, ['A_00001.png', 'B_00001.png', 'B_00002.png']); },
				stat: (p, cb) => { if (/ruim|B_00002/.test(p)) cb(no('EIO')); else cb(null, { size: 10, birthtimeMs: 5, mtimeMs: 5, isFile: () => true }); }
			});
			const ctx = page(['client/js/bridge.js', 'regras/ultimo-render.js', 'client/js/copiar-output.js'], { root: EXT, fs: own, host: () => 'ok' });
			const lidos = await ctx.PAD_COPIAR_OUTPUT.disco(['/Volumes/V/PRESA/A_[#####].png', '/Volumes/V/ruim.mov', '/Volumes/V/BOA/A_[#####].png', '/Volumes/V/BOA/B_[#####].png', '/Volumes/V/um.mov']);

			assert.deepStrictEqual(Array.from(lidos, (l) => (l.existe ? 'lido' : l.erro)), ['EACCES', 'EIO', 'lido', 'EIO', 'lido']);
			assert.deepStrictEqual(dirs, ['/Volumes/V/PRESA', '/Volumes/V/BOA']);
		});

		// o bridge.js de verdade, com um fs que nunca responde no volume MUDO e o relógio 100 vezes mais depressa
		const comRelogio = (own) => page(['client/js/bridge.js', 'regras/ultimo-render.js', 'client/js/copiar-output.js'], { root: EXT, fs: Object.assign({}, fs, own), escala: 100, host: () => 'ok' });
		const noPrazo = (promessa, segundos) => Promise.race([promessa.then((l) => Array.from(l, (x) => (x.existe ? 'lido' + (x.quadros || '') : x.erro || 'não existe')).join(' ')), tick(segundos * 10).then(() => 'não terminou em ' + segundos + ' s')]);
		const ARQUIVO = { size: 10, birthtimeMs: 5, mtimeMs: 5, isFile: () => true };

		await test('Copiar output: o volume que nunca responde é solto em uns 15 s, os outros saem, a resposta atrasada não vale, e o próximo clique funciona', async () => {
			for (const presos of [['1.mov'], ['1.mov', '2.mov'], ['1.mov', '2.mov', '3.mov', '4.mov'], ['A_[#####].png'], ['a/A_[#####].png', 'b/A_[#####].png', 'c/A_[#####].png', '1.mov']]) {
				const soltas = [];
				let mudo = true;
				const own = {
					stat: (p, cb) => { if (mudo && /MUDO/.test(p)) soltas.push(() => cb(null, ARQUIVO)); else setImmediate(cb, null, ARQUIVO); },
					readdir: (p, cb) => { if (mudo && /MUDO/.test(p)) soltas.push(() => cb(null, ['A_00001.png'])); else setImmediate(cb, null, ['A_00001.png', 'A_00002.png']); }
				};
				const D = comRelogio(own).PAD_COPIAR_OUTPUT;
				const caminhos = presos.map((n) => '/Volumes/MUDO/' + n).concat('/Volumes/V/b.mov', '/Volumes/V/A_[#####].png');
				const lidos = await noPrazo(D.disco(caminhos), 40);

				assert.strictEqual(lidos, presos.map(() => 'ETIMEDOUT').join(' ') + ' lido lido2', presos.join());
				assert.ok(soltas.length <= 2, 'começou ' + soltas.length + ' leituras no volume preso');

				// a rede volta: as presas respondem, atrasadas, e a leitura seguinte é inteira
				mudo = false;
				soltas.splice(0).forEach((f) => f());
				assert.ok(/^lido\d*( lido\d*)+$/.test(await noPrazo(D.disco(caminhos), 40)), presos.join() + ': o próximo clique');
			}
		});

		await test('Copiar output: 30 pastas que demoram 75 s para dar erro não somam 30 esperas', async () => {
			let dirs = 0;
			const D = comRelogio({
				readdir: (p, cb) => { dirs++; setTimeout(cb, 750, Object.assign(new Error('EIO'), { code: 'EIO' })); },
				stat: (p, cb) => setImmediate(cb, null, ARQUIVO)
			}).PAD_COPIAR_OUTPUT;

			assert.strictEqual(await noPrazo(D.disco(Array.from({ length: 30 }, (x, i) => '/Volumes/V/' + i + '/A_[#####].png')), 40), Array(30).fill('ETIMEDOUT').join(' '));
			await tick(900);
			assert.strictEqual(dirs, 1, 'continuou a ler depois de solto');
		});

		await test('Copiar output: a sequência longa e lenta que anda vai até o fim (4 s por quadro, mais de 3 minutos); a que se cala no meio é solta', async () => {
			const D = (calaEm) => comRelogio({
				readdir: (p, cb) => setImmediate(cb, null, Array.from({ length: 110 }, (x, i) => 'A_' + ('0000' + i).slice(-5) + '.png')),
				stat: (p, cb) => { if (Number(p.match(/(\d+)\.png/)[1]) < calaEm) setTimeout(cb, 40, null, ARQUIVO); }
			}).PAD_COPIAR_OUTPUT;

			assert.strictEqual(await noPrazo(D(110).disco(['/Volumes/V/A_[#####].png']), 400), 'lido110');
			assert.strictEqual(await noPrazo(D(20).disco(['/Volumes/V/A_[#####].png']), 100), 'ETIMEDOUT');
		});

		await test('Copiar output: 4 volumes lentos que respondem dividem as vagas, e nenhum passa por mudo (2 s por quadro)', async () => {
			const D = comRelogio({
				readdir: (p, cb) => setImmediate(cb, null, Array.from({ length: 40 }, (x, i) => 'A_' + ('0000' + i).slice(-5) + '.png')),
				stat: (p, cb) => setTimeout(cb, 20, null, ARQUIVO)
			}).PAD_COPIAR_OUTPUT;

			assert.strictEqual(await noPrazo(D.disco([1, 2, 3, 4].map((n) => '/Volumes/V' + n + '/A_[#####].png')), 400), 'lido40 lido40 lido40 lido40');
		});

		await test('Copiar output: 30 sequências na mesma pasta: a pasta lida uma vez, e no máximo 64 quadros à espera da rede', async () => {
			const nomes = [];
			const n = { dirs: 0, agora: 0, mais: 0, stats: 0 };

			for (let s = 10; s < 40; s++) for (let q = 0; q < 100; q++) nomes.push('CHAMADA ' + s + '_' + ('0000' + q).slice(-5) + '.png');

			const own = Object.assign({}, fs, {
				readdir: (p, cb) => { n.dirs++; setTimeout(cb, 1, null, nomes); },
				stat: (p, cb) => setTimeout(cb, 0, null, { size: 10, birthtimeMs: 5, mtimeMs: 5, isFile: () => true })
			});
			const ctx = page(['client/js/bridge.js', 'regras/ultimo-render.js', 'client/js/copiar-output.js'], { root: EXT, fs: own, host: () => 'ok' });
			const stat = ctx.PAD_NODE.stat;

			ctx.PAD_NODE.stat = (p, strict) => {
				n.stats++;
				n.mais = Math.max(n.mais, ++n.agora);

				return stat(p, strict).then((st) => { n.agora--; return st; });
			};

			const caminhos = Array.from({ length: 30 }, (x, i) => '/Volumes/V/CHAMADA ' + (39 - i) + '_[#####].png');
			const lidos = await ctx.PAD_COPIAR_OUTPUT.disco(caminhos.concat('/Volumes/V/UM.mov'));

			assert.deepStrictEqual([n.dirs, n.stats], [1, 3001]);
			assert.ok(n.mais <= 65, n.mais + ' leituras à espera ao mesmo tempo');
			assert.ok(lidos.length === 31 && lidos.slice(0, 30).every((l) => l.existe && l.quadros === 100 && l.bytes === 1000) && lidos[30].bytes === 10);
		});

		await test('Copiar output: o texto de 60 arquivos com caminhos longos vai inteiro por arquivo, e só o caminho dele como argumento', async () => {
			for (const system of ['darwin', 'win32']) {
				const vistos = [];
				const cp = { execFile: (programa, args, o, cb) => { vistos.push(args); setTimeout(cb, 0, null, 'ok', ''); } };
				const ctx = page(['client/js/bridge.js', 'regras/ultimo-render.js', 'client/js/copiar-output.js'], {
					root: EXT, fs: fs, cp: cp, os: { platform: () => system, tmpdir: () => TMP }, process: { platform: system, env: {} }, host: () => 'ok'
				});
				const fila = Array.from({ length: 30 }, (x, i) => ({ status: 'DONE', arquivos: 2, fim: i }));
				const pasta = 'PROMO/cdesign_output/PROGRAMAS/DOMINGÃO COM HUCK/2026/DANÇA DOS FAMOSOS/CHAMADAS DE ESTREIA COM AÇÃO DE PATROCÍNIO/ENTREGA DEFINITIVA/';
				const arquivos = [].concat(...ctx.PAD_ULTIMO_RENDER.lote(fila).indices.map((k) => ['.mov', '_preview.mp4'].map((fim) => {
					const nome = 'DOMINGÃO COM HUCK DANÇA DOS FAMOSOS CHAMADA ' + (k + 1) + fim;

					return { nome: nome, mac: '/Volumes/EDIT_IN_PLACE/' + pasta + nome, win: '\\\\srv\\EDIT_IN_PLACE\\' + pasta.replace(/\//g, '\\') + nome, segundos: 30, fps: 30, bytes: 1000, criado: 1 };
				})));

				assert.strictEqual(arquivos.length, 60);
				await ctx.PAD_COPIAR_OUTPUT.copiarTexto(ctx.PAD_ULTIMO_RENDER.texto(arquivos, system === 'win32' ? 'Win' : 'Mac'));

				const args = vistos[0];
				const gravado = fs.readFileSync(args[args.length - 1], 'utf8');

				assert.ok(args.join(' ').length < 1000 && args[args.length - 2] === 'texto', args.join(' '));
				assert.ok(Buffer.byteLength(gravado) > 32767, 'o caso não passa dos 32 KB do Windows: ' + Buffer.byteLength(gravado));
				arquivos.forEach((a) => assert.ok(gravado.split('\n').indexOf(a.mac) >= 0 && gravado.split('\n').indexOf(a.win) >= 0, a.nome));
			}
		});

		await test('o que é rede: servidor, /Volumes e as letras do mapa de drives; o resto é deste computador', async () => {
			// com as três vagas presas, só o que é deste computador começa
			async function local(system, root, drives, paths) {
				const seen = {};
				const own = Object.assign({}, fs, {
					readdir: (p, o, cb) => cb(null, [{ name: 'Macintosh HD', isSymbolicLink: () => true }, { name: 'VFX', isSymbolicLink: () => false }]),
					promises: Object.assign({}, fs.promises, { stat: (p) => { if (paths.indexOf(p) < 0 && !/^\/\/presa/.test(p)) return Promise.reject(new Error('ENOENT')); seen[p] = true; return new Promise(() => {}); } })
				});
				const ctx = page(['client/js/bridge.js'], { root: root, server: /^\/\//.test(root) ? 'srv' : '', fs: own, os: { platform: () => system }, host: (c) => (/PADX_networkDrives/.test(c) ? drives : /PADX_call/.test(c) ? '{"ok":true}' : 'ok') });

				if (drives !== null) {
					ctx.PAD_BRIDGE.call('x');
					await until(() => ctx.sent.some((s) => /PADX_networkDrives/.test(s.code)) || system !== 'win32', 'o mapa de drives');
					await tick(20);
				}
				for (let i = 0; i < 3; i++) ctx.PAD_NODE.fs.promises.stat('//presa' + i + '/x').catch(() => {});
				paths.forEach((p) => ctx.PAD_NODE.fs.promises.stat(p).catch(() => {}));

				return paths.filter((p) => seen[p]);
			}

			assert.deepStrictEqual(await local('darwin', EXT, '', ['/Volumes/VFX/a', '/Volumes/VFX-1/a', '/Volumes/Macintosh HD/a', '/Library/Fonts/a', '/Users/Shared/a', '/private/var/a']),
				['/Volumes/Macintosh HD/a', '/Library/Fonts/a', '/Users/Shared/a', '/private/var/a']);

			// sem conseguir listar os volumes, a ponte abre assim mesmo
			const broken = Object.assign({}, fs, { readdir: () => { throw new Error('EPERM'); } });

			assert.ok(page(['client/js/bridge.js'], { root: EXT, fs: broken, os: { platform: () => 'darwin' }, host: () => 'ok' }).PAD_NODE.available());

			const win = ['C:\\Users\\ana\\a', 'D:\\a', 'E:/a', 'K:\\a', 'l:/a', '\\\\srv\\casa\\ana', '//srv/a', '\\\\?\\C:\\a', '\\\\?\\UNC\\srv\\a'];

			assert.deepStrictEqual(await local('win32', EXT, 'LK', win), ['C:\\Users\\ana\\a', 'D:\\a', 'E:/a', '\\\\?\\C:\\a']);
			// antes de o host dizer o mapa: só C: e D: são daqui
			assert.deepStrictEqual(await local('win32', EXT, null, win), ['C:\\Users\\ana\\a', 'D:\\a', '\\\\?\\C:\\a']);
			// o mapa manda até no D:, e a letra do código é rede mesmo fora dele
			assert.deepStrictEqual(await local('win32', '/M:/ext', 'D', ['D:/a', 'E:/a', 'M:/a']), ['E:/a']);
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
			const READS = ['fillSignal', 'appearance', 'barLinks', 'coletarList', 'coletarStatus', 'duplicarRead', 'fontsProject', 'migrateState', 'projectCurrent', 'projectStatus', 'promeiroPedido', 'searchInfo', 'selectedProducao', 'tagsSelection', 'versionInfo'];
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
			else { runs++; run('var PADX_run = null, padMigration = null, padMigrationRead = null, padMigrationRest = null; function PADX_call(m, a) { if (m == "fillBegin") PADX_run = {}; if (m == "fillFinish") PADX_run = null; if (m == "migrateReadBegin") padMigrationRead = {}; if (m == "migrateReadEnd") padMigrationRead = null; if (m == "migrateBegin") padMigration = {}; if (m == "migrateEnd") { padMigration = null; padMigrationRest = {}; } if (m == "migrateOthersEnd") padMigrationRest = null; if (m == "coletarErro" || a == "erro") return JSON.stringify({ ok: false, error: "x" }); return JSON.stringify({ ok: true, data: null }); }'); }
		} };

		const win = (node, fast) => page(['client/js/bridge.js'], { fast: fast, root: root, fs: node ? count.fs : null, host: (c) => String(run(c)) });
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
		const again = async () => { const before = runs; touch('host/env.jsx', (stamp += 60)); await win(true).PAD_BRIDGE.call('x'); return runs - before; };
		let stamp = 200;

		await test('no meio de um coletar também não; parado há mais de um minuto, foi abandonado', async () => {
			await win(true).PAD_BRIDGE.call('coletarStep');
			assert.strictEqual(await again(), 0);
			run('PADX_FLOWS.coletar.at -= 61 * 1000');
			assert.strictEqual(await again(), 1);
		});
		await test('o coletar que acaba (ou que dá erro no meio) solta o código novo na hora', async () => {
			const w = win(true);

			await w.PAD_BRIDGE.call('coletarBegin');
			await w.PAD_BRIDGE.call('coletarEnd');
			assert.strictEqual(await again(), 1, 'coletarEnd');
			await w.PAD_BRIDGE.call('coletarBegin');
			run('PADX_call("coletarStep", "erro")');
			assert.strictEqual(await again(), 1, 'erro num lote');
		});
		await test('o preenchimento largado solta o código novo em 5 minutos; com a janela que o começou aberta, não', async () => {
			const w = win(true);

			await w.PAD_BRIDGE.call('fillBegin', { janela: 'a1' });
			run('PADX_FLOWS.preencher.at -= 6 * 60 * 1000');
			await w.PAD_BRIDGE.poll('fillSignal', { janela: 'a1' });
			assert.strictEqual(await again(), 0, 'a janela dá sinal');
			await w.PAD_BRIDGE.call('fillStep', { index: 0 });
			run('PADX_FLOWS.preencher.at -= 6 * 60 * 1000');
			await w.PAD_BRIDGE.poll('fillSignal', { janela: 'a1' });
			assert.strictEqual(await again(), 0, 'depois de um passo, a dona é a mesma');
			run('PADX_FLOWS.preencher.at -= 6 * 60 * 1000');
			await w.PAD_BRIDGE.poll('fillSignal', { janela: 'a2' });
			await w.PAD_BRIDGE.poll('selectedProducao');
			assert.strictEqual(await again(), 1, 'fechada no meio e reaberta: é outra janela');
		});
		await test('no meio de uma migração não recarrega, nem enquanto a pessoa lê o plano', async () => {
			const w = win(true);

			await w.PAD_BRIDGE.call('migrateReadBegin');
			run('PADX_FLOWS.migrar.at -= 20 * 60 * 1000');
			assert.strictEqual(await again(), 0);
			await w.PAD_BRIDGE.call('migrateReadEnd');
			assert.strictEqual(await again(), 1);
			await w.PAD_BRIDGE.call('migrateBegin');
			assert.strictEqual(await again(), 0, 'movendo');
			await w.PAD_BRIDGE.call('migrateEnd');
			assert.strictEqual(await again(), 0, 'faltam os outros projetos');
			await w.PAD_BRIDGE.call('migrateOthersEnd');
			assert.strictEqual(await again(), 1, 'acabou');
		});
		await test('entre os lotes d\'O ARQUIVISTA não recarrega, nem depois de um erro; religado (ou largado há um minuto), sim', async () => {
			const w = win(true);

			await w.PAD_BRIDGE.call('filesRename', { items: [], religar: false });
			assert.strictEqual(await again(), 0, 'entre um lote e outro');
			run('PADX_call("filesRename", "{\\"religar\\":false}")');
			assert.strictEqual(await again(), 0);
			await w.PAD_BRIDGE.call('filesReligar', { ops: [] });
			assert.strictEqual(await again(), 1, 'religado');
			await w.PAD_BRIDGE.call('filesRename', { items: [], religar: false });
			run('PADX_FLOWS.arquivista.at -= 61 * 1000');
			assert.strictEqual(await again(), 1, 'largado');
			await w.PAD_BRIDGE.call('filesRename', { items: [] });
			assert.strictEqual(await again(), 1, 'num pedido só');
		});
		await test('com versões do lote d\'A FORMINHA por fazer não recarrega; feito o lote, sim', async () => {
			await win(true).PAD_BRIDGE.call('duplicar');
			run('var PADX_duplicarLote = { aberto: true }');
			assert.strictEqual(await again(), 0);
			run('PADX_duplicarLote.aberto = false');
			assert.strictEqual(await again(), 1);
		});
		await test('a janela que achou o host ocupado confere de novo sozinha, um minuto depois', async () => {
			const w = win(true, true);

			await win(true).PAD_BRIDGE.call('fillBegin');

			const before = runs;

			touch('host/env.jsx', (stamp += 60));
			await w.PAD_BRIDGE.call('x');
			assert.strictEqual(runs, before);
			await win(true).PAD_BRIDGE.call('fillFinish');
			run('PADX_HOST_SIG = "node|"'); // as janelas de cima não contam
			await tick(80);
			await w.PAD_BRIDGE.call('x');
			assert.strictEqual(runs, before + 1);
		});
		await test('as datas com uma hora de diferença (o horário de verão) entre o Node e o host são as mesmas; entre dois Nodes, não', () => {
			run('PADX_hostLoaded()');

			const same = (a, b) => run('PADX_sameSignature(' + JSON.stringify(a) + ',' + JSON.stringify(b) + ')');

			assert.strictEqual(same('node|host/a.jsx:1000;regras/b.js:9000', 'host|host/a.jsx:4601;regras/b.js:9000'), true);
			assert.strictEqual(same('node|host/a.jsx:1000', 'host|host/a.jsx:1060'), false);
			assert.strictEqual(same('node|host/a.jsx:1000', 'node|host/a.jsx:4600'), false);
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
		await test('gravado de novo no mesmo segundo, com o mesmo tamanho (a data do disco em segundos): o segundo pedido é visto', async () => {
			const now = new Date(Math.floor(Date.now() / 1000) * 1000);

			fs.writeFileSync(file, JSON.stringify({ stamp: 11, dados: {} }));
			fs.utimesSync(file, now, now);
			assert.strictEqual((await ask())[0], 11);
			fs.writeFileSync(file, JSON.stringify({ stamp: 12, dados: {} }));
			fs.utimesSync(file, now, now);
			assert.strictEqual((await ask())[0], 12);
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
				assert.ok(before <= 10 && byNode.count() - before <= 3, before + ' chamadas, depois ' + (byNode.count() - before));
				assert.strictEqual(count.n.sync, 0);
			});
		}

		// um host pequeno: { pasta: [itens] }, com a raiz num volume; o fs só conhece o caminho com o sufixo do volume
		const names = {};

		for (let i = 0; i < 12; i++) names['/P' + i] = ['t.aep'];
		function small(opt) {
			const seen = [];
			const real = '/Volumes/VFX-1/T';
			const entry = (dir, n) => ({ type: /\.aep$/.test(n) ? 'item' : 'folder', name: n, uri: '/VFX-1/T' + dir + '/' + n, fsName: real + dir + '/' + n, created: 1000, atracao: '' });
			const all = opt.names || names;
			const list = (dir) => (dir ? all[dir] : Object.keys(all).map((k) => k.slice(1)).concat(opt.root || []));
			const at = (p) => { seen.push(p); if (p.indexOf(real) !== 0) throw Object.assign(new Error('ENOENT'), { code: 'ENOENT' }); return p.slice(real.length); };
			let n = 0;
			const o = {
				seen: seen, count: () => n,
				host: async (uri) => { n++; await tick(1); if (opt.host) opt.host(n); const dir = uri.slice('/VFX-1/T'.length); return { exists: true, path: '', entries: list(dir).map((x) => entry(dir, x)) }; },
				first: () => ({ exists: true, path: '/Volumes/VFX/T', entries: list('').filter((x) => x !== opt.late).map((x) => entry('', x)) }),
				fs: { promises: {
					readdir: async (p) => list(at(p)).map((x) => ({ name: x, isFile: () => /\./.test(x), isDirectory: () => !/\./.test(x) })),
					stat: async (p) => { at(p); return { birthtimeMs: 1000, mtimeMs: 1000 }; },
					readFile: async () => '{}'
				} }
			};

			o.read = async (ctx, stale, node) => {
				const first = o.first();
				const ler = await ctx.PAD_ARVORE_DE_TEMPLATES.leitor(first, o.host, stale || (() => false));

				return Promise.all(first.entries.filter((e) => e.type === 'folder').map((e) => ler(e)));
			};
			o.win = (node) => { const c = win(null); c.PAD_NODE.fs = node === false ? null : o.fs; return c; };

			return o;
		}

		await test('o volume com sufixo (VFX-1): só com pastas na raiz, o Node acha o caminho certo e lê por ele', async () => {
			const s = small({});

			await s.read(s.win());
			assert.ok(s.seen.length > 10 && s.seen.every((p) => p.indexOf('/Volumes/VFX-1/T') === 0), s.seen.slice(0, 3).join());
			assert.ok(s.count() <= 1, s.count() + ' chamadas');
		});
		await test('um template que chega entre a lista do host e a do Node não deixa a leitura no caminho lento', async () => {
			const s = small({ root: ['novo.aep'], late: 'novo.aep' });
			const ctx = s.win();

			await s.read(ctx);
			assert.ok(s.count() <= 2, s.count() + ' chamadas na mesma leitura');
			await s.read(ctx);
			assert.ok(s.count() <= 4, s.count() + ' chamadas com a seguinte');
		});

		// as listas diferentes na raiz, e só nomes já conhecidos: o Node não monta nada antes de outra pasta bater com a do host
		await test('se o host não mostra um arquivo que o Node vê, e isso só se vê na raiz, a pasta seguinte vem do host', async () => {
			const plain = { '/A': ['UM'], '/B': ['DOIS'] };
			const odd = small({ names: plain, root: ['VELHO.aep', 'NOVO.aep'], late: 'NOVO.aep' });
			const same = small({ names: plain, root: ['VELHO.aep'] });

			await odd.read(odd.win());
			assert.ok(odd.count() >= 1, 'nenhuma pasta conferida com o host');
			await same.read(same.win());
			assert.strictEqual(same.count(), 0, 'as listas iguais: só o Node');
		});

		await test('trocar de produção para a leitura: nenhuma pasta a mais', async () => {
			const s = small({});
			let stale = false;

			s.host = ((h) => async (uri) => { const r = await h(uri); stale = true; return r; })(s.host);
			await assert.rejects(s.read(s.win(false), () => stale), /cancelada/);
			await tick(40);
			assert.strictEqual(s.count(), 1);
		});
		await test('o erro numa subpasta para as outras também', async () => {
			const s = small({ host: () => { throw new Error('#PAD_x'); } });

			await assert.rejects(s.read(s.win(false)), /PAD_x/);
			await tick(40);
			assert.strictEqual(s.count(), 1);
		});
	}

	console.log('\nas fontes do projeto (fontes.jsx: fontsProject)');
	{
		const src = read('host/fontes.jsx');
		const reads = { fonts: 0 };
		const fonts = [{ font: { postScriptName: 'Globo-Bold', familyName: 'Globo', styleName: 'Bold', location: '', isSubstitute: false }, usedAt: [1] }];
		const project = { numItems: 3, file: null, item: () => ({ id: project.first, name: 'COMP' }), first: 1, get usedFonts() { reads.fonts++; return fonts; } };
		const ctx = vm.createContext({ PADX: {}, app: { project: project }, appOs: 'Mac', system: { machineName: 'M' }, File: function () { }, Folder: function () { }, cfg: { bank: '/b', copyToBank: true }, padDecodedName: (f) => f.name, padSigla: () => 'JM', padResolvedPath: (p) => p, padPath: (p) => p });

		vm.runInContext(read('host/lib/projeto-aberto.js'), ctx);
		vm.runInContext(src, ctx);
		vm.runInContext('padLerSecao = function (s) { return s == "bancoDeFontes" ? JSON.parse(JSON.stringify(cfg)) : true; }; padFontsSupported = function () { return true; }; padProjectFontsPlace = function () { return null; };', ctx);

		const ask = (chave) => ctx.PADX.fontsProject(chave === undefined ? {} : { chave: chave });

		await test('sem edição no projeto, responde "igual" sem varrer as camadas; uma edição, outra configuração ou sem a chave, lê tudo', () => {
			project.revision = 5;

			const one = ask();

			assert.strictEqual(one.fonts.length, 1);
			for (let i = 0; i < 20; i++) assert.deepStrictEqual(JSON.parse(JSON.stringify(ask(one.chave))), { igual: true });
			assert.strictEqual(reads.fonts, 1);
			project.revision = 6;

			const two = ask(one.chave);

			assert.ok(!two.igual && two.chave !== one.chave);
			ctx.cfg.copyToBank = false;
			assert.ok(!ask(two.chave).igual);
			assert.ok(!ask().igual);
			assert.strictEqual(reads.fonts, 4);
		});
		await test('outro projeto com a mesma revisão e o mesmo número de itens é outra leitura (salvo ou nunca salvo)', () => {
			project.revision = 1;

			const one = ask().chave;

			project.first = 9;
			assert.ok(!ask(one).igual, 'nunca salvos');
			project.first = 1;
			assert.ok(ask(one).igual);
			project.file = { fsName: '/a.aep', name: 'a.aep' };

			const saved = ask(one);

			assert.ok(!saved.igual, 'salvo');
			project.file = { fsName: '/b.aep', name: 'b.aep' };
			assert.ok(!ask(saved.chave).igual, 'outro arquivo');
			project.file = null;
		});
		await test('no After que não diz a revisão, lê tudo, como antes', () => {
			delete project.revision;
			reads.fonts = 0;

			const one = ask();

			assert.strictEqual(one.chave, '');
			project.revision = NaN;
			assert.strictEqual(ask().chave, '', 'uma revisão que não é número');
			delete project.revision;
			reads.fonts = 1;
			assert.ok(!ask(one.chave).igual && !ask('').igual);
			assert.strictEqual(reads.fonts, 3);
		});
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

	await (async () => {
		const root = path.join(TMP, 'icones2');
		const dir = path.join(root, 'client/icons');

		fs.cpSync(path.join(EXT, 'client/icons'), dir, { recursive: true });

		const store = {};
		const open = async () => {
			const count = countingFs();
			const ctx = page(['client/js/bridge.js', 'client/icons/_snapshot.js', 'client/js/util.js'], { root: root, fs: count.fs, store: store, host: () => 'ok' });

			ctx.PAD_UTIL.iconMarkup('pasta');
			await tick(150);

			return ctx.PAD_UTIL;
		};
		const all = (await open()).iconLibrary().length;

		await test('a pasta vazia por um instante (a atualização do padeiro) não é guardada', async () => {
			const before = store['pad.icones'];

			fs.renameSync(dir, dir + '-fora');
			fs.mkdirSync(dir);
			assert.strictEqual((await open()).iconLibrary().length, all);
			assert.strictEqual(store['pad.icones'], before);
			// a lista chegou antes dos desenhos
			fs.copyFileSync(path.join(dir + '-fora', 'icons.json'), path.join(dir, 'icons.json'));
			assert.strictEqual((await open()).iconLibrary().length, all);
			assert.strictEqual(store['pad.icones'], before);
			fs.unlinkSync(path.join(dir, 'icons.json'));
			fs.rmdirSync(dir);
			fs.renameSync(dir + '-fora', dir);
		});
		await test('um .json pela metade não impede os outros ícones, nem apaga o de antes', async () => {
			fs.writeFileSync(path.join(dir, 'pasta.json'), '{"v":');
			fs.writeFileSync(path.join(dir, 'globo.svg'), '<svg viewBox="0 0 24 24"><path d="M7 7h7" /></svg>');

			const u = await open();

			assert.ok(/M7 7h7/.test(u.iconMarkup('globo')));
			assert.ok(/<svg/.test(u.iconMarkup('pasta')) && !/lottie/.test(u.iconMarkup('pasta')));
			assert.strictEqual(u.iconLibrary().length, all);

			// a lista dos nomes pela metade: a ordem e os nomes de antes ficam
			const names = (x) => x.iconLibrary().map((i) => i.key + i.label).join();

			fs.writeFileSync(path.join(dir, 'icons.json'), '[{"key":');
			assert.strictEqual(names(await open()), names(u));
		});
	})();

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

		await test('O TIPÓGRAFO: a fonte que não vai é dita e não é tentada sem parar; as outras vão, e o aviso sai depois', async () => {
			const p = await open('fonts.html?mock');

			await p.waitForSelector('.fw-state');

			const run = (bad) => p.evaluate(async (bad) => {
				const F = window.PAD_FONTBANK;
				const name = (i) => 'F' + i;

				window.SENT = window.SENT || {};
				window.TRIES = 0;
				F.available = () => true;
				F.bankFonts = async () => [];
				F.readSwaps = async () => ({});
				window.CHECKS = 0;
				F.check = async (info) => {
					info.uploadDesteComputador = true;
					window.CHECKS++;

					return { bank: '/b', bankOk: true, bankError: bad === 'banco' ? 'EIO: o banco' : '', fonts: info.fonts.map((f, i) => Object.assign({}, f, { missing: false, state: SENT[i] ? 'ok' : 'up', i: i }, i === 0 && bad ? { bankError: 'EACCES: F.json' } : {}, bad === 'banco' ? { state: 'up' } : {})) };
				};
				F.upload = async (info, f) => { window.TRIES++; if (f.i === 0 && bad === true) throw new Error('EACCES: F.json'); SENT[f.i] = 1; };
				window.dispatchEvent(new Event('focus'));
				await new Promise((r) => setTimeout(r, 900));

				return { checks: CHECKS, tries: TRIES, sent: Object.keys(SENT).length, status: document.getElementById('fw-status').textContent };
			}, bad);
			const off = await run(true);

			assert.ok(off.sent > 0 && off.tries <= off.sent + 3, JSON.stringify(off));
			assert.ok(/não foi possível enviar .+EACCES.+PAD_074/.test(off.status), off.status);

			// o banco inteiro fora: um aviso só, e as que continuam por enviar não são tentadas sem parar
			const all = await run('banco');

			assert.ok(all.checks <= 4 && /^EIO: o banco/.test(all.status), JSON.stringify(all));

			const on = await run(false);

			assert.strictEqual(on.status, '');
			await p.context().close();
		});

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

			// no instante da espera, o clique duplo (importar) numa linha da lista de antes não vale; o seguinte vale
			await p.evaluate(() => { const q = document.querySelector('#search'); q.value = ''; q.dispatchEvent(new Event('input')); window.LOG = []; const c = PAD_MOCK_HOST.call; PAD_MOCK_HOST.call = (m, a) => { window.LOG.push(m); return c(m, a); }; });

			const row = p.locator('.tree-folder .tree-row').first();
			const box = await row.boundingBox();

			await type(p, '#search', 'placar');
			await p.mouse.dblclick(box.x + 30, box.y + box.height / 2);
			await p.waitForTimeout(200);
			assert.strictEqual(await p.evaluate(() => document.querySelectorAll('.tree-item.is-selected').length + window.LOG.filter((m) => /import/i.test(m)).length), 0);
			assert.strictEqual(await p.evaluate(() => document.activeElement.id), 'search');
			await p.locator('.tree-item .tree-row').first().click();
			assert.strictEqual(await p.evaluate(() => document.querySelectorAll('.tree-item.is-selected').length > 0), true);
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

			// digitou no filtro e, na hora, clicou num campo da lista de antes e continuou digitando: nada é editado
			await p.evaluate(() => { document.querySelectorAll('.fl-reset').forEach((b) => b.click()); const q = document.querySelector('#fl-q'); q.value = ''; q.dispatchEvent(new Event('input')); });
			await p.waitForTimeout(200);

			const box = await p.locator('.fl-new').nth(2).boundingBox();
			const last = await p.evaluate(() => [...document.querySelectorAll('.fl-cur span')].pop().textContent);

			await type(p, '#fl-q', last);
			await p.mouse.click(box.x + box.width - 6, box.y + box.height / 2);
			assert.strictEqual(await p.evaluate(() => document.activeElement.id), 'fl-q');
			await p.keyboard.type('X');
			await p.evaluate(() => { const q = document.querySelector('#fl-q'); q.value = ''; q.dispatchEvent(new Event('input')); });
			await p.waitForTimeout(200);
			assert.strictEqual(await p.evaluate(() => document.querySelectorAll('.is-edited').length), 0);

			// o foco (sem o clique) também refaz a lista, e fica no mesmo campo; o Enter no filtro não espera
			const kept = await p.evaluate(() => {
				const q = document.querySelector('#fl-q');
				const field = document.querySelector('.fl-new:not([disabled])');
				const name = field.closest('.fl-row').querySelector('.fl-cur span').textContent;

				q.value = name;
				q.dispatchEvent(new Event('input'));
				field.setSelectionRange(2, 2);
				field.focus();

				// no mesmo campo, com o cursor onde estava
				const out = [document.activeElement.id === field.id && document.activeElement.isConnected && document.activeElement.selectionStart === 2, document.querySelectorAll('.fl-row').length];

				// a linha que o filtro tira: o foco vai para o campo do filtro
				q.focus();
				q.value = 'nada com esse nome';
				q.dispatchEvent(new Event('input'));
				document.querySelector('.fl-new:not([disabled])').focus();
				if (document.activeElement !== q) out[0] = 'fora do filtro';

				q.value = '';
				q.dispatchEvent(new Event('input'));
				q.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));

				return out.concat(document.querySelectorAll('.fl-row').length, getComputedStyle(document.querySelector('.fl-row')).contentVisibility);
			});

			assert.strictEqual(kept[0], true, 'o foco');
			assert.ok(kept[1] < kept[2], 'linhas: ' + kept);
			assert.strictEqual(kept[3], 'auto');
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

			// a linha que mudou é refeita, e só ela
			const changed = await p.evaluate(async () => {
				const c = PAD_MOCK_HOST.call;
				const before = [...document.querySelectorAll('.cw-row')];
				const names = (l) => l.map((x) => x.querySelector('.cw-name').textContent);
				const row = before.filter((x) => x.dataset.state === 'net')[0];
				const name = row.querySelector('.cw-name').firstChild.textContent;

				PAD_MOCK_HOST.call = async (m, a) => {
					const d = await c(m, a);

					if (m !== 'coletarList') return d;

					const copy = JSON.parse(JSON.stringify(d));

					copy.items.forEach((it) => { if (it.name === name) { it.state = 'missing'; it.layers = 77; } });

					return copy;
				};
				window.dispatchEvent(new Event('focus'));
				await new Promise((r) => setTimeout(r, 400));

				const after = [...document.querySelectorAll('.cw-row')];

				return { shows: after.some((x) => x.dataset.state === 'missing' && names([x])[0].indexOf(name) === 0 && /77/.test(x.textContent)), others: before.filter((x) => x !== row && after.indexOf(x) < 0).length };
			});

			assert.deepStrictEqual(changed, { shows: true, others: 0 });
			await p.context().close();
		});

		await test('O CATADOR: o relógio manda a chave e, com "igual", nada é refeito nem conferido; no foco, a lista inteira', async () => {
			const p = await open('catador.html?mock', 'const st = window.setTimeout; window.setTimeout = (f, ms, ...a) => st(f, ms === 4000 ? 30 : ms, ...a);');

			await p.waitForSelector('.cw-row');

			const r = await p.evaluate(async () => {
				const c = PAD_MOCK_HOST.call;
				const wait = (ms) => new Promise((r) => setTimeout(r, ms));
				const asked = [];
				let same = false;

				PAD_MOCK_HOST.call = async (m, a) => {
					if (m === 'coletarList' || m === 'migrateState') asked.push(m + ':' + ((a && a.chave) || ''));

					const d = await c(m, a);

					return m !== 'coletarList' ? d : same && a.chave === 'c1' ? { igual: true } : Object.assign({}, d, { chave: 'c1' });
				};
				window.dispatchEvent(new Event('focus'));
				await wait(300);
				same = true;
				await wait(100);
				asked.length = 0;

				const before = [...document.querySelectorAll('.cw-row')];

				await wait(300);

				const clock = asked.slice();
				const after = [...document.querySelectorAll('.cw-row')];

				asked.length = 0;
				window.dispatchEvent(new Event('focus'));
				await wait(200); // uma volta do relógio pode estar em curso

				return { turns: clock.length, only: [...new Set(clock)], rows: before.length > 0 && before.every((x, i) => x === after[i]), focus: asked.indexOf('coletarList:') >= 0 };
			});

			assert.ok(r.turns >= 2, 'o relógio parou');
			assert.deepStrictEqual([r.only, r.rows, r.focus], [['coletarList:c1'], true, true]);
			await p.context().close();
		});

		// a ponte (ou o Node) da página, com um pedaço trocado antes de os scripts da janela a guardarem
		const swap = (name, src) => 'let v; Object.defineProperty(window, ' + JSON.stringify(name) + ', { configurable: true, get: () => v, set: (o) => { v = o; (' + src + ')(o); } });';

		await test('O PROJETISTA: a leitura forçada (o clique em Projetos) não espera a do relógio', async () => {
			const p = await open('projetista.html?mock', swap('PAD_BRIDGE', '(o) => { const real = o.poll; o.poll = (m, a, person) => (window.STUCK && !person && m === "projectCurrent" ? new Promise(() => {}) : real(m, a, person)); }'));

			await p.waitForTimeout(800);

			const n = await p.evaluate(async () => {
				const c = PAD_MOCK_HOST.call;
				let reads = 0;

				window.STUCK = true;
				PAD_MOCK_HOST.call = async (m, a) => {
					if (m === 'projectCurrent') reads++;
					if (m === 'promeiroPedido' && a.para === 'projetista') return { stamp: Date.now() + 5, dados: { modo: 'alterar' }, now: Date.now() };

					return c(m, a);
				};
				for (let i = 0; i < 60 && !reads; i++) await new Promise((r) => setTimeout(r, 100));

				return reads;
			});

			assert.ok(n > 0, 'a leitura forçada não chegou ao host');
			await p.context().close();
		});

		await test('a barra: confere também regras/, e as voltas do coletar não se somam', async () => {
			const p = await open('bar.html?mock', swap('PAD_NODE', '(o) => { window.DIRS = []; o.available = () => true; o.codeFiles = (r, d) => { window.DIRS.push(d.join()); return Promise.resolve([{ file: "host/a.jsx", mtimeMs: 1 }]); }; }')
				+ 'window.TIMERS = 0; const st = window.setTimeout; window.setTimeout = (f, ms, ...a) => { if (ms === 5000 && f.name === "watchColetar") window.TIMERS++; return st(f, ms, ...a); };');

			await p.waitForTimeout(800);
			assert.deepStrictEqual(await p.evaluate(() => window.DIRS.slice(0, 1)), ['host,regras']);

			const n = await p.evaluate(async () => {
				await new Promise((r) => setTimeout(r, 200));
				window.TIMERS = 0;
				for (let i = 0; i < 6; i++) window.dispatchEvent(new Event('focus'));
				await new Promise((r) => setTimeout(r, 1000));

				return window.TIMERS;
			});

			assert.strictEqual(n, 1);
			await p.context().close();
		});

		await test('O TIPÓGRAFO: o relógio manda a chave da última leitura, e o foco lê tudo', async () => {
			const p = await open('fonts.html?mock', 'const st = window.setTimeout; window.setTimeout = (f, ms, ...a) => st(f, ms === 5000 ? 60 : ms, ...a);');
			const r = await p.evaluate(async () => {
				const c = PAD_MOCK_HOST.call;
				const asked = [];
				const wait = (ms) => new Promise((r) => setTimeout(r, ms));

				PAD_MOCK_HOST.call = async (m, a) => {
					if (m !== 'fontsProject') return c(m, a);
					asked.push(a.chave || '');

					return a.chave === 'k1' ? { igual: true } : Object.assign({}, await c(m, a), { chave: 'k1' });
				};
				window.dispatchEvent(new Event('focus'));
				await wait(600);

				const clock = asked.filter((k) => k === 'k1').length;
				const rows = document.querySelectorAll('.fw-row').length;

				asked.length = 0;
				window.dispatchEvent(new Event('focus'));
				await wait(100);

				const out = { clock: clock, rows: rows, focus: asked.indexOf('') >= 0, all: asked.filter((k) => !k).length };
				const now = Date.now;

				// passou um minuto sem foco: a leitura inteira vem sozinha
				asked.length = 0;
				Date.now = () => now() + 61000;
				await wait(400);
				Date.now = now;
				out.minute = asked.filter((k) => !k).length;

				return out;
			});

			assert.ok(r.clock >= 2 && r.rows === 3 && r.focus && r.all === 1 && r.minute === 1, JSON.stringify(r));
			await p.context().close();
		});

		// a ponte de verdade sobre o host de mentira, com a pergunta repetida em 0,3 s (ou ESPERA) no lugar de 60 s; PRESO = o After num render
		const BRIDGE = read('client/js/bridge.js').replace('POLL_MS = 60000', 'POLL_MS = window.ESPERA || 300').replace('var cep = window.__adobe_cep__;', `var cep = { evalScript: function (code, cb) {
			var m = /^PADX_call\\("(\\w+)",(.*?)(?:,true|,false)?\\)$/.exec(code);
			var run = function () {
				if (!m) return cb('ok');
				(window.ASKED = window.ASKED || []).push(m[1]);
				window.PAD_MOCK_HOST.call(m[1], JSON.parse(JSON.parse(m[2]))).then(function (d) { cb(JSON.stringify({ ok: true, data: d === undefined ? null : d })); }, function (e) { cb(JSON.stringify({ ok: false, error: e.message })); });
			};
			if (window.PRESO) window.PRESO.push(run); else setTimeout(run, 0);
		} };`);
		const clocks = fs.readdirSync(path.join(EXT, 'client')).filter((f) => /\.html$/.test(f) && /js\/theme\.js/.test(read('client/' + f)));

		await test('com o After num render longo, nenhuma janela mostra erro nem perde o que tinha, e todas voltam (' + clocks.length + ' janelas)', async () => {
			assert.ok(clocks.length >= 14, clocks.join());

			for (const f of clocks) {
				const p = await browser.newPage({ viewport: { width: 900, height: 760 } });

				await p.route(/^https?:/, (r) => r.abort());
				await p.route(/js\/bridge\.js/, (r) => r.fulfill({ contentType: 'text/javascript', body: BRIDGE }));
				// os relógios de 1 a 10 s andam em 0,1 s; o mock não troca o call da ponte
				await p.addInitScript('const st = window.setTimeout; window.setTimeout = (f, ms, ...a) => st(f, ms >= 1000 && ms <= 10000 ? 100 : ms, ...a);'
					+ 'let b; Object.defineProperty(window, "PAD_BRIDGE", { get: () => b, set: (v) => { b = v; ["call", "callComAvisos"].forEach((k) => { const o = v[k]; Object.defineProperty(v, k, { get: () => o, set: () => {} }); }); } });');
				await p.goto(CLIENT + f + '?mock');
				await p.waitForTimeout(1200);
				await p.waitForFunction(() => !/assando a|carregando/i.test(document.body.innerText), null, { timeout: 15000 });
				await p.waitForTimeout(500);

				const see = () => p.evaluate(() => document.body.innerText + [...document.querySelectorAll('[title],[data-tip]')].map((e) => (e.dataset.tip || '') + e.title).join('\n'));
				const before = await see();

				await p.evaluate(() => { window.PRESO = []; });
				await p.waitForTimeout(1200);

				const during = await see();
				const queue = await p.evaluate(() => { const q = window.PRESO; window.PRESO = null; window.ASKED = []; q.forEach((f) => f()); return q.length; });

				await p.waitForTimeout(500);
				assert.strictEqual(during, before, f + ': a tela mudou');
				assert.strictEqual(await see(), before, f + ': a tela não voltou');
				assert.ok(queue > 0 && queue < 30, f + ': na fila ' + queue);
				assert.ok(await p.evaluate((n) => window.ASKED.length > n, queue), f + ': os relógios não voltaram');
				await p.close();
			}
		});

		// a janela com a ponte de verdade: SEGURA(método, args, daPessoa) → a resposta fica presa em PRESAS; MUDA: a resposta de agora
		const openReal = async (f) => {
			const p = await browser.newPage({ viewport: { width: 700, height: 700 } });

			await p.route(/^https?:/, (r) => r.abort());
			await p.route(/js\/bridge\.js/, (r) => r.fulfill({ contentType: 'text/javascript', body: BRIDGE.replace('if (window.PRESO)', 'var a = m && JSON.parse(JSON.parse(m[2]));\n if (m && window.SEGURA && window.SEGURA(m[1], a, !/,(true|false)\\)$/.test(code))) return window.PRESAS.push(cb);\n var d = m && window.MUDA && window.MUDA[m[1]];\n if (d) return setTimeout(cb, 5, JSON.stringify({ ok: true, data: typeof d === "function" ? d(a) : d }));\n if (window.PRESO)') }));
			await p.addInitScript('window.PRESAS = []; const st = window.setTimeout; window.setTimeout = (f, ms, ...a) => st(f, ms >= 1000 && ms <= 10000 ? 100 : ms, ...a);'
				+ 'let b; Object.defineProperty(window, "PAD_BRIDGE", { get: () => b, set: (v) => { b = v; ["call", "callComAvisos"].forEach((k) => { const o = v[k]; Object.defineProperty(v, k, { get: () => o, set: () => {} }); }); } });');
			await p.addInitScript(() => {
				const item = (i) => ({ id: i, name: 'A' + i + '.psd', file: '/x/A' + i + '.psd', kind: 'imagens', state: 'missing', layers: 1 });

				window.LISTA = (n) => ({ chave: 'k' + n, project: 'P.aep', root: '/x', dests: {}, migrated: false, items: Array.from({ length: n }, (x, i) => item(i + 1)) });
				window.FONTES = (n) => ({ chave: 'k' + n, supported: true, project: 'P.aep', bank: '', fonts: Array.from({ length: n }, (x, i) => ({ name: 'F' + i, family: 'F' + i, style: 'Bold', layers: 1, missing: false, location: '' })) });
				window.MUDA = { coletarList: window.LISTA(2), fontsProject: window.FONTES(2), migrateState: { interrupted: false }, coletarReligarFind: { found: [], still: [] } };
			});
			p.file = f;

			return p;
		};

		for (const [f, method, row] of [['catador.html', 'coletarList', '.cw-row'], ['fonts.html', 'fontsProject', '.fw-row']]) {
			await test(f + ': a leitura de abrir ou do foco que se perde é pedida de novo, e a janela não fica parada', async () => {
				const p = await openReal(f);
				const rows = (n) => p.waitForFunction(([s, k]) => document.querySelectorAll(s).length === k, [row, n], { timeout: 5000 });
				const lose = (m) => { let n = 0; window.SEGURA = (x) => x === m && ++n === 1; };

				await p.addInitScript(lose, method);
				await p.goto(CLIENT + f + '?mock');
				await rows(2);

				// a do foco também se perde: a repetição traz a lista nova
				await p.evaluate(([m]) => { let n = 0; window.PRESAS = []; window.SEGURA = (x, a) => x === m && !a.chave && ++n === 1; window.MUDA[m] = m === 'coletarList' ? window.LISTA(5) : window.FONTES(5); window.dispatchEvent(new Event('focus')); }, [method]);
				await rows(5);
				// a resposta atrasada da que se perdeu não muda a tela
				await p.evaluate((m) => window.PRESAS.forEach((cb) => cb(JSON.stringify({ ok: true, data: m === 'coletarList' ? window.LISTA(1) : window.FONTES(1) }))), method);
				await p.waitForTimeout(60);
				await rows(5);
				await p.close();
			});
		}

		await test('O CATADOR: a resposta atrasada do relógio não passa por cima da leitura feita depois de uma ação', async () => {
			const p = await openReal('catador.html');
			const rows = () => p.evaluate(() => document.querySelectorAll('.cw-row').length);

			await p.goto(CLIENT + 'catador.html?mock');
			await p.waitForFunction(() => document.querySelectorAll('.cw-row').length === 2);
			await p.evaluate(() => { window.SEGURA = (m, a) => m === 'coletarList' && !!a.chave; });
			await p.waitForFunction(() => window.PRESAS.length > 0);
			await p.evaluate(() => { window.MUDA.coletarList = window.LISTA(5); });
			await p.click('#cw-religar');
			await p.waitForFunction(() => document.querySelectorAll('.cw-row').length === 5, null, { timeout: 5000 });
			await p.evaluate(() => { const q = window.PRESAS; window.PRESAS = []; q.forEach((cb) => cb(JSON.stringify({ ok: true, data: window.LISTA(1) }))); });
			await p.waitForTimeout(50);
			assert.strictEqual(await rows(), 5);
			await p.close();
		});

		// o que se atrasa na volta do relógio: a resposta do host, o erro dela ou a conferência do banco
		for (const late of ['a resposta', 'o erro', 'a conferência do banco']) {
			await test('O TIPÓGRAFO: ' + late + ' da volta do relógio, com atraso, não passa por cima da leitura feita depois de uma ação', async () => {
				const p = await openReal('fonts.html');
				const rows = (n) => p.waitForFunction((k) => document.querySelectorAll('.fw-row').length === k, n, { timeout: 5000 });

				await p.addInitScript(() => {
					const fontes = window.FONTES;

					// faltando: o Resolver liga
					window.FONTES = (n) => { const d = fontes(n); d.fonts.forEach((f) => { f.missing = true; f.state = 'missing'; }); return d; };
					window.MUDA.fontsProject = window.FONTES(2);
					window.MUDA.fontsInstall = { none: true, installed: 0, already: 0, unconfirmed: [] };
				});
				await p.goto(CLIENT + 'fonts.html?mock');
				await rows(2);
				await p.evaluate((l) => {
					const hold = (m, a) => m === 'fontsProject' && !!a.chave;

					if (l !== 'a conferência do banco') { window.SEGURA = hold; return; }
					window.PAD_FONTBANK.available = () => true;
					window.PAD_FONTBANK.check = (info) => (info.fonts.length === 3 ? new Promise((r) => { window.SEGURA = hold; window.PRESAS.push(() => r({ fonts: info.fonts })); }) : Promise.resolve({ fonts: info.fonts }));
					window.MUDA.fontsProject = window.FONTES(3);
				}, late);
				await p.waitForFunction(() => window.PRESAS.length > 0);
				await p.evaluate(() => { window.MUDA.fontsProject = window.FONTES(5); });
				await p.click('#fw-go');
				await rows(5);
				await p.evaluate((l) => { const q = window.PRESAS; window.PRESAS = []; q.forEach((cb) => cb(JSON.stringify(l === 'o erro' ? { ok: false, error: '#PAD_058 - atrasado' } : { ok: true, data: window.FONTES(1) }))); }, late);
				await p.waitForTimeout(50);
				assert.deepStrictEqual(await p.evaluate(() => [document.querySelectorAll('.fw-row').length, /atrasado|PAD_058/.test(document.getElementById('fw-status').textContent)]), [5, false]);
				await p.close();
			});
		}

		// O PROJETISTA e A FORMINHA: projeto(nome) e comp(nome) são as respostas do host
		const openRead = async (f, init) => {
			const p = await openReal(f);

			await p.addInitScript(() => {
				window.projeto = (n) => ({ created: true, atracao: n, quadro: '', oQueE: '', designer: 'X', editores: [], salvo: null, sigla: 'X', siglaDoLogin: 'X', output: '', root: '/v/' + n, file: '/v/' + n + '/01_PROJETOS/' + n + '.aep', fileName: n + '.aep', hasItems: true, aberto: n.length });
				window.comp = (n) => ({ comp: n, id: n.length, layers: [{ index: 1, name: 'a', text: 'A' }], parts: [{ text: n }], nameLayer: false, separator: ' - ' });
				window.MUDA = { projectCurrent: window.projeto('UM'), duplicarRead: window.comp('UM') };
				window.PEDIDO = { stamp: 0, dados: {} };
				window.MUDA.promeiroPedido = (a) => (a.para === 'projetista' ? Object.assign({ now: Date.now() }, window.PEDIDO) : { stamp: 0, dados: {}, now: Date.now() });
				window.pede = (modo) => { window.PEDIDO = { stamp: Date.now(), dados: { modo: modo } }; };
				window.solta = (d) => { const q = window.PRESAS; window.PRESAS = []; q.forEach((cb) => cb(JSON.stringify({ ok: true, data: d }))); };
				window.erra = (cb, texto) => cb(JSON.stringify({ ok: false, error: '#PAD_099 - ' + texto }));
			});
			if (init) await p.addInitScript(init);
			await p.goto(CLIENT + f + '?mock');

			return p;
		};
		const attr = (p, v) => p.waitForFunction((x) => !document.getElementById('sc-editor').hidden && document.getElementById('ed-atracao').value === x, v, { timeout: 4000 });
		const compIs = (p, v) => p.waitForFunction((x) => document.getElementById('duplicar').textContent.indexOf(x) >= 0, v, { timeout: 4000 });
		const held = (p) => p.waitForFunction(() => window.PRESAS.length > 0, null, { timeout: 4000 });

		await test('O PROJETISTA: a leitura do clique direito em Projetos que se perde não prende o clique, nem o seguinte', async () => {
			const p = await openRead('projetista.html', () => { window.ESPERA = 60000; }); // sem a repetição: quem libera o clique é o relógio

			await attr(p, 'UM');
			for (let i = 0; i < 2; i++) {
				await p.evaluate(() => { document.querySelector('#app-menu [data-action="new"]').click(); window.SEGURA = (m, a, person) => m === 'projectCurrent' && person && !window.PRESAS.length; window.PRESAS = []; window.pede('alterar'); });
				await held(p);
				await attr(p, 'UM');
			}
			await p.close();
		});

		await test('O PROJETISTA: ao abrir com o pedido da barra, a leitura que se perde é pedida de novo, até com o relógio parado', async () => {
			const p = await openRead('projetista.html', () => {
				let n = 0;

				window.pede('alterar');
				Object.defineProperty(document, 'hidden', { get: () => true });
				window.SEGURA = (m) => m === 'projectCurrent' && ++n === 1;
			});

			await attr(p, 'UM');
			await p.close();
		});

		await test('O PROJETISTA: a resposta atrasada de um projeto não passa por cima do outro, nem do que a pessoa digita', async () => {
			const p = await openRead('projetista.html');

			await attr(p, 'UM');
			await p.evaluate(() => { window.SEGURA = (m, a, person) => m === 'projectCurrent' && person; window.pede('alterar'); });
			await held(p);
			await p.evaluate(() => { window.MUDA.projectCurrent = window.projeto('DOIS'); });
			await attr(p, 'DOIS');
			await p.fill('#ed-what', 'CHAMADA');

			const seen = await p.evaluate(async () => {
				const v = [];

				window.SEGURA = null;
				window.solta(window.projeto('UM'));
				for (let i = 0; i < 30; i++) { v.push(document.getElementById('ed-atracao').value + ' ' + document.getElementById('ed-what').value); await new Promise((r) => setTimeout(r, 5)); }

				return [...new Set(v)];
			});

			assert.deepStrictEqual(seen, ['DOIS CHAMADA']);
			await p.close();
		});

		await test('O PROJETISTA: a leitura pedida antes do Salvar, com atraso, não traz de volta o projeto de antes', async () => {
			const p = await openRead('projetista.html');

			await attr(p, 'UM');
			await p.evaluate(() => { window.SEGURA = (m) => m === 'projectCurrent'; window.PRESAS = []; window.MUDA.projectSave = window.projeto('SALVO'); });
			await held(p);
			await p.fill('#ed-what', 'CHAMADA');
			await p.click('#ed-save');
			await attr(p, 'SALVO');
			await p.evaluate(() => window.solta(window.projeto('UM')));
			await p.waitForTimeout(50);
			assert.strictEqual(await p.evaluate(() => document.getElementById('ed-atracao').value), 'SALVO');
			// e o relógio continua: outro projeto aberto aparece
			await p.evaluate(() => { window.SEGURA = null; window.MUDA.projectCurrent = window.projeto('DOIS'); });
			await attr(p, 'DOIS');
			await p.close();
		});

		await test('O PROJETISTA: o clique direito que só é respondido depois não apaga o projeto novo que a pessoa começou a digitar', async () => {
			const p = await openRead('projetista.html');

			await attr(p, 'UM');
			await p.evaluate(() => { document.querySelector('#app-menu [data-action="new"]').click(); window.SEGURA = (m) => m === 'projectCurrent'; window.PRESAS = []; window.pede('alterar'); });
			await held(p);
			await p.waitForTimeout(150);
			await p.fill('#claq', 'novo');
			await p.evaluate(() => { window.SEGURA = null; window.solta(window.projeto('UM')); });
			await p.waitForTimeout(400);
			assert.deepStrictEqual(await p.evaluate(() => [document.getElementById('sc-claquete').hidden, document.getElementById('claq').value]), [false, 'novo']);
			await p.close();
		});

		await test('O PROJETISTA: a volta do relógio que chega no meio do Criar não troca a tela', async () => {
			const p = await openRead('projetista.html', () => { window.ESPERA = 60000; window.MUDA.projectCurrent = Object.assign(window.projeto(''), { created: false, root: '', file: '', fileName: '', aberto: 1 }); });

			await p.waitForTimeout(800); // a primeira leitura começa a tela vazia
			await p.fill('#claq', 'domingao');
			await p.waitForTimeout(1300);
			await p.press('#claq', 'Enter'); // marca a atração
			await p.waitForTimeout(300);
			await p.press('#claq', 'Enter'); // e entra nela
			await p.waitForFunction(() => !document.getElementById('criar-go').disabled, null, { timeout: 4000 });
			await p.evaluate(() => { window.SEGURA = (m) => m === 'projectCurrent' || m === 'projectCreate'; window.PRESAS = []; });
			await held(p);
			await p.evaluate(() => { document.getElementById('criar-go').click(); });
			await p.waitForFunction(() => window.PRESAS.length === 2, null, { timeout: 4000 }); // a do relógio e o Criar
			assert.deepStrictEqual(await p.evaluate(async () => {
				window.PRESAS[0](JSON.stringify({ ok: true, data: window.projeto('DOIS') }));
				await new Promise((r) => setTimeout(r, 50));

				return [document.getElementById('sc-editor').hidden, document.getElementById('criar-go').disabled];
			}), [true, true]);
			await p.close();
		});

		await test('O PROJETISTA: a leitura que se perde não para a volta dos projetos recentes', async () => {
			const p = await openRead('projetista.html', () => { let n = 0; window.SEGURA = (m) => m === 'searchInfo' && ++n === 1; });

			await p.waitForFunction(() => window.PAD_ATTRACTIONS.recentProjectsNow() !== undefined, null, { timeout: 4000 });
			await p.close();
		});

		await test('A FORMINHA: o reler que se perde não prende a janela, e a resposta atrasada não troca a comp', async () => {
			const p = await openRead('light.html');

			await compIs(p, 'UM');
			await p.evaluate(() => { window.SEGURA = (m, a, person) => m === 'duplicarRead' && person; document.getElementById('lt-reread').click(); });
			await held(p);
			await p.fill('#lt-input', 'ana');
			await p.evaluate(() => { window.MUDA.duplicarRead = window.comp('DOIS'); });
			await compIs(p, 'DOIS');

			const seen = await p.evaluate(async () => {
				let old = false;

				window.SEGURA = null;
				window.solta(window.comp('VELHA'));
				for (let i = 0; i < 30; i++) { old = old || /VELHA/.test(document.getElementById('duplicar').textContent); await new Promise((r) => setTimeout(r, 5)); }

				return [old, document.getElementById('lt-input').value];
			});

			assert.deepStrictEqual(seen, [false, 'ana']);
			await p.close();
		});

		const foot = (p) => p.evaluate(() => document.getElementById('fw-status').textContent);

		await test('A FORMINHA: o erro de uma leitura sai do rodapé com a leitura boa, a do relógio ou a que se atrasou', async () => {
			for (const kind of ['relogio', 'dois reler', 'igual']) {
				const p = await openRead('light.html', () => { window.ESPERA = 60000; });

				await compIs(p, 'UM');
				await p.evaluate((k) => {
					window.SEGURA = (m) => m === 'duplicarRead';
					window.PRESAS = [];
					if (k !== 'igual') document.getElementById('lt-reread').click();
				}, kind);
				await held(p);
				if (kind === 'dois reler') await p.evaluate(() => document.getElementById('lt-reread').click());
				if (kind !== 'igual') await p.waitForFunction(() => window.PRESAS.length >= 2);
				await p.evaluate(() => { window.VELHAS = window.PRESAS; window.PRESAS = []; window.erra(window.VELHAS.pop(), 'caiu'); });
				assert.ok(/caiu/.test(await foot(p)), kind);
				// a comp de antes ou, no reler que se atrasou, outra
				if (kind === 'igual') await p.evaluate(() => { window.SEGURA = null; });
				else await p.evaluate(() => window.VELHAS[0](JSON.stringify({ ok: true, data: window.comp('DOIS') })));
				await p.waitForFunction(() => !/caiu/.test(document.getElementById('fw-status').textContent), null, { timeout: 2000 });
				if (kind !== 'igual') await compIs(p, 'DOIS');
				await p.close();
			}
		});

		await test('A FORMINHA: a leitura boa não apaga a nota do Desfazer', async () => {
			const p = await openRead('light.html');

			await compIs(p, 'UM');
			await p.evaluate(() => { window.MUDA.duplicar = { names: ['x'], ids: [9], errors: [] }; window.MUDA.duplicarDesfazer = { desfeitas: 1, falhas: [] }; window.SEGURA = (m) => m === 'duplicarRead'; });
			await held(p);
			await p.evaluate(() => window.erra(window.PRESAS.shift(), 'caiu')); // um erro de leitura, de antes do Duplicar
			await held(p);
			await p.fill('#lt-input', 'ana');
			await p.click('#lt-go');
			await p.waitForSelector('#lt-undo:not([hidden])');
			await p.waitForTimeout(750); // o segundo clique de um clique duplo não vale
			await p.click('#lt-undo');
			await p.waitForFunction(() => /1 desfeita/.test(document.getElementById('fw-status').textContent));
			await p.evaluate(() => { window.SEGURA = null; window.MUDA.duplicarRead = window.comp('DOIS'); window.solta(window.comp('DOIS')); });
			await compIs(p, 'DOIS');
			assert.ok(/1 desfeita/.test(await foot(p)));
			await p.close();
		});

		await test('A FORMINHA: o erro atrasado de um reler não aparece por cima da leitura feita depois', async () => {
			const p = await openRead('light.html', () => { window.ESPERA = 60000; });

			await compIs(p, 'UM');
			await p.evaluate(() => { window.SEGURA = (m, a, person) => m === 'duplicarRead' && person; document.getElementById('lt-reread').click(); });
			await held(p);
			await p.evaluate(() => { window.MUDA.duplicarRead = window.comp('DOIS'); });
			await compIs(p, 'DOIS');
			assert.strictEqual(await p.evaluate(async () => {
				let seen = false;

				window.erra(window.PRESAS[0], 'atrasado');
				for (let i = 0; i < 20; i++) { seen = seen || /atrasado/.test(document.getElementById('fw-status').textContent); await new Promise((r) => setTimeout(r, 2)); }

				return seen;
			}), false);
			await p.close();
		});

		await test('A FORMINHA: o reler que se perde é feito pela volta do relógio, mesmo com a comp igual, e uma vez só', async () => {
			const p = await openRead('light.html', () => { window.ESPERA = 60000; });

			await compIs(p, 'UM');
			await p.fill('#lt-input', 'ana');
			await p.evaluate(() => { window.PLANS = 0; window.MUDA.duplicarPlan = () => { window.PLANS++; return { names: [], existing: [] }; }; });
			await p.waitForFunction(() => window.PLANS === 1);
			await p.waitForTimeout(400);

			const before = await p.evaluate(() => window.PLANS);

			await p.evaluate(() => { window.SEGURA = (m, a, person) => m === 'duplicarRead' && person; document.getElementById('lt-reread').click(); });
			await p.waitForFunction((n) => window.PLANS > n, before, { timeout: 2000 });
			await p.waitForTimeout(400);
			assert.strictEqual(await p.evaluate(() => window.PLANS), before + 1);
			await p.close();
		});

		await test('A FORMINHA: a leitura que chega no meio do Duplicar não troca a comp das versões que faltam', async () => {
			const p = await openRead('light.html');

			await compIs(p, 'UM');
			await p.fill('#lt-input', 'ana\n\nbia\n\nleo');
			await p.evaluate(() => {
				window.IDS = [];
				window.MUDA.duplicar = (a) => { window.IDS.push(a.id); if (window.IDS.length === 1) window.solta(window.comp('OUTRA')); return { names: ['x'], ids: [9], errors: [] }; };
				window.SEGURA = (m) => m === 'duplicarRead';
				document.getElementById('lt-reread').click();
			});
			await held(p);
			await p.click('#lt-go');
			await p.waitForFunction(() => window.IDS.length === 3, null, { timeout: 4000 });
			assert.deepStrictEqual(await p.evaluate(() => window.IDS), [2, 2, 2]);
			await p.close();
		});

		await test('a barra: a leitura das fontes que se perde não para a conferência', async () => {
			const p = await openRead('bar.html');

			await p.evaluate(() => {
				let n = 0;

				window.CHECKS = 0;
				window.PAD_FONTBANK.available = () => true;
				window.PAD_FONTBANK.check = (info) => { window.CHECKS++; return Promise.resolve({ fonts: info.fonts, bankOk: true }); };
				window.MUDA.fontsProject = window.FONTES(2);
				window.SEGURA = (m) => m === 'fontsProject' && ++n === 1;
				window.dispatchEvent(new Event('focus'));
			});
			await p.waitForFunction(() => window.CHECKS > 0, null, { timeout: 4000 });
			await p.close();
		});

		await test('O TIPÓGRAFO no After de antes do 2024: só o aviso, sem trocar com "não usa nenhuma fonte"', async () => {
			const p = await openReal('fonts.html');

			await p.addInitScript(() => {
				window.MUDA.fontsProject = { chave: 'a', supported: false, project: 'P.aep', bank: '', fonts: [] };
				window.VISTOS = {};
				addEventListener('DOMContentLoaded', () => new MutationObserver(() => { const e = document.getElementById('fw-empty'); if (e && !e.hidden) window.VISTOS[e.textContent] = true; }).observe(document.body, { childList: true, subtree: true, characterData: true }));
			});
			await p.goto(CLIENT + 'fonts.html?mock');
			await p.waitForTimeout(900);

			const seen = await p.evaluate(() => Object.keys(window.VISTOS));

			assert.ok(seen.some((t) => /2024/.test(t)), seen.join(' | '));
			assert.ok(!seen.some((t) => /nenhuma fonte/.test(t)), seen.join(' | '));
			await p.close();
		});

		await test('A FORMA: o clique que vem depois do cancelado vale; no preenchimento aberto, ela dá sinal, com a mesma janela do começo', async () => {
			const p = await open('index.html?mock', 'const st = window.setTimeout; window.setTimeout = (f, ms, ...a) => st(f, ms === 60000 ? 60 : ms, ...a);');

			await p.waitForSelector('.tree-row');
			await p.evaluate(() => { window.LOG = []; const c = PAD_MOCK_HOST.call; PAD_MOCK_HOST.call = (m, a) => { if (/^fill/.test(m)) window.LOG.push([m, a.janela]); return c(m, a); }; });
			await type(p, '#search', 'simples');
			await p.evaluate(() => {
				const list = document.querySelector('#tree');
				const row = () => list.querySelector('.tree-item .tree-row');
				const at = (type, detail, time) => { const e = new MouseEvent(type, { bubbles: true, cancelable: true, detail: detail }); Object.defineProperty(e, 'timeStamp', { value: time }); row().dispatchEvent(e); };
				const picked = () => document.querySelectorAll('.tree-item.is-selected').length > 0;

				window.PICKED = [];
				[[1, 1000], [2, 1100], [2, 1250]].forEach((c) => { at('mousedown', c[0], c[1]); at('click', c[0], c[1] + 20); window.PICKED.push(picked()); });
				window.IMPORTS = 0;
				list.addEventListener('dblclick', () => window.IMPORTS++);
				at('dblclick', 2, 1280);
			});
			assert.deepStrictEqual(await p.evaluate(() => [window.PICKED, window.IMPORTS]), [[false, false, true], 0]);
			await p.waitForTimeout(700);
			await p.locator('textarea:visible').first().fill('AAA');
			assert.strictEqual(await p.evaluate(() => window.LOG.some((l) => l[0] === 'fillSignal')), false, 'sinal sem preenchimento');
			await p.locator('#btn-fill').click();
			await p.waitForFunction(() => window.LOG.filter((l) => l[0] === 'fillSignal').length > 2, null, { timeout: 15000 });

			const ids = await p.evaluate(() => [...new Set(window.LOG.filter((l) => /Begin|Signal/.test(l[0])).map((l) => l[1]))]);

			assert.ok(ids.length === 1 && ids[0], 'as janelas: ' + ids);
			await p.context().close();
		});

		await test('um ícone mudado na pasta é redesenhado onde já está na tela', async () => {
			const p = await open('files.html?mock');
			const drawn = await p.evaluate(async () => {
				const names = PAD_ICON_SNAPSHOT.filter((i) => i.type !== 'lottie').map((i) => i.key + '.svg').concat('icons.json');
				const text = (f) => (f === 'icons.json' ? JSON.stringify(PAD_ICON_SNAPSHOT.map((i) => ({ key: i.key, label: i.label }))) : f === 'pasta.svg' ? '<svg viewBox="0 0 24 24"><path d="M3 3h3" /></svg>' : PAD_ICON_SNAPSHOT.filter((i) => i.key + '.svg' === f)[0].svg);

				PAD_NODE.fs = { promises: { readdir: async () => names, stat: async () => ({ mtimeMs: 1, size: 1 }), readFile: async (f) => text(f.split('/').pop()) } };

				const s = document.createElement('script');

				// a biblioteca de novo, agora com um Node de mentira e o ícone velho na tela
				document.body.insertAdjacentHTML('beforeend', '<div id="teste">' + PAD_UTIL.iconMarkup('pasta') + '</div>');
				s.src = 'js/util.js';
				document.body.appendChild(s);
				await new Promise((r) => { s.onload = r; });
				PAD_UTIL.iconMarkup('pasta');
				await new Promise((r) => setTimeout(r, 300));

				return document.querySelector('#teste svg').innerHTML;
			});

			assert.ok(/M3 3h3/.test(drawn), drawn.slice(0, 120));
			await p.context().close();
		});

		await test('A FORMA: o clique duplo na estrela de um fixado tira só ele; a estrela da árvore fixa e tira', async () => {
			const p = await open('index.html?mock', () => {
				sessionStorage.setItem('mock.templateLists', JSON.stringify({ 'DIA-A-DIA': { favorites: ['/mock/TARJAS/TARJA SIMPLES.aep', '/mock/RODAPES/RODAPE PLACAR.aep'], recents: [], renderPresets: {} } }));
			});

			await p.waitForSelector('.tree-item:not([data-section=""]) .tree-star[aria-pressed="true"]');

			const fixados = () => p.evaluate(() => [...new Set([...document.querySelectorAll('.tree-star[aria-pressed="true"]')].map((e) => e.closest('.tree-item').dataset.uri))]);
			const antes = await fixados();
			const estrela = p.locator('.tree-item:not([data-section=""]) .tree-star[aria-pressed="true"]').first();

			assert.ok(antes.length > 1, 'a cena pede dois fixados: ' + antes);
			await estrela.hover();

			const r = await estrela.boundingBox();

			await p.mouse.dblclick(r.x + r.width / 2, r.y + r.height / 2, { delay: 60 });
			await p.waitForTimeout(500);
			assert.deepStrictEqual(await fixados(), antes.slice(1));

			// na árvore, cada clique vale: fixa e tira, mesmo seguidos
			await type(p, '#search', 'simples');
			await p.waitForTimeout(300);

			const naArvore = p.locator('.tree-item[data-section=""] .tree-star:visible').first();
			const uri = await naArvore.evaluate((e) => e.closest('.tree-item').dataset.uri);
			const tem = async () => (await fixados()).indexOf(uri) >= 0;
			const era = await tem();

			await naArvore.click();
			assert.strictEqual(await tem(), !era);
			await naArvore.click();
			assert.strictEqual(await tem(), era);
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
