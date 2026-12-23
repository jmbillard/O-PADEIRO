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
  - dois After abertos dividem o registro, que é um só: a última renomeação;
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
const REGISTRO = '/userdata/O PADEIRO script/arquivista_desfazer.json';
const registro = () => JSON.parse((no(REGISTRO) || { data: '{}' }).data);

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

// o texto do new File e do new Folder é lido como uma URI, como no ExtendScript: 'A%20B' abre a 'A B'
const comoUri = (t) => t.replace(/(%[0-9a-f]{2})+/gi, (x) => { try { return decodeURIComponent(x); } catch (err) { return x; } });
// o caminho ao pé da letra, como o disco o entrega
const doDisco = (C, p) => new C({ fsName: p });

function classe(tipo) {
	function C(p) {
		if (!(this instanceof C)) return new C(p);
		this.fsName = (p && p.fsName ? p.fsName : comoUri(String(p))).replace(/\\/g, '/');
	}

	Object.defineProperties(C.prototype, {
		name: { get() { return encodeURI(nomeDe(this.fsName)); } }, // como no ExtendScript: o name vem codificado
		displayName: { get() { return nomeDe(this.fsName); } },
		path: { get() { return parentOf(this.fsName); } },
		parent: { get() { return doDisco(Folder, parentOf(this.fsName)); } },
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

	return [...disco.nos.values()].filter((x) => x.path !== '/' && x.path !== this.fsName && chave(parentOf(x.path)) === chave(this.fsName)).map((x) => doDisco(x.tipo === 'd' ? Folder : File, x.path));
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
		// abrir o After de novo leva mais do que os 30 s em que o outro ainda pode estar renomeando
		reabrir: () => { ctx.relogio += 60 * 1000; vm.runInContext('padFilesApp = "outro" + Math.random();', ctx); }
	};
}

const AFTER = novoAfter();
const { ctx, host } = AFTER;

// um projeto com um item por caminho; salvo: o caminho do .aep (sem ele, nunca salvo). abre na hora
let idDoItem = 0;

function projeto(caminhos, salvo, after) {
	const de = after || AFTER;
	const itens = caminhos.map((p) => Object.assign(new de.ctx.FootageItem(), { id: ++idDoItem, name: nomeDe(p), file: doDisco(File, p), alvo: (no(p) || {}).id, mainSource: { isStill: true }, trocas: 0, replace(f) { if (this.recusa) throw new Error('recusou'); this.file = f; this.trocas++; } }));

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

	vm.runInNewContext(PAINEL, Object.assign({ window, console, setTimeout: () => 1, clearTimeout() { }, document: { getElementById: $, querySelectorAll: () => [], activeElement: null }, localStorage: { getItem: () => null, setItem() { } } }, window));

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

// o After cai no meio: depois da primeira gravação do registro (a anotação do lote, ou do desfazer), nenhuma outra acontece
function cair(fazer) {
	vm.runInContext('var gravarAntes = padFilesGravar, vezes = 0; padFilesGravar = function (d) { if (vezes++) throw new Error("caiu"); gravarAntes(d); };', ctx);
	fazer();
	vm.runInContext('padFilesGravar = gravarAntes;', ctx);
	AFTER.reabrir();
}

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

	diz(!soltos(p).length || /PAD_19[01]/.test(dito), soltos(p).length + ' item(ns) sem arquivo, e a tela não diz:');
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
		const terminou = !J.state.vez;
		const agora = foto();

		await J.rename();
		if (terminou && foto() !== agora) alvoDoDesfazer = agora;
		diz(!soltos(p).length, 'item sem arquivo depois de continuar (' + J.tela.texto + '):');
	}
	if (J.state.undo) await J.undo();
	diz(foto() === alvoDoDesfazer, 'o desfazer não devolveu tudo (' + J.tela.texto + '):');
	diz(!soltos(p).length, 'item sem arquivo depois de desfazer (' + J.tela.texto + '):');
	// o item cujo arquivo foi apagado continua anotado quando o desfazer volta só a segunda
	diz(!J.state.undo && (alvoDoDesfazer !== antes || !(registro().religar || []).length), 'o registro ficou com o que não falta:')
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
		await J.rename();
		assert.ok(/^o After não respondeu: 30 renomeados, faltam 70 · PAD_032$/.test(J.tela.texto), J.tela.texto);
		assert.deepStrictEqual([novos(), soltos(p).length, J.botao()], [30, 0, 70]);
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
		cair(() => host('filesRename', { path: PASTA, items: itens, vez: 'x', religar: false }));
		assert.ok(no(PASTA + '/A 2/B 2/FOTO 1.png') && no(PASTA + '/A 2/SEQ_0004.png') && soltos(p).length === 7, nomes().join(', '));
		assert.ok(/PAD_190/.test(host('filesStart').data.aviso));

		const list = host('filesList', { path: PASTA }).data;

		assert.deepStrictEqual([list.religados, list.aviso, list.undo.count, soltos(p).length], [7, '', 7, 0]);

		const back = host('filesUndo').data;

		assert.deepStrictEqual([back.count, back.errors.length, foto().replace('Caixa', 'CAIXA'), soltos(p).length], [7, 0, antes, 0]);
	});

	await test('desfazer com outro projeto aberto: o que usava os arquivos fica por religar, e a tela diz qual', async () => {
		const a = cem(20, '/docs/A.aep');
		const J = await janela();

		await J.load(PASTA);
		await J.rename();
		projeto([], '/docs/B.aep');
		await J.undo();
		assert.ok(/^20 itens voltaram .* o A\.aep pode ter itens por religar.* · PAD_191$/.test(J.tela.texto), J.tela.texto);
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
		assert.ok(/^0 renomeados · 1 não mudou: _seq\.png \(não foi possível renomear .* · PAD_192$/.test(J.tela.texto), J.tela.texto);
		assert.strictEqual(foto(), antes);
		// solto o quadro: a sequência inteira é um item, também no desfazer
		disco.presos.clear();
		await J.rename();
		assert.strictEqual(J.state.undo.count, 1);
		await J.undo();
		assert.ok(/^1 item voltou/.test(J.tela.texto), J.tela.texto);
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

	await test('a pasta que não responde é perguntada uma vez, não uma por item', async () => {
		limparDisco();
		por(PASTA + '/a', 'd');
		for (let i = 0; i < 40; i++) por(PASTA + '/a/' + i + '.mov', 'f');

		projeto(naRede().filter((n) => n.tipo === 'f').map((n) => n.path), '/docs/A.aep');

		const res = host('filesRename', { path: PASTA, items: [{ id: 1, dir: '', name: 'a', ext: '', kind: 'folder', to: 'b' }], vez: 'v', religar: false });

		assert.ok(res.ok, res.error);
		disco.fora = true;
		disco.ops = 0;
		assert.strictEqual(/^#PAD_190 - 40 itens/.test(host('filesReligar', { vez: 'v' }).data.warnings[0]), true);
		assert.ok(disco.ops <= 5, disco.ops + ' idas à rede');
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
		cair(() => host('filesRename', { path: PASTA, items: itens, vez: 'x', religar: false }));
	};

	await test('outro projeto aberto no meio dos lotes: não mexe no que não falta nele, a tela diz, e o de antes é religado quando voltar', async () => {
		for (const n of [0, 1, 3]) {
			const a = cem(30, '/docs/A.aep');

			por('/docs/outro.png', 'f');

			const b = projeto(['/docs/outro.png'], '/docs/B.aep');

			abrir(a);

			const J = await janela(noLote(n, () => abrir(b)));

			await J.load(PASTA);
			if (!n) abrir(b); // entre ler a pasta e confirmar
			await J.rename();
			assert.ok(/^30 renomeados · o A\.aep pode ter itens por religar: abra ele .*\/rede\/P · PAD_191$/.test(J.tela.texto), J.tela.texto);
			assert.strictEqual(b.itens[0].trocas, 0);
			assert.ok(/PAD_191$/.test((await janela()).tela.texto), 'a janela aberta de novo não diz');
			abrir(a);
			await J.load(PASTA);
			assert.ok(/^\d itens religados/.test(J.tela.texto), J.tela.texto);
			assert.strictEqual(soltos(a).length, 0);
			assert.strictEqual((await janela()).tela.texto.indexOf('PAD_'), -1, 'continua dizendo');
		}
	});

	await test('um nome que passa de um arquivo para outro (b → c, a → b): na hora, os dois acertam, na ida e no desfazer', async () => {
		limparDisco();
		['a', 'b'].forEach((n) => por(PASTA + '/' + n + '.png', 'f'));

		const p = projeto([PASTA + '/a.png', PASTA + '/b.png'], '/docs/A.aep');
		const antes = foto();
		const trocar = (religar) => host('filesRename', { path: PASTA, vez: 'v', religar, items: [['b', 'c'], ['a', 'b']].map((n, i) => ({ id: i, dir: '', name: n[0], ext: 'png', kind: 'file', to: n[1] })) }).data;
		const res = trocar();

		assert.deepStrictEqual([res.religados, res.warnings, soltos(p).length], [2, [], 0]);

		const back = host('filesUndo').data;

		assert.deepStrictEqual([back.religados, back.warnings, soltos(p).length, foto()], [2, [], 0, antes]);

		// a janela fechou antes de religar: o religar atrasado não toca o item que abre, e diz
		trocar(false);

		const list = host('filesList', { path: PASTA }).data;

		assert.deepStrictEqual([p.itens[0].file.fsName, p.itens[1].file.fsName], [PASTA + '/b.png', PASTA + '/b.png']);
		assert.ok(/^#PAD_190 - confira no projeto: b\.png abre, mas o nome já foi de outro arquivo/.test(list.aviso), list.aviso);
	});

	await test('com trocas de antes por religar, continuar e desfazer não tocam o arquivo importado com o nome de antes', async () => {
		const trocar = (de, para, religar) => host('filesRename', { path: PASTA, vez: 'v', religar, items: [{ id: 1, dir: '', name: de, ext: 'png', kind: 'file', to: para }] }).data;

		for (const acao of [() => trocar('x', 'y'), () => host('filesUndo').data]) {
			limparDisco();
			['a', 'x'].forEach((n) => por(PASTA + '/' + n + '.png', 'f'));
			projeto([PASTA + '/a.png'], '/docs/A.aep');
			trocar('a', 'b', false); // a janela fechou antes de religar
			por(PASTA + '/a.png', 'f');

			const p = projeto([PASTA + '/a.png'], '/docs/A.aep');

			acao();
			assert.deepStrictEqual([p.itens[0].trocas, soltos(p).length], [0, 0]);
		}
	});

	await test('a cadeia desfeita com trocas por religar: o item que pode estar no arquivo do outro é dito', async () => {
		limparDisco();
		['a', 'b'].forEach((n) => por(PASTA + '/' + n + '.png', 'f'));

		const p = projeto([PASTA + '/a.png'], '/docs/A.aep');

		host('filesRename', { path: PASTA, vez: 'v', religar: false, items: [['b', 'c'], ['a', 'b']].map((n, i) => ({ id: i, dir: '', name: n[0], ext: 'png', kind: 'file', to: n[1] })) });
		p.itens[0].file = new File(PASTA + '/b.png'); // religado à mão
		assert.ok(/^#PAD_190 - confira no projeto: a\.png abre/.test(host('filesUndo').data.warnings[0]));
	});

	await test('parar, dar a outro arquivo o nome que vagou, continuar e desfazer: cada item no arquivo dele', async () => {
		cem(12);
		por(PASTA + '/zz.png', 'f');

		const p = projeto([PASTA + '/_foto 00.png', PASTA + '/zz.png'], '/docs/A.aep');
		const antes = foto();
		const J = await janela(noLote(1, () => J.parar()));

		await J.load(PASTA);
		await J.rename();
		assert.ok(/^parado/.test(J.tela.texto), J.tela.texto);
		J.state.items.find((i) => /^zz$/i.test(i.name)).custom = '_foto 00';
		await J.rename();
		assert.deepStrictEqual([!!no(PASTA + '/_foto 00.png'), soltos(p).length], [true, 0], J.tela.texto);
		await J.undo();
		assert.deepStrictEqual([foto(), soltos(p).length], [antes, 0], J.tela.texto);
	});

	await test('o confira no projeto que o religar disse continua na tela depois de reler a pasta', async () => {
		cem(3);

		const J = await janela((m, a, r) => {
			const res = r();

			if (m === 'filesReligar') res.data.warnings = ['#PAD_190 - confira no projeto: b.png abre, mas o nome já foi de outro arquivo.'];

			return res;
		});

		await J.load(PASTA);
		await J.rename();
		assert.ok(/confira no projeto: b\.png .*PAD_190$/.test(J.tela.texto), J.tela.texto);
	});

	await test('o que falta religar só é dito a quem interessa: não ao outro After no meio, nem do projeto que não usa os arquivos', async () => {
		const outro = novoAfter();

		cem(30, '/docs/A.aep');
		projeto([], '/docs/B.aep', outro);

		const vistos = [];
		const J = await janela((m, a, r) => {
			const res = r();

			if (m === 'filesRename') vistos.push(outro.host('filesStart').data.aviso);

			return res;
		});

		await J.load(PASTA);
		await J.rename();
		assert.deepStrictEqual(vistos, ['', '', '']);

		cem(3);
		projeto([], '/docs/A.aep');

		const K = await janela((m, a, r) => {
			if (m === 'filesReligar') projeto([], '/docs/B.aep');

			return r();
		});

		await K.load(PASTA);
		await K.rename();
		assert.strictEqual(K.tela.texto, '3 renomeados');
	});

	await test('só a caixa muda: o item é religado, mesmo abrindo', async () => {
		limparDisco();
		por(PASTA + '/crt.mov', 'f');

		const p = projeto([PASTA + '/crt.mov'], '/docs/A.aep');

		host('filesRename', { path: PASTA, vez: 'v', items: [{ id: 1, dir: '', name: 'crt', ext: 'mov', kind: 'file', to: 'CRT' }] });
		assert.strictEqual(p.itens[0].file.fsName, PASTA + '/CRT.mov');
	});

	await test('o item que o After recusa trocar fica por religar, e a leitura seguinte tenta de novo', async () => {
		const p = cem(10, '/docs/A.aep');
		const J = await janela();

		p.itens[0].recusa = true;
		await J.load(PASTA);
		await J.rename();
		assert.ok(/1 item do projeto ficou por religar \(_foto 00\.png\).*PAD_190$/.test(J.tela.texto), J.tela.texto);
		p.itens[0].recusa = false;
		await J.load(PASTA);
		assert.ok(/^1 item religado/.test(J.tela.texto), J.tela.texto);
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

	await test('o registro é um só: a renomeação seguinte substitui a de antes, e voltar à pasta de antes não a oferece', async () => {
		cem(12, '/docs/A.aep');
		por('/rede/Q', 'd');
		por('/rede/Q/_foto 1.png', 'f');

		const J = await janela();

		await J.load(PASTA);
		await J.rename();
		await J.load('/rede/Q');
		await J.rename();
		await J.load(PASTA);
		assert.deepStrictEqual([J.state.undo.count, J.state.undo.folder], [1, '/rede/Q']);
	});

	await test('um lote em que nada muda não apaga o registro da renomeação de antes', async () => {
		cem(3);

		const J = await janela();

		await J.load(PASTA);
		await J.rename();
		por(PASTA + '/_foto 50.png', 'f');
		disco.presos.add(no(PASTA + '/_foto 50.png').id);
		await J.load(PASTA);
		await J.rename();
		assert.strictEqual(J.state.undo.count, 3);
		await J.undo();
		assert.strictEqual(novos(), 0);
	});

	await test('dois After: na mesma pasta os lotes se somam; em pastas diferentes, vale a última', async () => {
		for (const outra of [PASTA, '/rede/Q']) {
			const outro = novoAfter();
			const a = cem(20, '/docs/A.aep');

			if (outra !== PASTA) por(outra, 'd');
			for (let i = 0; i < 20; i++) por(outra + '/_tarja ' + dois(i) + '.png', 'f');

			const b = projeto([outra + '/_tarja 00.png', outra + '/_tarja 15.png'], '/docs/B.aep', outro);
			const J = await janela();
			const K = await janela(null, outro);

			await J.load(PASTA);
			await K.load(outra);
			J.state.items.forEach((i) => { i.on = /foto/.test(i.name); });
			K.state.items.forEach((i) => { i.on = /tarja/.test(i.name); });
			await Promise.all([J.rename(), K.rename()]);
			assert.ok(/^20 renomeados · 3 religados/.test(J.tela.texto) && /^20 renomeados · 2 religados/.test(K.tela.texto), J.tela.texto + ' | ' + K.tela.texto);
			assert.deepStrictEqual([soltos(a).length, soltos(b).length], [0, 0]);
			if (outra === PASTA) {
				// o primeiro lote de quem começou depois substitui o do outro; dali em diante, somam
				await J.undo();
				assert.strictEqual(naRede().filter((n) => /\/_/.test(n.path)).length, 30, J.tela.texto);
			}
		}
	});


	await test('a pasta não responde quando a leitura vai conferir o lote que caiu: ele continua anotado', async () => {
		const p = cem(10, '/docs/A.aep');

		por('/docs/outra', 'd');
		cairDepois([0, 8].map((n) => ({ id: n, dir: '', name: '_foto 0' + n, ext: 'png', kind: 'file', to: 'novo ' + n })));
		disco.fora = true;
		assert.ok(/PAD_190/.test(host('filesList', { path: '/docs/outra' }).data.aviso));
		disco.fora = false;

		const list = host('filesList', { path: PASTA }).data;

		assert.deepStrictEqual([list.religados, list.undo.count, soltos(p).length], [2, 2, 0]);
	});

	await test('o After cai numa cadeia (b → c, a → b) e a rede cai em qualquer ponto da conferência: nenhuma troca se perde', async () => {
		for (let k = 0; k < 14; k++) {
			limparDisco();
			['a', 'b'].forEach((n) => por(PASTA + '/' + n + '.png', 'f'));
			projeto([], '/docs/A.aep');

			const antes = foto();

			cair(() => host('filesRename', { path: PASTA, vez: 'v', items: [['b', 'c'], ['a', 'b']].map((n, i) => ({ id: i, dir: '', name: n[0], ext: 'png', kind: 'file', to: n[1] })) }));
			disco.ops = 0;
			disco.cai = k;
			host('filesList', { path: PASTA });
			redeVoltou();
			host('filesList', { path: PASTA });
			assert.strictEqual(host('filesUndo').data.count, 2, 'caiu em ' + k);
			assert.strictEqual(foto(), antes, 'caiu em ' + k);
		}
	});

	await test('a rede cai na hora da troca: não é arquivo em uso; e o lote de outra pasta nunca se junta', async () => {
		cem(2);
		por('/rede/Q', 'd');
		por('/rede/Q/x.png', 'f');

		const item = (name, to) => [{ id: 1, dir: '', name, ext: 'png', kind: 'file', to }];

		host('filesRename', { path: PASTA, vez: 'v', items: item('_foto 00', 'y') });
		assert.strictEqual(host('filesRename', { path: '/rede/Q', vez: 'w', append: true, items: item('x', 'z') }).data.undo.count, 1);
		disco.aoTrocar = (p) => { if (/_foto/.test(p)) disco.fora = true; };

		const res = host('filesRename', { path: PASTA, vez: 'u', items: item('_foto 01', 'w') }).data;

		disco.aoTrocar = null;
		redeVoltou();
		assert.strictEqual(res.errors[0] && res.errors[0].error, 'a pasta não respondeu', JSON.stringify(res));
	});

	await test('o desfazer que não grava o registro avisa', async () => {
		cem(2);
		host('filesRename', { path: PASTA, vez: 'v', items: [{ id: 1, dir: '', name: '_foto 00', ext: 'png', kind: 'file', to: 'y' }] });
		vm.runInContext('var gravarAntes = padFilesGravar; padFilesGravar = function () { throw new Error("cheio"); };', ctx);

		const back = host('filesUndo').data;

		vm.runInContext('padFilesGravar = gravarAntes;', ctx);
		assert.ok(back.count === 1 && /^#PAD_172/.test(back.warnings[0]), JSON.stringify(back.warnings));
	});

	await test('o desfazer: o que não está mais na pasta ficou faltando, mesmo com um arquivo novo com o nome de antes; ele não é tocado', async () => {
		cem(3);

		const J = await janela();

		await J.load(PASTA);
		await J.rename();
		renomearNo(new File(PASTA + '/FOTO - 01.png'), 'final.png');

		const novo = por(PASTA + '/_foto 01.png', 'f').id;

		await J.undo();
		assert.ok(/^2 itens voltaram ao nome de antes .*· 1 ficou faltando \(FOTO - 01\.png: não está mais na pasta\).*PAD_192$/.test(J.tela.texto), J.tela.texto);
		assert.deepStrictEqual([no(PASTA + '/_foto 01.png').id, !!no(PASTA + '/final.png'), J.state.undo.count], [novo, true, 1]);
	});

	await test('o After cai no meio do desfazer: a janela diz, e desfazer de novo termina, sem dar por faltando o que já voltou', async () => {
		const p = cem(20, '/docs/A.aep');
		const antes = foto();
		const J = await janela();

		await J.load(PASTA);
		await J.rename();

		let troca = 0;

		cair(() => {
			disco.aoTrocar = () => { if (++troca > 12) throw new Error('caiu'); };
			host('filesUndo');
			disco.aoTrocar = null;
		});

		const K = await janela();

		assert.ok(/o desfazer de antes parou no meio: desfaça de novo para terminar · PAD_190$/.test(K.tela.texto), K.tela.texto);
		await K.undo();
		assert.ok(/^20 itens voltaram/.test(K.tela.texto) && !/PAD_/.test(K.tela.texto), K.tela.texto);
		assert.deepStrictEqual([foto(), soltos(p).length], [antes, 0]);
	});

	await test('outro After no meio do desfazer: a janela deste não convida a desfazer junto; depois dos 30 s, sim', async () => {
		const outro = novoAfter();
		const vistos = [];

		outro.ctx.relogio = ctx.relogio; // a mesma hora nos dois

		// quem desfaz e quem abre a janela no meio: o que renomeou e o outro, e ao contrário
		for (const [desfaz, abre] of [[AFTER, outro], [outro, AFTER]]) {
			limparDisco();
			[1, 2, 3].forEach((n) => por(PASTA + '/crt_' + n + '.mov', 'f'));
			projeto([], '/docs/A.aep');
			projeto([], '/docs/A.aep', outro);
			host('filesRename', { path: PASTA, vez: 'v', items: [1, 2, 3].map((n) => ({ id: n, dir: '', name: 'crt_' + n, ext: 'mov', kind: 'file', to: 'novo ' + n })) });
			assert.strictEqual(registro().ops.length, 3);

			// a renomeação foi há mais de 30 s: o que conta é a hora do desfazer
			const antes = JSON.parse(no(REGISTRO).data);

			no(REGISTRO).data = JSON.stringify(Object.assign(antes, { when: antes.when - 60 * 1000 }));

			let troca = 0;

			disco.aoTrocar = (de) => {
				if (!de.startsWith(PASTA)) return;
				if (++troca === 3) throw new Error('caiu');
				vistos.push(abre.host('filesStart').data.aviso);
			};
			desfaz.host('filesUndo');
			disco.aoTrocar = null;
			assert.ok(/desfaça de novo para terminar/.test(desfaz.host('filesStart').data.aviso));

			no(REGISTRO).data = JSON.stringify(Object.assign(registro(), { when: registro().when - 31 * 1000 }));
			assert.ok(/desfaça de novo para terminar/.test(abre.host('filesStart').data.aviso));
		}
		assert.deepStrictEqual(vistos, ['', '', '', '']);
	});

	await test('o desfazer da renomeação de outro After: o que ele deixa por religar é dito aqui', async () => {
		const outro = novoAfter();

		limparDisco();
		por(PASTA + '/a.mov', 'f');
		projeto([PASTA + '/a.mov'], '/docs/A.aep', outro);
		outro.host('filesRename', { path: PASTA, vez: 'v', items: [{ id: 1, dir: '', name: 'a', ext: 'mov', kind: 'file', to: 'b' }] });

		const p = projeto([PASTA + '/b.mov'], '/docs/A.aep');

		p.itens[0].recusa = true;
		host('filesUndo');
		assert.ok(/PAD_190 - a renomeação de antes/.test(host('filesStart').data.aviso), host('filesStart').data.aviso);
	});

	await test('outro projeto aberto antes de religar: o item que abre nele não é trocado', async () => {
		limparDisco();
		por(PASTA + '/a.mov', 'f');
		projeto([PASTA + '/a.mov'], '/docs/A.aep');

		const ops = host('filesRename', { path: PASTA, vez: 'v', religar: false, items: [{ id: 1, dir: '', name: 'a', ext: 'mov', kind: 'file', to: 'b' }] }).data.ops;

		por(PASTA + '/a.mov', 'f'); // um arquivo novo com o nome de antes, usado pelo outro projeto

		const p = projeto([PASTA + '/a.mov'], '/docs/B.aep');

		host('filesReligar', { vez: 'v', ops });
		assert.deepStrictEqual([p.itens[0].file.fsName, p.itens[0].trocas], [PASTA + '/a.mov', 0]);
	});

	for (const meio of ['parar', 'cai', 'rede', 'desfazer cai']) {
		await test('a pasta A%20B com a A B ao lado (' + meio + '): renomear, religar e desfazer não tocam na vizinha', async () => {
			const AQUI = PASTA + '/A%20B';
			const VIZINHA = PASTA + '/A B';
			const daVizinha = () => [...disco.nos.values()].filter((n) => n.path.startsWith(VIZINHA)).map((n) => n.id + '=' + n.path + n.data).sort().join('\n');

			limparDisco();
			// os mesmos nomes nas duas; dentro da A%20B, também a pasta e o arquivo com o par decodificado ao lado
			[AQUI, VIZINHA].forEach((d) => {
				por(d, 'd');
				['/_cenas%20x', '/_cenas x'].forEach((s) => { por(d + s, 'd'); por(d + s + '/_foto.png', 'f'); });
				['/_x%41.mov', '/_xA.mov', '/crt.mov'].forEach((f) => por(d + f, 'f'));
				for (let i = 1; i < 5; i++) por(d + '/_seq%20_000' + i + '.png', 'f');
				for (let i = 0; i < 15; i++) por(d + '/_foto ' + dois(i) + '.png', 'f');
			});

			const p = projeto(naRede().filter((n) => n.tipo === 'f').map((n) => n.path), '/docs/A.aep');
			const vizinhos = p.itens.filter((i) => i.file.fsName.startsWith(VIZINHA));
			const [antes, vizinha] = [foto(), daVizinha()];
			const tocados = [];
			const intacta = () => {
				assert.strictEqual(daVizinha(), vizinha);
				assert.deepStrictEqual([tocados, vizinhos.filter((i) => i.trocas).length], [[], 0]);
			};
			const vigiar = () => { disco.aoTrocar = (de) => { if (de.startsWith(VIZINHA)) tocados.push(de); }; };
			let lote = 0;
			const J = await janela((m, a, r) => {
				if (m === 'filesRename' && ++lote === 2 && meio === 'parar') J.parar();
				if (m === 'filesRename' && lote === 2 && meio === 'rede') { disco.cai = disco.ops + 12; disco.volta = disco.cai + 60; }
				if (m === 'filesRename' && lote === 2 && meio === 'cai') { cair(r); throw new Error('caiu'); }

				return r();
			});

			vigiar();
			await J.load(AQUI);
			assert.strictEqual(J.state.items.length, 23);
			assert.ok(J.state.items.every((i) => i.use), 'em uso: ' + J.state.items.filter((i) => !i.use).map((i) => i.name));
			J.item('crt').custom = 'CRT';
			await J.rename();
			intacta();
			redeVoltou();
			await J.load(AQUI);
			intacta();
			assert.strictEqual(soltos(p).length, 0);
			if (J.state.meio && J.botao()) await J.rename();
			intacta();
			assert.strictEqual(soltos(p).length, 0);

			// sem rede, ou com ela caindo em qualquer ponto da leitura: a pasta que se diz (e que a janela guarda) é esta
			for (let k = 1; k < 12; k++) {
				disco.cai = disco.ops + k;

				const lida = host('filesList', { path: AQUI });

				if (lida.ok) assert.strictEqual(lida.data.path, AQUI);
				assert.strictEqual(host('filesStart').data.undo.folder, AQUI);
				redeVoltou();
			}

			if (meio === 'desfazer cai') {
				let troca = 0;

				cair(() => {
					disco.aoTrocar = () => { if (++troca > 12) throw new Error('caiu'); };
					host('filesUndo');
				});
				vigiar();
				intacta();
			}
			for (let v = 0; v < 3 && registro().ops && registro().ops.length; v++) await J.undo();
			intacta();
			assert.strictEqual(soltos(p).length, 0);
			if (meio === 'desfazer cai') assert.strictEqual(foto(), antes);

			// a A%20B saiu do lugar depois de lida: não é a vizinha que muda
			await J.load(AQUI);
			[...disco.nos.keys()].filter((k) => k.startsWith(chave(AQUI))).forEach((k) => disco.nos.delete(k));
			await J.rename();
			assert.ok(/a pasta não foi encontrada: .*A%20B.* · PAD_118$/.test(J.tela.texto), J.tela.texto);
			intacta();
		});
	}

	await test('o After cai no lote na A%20B, sem a A B ao lado: a leitura seguinte acha o que mudou, religa e deixa desfazer', async () => {
		const AQUI = PASTA + '/A%20B';

		limparDisco();
		por(AQUI, 'd');
		por(AQUI + '/a.mov', 'f');

		const p = projeto([AQUI + '/a.mov'], '/docs/A.aep');
		const antes = foto();

		cair(() => host('filesRename', { path: AQUI, vez: 'v', religar: false, items: [{ id: 1, dir: '', name: 'a', ext: 'mov', kind: 'file', to: 'b' }] }));
		assert.ok(no(AQUI + '/b.mov') && registro().previstas.length === 1);

		const lida = host('filesList', { path: AQUI }).data;

		assert.deepStrictEqual([lida.religados, lida.aviso, lida.undo && lida.undo.count, soltos(p).length], [1, '', 1, 0]);
		host('filesUndo');
		assert.deepStrictEqual([foto(), soltos(p).length], [antes, 0]);
	});

	await test('o registro que não grava: avisa com o código, e o projeto é religado inteiro', async () => {
		const p = cem(20, '/docs/A.aep');
		const J = await janela();

		await J.load(PASTA);
		vm.runInContext('var gravarAntes = padFilesGravar; padFilesGravar = function () { throw new Error("cheio"); };', ctx);
		await J.rename();
		vm.runInContext('padFilesGravar = gravarAntes;', ctx);
		assert.ok(/^20 renomeados · 3 religados no projeto · arquivos: o registro .* não pôde ser gravado.* · PAD_172$/.test(J.tela.texto), J.tela.texto);
		assert.strictEqual(soltos(p).length, 0);
	});

	await test('um registro estragado não para a janela', async () => {
		for (const [nome, texto] of [['desfazer', '{"ops":[{"from"'], ['desfazer', 'null'], ['desfazer', '[]'], ['desfazer', '{"ops":7}'], ['desfazer', '{"ops":[],"religar":3}']]) {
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

	await test('o After caiu no meio do lote e a pessoa clica em Desfazer sem ler a pasta: volta o que mudou', async () => {
		const p = cem(10, '/docs/A.aep');
		const antes = foto();

		por('/rede/Q', 'd');
		por('/rede/Q/_foto 1.png', 'f');
		cairDepois([3, 8].map((n) => ({ id: n, dir: '', name: '_foto 0' + n, ext: 'png', kind: 'file', to: 'novo ' + n })));

		const back = host('filesUndo', { folder: PASTA }).data;

		assert.deepStrictEqual([back && back.count, foto(), soltos(p).length], [2, antes, 0]);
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

	await test('o erro com avisos em várias linhas mostra o código dele', async () => {
		cem(30);

		let lote = 0;
		const J = await janela((m, a, r) => (m === 'filesRename' && ++lote === 2 ? { ok: false, error: '#PAD_058 - a rede caiu\num aviso das libs' } : r()));

		await J.load(PASTA);
		await J.rename();
		assert.strictEqual(J.tela.texto, 'a rede caiu · um aviso das libs: 10 renomeados, faltam 20 · PAD_058');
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
