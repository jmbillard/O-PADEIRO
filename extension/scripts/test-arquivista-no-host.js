/*

---------------------------------------------------------------
> O ARQUIVISTA por inteiro, sem navegador: o files.js do painel falando com o host de verdade
---------------------------------------------------------------

O host (files.jsx e as libs) carregado pelo Node num ExtendScript de mentira, com um disco na memória em que cada arquivo
tem uma identidade: dá para saber se um item do projeto aponta para o arquivo dele, com o nome que tiver. O disco cai e
volta em qualquer operação (/rede), trava um arquivo ou some com ele. A lógica da janela é a do files.js; só o desenho da
lista fica de fora (test-arquivista.js, no navegador). O que se garante:

  - depois de parar, de um erro, de uma resposta perdida, de fechar a janela ou de trocar de projeto, nenhum item do
    projeto fica apontando para um nome que não existe sem que a tela diga; ler a pasta de novo religa;
  - o desfazer volta tudo o que foi renomeado, também em duas partes;
  - o item que ainda abre não é tocado: um arquivo importado com o nome de antes continua sendo ele;
  - dois After abertos dividem o registro, e cada janela desfaz a pasta dela;
  - o que a pessoa desligou ou editou continua depois de parar, e "faltam N" é o número do botão;
  - as idas à rede não se multiplicam: três por arquivo, e umas poucas por lote.

No fim, cenas ao acaso, com as sementes fixas (nomes, pastas, sequências, edições, travados, a rede caindo e outro projeto
aberto no meio). Uma cena que falha diz o número: node extension/scripts/test-arquivista-no-host.js <modo> <cena>

Não é teste no After de verdade: o replace do footage, a rede e o After fechando no meio só ele confirma.

uso: node extension/scripts/test-arquivista-no-host.js

*/

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const HOST = path.resolve(__dirname, '..', 'host');
const JS = path.resolve(__dirname, '..', 'client', 'js');

let passed = 0;
let failed = 0;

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

function readSource(file) {
	const buf = fs.readFileSync(file);

	return (buf[0] === 0xff && buf[1] === 0xfe ? buf.toString('utf16le') : buf.toString('utf8')).replace(/^\ufeff/, '');
}

// ---------------------------------------------------------------
// o disco: os nomes não diferenciam a caixa, e cada nó tem uma identidade que o renomear não muda
// ---------------------------------------------------------------

// ops: as idas à rede; cai / volta: em que ida ela cai e em qual responde de novo (-1: nunca); presos: as identidades que não
// deixam renomear; mudos: as pastas que existem e não listam (getFiles devolve null); aoTrocar: chamado antes de cada troca
const disco = { nos: new Map(), ops: 0, fora: false, cai: -1, volta: -1, presos: new Set(), mudos: new Set(), aoTrocar: null };
let ids = 0;

const chave = (p) => p.toLowerCase();
const parentOf = (p) => p.replace(/\/[^\/]*$/, '') || '/';
const nomeDe = (p) => p.replace(/.*\//, '');
const no = (p) => disco.nos.get(chave(p));

function por(p, tipo, data) {
	disco.nos.set(chave(p), { path: p, tipo, id: ++ids, data: data || '' });

	return no(p);
}

function responde(p) {
	if (!p.startsWith('/rede')) return true;
	disco.ops++;
	if (disco.cai >= 0 && disco.ops >= disco.cai) disco.fora = !(disco.volta >= 0 && disco.ops >= disco.volta);

	return !disco.fora;
}

function redeVoltou() {
	disco.cai = disco.volta = -1;
	disco.fora = false;
}

// os arquivos do registro que estão no disco
const registros = () => [...disco.nos.values()].filter((n) => /\/arquivista_/.test(n.path)).map((n) => n.path);
const registro = () => JSON.parse(no('/userdata/O PADEIRO script/arquivista_desfazer.json').data);

function limparDisco() {
	disco.nos.clear();
	disco.presos.clear();
	disco.mudos.clear();
	disco.aoTrocar = null;
	disco.ops = 0;
	redeVoltou();
	['/', '/rede', '/rede/P', '/userdata', '/userdata/O PADEIRO script', '/tmp'].forEach((d) => por(d, 'd'));
}

function renomearNo(ref, nome) {
	if (disco.aoTrocar) disco.aoTrocar(ref.fsName, nome);

	const n = responde(ref.fsName) && no(ref.fsName);
	const novo = parentOf(ref.fsName) + '/' + nome;

	if (!n || disco.presos.has(n.id) || (no(novo) && no(novo) !== n)) return false;

	const antes = n.path;
	const vao = [...disco.nos].filter(([, x]) => x === n || chave(x.path).startsWith(chave(antes) + '/'));

	vao.forEach(([k]) => disco.nos.delete(k));
	vao.forEach(([, x]) => { x.path = novo + x.path.slice(antes.length); disco.nos.set(chave(x.path), x); });

	return true;
}

function classe(tipo) {
	function C(p) {
		if (!(this instanceof C)) return new C(p);
		this.fsName = String(p && p.fsName ? p.fsName : p).replace(/\\/g, '/');
	}

	Object.defineProperties(C.prototype, {
		name: { get() { return encodeURI(nomeDe(this.fsName)); } }, // como no ExtendScript: o name vem codificado
		displayName: { get() { return nomeDe(this.fsName); } },
		path: { get() { return parentOf(this.fsName); } },
		parent: { get() { return new Folder(parentOf(this.fsName)); } },
		exists: { get() { return responde(this.fsName) && !!no(this.fsName) && no(this.fsName).tipo === tipo; } },
		modified: { get() { return new Date(1000); } },
		length: { get() { return no(this.fsName) ? no(this.fsName).data.length : 0; } },
		eof: { get() { return this.pos >= this.length; } }
	});
	C.prototype.rename = function (nome) { return renomearNo(this, nome); };
	C.prototype.remove = function () { return disco.nos.delete(chave(this.fsName)); };
	C.decode = (s) => decodeURI(s);

	return C;
}

const File = classe('f');
const Folder = classe('d');

File.prototype.open = function (modo) { if (modo === 'w') por(this.fsName, 'f'); this.pos = 0; return !!no(this.fsName); };
File.prototype.read = function () { const t = no(this.fsName).data.slice(this.pos); this.pos = this.length; return t; };
File.prototype.write = function (t) { no(this.fsName).data += t; return true; };
File.prototype.seek = function (p) { this.pos = p; return true; };
File.prototype.close = () => true;
File.prototype.copy = () => true;
Folder.prototype.create = function () { por(this.fsName, 'd'); return true; };
// a pasta que não responde: null, como no ExtendScript
Folder.prototype.getFiles = function () {
	if (!responde(this.fsName) || !no(this.fsName) || disco.mudos.has(this.fsName)) return null;

	return [...disco.nos.values()].filter((x) => x.path !== '/' && x.path !== this.fsName && chave(parentOf(x.path)) === chave(this.fsName)).map((x) => (x.tipo === 'd' ? new Folder(x.path) : new File(x.path)));
};

// ---------------------------------------------------------------
// o host
// ---------------------------------------------------------------

const vazia = () => function () { };

Folder.userData = new Folder('/userdata');
Folder.temp = new Folder('/tmp');
Folder.desktop = new Folder('/desk');
Folder.myDocuments = new Folder('/docs');
limparDisco();

// um After com o host carregado: { ctx, host(método, args), avancar(dias) (o relógio dele), reabrir() (fechou e abriu de novo) }
function novoAfter() {
	const ctx = vm.createContext({
		File, Folder, console,
		TextLayer: vazia(), CompItem: vazia(), FolderItem: vazia(), FootageItem: vazia(), LightLayer: vazia(), CameraLayer: vazia(), Shape: vazia(), KeyframeEase: vazia(), ExternalObject: vazia(),
		PREFType: { PREF_Type_MACHINE_INDEPENDENT: 0 },
		$: { fileName: HOST + '/index.jsx', os: 'Macintosh OS 14', global: {}, hiresTimer: 1, sleep() { } },
		app: {
			version: '24.0', buildName: '24.0x1', project: { numItems: 0, selection: [], file: null, item: () => null, itemByID: () => null },
			preferences: { getPrefAsString: () => '', getPrefAsLong: () => 0 }, settings: { haveSetting: () => false, getSetting: () => '', saveSetting() { } },
			executeCommand() { }, findMenuCommandId: () => 0, beginUndoGroup() { ctx.grupos++; }, endUndoGroup() { }, beginSuppressDialogs() { }, endSuppressDialogs() { }
		},
		system: { userName: 'designer', callSystem: () => '' }, alert() { }, grupos: 0
	});

	vm.runInContext("String.prototype.toSource = function () { return '(new String(' + JSON.stringify(String(this)) + '))'; };", ctx);
	readSource(path.join(HOST, 'index.jsx')).split('\n').forEach((line) => {
		const m = line.match(/^#include\s+"([^"]+)"/);

		if (m) vm.runInContext(readSource(path.resolve(HOST, m[1])).replace(/^#include.*$/gm, ''), ctx, { filename: m[1] });
		else if (/^var /.test(line)) vm.runInContext(line, ctx);
	});
	// a configuração de fábrica (sem a leitura dela a cada chamada) e a troca da sequência pelo primeiro quadro
	vm.runInContext('padApplyConfig = function () { }; padReplaceSequence = function (item, file) { item.replace(file); };', ctx);

	const host = (method, args) => JSON.parse(ctx.PADX_call(method, JSON.stringify(args || {})));

	vm.runInContext('var relogio = 0; (function (D) { function N() { return arguments.length ? new D(arguments[0]) : new D(D.now() + relogio); } N.now = function () { return D.now() + relogio; }; N.prototype = D.prototype; Date = N; })(Date);', ctx);

	return {
		ctx, host,
		avancar: (dias) => { ctx.relogio = dias * 24 * 3600 * 1000; },
		reabrir: () => vm.runInContext('padFilesVez = null; padFilesGuardas = {}; padFilesLida = null; padFilesApp = "outro" + Math.random();', ctx)
	};
}

const AFTER = novoAfter();
const { ctx, host } = AFTER;

// um projeto com um item por caminho; salvo: o caminho do .aep (sem ele, nunca salvo). abre na hora
let idDoItem = 0;

function projeto(caminhos, salvo, after) {
	const de = after || AFTER;
	const itens = caminhos.map((p) => Object.assign(new de.ctx.FootageItem(), { id: ++idDoItem, name: nomeDe(p), file: new File(p), alvo: (no(p) || {}).id, mainSource: { isStill: true }, trocas: 0, replace(f) { if (this.recusa) throw new Error('recusou'); this.file = f; this.trocas++; } }));

	return abrir({ itens, numItems: itens.length, selection: [], file: salvo ? new File(salvo) : null, item: (i) => itens[i - 1], itemByID: (id) => itens.find((x) => x.id === id) || null }, de);
}

function abrir(p, after) {
	(after || AFTER).ctx.app.project = p;

	return p;
}

// os itens cujo arquivo ainda está no disco e que não apontam para ele
function soltos(p) {
	const vivos = new Set([...disco.nos.values()].map((n) => n.id));

	return p.itens.filter((i) => vivos.has(i.alvo) && (no(i.file.fsName) || {}).id !== i.alvo);
}

// ---------------------------------------------------------------
// a janela: o files.js, sem o desenho da lista
// ---------------------------------------------------------------

const UTIL = readSource(path.join(JS, 'util.js'));
const FILES = readSource(path.join(JS, 'files.js'));

function trocar(src, de, para) {
	const out = src.replace(de, () => para);

	assert.notStrictEqual(out, src, 'o files.js mudou: não achei ' + de);

	return out;
}

const PAINEL = [
	[/function render\(keepFocus\) \{/, 'function render() { var t = tally(finals()); totals(t.count, t.used); return t.count; } function desenhar(keepFocus) {'],
	[/\n\tbind\(\);\s*\}\)\(\);\s*$/, '\n\twindow.J = { state: state, load: load, rename: rename, undo: undo, parar: parar, start: start, finals: finals };\n})();']
].reduce((s, [de, para]) => trocar(s, de, para), FILES);

// meio(method, args, responder): entre a janela e o host; responder() faz a chamada
async function janela(meio, after) {
	const host = (after || AFTER).host;
	const els = {};
	const el = (id) => ({ id, dataset: {}, style: {}, firstChild: { style: {} }, checked: true, value: '', textContent: '', classList: { toggle() { }, add() { }, remove() { } }, blur() { }, focus() { }, removeAttribute() { }, addEventListener() { } });
	const $ = (id) => els[id] || (els[id] = el(id));
	const tela = { texto: '', tipo: '' };
	const funcao = (nome) => vm.runInNewContext('(' + new RegExp('\\tfunction ' + nome + '\\([\\s\\S]*?\\n\\t\\}').exec(UTIL)[0] + ')');
	const errorText = funcao('errorText');
	const window = {
		PAD_NOMES_REPETIDOS: require('../regras/nomes-repetidos.js'),
		PAD_BRIDGE: {
			call: async (method, args) => {
				const res = await (meio ? meio(method, args, () => host(method, args)) : host(method, args));

				if (!res.ok) throw new Error(res.error);

				return res.data;
			}
		},
		PAD_UTIL: { iconMarkup: () => '', errorText, limparCaminho: funcao('limparCaminho'), segundoClique: () => ({ armar() { }, vale: () => true }), guardarFoco: () => () => { }, statusLine: () => (t, k) => { tela.texto = k === 'error' ? errorText(t) : t || ''; tela.tipo = k || ''; } }
	};

	vm.runInNewContext(PAINEL, Object.assign({ window, console, document: { getElementById: $, querySelectorAll: () => [], activeElement: null }, localStorage: { getItem: () => null, setItem() { } } }, window));

	const J = Object.assign(window.J, { tela, $, botao: () => Number((/(\d+)$/.exec($('fl-go').textContent) || [0, 0])[1]), item: (nome) => J.state.items.find((i) => i.name === nome) });

	await J.start();

	return J;
}

const PASTA = '/rede/P';
const dois = (n) => String(n).padStart(2, '0');
const naRede = () => [...disco.nos.values()].filter((n) => n.path.startsWith(PASTA + '/'));
const nomes = () => naRede().map((n) => nomeDe(n.path)).sort();
const foto = () => naRede().map((n) => n.id + '=' + n.path).sort().join('\n');
const novos = () => naRede().filter((n) => /\/FOTO/.test(n.path)).length;

// n arquivos que mudam de nome (_foto 00.png → FOTO - 00.png), um em cada oito no projeto
function cem(n, salvo) {
	limparDisco();
	for (let i = 0; i < (n || 100); i++) por(PASTA + '/_foto ' + dois(i) + '.png', 'f');

	return projeto(naRede().filter((x, i) => i % 8 === 0).map((x) => x.path), salvo);
}

// no lote n, faz antes (e responde normal)
function noLote(n, fazer) {
	let lote = 0;

	return (m, a, r) => {
		if (m === 'filesRename' && ++lote === n) fazer();

		return r();
	};
}

// ---------------------------------------------------------------
// as cenas ao acaso
// ---------------------------------------------------------------

const NOMES = ['_foto', 'foto', 'FOTO', '_CRT_HOJE', 'CRT - HOJE', '_crt_amanhã', 'tarja x', 'TARJA X', '_a_b', 'A B', 'logo (final)', 'RODAPES JOGO', 'rdp 100% ok', 'x_2', 'X'];

// modo: 'limpo', 'travado' (arquivos presos ou apagados), 'rede' (cai e volta em qualquer ida) ou 'projeto' (outro aberto no
// meio). lança se algo que se garante não valeu
async function acaso(modo, cena) {
	let seed = cena * 7919 + 13;
	const R = (n) => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return Math.floor(seed / 0x7fffffff * n); };

	R(9); R(9); R(9);
	limparDisco();

	const pastas = [PASTA];

	for (let i = R(5); i > 0; i--) {
		const d = pastas[R(pastas.length)] + '/' + NOMES[R(NOMES.length)];

		if (!no(d)) { por(d, 'd'); pastas.push(d); }
	}
	for (let i = 5 + R(35); i > 0; i--) {
		const b = pastas[R(pastas.length)] + '/' + NOMES[R(NOMES.length)];

		if (R(8) === 0) {
			if (!no(b + '_0001.png')) for (let f = 1; f < 5; f++) por(b + '_000' + f + '.png', 'f');
		} else {
			const f = b + (R(2) ? ' ' + R(30) : '') + ['.png', '.mov', ''][R(3)];

			if (!no(f)) por(f, 'f');
		}
	}

	const arquivos = naRede().filter((n) => n.tipo === 'f');
	const p = projeto(arquivos.filter(() => R(3) === 0).map((n) => n.path), '/docs/A.aep');
	const alvo = 1 + R(5);
	const parar = R(3) > 0;
	let lote = 0;
	const J = await janela((m, a, r) => {
		if (m === 'filesRename' && ++lote === alvo) {
			if (modo === 'projeto') projeto([], '/docs/B.aep');
			else if (parar) J.parar();
		}

		return r();
	});

	await J.load(PASTA);
	for (let e = R(4); e > 0; e--) {
		const a = J.state.items[R(J.state.items.length)];
		const b = J.state.items[R(J.state.items.length)];

		if (R(4) === 0) a.on = false;
		else a.custom = [b.name, a.name.toUpperCase(), 'novo', a.name.toLowerCase()][R(4)];
	}
	if (modo === 'travado') {
		arquivos.forEach((n) => {
			if (R(8) === 0) disco.presos.add(n.id);
			else if (R(25) === 0) disco.nos.delete(chave(n.path));
		});
	}
	if (modo === 'rede') {
		disco.ops = 0;
		disco.cai = R(250);
		disco.volta = disco.cai + R(150);
	}

	const antes = foto();
	const desligados = J.state.items.filter((i) => !i.on).map((i) => no(PASTA + '/' + (i.dir ? i.dir + '/' : '') + i.name + (i.kind === 'seq' ? '_0001' : '') + (i.ext ? '.' + i.ext : ''))).filter(Boolean).map((n) => [n, nomeDe(n.path)]);

	await J.rename();

	const dito = J.tela.texto;
	const faltam = /falta(?:m)? (\d+)/.exec(dito);
	const diz = (ok, msg) => assert.ok(ok, msg + ' "' + dito + '"');

	diz(!soltos(p).length || /PAD_190|PAD_160/.test(dito), soltos(p).length + ' item(ns) sem arquivo, e a tela não diz:');
	diz(!faltam || Number(faltam[1]) === J.botao(), 'faltam N, e o botão diz ' + J.botao() + ':');
	desligados.forEach(([n, nome]) => diz(nomeDe(n.path) === nome, 'renomeou o desligado ' + nome + ':'));
	redeVoltou();
	abrir(p);

	// lê de novo: religa o que faltava. continua: o que falta. desfaz: tudo volta
	await J.load(PASTA);
	diz(!soltos(p).length, soltos(p).length + ' item(ns) sem arquivo depois de reler:');
	disco.presos.clear();
	let alvoDoDesfazer = antes;

	if (J.state.meio && R(2)) { // a que terminou não é continuada (o arquivo em uso não conta): o desfazer volta só a seguinte
		const terminou = !/falta|não respondeu/.test(dito);
		const agora = foto();

		await J.rename();
		if (terminou && foto() !== agora) alvoDoDesfazer = agora;
		diz(!soltos(p).length, 'item sem arquivo depois de continuar (' + J.tela.texto + '):');
	}
	if (J.state.undo) await J.undo();
	diz(foto() === alvoDoDesfazer, 'o desfazer não devolveu tudo (' + J.tela.texto + '):');
	diz(!soltos(p).length, 'item sem arquivo depois de desfazer (' + J.tela.texto + '):');
	// o item cujo arquivo foi apagado continua anotado quando o desfazer volta só a segunda
	diz(alvoDoDesfazer !== antes || !registros().length, 'o registro ficou com o que não falta:');
}

(async () => {
	if (process.argv[2]) return void (await acaso(process.argv[2], Number(process.argv[3])));

	await test('a rede cai no meio: a tela diz quantos ficaram por religar, ler de novo religa, e o desfazer volta as duas partes', async () => {
		const p = cem();
		const antes = foto();
		const J = await janela(noLote(5, () => { disco.cai = 0; }));

		await J.load(PASTA);
		await J.rename();
		assert.ok(/40 renomeados, faltam 60 · 5 itens do projeto ficaram por religar .* · PAD_190 · PAD_118$/.test(J.tela.texto), J.tela.texto);
		assert.ok(!/religado/.test(J.tela.texto), 'disse religado: ' + J.tela.texto);
		assert.strictEqual(J.tela.tipo, 'error');
		// sem a pasta, a lista continua, com o que falta
		assert.deepStrictEqual([J.state.items.length, J.botao(), J.state.undo && J.state.undo.count], [100, 60, 40]);
		await J.undo();
		assert.deepStrictEqual([J.state.undo.count, soltos(p).length], [40, 5], 'desfazer sem rede: nada sai do registro');

		redeVoltou();
		await J.load(PASTA);
		assert.ok(/^5 itens religados no projeto/.test(J.tela.texto), J.tela.texto);
		assert.deepStrictEqual([soltos(p).length, J.botao()], [0, 60]);
		await J.rename();
		assert.strictEqual(J.tela.texto, '60 renomeados · 8 religados no projeto');
		assert.strictEqual(J.state.undo.count, 100);
		await J.undo();
		assert.strictEqual(J.tela.texto, '100 itens voltaram ao nome de antes · 13 religados no projeto');
		assert.deepStrictEqual([foto(), soltos(p).length, J.state.undo], [antes, 0, null]);
	});

	await test('parar e continuar: o desligado fica desligado, o editado fica editado, o já renomeado não entra de novo', async () => {
		const p = cem(30);
		const J = await janela(noLote(1, () => J.parar()));

		await J.load(PASTA);
		J.item('_foto 02').custom = 'ABERTURA_final';
		J.item('_foto 20').custom = 'FECHAMENTO';
		J.item('_foto 25').on = J.item('_foto 26').on = false;
		await J.rename();
		assert.deepStrictEqual([J.tela.texto, J.botao()], ['parado: 10 renomeados · 2 religados · faltam 18', 18]);
		await J.load(PASTA); // "Reler a pasta" também guarda
		assert.strictEqual(J.botao(), 18);
		await J.rename();
		['ABERTURA_final.png', 'FECHAMENTO.png', '_foto 25.png', '_foto 26.png'].forEach((n) => assert.ok(nomes().includes(n), 'falta ' + n + ' em ' + nomes().join(', ')));
		assert.strictEqual(J.state.undo.count, 28);
		assert.strictEqual(soltos(p).length, 0);
	});

	await test('Parar no último lote: não faltou nada, e a tela não diz parado', async () => {
		cem(20);

		const J = await janela(noLote(2, () => J.parar()));

		await J.load(PASTA);
		await J.rename();
		assert.strictEqual(J.tela.texto, '20 renomeados · 3 religados no projeto');
	});

	await test('outra pasta, ou a renomeação que terminou: o registro começa de novo (o desfazer não volta a de antes)', async () => {
		cem(20);
		por('/rede/Q', 'd');
		por('/rede/Q/_foto 1.png', 'f');

		const J = await janela();

		await J.load(PASTA);
		await J.rename();
		por(PASTA + '/_foto nova.png', 'f');
		await J.load(PASTA);
		await J.rename();
		assert.strictEqual(J.state.undo.count, 1);

		const K = await janela(noLote(1, () => K.parar()));

		cem(20);
		por('/rede/Q', 'd');
		por('/rede/Q/_foto 1.png', 'f');
		await K.load(PASTA);
		await K.rename();
		await K.load('/rede/Q');
		await K.rename();
		assert.deepStrictEqual([K.state.undo.count, K.state.undo.folder], [1, '/rede/Q']);
	});

	await test('a janela fecha no meio: a seguinte avisa ao abrir, ler a pasta religa, e o desfazer volta tudo', async () => {
		const p = cem();
		const antes = foto();
		let lote = 0;
		const J = await janela((m, a, r) => {
			const res = r();

			return m === 'filesRename' && ++lote === 5 ? new Promise(() => { }) : res;
		});

		await J.load(PASTA);
		J.rename();
		await new Promise((r) => setTimeout(r, 30));
		assert.deepStrictEqual([novos(), soltos(p).length], [50, 7]);

		const K = await janela();

		assert.ok(/por religar: escolha de novo a pasta \/rede\/P · PAD_190$/.test(K.tela.texto), K.tela.texto);
		await K.load(PASTA);
		assert.strictEqual(soltos(p).length, 0);
		await K.rename();
		await K.undo();
		assert.deepStrictEqual([foto(), soltos(p).length], [antes, 0]);
	});

	await test('a resposta de um lote se perde: conta o que foi renomeado e religa tudo', async () => {
		const p = cem();
		let lote = 0;
		const J = await janela((m, a, r) => {
			const res = r();

			return m === 'filesRename' && ++lote === 3 ? { ok: false, error: '#PAD_032 - o After não respondeu' } : res;
		});

		await J.load(PASTA);
		J.item('_foto 22').custom = 'NOME_editado';
		await J.rename();
		assert.ok(/^o After não respondeu: 30 renomeados, faltam 70 · PAD_032$/.test(J.tela.texto), J.tela.texto);
		assert.deepStrictEqual([novos(), soltos(p).length, J.botao()], [29, 0, 70]);
	});

	await test('o After cai no meio do lote: a leitura seguinte acha no disco o que mudou, religa e deixa desfazer', async () => {
		limparDisco();
		['a', 'a/b'].forEach((d) => por(PASTA + '/' + d, 'd'));
		['a/b/_foto 1.png', 'a/CAIXA.mov', 'a/_foto 9.png'].concat([1, 2, 3, 4].map((n) => 'a/_seq_000' + n + '.png')).forEach((f) => por(PASTA + '/' + f, 'f'));

		const antes = foto();
		const p = projeto(naRede().filter((n) => n.tipo === 'f').map((n) => n.path), '/docs/A.aep');
		const itens = [
			{ dir: 'a/b', name: '_foto 1', ext: 'png', kind: 'file', to: 'FOTO 1' }, { dir: 'a', name: 'CAIXA', ext: 'mov', kind: 'file', to: 'Caixa' }, { dir: 'a', name: '_foto 9', ext: 'png', kind: 'file', to: 'FOTO 9' },
			{ dir: 'a', name: '_seq', ext: 'png', kind: 'seq', sep: '_', pad: 4, to: 'SEQ' }, { dir: 'a', name: 'b', ext: '', kind: 'folder', to: 'B 2' }, { dir: '', name: 'a', ext: '', kind: 'folder', to: 'A 2' }
		];

		disco.presos.add(no(PASTA + '/a/_foto 9.png').id);
		host('filesList', { path: PASTA });
		vm.runInContext('var juntarAntes = padFilesJuntar; padFilesJuntar = function () { throw new Error("caiu"); };', ctx);
		host('filesRename', { path: PASTA, items: itens, vez: 'x', religar: false });
		vm.runInContext('padFilesJuntar = juntarAntes; padFilesVez = null; padFilesGuardas = {};', ctx); // outro After
		assert.ok(no(PASTA + '/A 2/B 2/FOTO 1.png') && no(PASTA + '/A 2/SEQ_0004.png') && soltos(p).length === 7, nomes().join(', '));
		assert.ok(/PAD_190/.test(host('filesStart').data.aviso));

		const list = host('filesList', { path: PASTA }).data;

		assert.deepStrictEqual([list.religados, list.aviso, list.undo.count, soltos(p).length], [7, '', 5, 0]);

		const back = host('filesUndo').data;

		assert.deepStrictEqual([back.count, back.errors, foto(), soltos(p).length], [5, [], antes, 0]);
	});

	await test('outro projeto aberto entre dois lotes: para, não mexe nele, e o de antes é religado quando voltar', async () => {
		const a = cem(100, '/docs/A.aep');
		const b = projeto([PASTA + '/_foto 08.png', PASTA + '/_foto 88.png'], '/docs/B.aep');

		abrir(a);

		const J = await janela(noLote(3, () => abrir(b)));

		await J.load(PASTA);
		await J.rename();
		assert.ok(/outro projeto foi aberto no meio.* abra o A\.aep .*: 20 renomeados, faltam 80 .*PAD_160$/.test(J.tela.texto), J.tela.texto);
		assert.deepStrictEqual([novos(), b.itens.map((i) => i.trocas).join()], [20, '0,0']);
		await J.load(PASTA);
		assert.ok(/o A\.aep ficou por religar.* · PAD_191$/.test(J.tela.texto), J.tela.texto);
		assert.strictEqual(b.itens[0].trocas, 0, 'religou o projeto errado');
		abrir(a);
		await J.load(PASTA);
		assert.strictEqual(soltos(a).length, 0);
	});

	await test('outro projeto aberto entre ler a pasta e confirmar: nada é renomeado, e a lista é lida de novo com ele', async () => {
		cem(20, '/docs/A.aep');

		const J = await janela();

		await J.load(PASTA);

		const b = projeto([PASTA + '/_foto 08.png'], '/docs/B.aep');

		await J.rename();
		assert.ok(/: 0 renomeados, faltam 20 · PAD_160$/.test(J.tela.texto), J.tela.texto);
		assert.strictEqual(novos(), 0);
		await J.rename();
		assert.deepStrictEqual([novos(), soltos(b).length], [20, 0], J.tela.texto);
	});

	await test('outro projeto aberto depois do último lote: não religa nele, e a tela diz', async () => {
		const a = cem(10, '/docs/A.aep');
		const b = projeto([PASTA + '/_foto 08.png'], '/docs/B.aep');
		const J = await janela((m, x, r) => {
			if (m === 'filesReligar') abrir(b);

			return r();
		});

		abrir(a);
		await J.load(PASTA);
		await J.rename();
		assert.ok(/PAD_1(60|91)$/.test(J.tela.texto) && !/religado/.test(J.tela.texto), J.tela.texto);
		assert.strictEqual(b.itens[0].trocas, 0, 'religou o projeto errado');
	});

	await test('desfazer com outro projeto aberto: o que usava os arquivos fica por religar, e a tela diz qual', async () => {
		const a = cem(20, '/docs/A.aep');
		const J = await janela();

		await J.load(PASTA);
		await J.rename();
		projeto([], '/docs/B.aep');
		await J.undo();
		assert.ok(/^20 itens voltaram .* o A\.aep ficou por religar.* · PAD_191$/.test(J.tela.texto), J.tela.texto);
		assert.strictEqual(soltos(a).length, 3);
		abrir(a);
		await J.load(PASTA);
		assert.strictEqual(soltos(a).length, 0);
	});

	await test('a rede cai no meio do desfazer: o que voltou e não religou fica anotado', async () => {
		const p = cem();
		const antes = foto();
		const J = await janela();

		await J.load(PASTA);
		await J.rename();
		disco.ops = 0;
		disco.cai = 200;
		await J.undo();
		assert.ok(/ficaram faltando .* por religar .*PAD_190$/.test(J.tela.texto), J.tela.texto);
		redeVoltou();
		await J.load(PASTA);
		assert.strictEqual(soltos(p).length, 0, 'ler a pasta não religou');
		await J.undo();
		assert.deepStrictEqual([foto(), soltos(p).length], [antes, 0]);
	});

	await test('a sequência com um quadro em uso volta inteira ao nome de antes, e conta como não mudou', async () => {
		limparDisco();
		for (let i = 1; i < 9; i++) por(PASTA + '/_seq_000' + i + '.png', 'f');
		disco.presos.add(no(PASTA + '/_seq_0005.png').id);

		const antes = foto();
		const J = await janela();

		projeto([PASTA + '/_seq_0001.png']);
		await J.load(PASTA);
		await J.rename();
		assert.ok(/^0 renomeados · 1 não mudou: _seq\.png .*a sequência ficou como estava/.test(J.tela.texto), J.tela.texto);
		assert.strictEqual(foto(), antes);
		// solto o quadro: a sequência inteira é um item, também no desfazer
		disco.presos.clear();
		await J.rename();
		assert.strictEqual(J.state.undo.count, 1);
		await J.undo();
		assert.ok(/^1 item voltou/.test(J.tela.texto), J.tela.texto);
	});

	await test('um lote que não grava no registro: avisa com o código, não se junta ao de antes, e o projeto é religado inteiro', async () => {
		for (const falha of ['padGravarJson', 'padFilesJuntar']) {
			cem(5);

			const J = await janela(async (m, a, r) => {
				if (m !== 'filesRename' || !falhar || a.restam !== 10) return r();
				vm.runInContext('var fnAntes = ' + falha + '; ' + falha + ' = function () { throw new Error("#PAD_170 - o disco encheu"); };', ctx);

				const res = r();

				vm.runInContext(falha + ' = fnAntes;', ctx);

				return res;
			});
			let falhar = false;

			await J.load(PASTA);
			await J.rename(); // a renomeação de antes: terminou
			for (let i = 10; i < 30; i++) por(PASTA + '/_foto ' + i + '.png', 'f');

			const p = projeto([PASTA + '/_foto 10.png', PASTA + '/_foto 25.png']);

			await J.load(PASTA);
			falhar = true;
			await J.rename();
			assert.ok(/^20 renomeados · 2 religados no projeto · arquivos: o registro .* não pôde ser gravado.* · PAD_172$/.test(J.tela.texto), J.tela.texto);
			assert.strictEqual(J.tela.tipo, 'error');
			assert.strictEqual(soltos(p).length, 0);
			// só o registro falhou: o lote anotado antes dele é conferido no disco e entra no seguinte
			assert.strictEqual(J.state.undo.count, falha === 'padGravarJson' ? 10 : 20, falha);
		}
	});

	await test('a pasta de uma sequência some no meio (a leitura devolve null): só ela não muda, sem erro inesperado', async () => {
		limparDisco();
		['a', 'b'].forEach((d) => por(PASTA + '/' + d, 'd'));
		for (let i = 1; i < 5; i++) por(PASTA + '/b/_seq_000' + i + '.png', 'f');
		por(PASTA + '/a/_foto 1.png', 'f');

		const p = projeto([PASTA + '/a/_foto 1.png']);
		const J = await janela(noLote(1, () => naRede().filter((n) => /\/P\/b/.test(n.path)).forEach((n) => disco.nos.delete(chave(n.path)))));

		await J.load(PASTA);
		await J.rename();
		assert.ok(/ 1 religado .* não muda.*: _seq\.png \(não está mais na pasta\) · PAD_192$/.test(J.tela.texto), J.tela.texto);
		assert.deepStrictEqual([soltos(p).length, !!J.state.undo], [0, true]);
	});

	await test('só a caixa muda e a rede cai entre as duas trocas: o nome provisório fica no registro e volta', async () => {
		for (let ida = 1; ida < 14; ida++) {
			limparDisco();
			por(PASTA + '/crt.mov', 'f');

			const p = projeto([PASTA + '/crt.mov']);
			const antes = foto();
			const J = await janela();

			await J.load(PASTA);
			J.state.items[0].custom = 'Crt';
			disco.ops = 0;
			disco.cai = ida;
			await J.rename();

			const provisorio = /__padeiro_/.test(foto());

			assert.ok(!provisorio || (/nome provisório/.test(J.tela.texto) && J.state.undo), 'ida ' + ida + ': ' + J.tela.texto);
			redeVoltou();
			await J.load(PASTA);
			if (J.state.undo) await J.undo();
			assert.deepStrictEqual([foto(), soltos(p).length], [antes, 0], 'ida ' + ida);
		}
	});

	// ---------------------------------------------------------------
	// o item que ainda abre
	// ---------------------------------------------------------------

	// renomeia tudo e a rede cai antes de religar
	const semReligar = async (after) => {
		const J = await janela((m, a, r) => {
			if (m === 'filesReligar') disco.cai = 0;

			return r();
		}, after);

		await J.load(PASTA);
		await J.rename();
		redeVoltou();

		return J;
	};

	// importa no projeto um arquivo novo com este nome
	const importar = (p, caminho) => {
		por(caminho, 'f');

		const tmp = projeto([caminho], '/docs/tmp.aep').itens[0];

		p.itens.push(tmp);
		p.numItems++;
		abrir(p);

		return tmp;
	};

	await test('o arquivo importado com o nome de antes não é trocado pelo religar atrasado; o que ficou sem arquivo é', async () => {
		const p = cem(20, '/docs/A.aep');

		await semReligar();

		const novo = importar(p, PASTA + '/_foto 05.png');

		por(PASTA + '/_foto 08.png', 'f'); // e um que já era do projeto e voltou a abrir
		p.itens[1].alvo = no(PASTA + '/_foto 08.png').id;

		const K = await janela();

		await K.load(PASTA);
		assert.ok(/^2 itens religados/.test(K.tela.texto), K.tela.texto);
		assert.deepStrictEqual([novo.trocas, p.itens[1].trocas, soltos(p).length], [0, 0, 0]);
	});

	await test('desfeita com outro projeto aberto: o arquivo importado com o nome que o arquivista tinha dado não é trocado', async () => {
		for (const religou of [true, false]) {
			const p = cem(12, '/docs/A.aep');
			const J = religou ? await janela() : await semReligar();

			if (religou) {
				await J.load(PASTA);
				await J.rename();
			}
			projeto([], '/docs/B.aep');
			await J.load(PASTA);
			await J.undo();
			abrir(p);

			const novo = importar(p, PASTA + '/FOTO - 05.png');

			await J.load(PASTA);
			assert.deepStrictEqual([novo.trocas, soltos(p).length], [0, 0], 'religou antes: ' + religou);
		}
	});

	await test('renomeada e desfeita antes de religar: o arquivo importado com o nome dado pelo arquivista não é trocado', async () => {
		const p = cem(12, '/docs/A.aep');

		assert.ok(host('filesRename', { path: PASTA, vez: 'x', religar: false, items: [3, 8].map((n) => ({ id: n, dir: '', name: '_foto 0' + n, ext: 'png', kind: 'file', to: 'NOVO ' + n })) }).ok);
		projeto([], '/docs/B.aep');
		assert.strictEqual(host('filesUndo', { folder: PASTA }).data.count, 2);
		abrir(p);

		const novo = importar(p, PASTA + '/NOVO 3.png');

		assert.ok(host('filesList', { path: PASTA }).ok);
		assert.deepStrictEqual([novo.trocas, soltos(p).length], [0, 0]);
	});

	await test('um nome que passa de um arquivo para outro (a → b, b → c) religa os dois, também quando o After recusa um e tenta depois', async () => {
		limparDisco();
		['a', 'b'].forEach((n) => por(PASTA + '/' + n + '.png', 'f'));

		const p = projeto([PASTA + '/a.png', PASTA + '/b.png'], '/docs/A.aep');
		const itens = [{ id: 1, dir: '', name: 'b', ext: 'png', kind: 'file', to: 'c' }, { id: 2, dir: '', name: 'a', ext: 'png', kind: 'file', to: 'b' }];

		p.itens[1].recusa = true;

		const res = host('filesRename', { path: PASTA, items: itens }).data;

		assert.ok(res.religados === 1 && /^#PAD_190 - 1 item do projeto ficou por religar \(b\.png\)/.test(res.warnings[0]), JSON.stringify(res));
		p.itens[1].recusa = false;
		assert.strictEqual(host('filesList', { path: PASTA }).data.religados, 1);
		assert.strictEqual(soltos(p).length, 0, p.itens.map((i) => i.file.fsName).join());
	});

	await test('a troca desfeita por fora: o item que ainda abre não é dado como faltando', async () => {
		const p = cem(10, '/docs/A.aep');

		await semReligar();
		disco.nos.delete(chave(PASTA + '/FOTO - 08.png'));
		por(PASTA + '/_foto 08.png', 'f');

		const list = host('filesList', { path: PASTA }).data;

		assert.deepStrictEqual([list.religados, list.porReligar, list.aviso, p.itens[1].trocas], [1, 0, '', 0]);
	});

	await test('a pasta que não responde é perguntada uma vez, não uma por item', async () => {
		limparDisco();
		por(PASTA + '/a', 'd');
		for (let i = 0; i < 40; i++) por(PASTA + '/a/' + i + '.mov', 'f');

		projeto(naRede().filter((n) => n.tipo === 'f').map((n) => n.path), '/docs/A.aep');

		const res = host('filesRename', { path: PASTA, items: [{ id: 1, dir: '', name: 'a', ext: '', kind: 'folder', to: 'b' }], religar: false });

		assert.ok(res.ok, res.error);
		disco.fora = true;
		disco.ops = 0;
		assert.strictEqual(host('filesReligar', {}).data.porReligar, 40);
		assert.ok(disco.ops <= 45, disco.ops + ' idas à rede');
	});

	// ---------------------------------------------------------------
	// o registro: o que continua, os prazos e os dois After
	// ---------------------------------------------------------------

	await test('o arquivo em uso não faz a renomeação seguinte continuar a de antes: o desfazer volta o que a tela disse', async () => {
		cem(12);
		disco.presos.add(no(PASTA + '/_foto 03.png').id);

		const J = await janela();

		await J.load(PASTA);
		await J.rename();
		assert.ok(/^11 renomeados .* 1 não mudou.*PAD_192$/.test(J.tela.texto), J.tela.texto);
		disco.presos.clear();
		await J.rename();
		assert.strictEqual(J.tela.texto, '1 renomeado');
		assert.strictEqual(J.state.undo.count, 1);
		await J.undo();
		assert.ok(/^1 item voltou/.test(J.tela.texto), J.tela.texto);
	});

	await test('o último lote inteiro em uso: a renomeação terminou, e a seguinte não continua ela', async () => {
		cem(12);
		disco.presos.add(no(PASTA + '/_foto 10.png').id).add(no(PASTA + '/_foto 11.png').id);

		const J = await janela();

		await J.load(PASTA);
		await J.rename();
		disco.presos.clear();
		await J.rename();
		assert.deepStrictEqual([J.tela.texto, J.state.undo.count], ['2 renomeados', 2]);
	});

	await test('a rede cai no último lote: não é arquivo em uso, e a renomeação seguinte continua a de antes', async () => {
		cem(20);

		const antes = foto();
		const J = await janela(noLote(2, () => { disco.cai = disco.ops + 14; }));

		await J.load(PASTA);
		await J.rename();
		assert.ok(/não respondeu/.test(J.tela.texto), J.tela.texto);
		redeVoltou();
		await J.load(PASTA);
		await J.rename();
		assert.strictEqual(J.state.undo.count, 20);
		await J.undo();
		assert.strictEqual(foto(), antes);
	});

	await test('o que o desfazer não voltou continua no registro depois de outra renomeação na pasta', async () => {
		cem(12);

		const antes = foto();
		const J = await janela();

		await J.load(PASTA);
		await J.rename();
		disco.presos.add(no(PASTA + '/FOTO - 03.png').id);
		await J.undo();
		assert.strictEqual(J.state.undo.count, 1);
		await J.rename();
		assert.strictEqual(J.state.undo.count, 12);
		disco.presos.clear();
		await J.undo();
		assert.strictEqual(foto(), antes);
	});

	await test('os prazos: até três dias a que parou continua; depois disso, ou com a data no futuro, é outra', async () => {
		try {
			for (const [de, ate, total] of [[0, 2.9, 20], [0, 3.1, 10], [400, 0, 10]]) {
				AFTER.avancar(de);
				cem(20, '/docs/A.aep');

				const J = await janela(noLote(1, () => J.parar()));

				await J.load(PASTA);
				await J.rename();
				AFTER.avancar(ate);

				const K = await janela();

				await K.load(PASTA);
				await K.rename();
				assert.strictEqual(K.state.undo.count, total, de + ' → ' + ate + ' dias');
			}
		} finally {
			AFTER.avancar(0);
		}
	});

	await test('o projeto por religar que passou de 30 dias sai com o aviso, uma vez; aberto, é religado em qualquer data', async () => {
		try {
			for (const [dias, codigo] of [[29, 'PAD_191'], [31, 'PAD_193'], [-2, 'PAD_193']]) {
				AFTER.avancar(0);

				const p = cem(20, '/docs/A.aep');

				await semReligar();
				AFTER.avancar(dias);
				projeto([], '/docs/B.aep');

				const J = await janela();

				assert.ok(new RegExp('o A\\.aep .*\\/rede\\/P.* · ' + codigo + '$').test(J.tela.texto), dias + ' dias: ' + J.tela.texto);
				assert.strictEqual(/PAD_19\d/.test((await janela()).tela.texto), codigo === 'PAD_191', 'avisa uma vez');
				if (codigo === 'PAD_193') continue;
				AFTER.avancar(31);
				abrir(p);
				await J.load(PASTA);
				assert.strictEqual(soltos(p).length, 0, 'o aberto não vence');
			}
		} finally {
			AFTER.avancar(0);
		}
	});

	await test('dois After, cada um numa pasta, com os lotes intercalados: cada janela desfaz a dela', async () => {
		const outro = novoAfter();
		const a = cem(30, '/docs/A.aep');

		por('/rede/Q', 'd');
		for (let i = 0; i < 30; i++) por('/rede/Q/_foto ' + dois(i) + '.png', 'f');

		const b = projeto(['/rede/Q/_foto 00.png', '/rede/Q/_foto 25.png'], '/docs/B.aep', outro);
		const J = await janela();
		const K = await janela(null, outro);

		await J.load(PASTA);
		await K.load('/rede/Q');
		await Promise.all([J.rename(), K.rename()]);
		assert.deepStrictEqual([J.tela.texto, K.tela.texto], ['30 renomeados · 4 religados no projeto', '30 renomeados · 2 religados no projeto']);
		assert.deepStrictEqual([J.state.undo.count, J.state.undo.folder, K.state.undo.count, K.state.undo.folder], [30, PASTA, 30, '/rede/Q']);
		await J.undo();
		assert.deepStrictEqual([J.tela.texto, novos(), soltos(a).length], ['30 itens voltaram ao nome de antes · 4 religados no projeto', 0, 0]);
		await K.undo();
		assert.deepStrictEqual([K.tela.texto, soltos(b).length, registros()], ['30 itens voltaram ao nome de antes · 2 religados no projeto', 0, []]);
	});

	await test('a janela numa pasta sem renomeação não oferece desfazer a do outro After; a dele continua lá', async () => {
		const outro = novoAfter();

		cem(12);
		por('/rede/Q', 'd');

		const J = await janela();
		const K = await janela(null, outro);

		await J.load(PASTA);
		await J.rename();
		await K.load('/rede/Q');
		assert.strictEqual(K.state.undo, null);
		await K.load(PASTA);
		assert.strictEqual(K.state.undo.count, 12);
		await J.load('/rede/Q');
		assert.strictEqual(J.state.undo.folder, PASTA, 'a última deste After');
	});

	await test('o outro After lê a pasta no meio de um lote: o registro fica com o lote inteiro, uma vez, e o desfazer volta tudo', async () => {
		for (const k of [3, 8, 14]) {
			const outro = novoAfter();
			const p = cem(30, '/docs/A.aep');
			const antes = foto();
			const J = await janela();
			let troca = 0;

			projeto([], '/docs/B.aep', outro);
			await J.load(PASTA);
			disco.aoTrocar = () => {
				if (++troca !== k) return;
				disco.aoTrocar = null;
				assert.ok(outro.host('filesList', { path: PASTA }).ok);
			};
			await J.rename();
			assert.deepStrictEqual([J.state.undo.count, registro().ops.length, soltos(p).length], [30, 30, 0], 'troca ' + k);
			await J.undo();
			assert.deepStrictEqual([foto(), soltos(p).length], [antes, 0], 'troca ' + k);
		}
	});

	// um lote que não chega ao registro, como se o After caísse logo depois das trocas
	const cairDepois = (itens) => {
		host('filesList', { path: PASTA });
		vm.runInContext('var juntarAntes = padFilesJuntar; padFilesJuntar = function () { throw new Error("caiu"); };', ctx);
		host('filesRename', { path: PASTA, items: itens, vez: 'x', religar: false });
		vm.runInContext('padFilesJuntar = juntarAntes;', ctx);
		AFTER.reabrir();
	};

	await test('um After renomeia outra pasta no meio do lote do primeiro, e o primeiro cai: o lote dele não se perde', async () => {
		const outro = novoAfter();
		const p = cem(10, '/docs/A.aep');
		const antes = foto();
		let troca = 0;

		por('/rede/Q', 'd');
		por('/rede/Q/_foto 1.png', 'f');
		projeto([], '/docs/B.aep', outro);
		disco.aoTrocar = () => {
			if (++troca !== 3) return;
			disco.aoTrocar = null;
			outro.host('filesList', { path: '/rede/Q' });
			assert.ok(outro.host('filesRename', { path: '/rede/Q', items: [{ id: 1, dir: '', name: '_foto 1', ext: 'png', kind: 'file', to: 'x' }] }).data.count === 1);
		};
		cairDepois([0, 1, 2, 3, 4, 8].map((n) => ({ id: n, dir: '', name: '_foto 0' + n, ext: 'png', kind: 'file', to: 'novo ' + n })));
		assert.strictEqual(host('filesList', { path: PASTA }).data.undo.count, 6);
		assert.strictEqual(soltos(p).length, 0);
		host('filesUndo', { folder: PASTA });
		assert.deepStrictEqual([foto(), soltos(p).length], [antes, 0]);
	});

	await test('a renomeação de outra pasta fica guardada (de poucas), e o projeto que usava é avisado ao desfazer', async () => {
		cem(12, '/docs/A.aep');
		for (const d of 'QRSTU') {
			por('/rede/' + d, 'd');
			por('/rede/' + d + '/_foto 1.png', 'f');
		}

		const J = await janela();

		await J.load(PASTA);
		await J.rename();
		projeto([], '/docs/B.aep');
		await J.load('/rede/Q');
		await J.rename();
		await J.load(PASTA);
		assert.strictEqual(J.state.undo.count, 12);
		await J.undo();
		assert.ok(/^12 itens voltaram .* o A\.aep ficou por religar.*PAD_191$/.test(J.tela.texto), J.tela.texto);
		for (const d of 'RSTU') {
			await J.load('/rede/' + d);
			await J.rename();
		}
		assert.deepStrictEqual(registro().guardadas.map((g) => g.folder), ['/rede/R', '/rede/S', '/rede/T']);
	});

	await test('o projeto vazio que é salvo entre a leitura e o fim continua sendo ele', async () => {
		cem(30);
		for (const n of [0, 2]) {
			const v = projeto([]);
			const J = await janela(noLote(n, () => { v.file = new File('/docs/N.aep'); }));

			cem(30);
			abrir(v);
			await J.load(PASTA);
			if (!n) v.file = new File('/docs/N.aep');
			await J.rename();
			assert.strictEqual(J.tela.texto, '30 renomeados');
		}
	});

	await test('o projeto nunca salvo sai do registro quando o After fecha; o do outro After, que pode estar aberto, não', async () => {
		const outro = novoAfter();
		const p = cem(20);

		await semReligar();
		assert.strictEqual(registro().projetos.length, 1);
		por('/rede/Q', 'd');
		por('/rede/Q/_foto 1.png', 'f');
		projeto([], '/docs/B.aep', outro);
		outro.host('filesRename', { path: '/rede/Q', items: [{ id: 1, dir: '', name: '_foto 1', ext: 'png', kind: 'file', to: 'x' }] });
		assert.strictEqual(registro().projetos.filter((e) => !e.projeto).length, 1, 'o outro After tirou');
		assert.strictEqual(host('filesList', { path: PASTA }).data.religados, 3);
		assert.strictEqual(soltos(p).length, 0);

		cem(20);
		await semReligar();
		vm.runInContext('padFilesGuardas = {}; padFilesGravar(padFilesLer());', ctx);
		assert.strictEqual(registro().projetos.length, 0);
	});

	await test('um registro ou uma anotação estragados não param a janela', async () => {
		for (const [nome, texto] of [['desfazer', '{"ops":[{"from"'], ['desfazer', '{"ops":[{}],"projetos":[{}],"guardadas":[{}]}'], ['desfazer', '{"ops":[null],"projetos":[null],"guardadas":[null]}'],
			['andamento_9', '{"lote":"x","ops":[{"fr'], ['andamento_9', '{"ops":[null],"lote":"z","folder":"/rede/P"}'], ['andamento_9', '{"ops":[],"lote":"z"}'], ['andamento_9', 'null']]) {
			const p = cem(12, '/docs/A.aep');

			por('/userdata/O PADEIRO script/arquivista_' + nome + '.json', 'f', texto);

			const J = await janela();

			await J.load(PASTA);
			await J.rename();
			assert.deepStrictEqual([J.tela.texto, soltos(p).length, registros().length], ['12 renomeados · 2 religados no projeto', 0, 1], texto);
		}
	});

	// ---------------------------------------------------------------
	// a pasta que existe e não lista, e o After que caiu
	// ---------------------------------------------------------------

	await test('a pasta que não lista (getFiles nulo): a raiz diz o código dela; a subpasta fica vazia e o resto aparece', async () => {
		cem(3);
		por(PASTA + '/sub', 'd');
		disco.mudos.add(PASTA + '/sub');

		const list = host('filesList', { path: PASTA, sub: true });

		assert.ok(list.ok && list.data.items.length === 4, JSON.stringify(list).slice(0, 200));
		disco.mudos.add(PASTA);
		assert.ok(/^#PAD_118 - arquivos: a pasta não respondeu/.test(host('filesList', { path: PASTA }).error));
	});

	await test('o After caiu na troca só de caixa e a pasta não lista na conferência: nada quebra, e a leitura seguinte acha', async () => {
		limparDisco();
		por(PASTA + '/crt.mov', 'f');

		const p = projeto([PASTA + '/crt.mov'], '/docs/A.aep');

		cairDepois([{ id: 1, dir: '', name: 'crt', ext: 'mov', kind: 'file', to: 'Crt' }]);
		disco.mudos.add(PASTA);
		assert.ok(/^#PAD_118/.test(host('filesList', { path: PASTA }).error));
		assert.strictEqual(registros().length, 1, 'a anotação saiu sem ser conferida: ' + registros());
		disco.mudos.clear();

		const list = host('filesList', { path: PASTA }).data;

		assert.deepStrictEqual([list.undo.count, p.itens[0].file.fsName], [1, PASTA + '/Crt.mov']);
	});

	await test('o After caiu no meio do lote e a pessoa clica em Desfazer sem ler a pasta: volta o que mudou', async () => {
		const p = cem(10, '/docs/A.aep');
		const antes = foto();

		por('/rede/Q', 'd');
		por('/rede/Q/_foto 1.png', 'f');
		cairDepois([3, 8].map((n) => ({ id: n, dir: '', name: '_foto 0' + n, ext: 'png', kind: 'file', to: 'novo ' + n })));

		const back = host('filesUndo', { folder: PASTA }).data;

		assert.deepStrictEqual([back && back.count, foto(), soltos(p).length], [2, antes, 0]);
	});

	await test('o After caiu no meio do desfazer: o que já voltou conta como voltado, sem erro', async () => {
		cem(10);

		const J = await janela();

		await J.load(PASTA);
		await J.rename();
		renomearNo(new File(PASTA + '/FOTO - 03.png'), '_foto 03.png');
		await J.undo();
		assert.strictEqual(J.tela.texto.replace(/ · \d+ religados? no projeto$/, ''), '10 itens voltaram ao nome de antes');
	});

	await test('a resposta do primeiro lote se perde (nenhuma troca recebida): a janela religa assim mesmo', async () => {
		const p = cem(20);
		const J = await janela((m, a, r) => {
			const res = r();

			return m === 'filesRename' ? { ok: false, error: '#PAD_032 - o After não respondeu' } : res;
		});

		J.load(PASTA);
		await J.load(PASTA);

		const chamadas = [];
		const religar = ctx.PADX.filesReligar;

		ctx.PADX.filesReligar = (a) => { chamadas.push(a.ops.length); return religar(a); };
		try {
			await J.rename();
		} finally {
			ctx.PADX.filesReligar = religar;
		}
		assert.deepStrictEqual([chamadas, soltos(p).length], [[0], 0]);
		assert.ok(/: 10 renomeados, faltam 10 · PAD_032$/.test(J.tela.texto), J.tela.texto);
	});

	await test('a leitura de uma pasta que responde depois da seguinte não troca a lista', async () => {
		cem(5);
		por('/rede/Q', 'd');
		por('/rede/Q/_tarja.png', 'f');

		let soltar;
		const J = await janela((m, a, r) => (m === 'filesList' && a.path === PASTA ? new Promise((ok) => { soltar = () => ok(r()); }) : r()));
		const velha = J.load(PASTA);

		await J.load('/rede/Q');
		soltar();
		assert.strictEqual(await velha, null);
		assert.deepStrictEqual([J.state.path, J.state.items.length], ['/rede/Q', 1]);
	});

	await test('o erro com avisos em várias linhas mostra o código dele', async () => {
		cem(30);

		let lote = 0;
		const J = await janela((m, a, r) => (m === 'filesRename' && ++lote === 2 ? { ok: false, error: '#PAD_058 - a rede caiu\num aviso das libs' } : r()));

		await J.load(PASTA);
		await J.rename();
		assert.strictEqual(J.tela.texto, 'a rede caiu: 10 renomeados, faltam 20 · um aviso das libs · PAD_058');
	});

	await test('as idas à rede: três por arquivo e uma por lote; o religar é um passo só do Ctrl+Z', async () => {
		cem();

		const J = await janela();
		let idas = 0;

		await J.load(PASTA);
		ctx.grupos = 0;
		for (let at = 0; at < 100; at += 10) {
			disco.ops = 0;
			host('filesRename', { path: PASTA, vez: 'm', append: at > 0, restam: 90 - at, religar: false, items: J.state.items.slice(at, at + 10).map((i) => ({ id: i.id, dir: '', name: i.name, ext: i.ext, kind: i.kind, to: 'FOTO - ' + i.name.slice(-2) })) });
			idas += disco.ops;
		}
		assert.strictEqual(novos(), 100);
		assert.strictEqual(ctx.grupos, 0);
		host('filesReligar', { vez: 'm' });
		assert.strictEqual(ctx.grupos, 1);
		assert.ok(idas <= 310, idas + ' idas à rede em 100 arquivos');
	});

	for (const [modo, n] of [['limpo', 20], ['travado', 25], ['rede', 90], ['projeto', 25]]) {
		await test('ao acaso, ' + modo + ': ' + n + ' cenas', async () => {
			for (let c = 0; c < n; c++) {
				await acaso(modo, c).catch((err) => { throw new Error('cena ' + c + ': ' + err.message); });
			}
		});
	}

	console.log('');
	if (failed) {
		console.log(failed + ' de ' + (failed + passed) + ' casos falharam.');
		process.exit(1);
	}
	console.log('arquivista no host: ' + passed + ' casos passaram (host de verdade, disco e After de mentira).');
})();
