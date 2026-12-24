#!/usr/bin/env node
/*

---------------------------------------------------------------
> O PADEIRO — o teste do coletar e do migrar em passos (outro projeto aberto no meio, e o desfazer da migração)
---------------------------------------------------------------

Carrega a cadeia do host/index.jsx num contexto à parte (vm), com um disco na memória (o conteúdo e a data de cada
arquivo) e um After com projetos que abrem, fecham e salvam: ao trocar de projeto, os itens do que saiu morrem (ler
um deles dá erro, como no After). Roda os fluxos pelo PADX_call, um passo por vez, como o painel, e confere:

- a guarda do projeto (padGuardarProjeto, padMesmoProjeto): outro projeto aberto entre os passos é recusado
  (#PAD_160) sem mexer nele, no coletar, no migrar, na leitura e no religar dos outros projetos e no Salvar d'O
  PROJETISTA; o primeiro salvar, o Salvar como e o caminho com o sufixo do volume (VFX-1) continuam passando;
- o coletar: duas sequências (ou dois arquivos) de mesmo nome e conteúdo diferente não se misturam;
- o desfazer da migração: recusa com outro .aep aberto (#PAD_161); nunca apaga a cópia editada nem o projeto salvo
  depois; devolve o que a queda no meio de um lote deixou; tenta de novo só o que não voltou; lê os registros antigos;
- as duas versões do padeiro na mesma pasta: o registro desta lido com as regras da de antes, e o da de antes por esta;
- a leitura que volta vazia, o arquivo que só não respondeu e o disco que diferencia maiúsculas e acentos;
- os itens que o After não religou aparecem na resposta;
- as idas à rede (contadas, nunca o tempo): o que os relógios das janelas perguntam, e que a informação não fica velha;
- o host recarregado no meio não perde o fluxo em andamento;
- as quedas: em cenas sorteadas (as sementes são fixas), o After cai numa escrita qualquer do migrar ou do desfazer, e o
  desfazer de depois devolve tudo, sem perder nenhum conteúdo nem deixar item sem arquivo.

Roda em Node, sem dependências, sem navegador e sem After: não é teste no After de verdade.

uso: node extension/scripts/test-coletar-e-migrar.js   (sai com 1 se algum caso falhar)

*/

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const HOST = path.resolve(__dirname, '..', 'host');

let failed = 0;
let passed = 0;

function test(name, fn) {
	try {
		reset();
		fn();
		passed++;
		console.log('✓ ' + name);
	} catch (err) {
		failed++;
		console.log('✗ ' + name + '\n    ' + String(err && err.stack ? err.stack.split('\n').slice(0, 4).join('\n') : err).split('\n').join('\n    '));
	}
}

function ok(cond, msg) {
	if (!cond) throw new Error(msg);
}

function eq(got, want, msg) {
	const a = JSON.stringify(got);
	const b = JSON.stringify(want);

	if (a !== b) throw new Error((msg ? msg + ': ' : '') + 'veio ' + a + ', esperado ' + b);
}

function readSource(file) {
	const buf = fs.readFileSync(file);
	const text = buf[0] === 0xff && buf[1] === 0xfe ? buf.toString('utf16le') : buf.toString('utf8');

	return text.replace(/^\ufeff/, '');
}

// ---------------------------------------------------------------
// o disco de mentira
// ---------------------------------------------------------------

// queda: a escrita número tal derruba o After (nada mais vai ao disco até o reabrir); bytes: quantos foram lidos;
// vazia: a leitura destes volta vazia, com o tamanho certo; some: estes não respondem ao exists (a pasta ainda os mostra)
const disk = { files: {}, folders: {}, clock: 0, refuse: null, queda: 0, escritas: 0, caiu: false, bytes: 0, corta: null, vazia: null, some: null };

// as idas à rede (/Volumes/…): lista: cada uma; lenta: quanto cada uma demora, em ms (o relógio do host anda); fora: o
// servidor que não responde; agora: quanto o relógio do host já andou
const rede = { lista: [], lenta: 0, fora: false, agora: 0 };

// → o servidor respondeu?
function ida(op, p) {
	if (!/^\/Volumes\//.test(p)) return true;
	rede.lista.push(op + ' ' + p);
	rede.agora += rede.lenta;

	return !rede.fora;
}

// as idas de uma função
function idas(fn) {
	rede.lista = [];
	fn();

	return rede.lista.length;
}

// cada escrita no disco passa por aqui
function escrita() {
	if (disk.caiu || (disk.queda && ++disk.escritas === disk.queda)) {
		disk.caiu = true;
		throw new Error('queda');
	}
}

function parentOf(p) {
	return String(p).replace(/\/[^\/]*$/, '') || '/';
}

// /Volumes/VFX-1 é o mesmo compartilhamento que /Volumes/VFX, montado de novo
function norm(p) {
	return String(p && p.fsName ? p.fsName : p).replace(/\/+$/, '');
}

// o texto do new File, do new Folder e do copy é lido como uma URI, como no ExtendScript: 'A%20B' abre a 'A B'. o caminho
// ao pé da letra vai num { fsName }
function uri(p) {
	return typeof p === 'string' ? p.replace(/(%[0-9a-f]{2})+/gi, function (t) { try { return decodeURIComponent(t); } catch (err) { return t; } }) : p;
}

function real(p) {
	return norm(p).replace(/^\/Volumes\/VFX-1(?=\/|$)/, '/Volumes/VFX');
}

function mk(p) {
	for (let f = real(p); f && f !== '/'; f = parentOf(f)) disk.folders[f] = true;
	disk.folders['/'] = true;
}

function put(p, data) {
	mk(parentOf(p));
	disk.files[real(p)] = { data: data, mtime: disk.clock };
}

function has(p) {
	return Object.prototype.hasOwnProperty.call(disk.files, real(p));
}

function read(p) {
	return has(p) ? disk.files[real(p)].data : null;
}

// os arquivos de uma pasta (para dentro), pelo caminho relativo a ela
function tree(root) {
	return Object.keys(disk.files).filter(function (f) { return f.indexOf(root + '/') === 0; }).map(function (f) { return f.slice(root.length + 1); }).sort();
}

function File(p) {
	if (!(this instanceof File)) return new File(p);
	this.fsName = norm(uri(p));
	this.name = encodeURIComponent(this.fsName.replace(/.*\//, '')); // o & e o # também (%26, %23)
	this.displayName = decodeURIComponent(this.name);
	this.path = parentOf(this.fsName);
	this.encoding = 'UTF-8';
}
Object.defineProperty(File.prototype, 'exists', { get() { return ida('exists', this.fsName) && has(this.fsName) && !(disk.some && disk.some.test(this.fsName)); } });
Object.defineProperty(File.prototype, 'parent', { get() { return new Folder({ fsName: this.path }); } });
Object.defineProperty(File.prototype, 'modified', { get() { return ida('modified', this.fsName) ? new Date(has(this.fsName) ? disk.files[real(this.fsName)].mtime : 0) : null; } });
Object.defineProperty(File.prototype, 'length', { configurable: true, get() { ida('length', this.fsName); return (read(this.fsName) || '').length; } });
File.prototype.open = function (mode) {
	this.mode = null;
	this.pos = 0;
	if (mode === 'r') return this.exists;
	if (disk.refuse && disk.refuse.test(this.fsName)) return false;
	escrita();
	if (mode === 'w' || !this.exists) put(this.fsName, '');
	this.mode = mode;

	return true;
};
File.prototype.seek = function (pos) { this.pos = pos; return true; };
File.prototype.read = function (n) {
	const data = read(this.fsName) || '';
	const from = this.pos || 0;
	const out = disk.vazia && disk.vazia.test(this.fsName) ? '' : n === undefined ? data.slice(from) : data.slice(from, from + n);

	this.pos = from + out.length;
	disk.bytes += out.length;

	return out;
};
File.prototype.write = function (t) {
	if (!this.mode) return false;
	escrita();
	put(this.fsName, read(this.fsName) + t);

	return true;
};
File.prototype.writeln = function (t) { return this.write(t + '\n'); };
File.prototype.close = function () { this.mode = null; return true; };
File.prototype.remove = function () {
	if (!this.exists || (disk.refuse && disk.refuse.test(this.fsName))) return false;
	escrita();
	delete disk.files[real(this.fsName)];

	return true;
};
File.prototype.copy = function (dest) {
	const to = norm(uri(dest));

	if (!this.exists || !disk.folders[real(parentOf(to))] || (disk.refuse && disk.refuse.test(to))) return false;
	escrita();
	put(to, disk.corta && disk.corta.test(to) ? read(this.fsName).slice(0, 1) : read(this.fsName));

	return true;
};
File.prototype.rename = function (n) {
	const to = this.path + '/' + n;

	if (!this.exists || has(to)) return false;
	escrita();
	disk.files[real(to)] = disk.files[real(this.fsName)];
	delete disk.files[real(this.fsName)];
	this.fsName = to;

	return true;
};
File.decode = function (s) { return decodeURIComponent(s); };

function Folder(p) {
	if (!(this instanceof Folder)) return new Folder(p);
	this.fsName = norm(uri(p)) || '/';
	this.name = encodeURIComponent(this.fsName.replace(/.*\//, ''));
	this.displayName = decodeURIComponent(this.name);
	this.path = parentOf(this.fsName);
}
Object.defineProperty(Folder.prototype, 'exists', { get() { return ida('exists', this.fsName) && !!disk.folders[real(this.fsName)]; } });
Object.defineProperty(Folder.prototype, 'parent', { get() { return this.fsName === '/' ? null : new Folder({ fsName: this.path }); } });
Folder.prototype.create = function () { if (!this.exists) escrita(); mk(this.fsName); return true; };
Folder.prototype.remove = function () {
	if (this.getFiles().length) return false;
	escrita();
	delete disk.folders[real(this.fsName)];

	return true;
};
Folder.prototype.getFiles = function () {
	if (!ida('getFiles', this.fsName)) return [];

	const me = real(this.fsName);
	const shown = this.fsName;
	const out = [];
	const base = function (f) { return shown + '/' + f.replace(/.*\//, ''); };

	Object.keys(disk.folders).forEach(function (f) { if (f !== me && parentOf(f) === me) out.push(new Folder({ fsName: base(f) })); });
	Object.keys(disk.files).forEach(function (f) { if (parentOf(f) === me) out.push(new File({ fsName: base(f) })); });

	return out;
};
Folder.decode = function (s) { return decodeURIComponent(s); };

// o mv do sistema: leva a data do arquivo junto
function callSystem(cmd) {
	const m = /^mv -n '(.*)' '(.*)' 2>&1$/.exec(cmd);

	if (m && has(m[1]) && !has(m[2]) && !(disk.refuse && (disk.refuse.test(m[2]) || disk.refuse.test(m[1])))) {
		escrita();
		mk(parentOf(m[2]));
		disk.files[real(m[2])] = disk.files[real(m[1])];
		delete disk.files[real(m[1])];
	}

	return '';
}

// ---------------------------------------------------------------
// o After de mentira: projetos que abrem, fecham e salvam
// ---------------------------------------------------------------

function FileSource() {}
function SolidSource() {}
function FolderItem() {}
function CompItem() {}
function FootageItem() {}

const after = { closed: [], saved: {}, nextId: 1 };

function Project(tag, file) {
	this.tag = tag;
	this.items = [];
	this.file = file ? new File({ fsName: file }) : null;
	this.dirty = false;
	this.selection = [];
	this.activeItem = null;
	this.xmpPacket = '{}';
	this.rootFolder = new FolderItem();
	// a pasta raiz de um projeto fechado também não se lê mais
	Object.defineProperty(this.rootFolder, 'numItems', { get: () => { if (this.gone) throw new Error('Object is invalid'); return this.items.length; } });
	this.renderQueue = { numItems: 0, item() {}, items: {} };
}
Object.defineProperty(Project.prototype, 'numItems', { get() { return this.items.length; } });
Project.prototype.item = function (i) { return this.items[i - 1]; };
Project.prototype.itemByID = function (id) { return this.items.find(function (it) { return it.id === id; }) || null; };
// um item do projeto. id: para dois projetos com o mesmo id (no After, os ids se repetem de um projeto para o outro)
Project.prototype.add = function (name, file, id) {
	const it = Object.create((file ? FootageItem : CompItem).prototype);
	const proj = this;
	const itemId = id || after.nextId++;

	// o item de um projeto fechado: ler qualquer coisa dele dá erro
	Object.defineProperty(it, 'id', { get() {
		if (proj.gone) throw new Error('Object is invalid');

		return itemId;
	} });
	it.name = name;
	it.comment = '';
	it.usedIn = [];
	it.parentFolder = this.rootFolder;
	if (file) {
		it.file = new File({ fsName: file });
		it.mainSource = new FileSource();
		it.mainSource.isStill = !/\.(mov|mp4)$/.test(file);
		it.mainSource.file = it.file;
		it.hasVideo = true;
		it.hasAudio = false;
		Object.defineProperty(it, 'footageMissing', { configurable: true, get() { return !this.file.exists; } });
		it.replace = function (f) { this.file = new File(f); proj.dirty = true; };
		it.replaceWithSequence = it.replace;
	}
	this.items.push(it);

	return it;
};
Project.prototype.save = function (f) {
	const to = f ? new File(f) : this.file;

	if (disk.refuse && disk.refuse.test(to.fsName)) throw new Error('não salvou');
	escrita();
	this.file = to;
	put(this.file.fsName, 'AEP<' + this.tag + '>' + JSON.stringify(this.items.map(function (i) { return i.file ? i.file.fsName : i.name; })));
	this.dirty = false;
};
Project.prototype.close = function () {
	after.closed.push(this.tag + (this.dirty ? ' (não salvo)' : ''));
	show(new Project('vazio'));
};

// põe um projeto na tela: os itens do que saiu morrem
function show(project) {
	if (app.project && app.project !== project) app.project.gone = true;
	project.gone = false;
	app.project = project;

	return project;
}

const app = {
	version: '24.0', buildName: '24.0x1',
	project: null,
	preferences: { getPrefAsString() { return ''; }, getPrefAsLong() { return 1; } },
	settings: { haveSetting() { return false; }, getSetting() { return ''; }, saveSetting() {} },
	executeCommand() {}, findMenuCommandId() { return 0; },
	beginUndoGroup() {}, endUndoGroup() {}, beginSuppressDialogs() {}, endSuppressDialogs() {},
	open(f) {
		const p = new Project(norm(f).replace(/.*\//, '').replace(/\.aep$/, ''), norm(f));

		// os itens como o save os gravou, ou os que o caso disse
		const salvo = /^AEP<.*?>(.*)$/.exec(read(f) || '');

		(after.saved[p.tag] || (salvo ? JSON.parse(salvo[1]) : [])).forEach(function (file) { p.add(file.replace(/.*\//, ''), file); });

		return show(p);
	}
};

const ctx = vm.createContext({
	File, Folder, CompItem, FolderItem, FootageItem, FileSource, SolidSource,
	TextLayer: function () {}, AVLayer: function () {}, LightLayer: function () {}, CameraLayer: function () {}, Shape: function () {}, KeyframeEase: function () {}, ExternalObject: function () {},
	PropertyType: { PROPERTY: 1 }, TimeDisplayType: {}, CloseOptions: { DO_NOT_SAVE_CHANGES: 1 }, RQItemStatus: {}, PREFType: {},
	$: { fileName: HOST + '/index.jsx', os: 'Macintosh OS 14', global: {}, hiresTimer: 0, sleep() {}, getenv() { return ''; } },
	app, system: { userName: 'designer', machineName: 'mac', callSystem }, alert() {}, console
});
ctx.__agora = function () { return Date.now() + rede.agora; };
vm.runInContext('Date = (function (D) { return class extends D { constructor(...a) { if (a.length) super(...a); else super(__agora()); } }; })(Date);', ctx);
['userData', 'temp', 'desktop', 'myDocuments'].forEach(function (k) { ctx.Folder[k] = new Folder('/' + k); });
vm.runInContext("String.prototype.toSource = function () { return '(new String(' + JSON.stringify(String(this)) + '))'; };", ctx);
app.project = new Project('vazio');

const loadErrors = [];

// avalia a cadeia do host, como o painel (de novo, quando o código muda na rede)
function loadHost() {
	readSource(path.join(HOST, 'index.jsx')).split('\n').forEach(function (line) {
		const m = line.match(/^#include\s+"([^"]+)"/);

		if (m) {
			const file = path.resolve(HOST, m[1]);

			try {
				vm.runInContext(readSource(file).replace(/^#include.*$/gm, ''), ctx, { filename: file });
			} catch (err) {
				loadErrors.push(m[1] + ': ' + err.message);
			}
		} else if (/^var /.test(line)) {
			vm.runInContext(line, ctx);
		}
	});

	// os dados do padeiro: um JSON no lugar do XMPMeta do After
	vm.runInContext("padMetaRead = function () { return JSON.parse(app.project.xmpPacket || '{}'); }; padMetaWrite = function (f) { var c = padMetaRead(); for (var k in f) if (f[k] != null) c[k] = f[k]; app.project.xmpPacket = JSON.stringify(c); }; padEditorsNote = function () { return false; };", ctx);

	// como a ponte do painel: a chamada passa pelo embrulho do loader.jsx
	ctx.$.global = ctx;
	vm.runInContext(readSource(path.join(HOST, 'loader.jsx')), ctx, { filename: 'loader.jsx' });
	eq(vm.runInContext('PADX_hostLoaded()', ctx), 'loaded');
}

function run(method, args) {
	return JSON.parse(ctx.PADX_call(method, JSON.stringify(args || {})));
}

// a chamada que tem de dar certo → os dados
function does(method, args) {
	const res = run(method, args);

	if (!res.ok) throw new Error(method + ': ' + res.error);

	return res.data;
}

// a volta de um relógio de uma janela (PAD_BRIDGE.poll), que tem de dar certo → os dados
function relogio(method, args) {
	const res = JSON.parse(ctx.PADX_call(method, JSON.stringify(args || {}), true));

	if (!res.ok) throw new Error(method + ': ' + res.error);

	return res.data;
}

function refuses(method, args, code) {
	const res = run(method, args);

	ok(!res.ok && res.error.indexOf('#' + code) === 0, method + ' devia recusar com ' + code + ': ' + JSON.stringify(res).slice(0, 300));

	return res.error;
}

// ---------------------------------------------------------------
// as cenas
// ---------------------------------------------------------------

const R = '/Users/d/PROGRAMAS/ATR'; // a pasta do projeto
const LOG = R + '/_migracao_padeiro.json';
const DIARIO = R + '/_migracao_padeiro.andamento';
const HORA = 3600e3;

function reset() {
	disk.files = {};
	disk.folders = { '/': true };
	disk.clock = Date.now();
	disk.refuse = null;
	disk.queda = 0;
	disk.escritas = 0;
	disk.caiu = false;
	disk.bytes = 0;
	disk.corta = null;
	disk.vazia = null;
	disk.some = null;
	rede.lenta = 0;
	rede.fora = false;
	after.closed = [];
	after.saved = {};
	app.project = new Project('vazio');
	['/userData', '/temp', '/desktop', '/myDocuments'].forEach(mk);
	if (ctx.PADX_call) vm.runInContext('PADX_run = null; padMigration = null; padMigrationRead = null; padMigrationRest = null; padCopias = { n: 0, lista: {} }; padEstragadoVisto = null;', ctx);
}

// o A, solto na raiz da pasta, com uma imagem dela. ATR/A.aep, ATR/img/a.png
function projetoA() {
	put(R + '/A.aep', 'A ORIGINAL');
	put(R + '/img/a.png', 'imagem a');

	const p = new Project('A', R + '/A.aep');

	p.add('a.png', R + '/img/a.png');

	return show(p);
}

// o B do designer, de outra pasta, com mudanças não salvas
function projetoB() {
	put('/Users/d/OUTRA/B.aep', 'B SALVO');
	put('/Users/d/OUTRA/logo.png', 'logo do B');

	const p = new Project('B', '/Users/d/OUTRA/B.aep');

	p.add('logo.png', '/Users/d/OUTRA/logo.png', app.project.items[0] ? app.project.items[0].id : 0);
	p.dirty = true;

	return p;
}

function semMexerNoB(b) {
	ok(app.project === b, 'o B não está mais aberto: ' + app.project.tag);
	ok(b.dirty, 'o B foi salvo');
	eq(read('/Users/d/OUTRA/B.aep'), 'B SALVO', 'o B no disco');
	eq(b.items.map(function (i) { return i.file.fsName; }), ['/Users/d/OUTRA/logo.png'], 'os itens do B');
	eq(after.closed.filter(function (t) { return /^B( |$)/.test(t); }), [], 'o B fechado');
}

function migrar(all) {
	if (all) {
		const n = does('migrateReadBegin').total;

		for (let i = 0; i < n; i++) does('migrateReadStep');
		does('migrateReadEnd');
	}
	does('migrateBegin', { all: !!all });
	while (true) {
		const s = does('migrateStep', { count: 3 });

		if (s.done >= s.total) break;
	}

	return does('migrateEnd');
}

function migrarTodos() {
	const res = migrar(true);

	for (let i = 0; i < res.others; i++) does('migrateOthersStep');

	return does('migrateOthersEnd');
}

function linhasDoDiario() {
	return read(DIARIO).split('\n').filter(Boolean).map(JSON.parse);
}

// O coletar do começo ao fim. ids: só esses itens
function coletarTudo(ids) {
	const q = does('coletarBegin', { ids: ids });
	const s = does('coletarStep', { coleta: q.coleta, ids: q.ids });

	return does('coletarEnd', { coleta: q.coleta, files: s.files, skipped: s.skipped, missing: q.missing.concat(s.missing) });
}

// ---------------------------------------------------------------
// as duas versões do padeiro na mesma pasta (o que segue as regras da versão de antes, a 'main' de quando isto foi escrito)
// ---------------------------------------------------------------

// Reescreve o registro desta versão como a de antes gravava: sem marcas, sem a lista dos outros .aep, com o projeto só
// quando ele mudou de lugar. → o registro
function registroDaMain() {
	const log = JSON.parse(read(LOG));
	const par = function (row) { return row.slice(0, 2); };
	const antigo = { version: 1, date: log.data, project: log.aberto && log.aberto[0] !== log.aberto[1] ? par(log.aberto) : null, moves: log.moves, copies: log.deFora.map(par), queue: log.queue, backups: log.backups.map(par) };

	put(LOG, JSON.stringify(antigo));

	return antigo;
}

// O diário lido pela versão de antes: as letras que ela não conhece são puladas
function diarioNaMain() {
	const log = { date: 0, project: null, moves: [], copies: [], backups: [] };

	linhasDoDiario().forEach(function (row) {
		if (row[0] === 'v') log.date = row[2];
		else if (row[0] === 'm') log.moves.push([row[1], row[2]]);
		else if (row[0] === 'c') log.copies.push([row[1], row[2]]);
		else if (row[0] === 'p') log.project = [row[1], row[2]];
		else if (row[0] === 'b') log.backups.push([row[1], row[2]]);
	});

	return log;
}

// O desfazer da versão de antes, no que ele mexe no disco e nos itens. → { failed, newer }
function desfazerNaMain() {
	const log = has(LOG) ? JSON.parse(read(LOG)) : diarioNaMain();
	const res = { failed: [], newer: [] };
	const map = {};
	const backTo = {};
	const tira = function (p) { delete disk.files[real(p)]; };
	const move = function (from, to) {
		if (!has(from) || has(to)) return false;
		mk(parentOf(to));
		disk.files[real(to)] = disk.files[real(from)];
		tira(from);

		return true;
	};

	log.moves.slice().reverse().forEach(function (m) {
		if (move(R + '/' + m[1], R + '/' + m[0])) map[R + '/' + m[1]] = R + '/' + m[0];
		else res.failed.push(m[1]);
	});

	const copies = (log.copies || []).filter(function (c) { return has(c[0]); });

	copies.forEach(function (c) { map[R + '/' + c[1]] = c[0]; });
	log.moves.forEach(function (m) { backTo[m[1]] = m[0]; });
	(log.backups || []).forEach(function (b) {
		const place = backTo[b[1]] ? R + '/' + backTo[b[1]] : '';

		if (!place || !has(R + '/' + b[0])) return;
		if (has(place) && log.date && disk.files[real(place)].mtime > log.date + 600000) return res.newer.push(b[1]);
		tira(place);
		move(R + '/' + b[0], place);
	});
	app.project.items.forEach(function (i) { if (i.file && has(map[i.file.fsName] || '')) i.file = new File(map[i.file.fsName]); });
	copies.forEach(function (c) { tira(R + '/' + c[1]); });

	if (log.project) {
		app.project.save(new File(R + '/' + log.project[0]));
		tira(R + '/' + log.project[1]);
	} else app.project.save();

	if (!res.failed.length) {
		tira(LOG);
		tira(DIARIO);
	}

	return res;
}

loadHost();

test('a cadeia do host/index.jsx carrega sem erro', function () {
	if (loadErrors.length) throw new Error(loadErrors.join('\n'));
});

// ---------------------------------------------------------------
// coletar
// ---------------------------------------------------------------

function paraColetar() {
	disk.clock = Date.now() - HORA; // as origens de um tempo atrás: a recém-gravada não é lembrada (PAD_COPIA_NOVA_MS)
	put('/Users/d/x/um.png', 'um');
	put('/Users/d/x/dois.png', 'dois');
	put(R + '/01_PROJETOS/A.aep', 'A ORIGINAL');

	const p = new Project('A', R + '/01_PROJETOS/A.aep');

	p.add('um.png', '/Users/d/x/um.png');
	p.add('dois.png', '/Users/d/x/dois.png');

	return show(p);
}

test('coletar: outro projeto aberto entre os passos é recusado (#PAD_160), sem mexer nele nem salvar', function () {
	const a = paraColetar();
	const q = does('coletarBegin');
	const b = projetoB();

	does('coletarStep', { coleta: q.coleta, ids: [q.ids[0]] });
	show(b);

	const texto = refuses('coletarStep', { coleta: q.coleta, ids: [q.ids[1]] }, 'PAD_160');

	ok(/A\.aep/.test(texto), 'a mensagem diz qual projeto abrir: ' + texto);
	refuses('coletarEnd', { coleta: q.coleta }, 'PAD_160');
	semMexerNoB(b);
	show(a);
});

test('coletar: o Salvar como no meio (e o primeiro salvar do projeto) não interrompe', function () {
	const p = paraColetar();
	const q = does('coletarBegin');

	does('coletarStep', { coleta: q.coleta, ids: [q.ids[0]] });
	p.save(R + '/01_PROJETOS/A 2.aep');
	eq(does('coletarStep', { coleta: q.coleta, ids: [q.ids[1]] }).files, 1, 'o segundo passo');
	eq(does('coletarEnd', { coleta: q.coleta, files: 2 }).saved, true, 'salvo');

	// nunca salvo, com a pasta do projeto nos dados do padeiro
	const n = new Project('NOVO');

	n.add('um.png', '/Users/d/x/um.png');
	n.xmpPacket = JSON.stringify({ pasta: R });
	show(n);

	const qn = does('coletarBegin');

	n.save('/Users/d/NOVO.aep');
	does('coletarStep', { coleta: qn.coleta, ids: qn.ids });
	does('coletarEnd', { coleta: qn.coleta, files: 1 });
});

test('coletar: o mesmo projeto por outro volume (VFX e VFX-1) não interrompe', function () {
	put('/Volumes/VFX/imagem/ATR/01_PROJETOS/A.aep', 'A');
	put('/Users/d/x/um.png', 'um');

	const p = show(new Project('A', '/Volumes/VFX/imagem/ATR/01_PROJETOS/A.aep'));

	p.add('um.png', '/Users/d/x/um.png');

	const q = does('coletarBegin');
	// o After reabriu o mesmo .aep pelo volume montado de novo: os itens são outros objetos
	const de_novo = new Project('A', '/Volumes/VFX-1/imagem/ATR/01_PROJETOS/A.aep');

	de_novo.add('um.png', '/Users/d/x/um.png', q.ids[0]);
	show(de_novo);
	eq(does('coletarStep', { coleta: q.coleta, ids: q.ids }).files, 1, 'copiado');
});

test('coletar: duas sequências (e dois arquivos do mesmo tamanho) de mesmo nome ficam separados; coletar de novo reaproveita', function () {
	const p = paraColetar();
	const seq = function (name, dir, frames) {
		frames.forEach(function (data, i) { put(dir + '/LOGO_000' + (i + 1) + '.png', data); });

		const it = p.add(name, dir + '/LOGO_0001.png');

		it.mainSource.isStill = false;
		it.duration = frames.length;
		it.frameRate = 1;

		return it;
	};
	const azul = seq('AZUL', '/Users/d/azul', ['azul1', 'azul2']);
	const verde = seq('VERDE', '/Users/d/verde', ['verd1', 'verd2']);

	put('/Users/d/c1/fundo.tga', 'AAAA');
	put('/Users/d/c2/fundo.tga', 'BBBB');
	disk.files['/Users/d/c2/fundo.tga'].mtime -= HORA;

	const f1 = p.add('F1', '/Users/d/c1/fundo.tga');
	const f2 = p.add('F2', '/Users/d/c2/fundo.tga');
	const coletar = function () {
		const q = does('coletarBegin');

		does('coletarStep', { coleta: q.coleta, ids: q.ids });
		does('coletarEnd', { coleta: q.coleta });
	};

	coletar();
	eq([azul, verde, f1, f2].map(function (i) { return read(i.file.fsName); }), ['azul1', 'verd1', 'AAAA', 'BBBB'], 'o que cada item mostra');

	const antes = tree(R);

	azul.file = new File('/Users/d/azul/LOGO_0001.png');
	verde.file = new File('/Users/d/verde/LOGO_0001.png');
	coletar();
	eq(tree(R), antes, 'coletar de novo não cria outra pasta');
});

// ---------------------------------------------------------------
// migrar com outro projeto aberto no meio
// ---------------------------------------------------------------

test('migrar: outro projeto aberto antes do fim é recusado (#PAD_160); o A fica inteiro e dá para desfazer', function () {
	const a = projetoA();
	const b = projetoB();

	does('migrateBegin');
	does('migrateStep', { count: 99 });
	show(b);

	const texto = refuses('migrateEnd', {}, 'PAD_160');

	ok(/A\.aep/.test(texto) && /desfa/.test(texto), 'a mensagem diz o que fazer: ' + texto);
	semMexerNoB(b);
	eq(read(R + '/A.aep'), 'A ORIGINAL', 'o A no lugar de antes');
	ok(has(DIARIO), 'o diário saiu');

	show(a);
	does('migrateUndo');
	eq(tree(R), ['A.aep', 'img/a.png'], 'a pasta depois do desfazer');
});

test('migrar: outro projeto aberto entre dois lotes: o lote não anda', function () {
	projetoA();
	put(R + '/img/b.png', 'b');

	const b = projetoB();

	does('migrateBegin');
	show(b);
	refuses('migrateStep', { count: 1 }, 'PAD_160');
	semMexerNoB(b);
	eq(read(R + '/img/a.png'), 'imagem a', 'nada foi movido');
});

test('migrar: o Salvar como no meio não interrompe', function () {
	const a = projetoA();

	does('migrateBegin');
	does('migrateStep', { count: 99 });
	a.save('/Users/d/fora/A 2.aep');
	does('migrateEnd');
	eq(a.file.fsName, R + '/01_PROJETOS/A.aep', 'o projeto no lugar novo');
});

test('ler os outros projetos: o projeto que o designer abriu no meio não é fechado', function () {
	projetoA();
	put(R + '/B2.aep', 'B2');
	put(R + '/C2.aep', 'C2');

	const b = projetoB();

	eq(does('migrateReadBegin').total, 2, 'os outros');
	does('migrateReadStep');
	show(b);
	refuses('migrateReadStep', {}, 'PAD_160');
	refuses('migrateReadEnd', {}, 'PAD_160');
	semMexerNoB(b);
});

test('ler os outros projetos: o vazio que a leitura deixou, com uma comp nova dentro, também não é fechado', function () {
	projetoA();
	put(R + '/B2.aep', 'B2');
	put(R + '/C2.aep', 'C2');
	does('migrateReadBegin');
	does('migrateReadStep');
	app.project.add('COMP DO DESIGNER');
	refuses('migrateReadStep', {}, 'PAD_160');
	ok(app.project.items.length === 1, 'a comp sumiu');
});

test('ler os outros projetos: o projeto aberto mexido depois do começo não é fechado sem salvar (#PAD_109)', function () {
	const a = projetoA();

	put(R + '/B2.aep', 'B2');
	does('migrateReadBegin');
	a.dirty = true;
	refuses('migrateReadStep', {}, 'PAD_109');
	does('migrateReadEnd');
	ok(app.project === a && a.dirty, 'o A foi fechado');
});

test('religar os outros projetos: o que o designer abriu no meio fica; o registro é gravado', function () {
	projetoA();
	put(R + '/B2.aep', 'B2');
	put(R + '/C2.aep', 'C2');

	const b = projetoB();

	eq(migrar(true).others, 2, 'os outros');
	does('migrateOthersStep');
	show(b);
	refuses('migrateOthersStep', {}, 'PAD_160');
	eq(does('migrateOthersEnd').projects, 1, 'os religados');
	semMexerNoB(b);
	ok(has(LOG), 'sem o registro');
});

test('todos os projetos, do começo ao fim e o desfazer: tudo volta ao que era', function () {
	projetoA();
	put(R + '/B2.aep', 'B2 ORIGINAL');
	after.saved.B2 = [R + '/img/a.png'];

	const antes = tree(R);

	eq(migrarTodos().projects, 1, 'religados');
	eq(app.project.file.fsName, R + '/01_PROJETOS/A.aep', 'volta ao projeto de antes');
	app.project.add('a.png', R + '/02_ARQUIVOS/IMAGENS/a.png');
	does('migrateUndo');
	eq(tree(R), antes, 'os arquivos');
	eq(read(R + '/B2.aep'), 'B2 ORIGINAL', 'o B2');
	eq(app.project.file.fsName, R + '/A.aep', 'o A no lugar de antes');
});

// ---------------------------------------------------------------
// desfazer a migração
// ---------------------------------------------------------------

test('desfazer: com outro .aep da mesma pasta aberto, recusa (#PAD_161) e nada muda no disco', function () {
	projetoA();
	put(R + '/B2.aep', 'B2');
	migrar();

	const antes = tree(R);
	const a = read(R + '/01_PROJETOS/A.aep');

	show(new Project('B2', R + '/01_PROJETOS/B2.aep')).dirty = true;

	const texto = refuses('migrateUndo', {}, 'PAD_161');

	ok(/01_PROJETOS\/A\.aep/.test(texto), 'a mensagem diz qual abrir: ' + texto);
	eq(tree(R), antes, 'o disco');
	eq(read(R + '/01_PROJETOS/A.aep'), a, 'o A migrado');
	ok(app.project.dirty, 'o B2 foi salvo');
});

test('desfazer: o projeto que já estava no lugar também é pedido aberto; com ele, os itens voltam', function () {
	put(R + '/01_PROJETOS/A.aep', 'A ORIGINAL');
	put(R + '/01_PROJETOS/B2.aep', 'B2');
	put(R + '/img/a.png', 'imagem a');

	const a = show(new Project('A', R + '/01_PROJETOS/A.aep'));
	const item = a.add('a.png', R + '/img/a.png');
	const antes = tree(R);

	migrar();
	show(new Project('B2', R + '/01_PROJETOS/B2.aep'));
	refuses('migrateUndo', {}, 'PAD_161');
	show(a);
	eq(does('migrateUndo').failed, [], 'as falhas');
	eq(tree(R), antes, 'a pasta');
	eq(item.file.fsName, R + '/img/a.png', 'o item');
	eq(a.file.fsName, R + '/01_PROJETOS/A.aep', 'o lugar do projeto');
});

test('desfazer: outro .aep posto no lugar de antes de um dos outros projetos não é apagado', function () {
	projetoA();
	put(R + '/B2.aep', 'B2 ORIGINAL');
	after.saved.B2 = [];
	migrarTodos();
	delete disk.files[R + '/01_PROJETOS/B2.aep']; // alguém tirou o religado e pôs outro no lugar de antes
	put(R + '/B2.aep', 'OUTRO TRABALHO, BEM MAIOR');
	eq(does('migrateUndo').newer, ['B2.aep'], 'os que ficaram');
	eq(read(R + '/B2.aep'), 'OUTRO TRABALHO, BEM MAIOR', 'o do lugar de antes');
});

test('desfazer: a cópia de um arquivo de fora, intacta, sai; editada, fica (e o item nela), com o nome na resposta', function () {
	const a = projetoA();

	put('/Users/d/fora/arte.psd', 'psd original');
	put('/Users/d/fora/foto.jpg', 'foto original');

	const arte = a.add('arte.psd', '/Users/d/fora/arte.psd');
	const foto = a.add('foto.jpg', '/Users/d/fora/foto.jpg');

	migrar();

	const copia = arte.file.fsName;

	ok(copia.indexOf(R) === 0, 'não foi copiado: ' + copia);
	disk.clock += HORA;
	put(copia, 'psd EDITADO!');

	const res = does('migrateUndo');

	eq(read(copia), 'psd EDITADO!', 'a cópia editada');
	eq(arte.file.fsName, copia, 'o item da cópia editada');
	eq(res.mantidos, ['arte.psd'], 'os mantidos');
	eq(foto.file.fsName, '/Users/d/fora/foto.jpg', 'o item da cópia intacta');
	eq(tree(R).filter(function (f) { return /foto/.test(f); }), [], 'a cópia intacta saiu');
});

test('desfazer: um quadro editado mantém a sequência copiada inteira; a cópia que o After não soltou também fica', function () {
	const a = projetoA();

	[1, 2, 3].forEach(function (n) { put('/Users/d/fora/seq/q_000' + n + '.png', 'q' + n); });
	put('/Users/d/fora/preso.jpg', 'preso');

	const seq = a.add('q', '/Users/d/fora/seq/q_0001.png');
	const preso = a.add('preso.jpg', '/Users/d/fora/preso.jpg');

	seq.mainSource.isStill = false;
	seq.duration = 3;
	seq.frameRate = 1;
	migrar();

	const pasta = parentOf(seq.file.fsName);
	const copiaPresa = preso.file.fsName;

	disk.clock += HORA;
	put(pasta + '/q_0002.png', 'q2 editado');
	preso.replace = function () { throw new Error('o After recusou'); };

	const res = does('migrateUndo');

	eq(tree(pasta), ['q_0001.png', 'q_0002.png', 'q_0003.png'], 'os quadros');
	eq(seq.file.fsName, pasta + '/q_0001.png', 'o item da sequência');
	ok(has(copiaPresa), 'a cópia em uso foi apagada');
	eq(res.naoReligados, ['preso.jpg'], 'o item que não religou');
});

test('desfazer: o registro antigo (sem a data da cópia) mantém a cópia', function () {
	const a = projetoA();

	put('/Users/d/fora/arte.psd', 'psd');
	a.add('arte.psd', '/Users/d/fora/arte.psd');
	migrar();

	const log = registroDaMain();
	const copia = R + '/' + log.copies[0][1];

	eq(does('migrateUndo').mantidos, ['arte.psd'], 'os mantidos');
	ok(has(copia), 'a cópia saiu');
});

test('desfazer: a queda no meio de um lote (movido e não anotado) volta inteira', function () {
	projetoA();
	for (let i = 0; i < 5; i++) put(R + '/soltos/f' + i + '.txt', 'x' + i);

	const antes = tree(R);

	does('migrateBegin');
	// o After cai depois de mover 3 arquivos do lote
	vm.runInContext('var padMoveFileAntes = padMoveFile; var movidos = 0; padMoveFile = function (a, b) { if (movidos++ == 3) throw new Error("queda"); return padMoveFileAntes(a, b); };', ctx);
	ok(!run('migrateStep', { count: 8 }).ok, 'a queda');
	vm.runInContext('padMoveFile = padMoveFileAntes;', ctx);
	ok(JSON.stringify(tree(R).filter(function (f) { return !/_migracao/.test(f); })) !== JSON.stringify(antes), 'nada foi movido antes da queda');
	eq(does('migratePlan').interruptedCount, 3, 'a contagem dos já movidos');

	const res = does('migrateUndo');

	eq([res.restored, res.failed], [3, []], 'a resposta');
	eq(tree(R), antes, 'a pasta');
});

test('migrar: sem conseguir anotar o lote, nada dele é movido (#PAD_110)', function () {
	projetoA();
	does('migrateBegin');

	const antes = tree(R);

	disk.refuse = /andamento$/;
	refuses('migrateStep', { count: 8 }, 'PAD_110');
	disk.refuse = null;
	eq(tree(R), antes, 'a pasta');
});

// só o registro (e o arquivo de passagem dele) não grava; o diário, sim
const SEM_REGISTRO = /_migracao_padeiro[^\/]*\.json$/;

[false, true].forEach(function (all) {
	test('migrar' + (all ? ' todos' : '') + ': o registro que não grava não derruba a migração, avisa (#PAD_162) e deixa o diário, que desfaz', function () {
		projetoA();
		put(R + '/B2.aep', 'B2 ORIGINAL');
		after.saved.B2 = [];

		const antes = tree(R);
		let fim;

		if (all) {
			const res = migrar(true);

			for (let i = 0; i < res.others; i++) does('migrateOthersStep');
			disk.refuse = SEM_REGISTRO;
			fim = run('migrateOthersEnd');
		} else {
			does('migrateBegin');
			does('migrateStep', { count: 50 });
			disk.refuse = SEM_REGISTRO;
			fim = run('migrateEnd');
		}

		ok(fim.ok && /^#PAD_162/.test((fim.notes || [])[0]), 'o aviso: ' + JSON.stringify(fim));
		eq(fim.notes.length, 1, 'os avisos');
		ok(!has(LOG) && has(DIARIO), 'o diário ficou: ' + tree(R));
		disk.refuse = null;
		eq(does('migrateUndo').failed, [], 'as falhas');
		eq(tree(R), antes, 'a pasta');
	});
});

test('desfazer: sem gravar o que falta voltar, o diário não é apagado', function () {
	projetoA();
	put(R + '/img/z.png', 'z');

	const antes = tree(R);

	does('migrateBegin');
	does('migrateStep', { count: 50 });
	disk.refuse = SEM_REGISTRO;
	does('migrateEnd');
	disk.refuse = /(_migracao_padeiro[^\/]*\.json|z\.png)$/;
	eq(does('migrateUndo').failed.length, 1, 'as falhas');
	ok(has(DIARIO), 'o diário foi apagado');
	disk.refuse = null;
	eq(does('migrateUndo').failed, [], 'a segunda tentativa');
	eq(tree(R), antes, 'a pasta');
});

test('desfazer: a queda entre salvar no lugar novo e apagar o antigo volta com o A aberto em qualquer dos dois', function () {
	['novo', 'antigo'].forEach(function (qual) {
		reset();

		const a = projetoA();
		const antes = tree(R);

		does('migrateBegin');
		does('migrateStep', { count: 99 });

		// o After cai logo depois do salvar
		const save = a.save;

		a.save = function (f) { save.call(a, f); a.save = save; throw new Error('queda'); };
		ok(!run('migrateEnd').ok, 'a queda');
		ok(has(R + '/A.aep') && has(R + '/01_PROJETOS/A.aep'), 'os dois .aep');

		const p = new Project('A', qual === 'novo' ? R + '/01_PROJETOS/A.aep' : R + '/A.aep');

		p.add('a.png', qual === 'novo' ? R + '/02_ARQUIVOS/IMAGENS/a.png' : R + '/img/a.png');
		show(p);

		const res = does('migrateUndo');

		eq(res.failed, [], qual + ': as falhas');
		eq(p.file.fsName, R + '/A.aep', qual + ': o projeto');
		eq(p.items[0].file.fsName, R + '/img/a.png', qual + ': o item');
		if (qual === 'novo') eq(tree(R), antes, 'a pasta');
		else eq(res.mantidos, ['A.aep'], 'o .aep do lugar novo fica (pode ter trabalho dentro)');
	});
});

test('desfazer: outro .aep posto no lugar de antes não é sobrescrito', function () {
	const a = projetoA();

	migrar();
	put(R + '/A.aep', 'OUTRO TRABALHO');

	const res = does('migrateUndo');

	eq(read(R + '/A.aep'), 'OUTRO TRABALHO', 'o do lugar de antes');
	ok(has(R + '/01_PROJETOS/A.aep') && a.file.fsName === R + '/01_PROJETOS/A.aep', 'o A migrado saiu do lugar');
	eq(res.failed, ['01_PROJETOS/A.aep'], 'as falhas');
	ok(has(LOG), 'o registro saiu');
});

test('desfazer: o que não voltou fica no registro, e a segunda tentativa volta só ele', function () {
	projetoA();
	put(R + '/img/z.png', 'z');

	const antes = tree(R);

	migrar();

	const preso = R + '/' + JSON.parse(read(LOG)).moves.filter(function (m) { return /z\.png$/.test(m[0]); })[0][1];

	disk.refuse = /z\.png$/;

	const res = does('migrateUndo');

	eq(res.failed.length, 1, 'uma falha');
	ok(has(preso), 'o arquivo preso');
	eq(JSON.parse(read(LOG)).moves.length, 1, 'o registro com o que falta');
	disk.refuse = null;
	eq(does('migrateUndo').failed, [], 'a segunda tentativa');
	eq(tree(R), antes, 'a pasta');
});

test('desfazer: o colega salvou o outro projeto 5 min depois da migração: o trabalho dele fica', function () {
	projetoA();
	put(R + '/B2.aep', 'B2 ORIGINAL');
	after.saved.B2 = [];
	migrarTodos();
	disk.clock += 5 * 60000;
	put(R + '/01_PROJETOS/B2.aep', 'B2 COM O TRABALHO DO COLEGA');

	const res = does('migrateUndo');

	eq(res.newer, ['B2.aep'], 'os salvos depois');
	eq(read(R + '/B2.aep'), 'B2 COM O TRABALHO DO COLEGA', 'o B2');
	ok(tree(R).some(function (f) { return /_originais_migracao\/B2\.aep$/.test(f); }), 'o original guardado saiu');
});

test('desfazer: a migração dos outros demorou mais de 10 min: o original volta (ninguém mexeu)', function () {
	projetoA();
	put(R + '/B2.aep', 'B2 ORIGINAL');
	after.saved.B2 = [];
	migrar(true);
	disk.clock += 12 * 60000;
	does('migrateOthersStep');
	does('migrateOthersEnd');
	eq(does('migrateUndo').newer, [], 'os salvos depois');
	eq(read(R + '/B2.aep'), 'B2 ORIGINAL', 'o B2');
});

test('desfazer: o registro antigo dos outros projetos (sem a data do salvar) segue a regra dos 10 min', function () {
	[[5, 'B2 ORIGINAL'], [15, 'NOVO']].forEach(function (c) {
		reset();
		projetoA();
		put(R + '/B2.aep', 'B2 ORIGINAL');
		after.saved.B2 = [];
		migrarTodos();

		const log = registroDaMain();

		disk.clock = log.date + c[0] * 60000;
		put(R + '/01_PROJETOS/B2.aep', 'NOVO');
		does('migrateUndo');
		eq(read(R + '/B2.aep'), c[1], c[0] + ' min depois');
	});
});

test('migrar: o diário de antes (anotado depois de mover) ainda desfaz', function () {
	projetoA();
	mk(R + '/02_ARQUIVOS/IMAGENS');
	disk.files[R + '/02_ARQUIVOS/IMAGENS/a.png'] = disk.files[R + '/img/a.png'];
	delete disk.files[R + '/img/a.png'];
	put(DIARIO, '["v",1,' + disk.clock + ']\n["m","img/a.png","02_ARQUIVOS/IMAGENS/a.png"]\n["m","img/b.p');
	eq(does('migrateState'), { interrupted: true, undo: true }, 'o estado');
	eq(does('migrateUndo').restored, 1, 'de volta');
	eq(tree(R), ['A.aep', 'img/a.png'], 'a pasta');
});

test('migrar: o item que o After não religou aparece na resposta, no projeto aberto e nos outros', function () {
	const a = projetoA();

	a.items[0].replace = function () { throw new Error('o After recusou'); };
	eq(migrar().naoReligados, ['a.png'], 'o item');
});

// ---------------------------------------------------------------
// O PROJETISTA e o host recarregado
// ---------------------------------------------------------------

test('projectSave: outro projeto aberto desde a leitura da janela é recusado (#PAD_160); o mesmo, salvo antes ou não, passa', function () {
	const a = projetoA();
	const lido = does('projectCurrent').aberto;
	const b = projetoB();
	const pedido = { atracao: 'ATR', what: 'CHAMADA', root: R, aberto: lido };

	ok(lido, 'a leitura não diz qual é o projeto aberto');
	eq(does('projectCurrent').aberto, lido, 'a segunda leitura do mesmo projeto');
	show(b);
	refuses('projectSave', pedido, 'PAD_160');
	semMexerNoB(b);
	eq(b.xmpPacket, '{}', 'os dados do B');
	eq(tree(R).length, 2, 'nada criado na pasta do A');

	show(a);

	const agora = does('projectCurrent').aberto;

	ok(agora !== lido, 'o projeto aberto de novo é outra leitura');
	a.save('/Users/d/A de lado.aep'); // o Salvar como, entre a leitura e o clique
	eq(does('projectSave', Object.assign({}, pedido, { aberto: agora })).fileName, 'ATR CHAMADA.aep', 'salvo');

	// o nunca salvo e sem itens (o editor vazio), que ganhou uma comp antes do clique
	show(new Project('novo'));
	const vazio = does('projectCurrent').aberto;

	app.project.add('COMP 1');
	does('projectSave', { atracao: 'ATR', what: 'OUTRA', root: R, aberto: vazio });
	// o painel antigo não manda o projeto: como antes
	does('projectSave', { atracao: 'ATR', what: 'MAIS UMA', root: R });
});

test('o código do host mudou na rede no meio da migração: o fluxo em andamento continua', function () {
	projetoA();
	does('migrateBegin');
	does('migrateStep', { count: 1 });
	vm.runInContext('PADX_run = { marca: 1 };', ctx);
	loadHost();
	does('migrateStep', { count: 99 });
	eq(does('migrateEnd').moved, 1, 'os movidos');
	eq(vm.runInContext('PADX_run && PADX_run.marca', ctx), 1, 'o preenchimento em andamento');
	vm.runInContext('PADX_run = null;', ctx);
});

// ---------------------------------------------------------------
// o que o ataque à primeira versão quebrou
// ---------------------------------------------------------------

// uma sequência de n quadros no projeto; dado(i): o conteúdo do quadro
function sequencia(p, name, dir, n, dado) {
	for (let i = 1; i <= n; i++) put(dir + '/SEQ_000' + i + '.png', dado(i));

	const it = p.add(name, dir + '/SEQ_0001.png');

	it.mainSource.isStill = false;
	it.duration = n;
	it.frameRate = 1;

	return it;
}

const itens = function () { return app.project.items.map(function (i) { return i.file.fsName; }); };
const avisos = function (res, code) { return (res.notes || []).filter(function (n) { return n.indexOf('#' + code) === 0; }); };

// ---------------------------------------------------------------
// o limite de 259 caracteres do Windows
// ---------------------------------------------------------------

// roda fn como no Windows (o disco de mentira é o mesmo: só o limite e a linha de comando mudam)
function noWindows(fn) {
	const antes = ctx.appOs;

	ctx.appOs = 'Win';
	try { fn(); } finally { ctx.appOs = antes; }
}

// um nome que deixa 'pasta/nome' com n caracteres
const nomeAte = function (pasta, n, fim) { return new Array(n - pasta.length - fim.length).join('N') + fim; };

test('coletar no Windows: o arquivo e a sequência que não cabem ficam onde estão, com o motivo; os outros vão', function () {
	noWindows(function () {
		const p = paraColetar();
		const cabe = nomeAte(R + '/02_ARQUIVOS/IMAGENS', 259, '.png');
		const passa = 'N' + cabe;

		put('/Users/d/x/' + cabe, 'cabe');
		put('/Users/d/x/' + passa, 'passa');
		p.add('CABE', '/Users/d/x/' + cabe);
		p.add('PASSA', '/Users/d/x/' + passa);

		const longa = new Array(130).join('S') + '_';

		for (let i = 1; i <= 3; i++) put('/Users/d/s/' + longa + '000' + i + '.png', 'q' + i);

		const seq = p.add('SEQ LONGA', '/Users/d/s/' + longa + '0001.png');

		seq.mainSource.isStill = false;
		seq.duration = 3;
		seq.frameRate = 1;

		const res = coletarTudo();

		eq(res.files, 3, 'os copiados');
		ok(/CABE|PASSA/.test(res.warnings[0]) && /2 itens.*PASSA \(o caminho ficaria com 260 caracteres, e o Windows aceita até 259\), SEQ LONGA \(o caminho ficaria com \d+ /.test(res.warnings[0]), res.warnings.join(' | '));
		eq(itens().slice(3), ['/Users/d/x/' + passa, '/Users/d/s/' + longa + '0001.png'], 'os itens que ficaram');
		eq(tree(R).filter(function (f) { return /SSS/.test(f); }), [], 'nenhum quadro copiado pela metade');
	});
});

test('coletar no Windows: só um quadro do meio não cabe: a sequência inteira fica onde está', function () {
	noWindows(function () {
		const p = paraColetar();
		const s = sequencia(p, 'SEQ', '/Users/d/s', 3, function (i) { return 'q' + i; });

		// o quadro 2 com mais zeros que os outros
		delete disk.files['/Users/d/s/SEQ_0002.png'];
		put('/Users/d/s/SEQ_000002.png', 'q2');
		disk.files = Object.keys(disk.files).sort(function (a, b) { return Number(/\d+(?=\.png)/.exec(a)) - Number(/\d+(?=\.png)/.exec(b)); }).reduce(function (o, k) { o[k] = disk.files[k]; return o; }, {});

		ctx.PAD_CAMINHO_MAX = (R + '/02_ARQUIVOS/IMAGENS/SEQ/SEQ_0001.png').length;
		try {
			const res = coletarTudo();

			ok(/SEQ \(o caminho ficaria com/.test(res.warnings[0]), res.warnings.join(' | '));
			eq([s.file.fsName, tree(R).filter(function (f) { return /SEQ/.test(f); })], ['/Users/d/s/SEQ_0001.png', []]);
		} finally {
			ctx.PAD_CAMINHO_MAX = 259;
		}
	});
});

test('coletar e migrar no Mac: o caminho longo vai como sempre', function () {
	const p = paraColetar();
	const nome = nomeAte(R, 280, '.png');

	put('/Users/d/x/' + nome, 'longo');
	p.add('LONGO', '/Users/d/x/' + nome);
	eq([coletarTudo().files, coletarTudo().warnings], [3, []]);
});

test('migrar no Windows: o que não cabe no lugar novo não sai do lugar (a sequência, inteira), e o resto é migrado', function () {
	noWindows(function () {
		const a = projetoA();
		const longo = nomeAte(R + '/im', 255, '.png');

		put(R + '/im/' + longo, 'longo');
		a.add('LONGO', R + '/im/' + longo);
		const plano = does('migratePlan');

		eq([plano.total, plano.longos.length], [2, 1], 'o plano não conta com ele, e diz qual');

		const res = migrar();

		eq(res.failed.length, 1, 'os que ficaram: ' + res.failed);
		ok(/^im\/N+\.png \(o caminho ficaria com \d+ caracteres/.test(res.failed[0]), res.failed[0]);
		eq(itens()[1], R + '/im/' + longo, 'o item continua no arquivo');
		ok(has(R + '/im/' + longo) && has(R + '/01_PROJETOS/A.aep') && !has(R + '/img/a.png'), tree(R).join('\n'));
		eq(does('migrateUndo').failed, [], 'o desfazer');
		eq(tree(R).filter(function (f) { return !/^_/.test(f); }), ['A.aep', 'im/' + longo, 'img/a.png'], 'a pasta de antes');

		// um quadro só (o de mais dígitos) não cabe: a sequência inteira fica
		reset();

		const b = projetoA();
		const dir = R + '/s';
		const s = sequencia(b, 'SEQ', dir, 3, function (i) { return 'q' + i; });

		ctx.PAD_CAMINHO_MAX = (R + '/02_ARQUIVOS/IMAGENS/SEQ/SEQ_0001.png').length - 1;
		try {
			const r = migrar();

			eq(s.file.fsName, dir + '/SEQ_0001.png', 'o item da sequência');
			eq([r.failed.length, tree(dir).length], [3, 3], 'os quadros');
		} finally {
			ctx.PAD_CAMINHO_MAX = 259;
		}
	});
});

test('desfazer: o projeto que não salva (#PAD_164) não perde a cópia; reaberto, o segundo desfazer religa', function () {
	const a = projetoA();

	put('/Users/d/fora/logo.png', 'logo');
	a.add('logo.png', '/Users/d/fora/logo.png');
	migrar();
	disk.refuse = /ATR\/A\.aep$/;
	refuses('migrateUndo', {}, 'PAD_164');
	disk.refuse = null;
	app.open(R + '/01_PROJETOS/A.aep');
	ok(has(itens()[1]), 'a cópia saiu antes de o projeto ser salvo: ' + itens());
	eq(does('migrateUndo').failed, [], 'as falhas');
	eq(itens(), [R + '/img/a.png', '/Users/d/fora/logo.png'], 'os itens');
	eq(tree(R), ['A.aep', 'img/a.png'], 'a pasta');
});

test('desfazer: a queda logo depois de o desfazer salvar: com o A aberto em qualquer dos dois lugares, o próximo termina', function () {
	['novo', 'antigo'].forEach(function (qual) {
		reset();

		const a = projetoA();

		migrar();

		const save = a.save;

		a.save = function (f) { save.call(a, f); disk.caiu = true; };
		run('migrateUndo');
		disk.caiu = false;
		ok(has(R + '/A.aep') && has(R + '/01_PROJETOS/A.aep'), qual + ': os dois .aep');
		app.open(R + (qual === 'novo' ? '/01_PROJETOS/A.aep' : '/A.aep'));

		const res = does('migrateUndo');

		eq([res.failed, itens()], [[], [R + '/img/a.png']], qual + ': a resposta e o item');
		eq(res.mantidos, [qual === 'novo' ? 'A_2.aep' : 'A.aep'], qual + ': o outro fica, com o nome dito');
		eq(does('migrateState').undo, false, qual + ': o registro');
	});
});

test('desfazer: a cópia cortada pela rede no lugar novo (e a de fora, sem marca no diário) sai; com outro conteúdo, fica', function () {
	const a = projetoA();

	put(R + '/img/b.png', 'imagem b');
	put('/Users/d/fora/logo.png', 'logo');
	a.add('b.png', R + '/img/b.png');
	a.add('logo.png', '/Users/d/fora/logo.png');
	put(DIARIO, ['["v",1,' + disk.clock + ']', '["c","/Users/d/fora/logo.png","02_ARQUIVOS/IMAGENS/logo.png"]', '["m","img/a.png","02_ARQUIVOS/IMAGENS/a.png"]', '["m","img/b.png","02_ARQUIVOS/IMAGENS/b.png"]', ''].join('\n'));
	put(R + '/02_ARQUIVOS/IMAGENS/logo.png', 'lo');
	put(R + '/02_ARQUIVOS/IMAGENS/a.png', 'imag');
	put(R + '/02_ARQUIVOS/IMAGENS/b.png', 'outra');
	eq(does('migrateUndo').failed, ['02_ARQUIVOS/IMAGENS/b.png'], 'as falhas');
	eq(tree(R).filter(function (f) { return !/_migracao/.test(f); }), ['02_ARQUIVOS/IMAGENS/b.png', 'A.aep', 'img/a.png', 'img/b.png'], 'a pasta');
	eq([read(R + '/img/a.png'), read(R + '/02_ARQUIVOS/IMAGENS/b.png')], ['imagem a', 'outra'], 'os conteúdos');
});

test('desfazer: a cópia que alguém apagou não prende o item: ele volta ao original', function () {
	const a = projetoA();

	put('/Users/d/fora/logo.png', 'logo');

	const logo = a.add('logo.png', '/Users/d/fora/logo.png');

	migrar();
	delete disk.files[logo.file.fsName];
	eq(does('migrateUndo').mantidos, [], 'os mantidos');
	eq(logo.file.fsName, '/Users/d/fora/logo.png', 'o item');
});

test('desfazer: a cópia sem o original fica, e o item nela', function () {
	const a = projetoA();

	put('/Users/d/fora/logo.png', 'logo');

	const logo = a.add('logo.png', '/Users/d/fora/logo.png');

	migrar();

	const copia = logo.file.fsName;

	delete disk.files['/Users/d/fora/logo.png'];
	eq(does('migrateUndo').mantidos, ['logo.png'], 'os mantidos');
	eq([logo.file.fsName, read(copia)], [copia, 'logo'], 'o item e a cópia');

	// e também quando nenhum item a usa mais: é o que resta do arquivo
	reset();

	const b = projetoA();

	put('/Users/d/fora/logo.png', 'logo');
	b.add('logo.png', '/Users/d/fora/logo.png');
	migrar();
	b.items.pop();
	delete disk.files['/Users/d/fora/logo.png'];
	does('migrateUndo');
	eq(read(copia), 'logo', 'a cópia sem item');
});

test('desfazer: a cópia editada 1 s depois, com o mesmo tamanho, fica; a que só teve a data arredondada sai', function () {
	const a = projetoA();

	put('/Users/d/fora/x.png', 'original');
	put('/Users/d/fora/y.png', 'original');
	a.add('x.png', '/Users/d/fora/x.png');
	a.add('y.png', '/Users/d/fora/y.png');
	migrar();

	const x = disk.files[R + '/02_ARQUIVOS/IMAGENS/x.png'];

	x.data = 'EDITADO!';
	x.mtime += 1000;
	disk.files[R + '/02_ARQUIVOS/IMAGENS/y.png'].mtime += 1000;
	eq(does('migrateUndo').mantidos, ['x.png'], 'os mantidos');
	eq(x.data, 'EDITADO!', 'a edição');
});

test('desfazer: com um projeto salvo depois da migração, as cópias de fora ficam (ele aponta para elas)', function () {
	const a = projetoA();

	put(R + '/B2.aep', 'B2 ORIGINAL');
	put('/Users/d/fora/logo.png', 'logo');
	after.saved.B2 = ['/Users/d/fora/logo.png'];
	a.add('logo.png', '/Users/d/fora/logo.png');
	after.saved.A = [R + '/02_ARQUIVOS/IMAGENS/a.png', R + '/02_ARQUIVOS/IMAGENS/logo.png'];
	migrarTodos();
	disk.clock += HORA;
	put(R + '/01_PROJETOS/B2.aep', 'B2 COM TRABALHO NOVO');

	const res = does('migrateUndo');

	eq([res.newer, res.mantidos], [['B2.aep'], ['logo.png']], 'a resposta');
	ok(has(R + '/02_ARQUIVOS/IMAGENS/logo.png'), 'a cópia saiu');
});

test('desfazer: o religado mexido 1 s depois da migração não é apagado: fica ao lado do original', function () {
	projetoA();
	put(R + '/B2.aep', 'B2 ORIGINAL');
	after.saved.B2 = [];
	migrarTodos();

	const b = disk.files[R + '/01_PROJETOS/B2.aep'];

	b.data = b.data.replace('B2', 'BX');
	b.mtime += 1000;
	eq(does('migrateUndo').mantidos, ['B2_2.aep'], 'os mantidos');
	eq([read(R + '/B2.aep'), read(R + '/B2_2.aep')], ['B2 ORIGINAL', b.data], 'os dois');
});

test('desfazer: o outro projeto que caiu antes de ser salvo volta; mexido depois (sem marca no registro), fica', function () {
	['igual', 'mexido'].forEach(function (qual) {
		reset();
		projetoA();
		put(R + '/B2.aep', 'B2 ORIGINAL');
		after.saved.B2 = [];
		migrar(true);

		const open = app.open;

		app.open = function () { disk.caiu = true; throw new Error('queda'); };
		run('migrateOthersStep');
		app.open = open;
		disk.caiu = false;
		ok(has(DIARIO), 'sem o diário');
		app.open(R + '/01_PROJETOS/A.aep');
		if (qual === 'mexido') put(R + '/01_PROJETOS/B2.aep', 'B2 COM TRABALHO');

		const res = does('migrateUndo');

		eq(res.newer, qual === 'mexido' ? ['B2.aep'] : [], qual + ': os salvos depois');
		eq(read(R + '/B2.aep'), qual === 'mexido' ? 'B2 COM TRABALHO' : 'B2 ORIGINAL', qual + ': o B2');
	});
});

test('desfazer: os projetos que o registro não conhece são ditos (#PAD_165), e a cópia que eles usam fica', function () {
	const a = projetoA();

	put(R + '/01_PROJETOS/PARADO.aep', 'já estava no lugar');
	put(R + '/01_PROJETOS/SEGUIU.aep', 'já estava no lugar');
	put('/Users/d/fora/logo.png', 'logo');
	a.add('logo.png', '/Users/d/fora/logo.png');
	migrar();
	disk.clock += HORA;
	put(R + '/01_PROJETOS/A v2.aep', 'o Salvar como');
	put(R + '/01_PROJETOS/SEGUIU.aep', 'salvo depois da migração');

	const res = run('migrateUndo');
	const texto = avisos(res, 'PAD_165').join();

	ok(res.ok, res.error);
	ok(/A v2\.aep/.test(texto) && /SEGUIU/.test(texto) && !/PARADO/.test(texto), 'o aviso: ' + texto);
	eq(res.data.mantidos, ['logo.png'], 'os mantidos');

	// sem nenhum, não avisa
	reset();
	projetoA();
	migrar();
	eq(avisos(run('migrateUndo'), 'PAD_165'), [], 'sem projeto novo');
});

test('desfazer: o outro projeto que não chegou a sair do lugar, ou que já voltou numa tentativa de antes, não é tomado por novo', function () {
	const montar = function () {
		reset();

		const a = projetoA();

		put(R + '/B2.aep', 'B2');
		put(R + '/img/z.png', 'z');
		put('/Users/d/fora/logo.png', 'logo');
		a.add('logo.png', '/Users/d/fora/logo.png');
	};
	const termina = function (nome) {
		const res = run('migrateUndo');

		ok(res.ok, nome + ': ' + res.error);
		eq(avisos(res, 'PAD_165'), [], nome + ': o aviso');
		eq([res.data.mantidos, res.data.failed], [[], []], nome + ': a resposta');
		eq(tree(R), ['A.aep', 'B2.aep', 'img/a.png', 'img/z.png'], nome + ': a pasta');
	};

	// a migração parou depois da primeira cópia
	montar();
	does('migrateBegin', {});
	does('migrateStep', { count: 1 });
	ok(has(R + '/02_ARQUIVOS/IMAGENS/logo.png') && has(R + '/B2.aep'), 'a cópia feita e o B2 no lugar');
	termina('no meio');

	// o B2 voltou (o arquivo dele, ou o original guardado, com outra data), o z.png não
	[migrar, migrarTodos].forEach(function (como) {
		montar();
		after.saved.B2 = [];
		disk.clock += HORA;
		como();
		disk.clock += HORA;
		disk.refuse = /z\.png$/;
		eq(avisos(run('migrateUndo'), 'PAD_165'), [], 'a primeira tentativa');
		ok(has(R + '/B2.aep') && has(LOG), 'o B2 de volta, com o registro');
		disk.refuse = null;
		termina(como.name + ', na segunda tentativa');
	});
});

test('desfazer: o original de outro projeto cortado pela rede no lugar de antes não é trabalho de ninguém: volta inteiro', function () {
	projetoA();
	put(R + '/B2.aep', 'B2 ORIGINAL');
	after.saved.B2 = [];
	migrarTodos();
	delete disk.files[R + '/01_PROJETOS/B2.aep'];
	disk.clock += HORA;
	put(R + '/B2.aep', 'B2 OR');

	const res = does('migrateUndo');

	eq([res.newer, res.failed, res.mantidos], [[], [], []], 'a resposta');
	eq(read(R + '/B2.aep'), 'B2 ORIGINAL', 'o B2');
	eq(tree(R), ['A.aep', 'B2.aep', 'img/a.png'], 'a pasta');
});

test('desfazer: o arquivo que sumiu das duas pontas sai do registro, com aviso (#PAD_166), e a pasta volta a migrar', function () {
	projetoA();
	put(R + '/img/z.png', 'z');
	migrar();
	delete disk.files[R + '/05_EXTERNOS/img/z.png'];

	const res = run('migrateUndo');

	eq([res.data.failed, avisos(res, 'PAD_166').length], [[], 1], 'a resposta');
	ok(/z\.png/.test(avisos(res, 'PAD_166')[0]), 'o nome no aviso');
	eq(does('migrateState'), { interrupted: false, undo: false }, 'o estado');
	does('migrateBegin');
});

test('migrar de novo: o original guardado pela migração de antes não é movido, nem coberto, nem lido como projeto', function () {
	projetoA();
	put(R + '/B2.aep', 'B2 ORIGINAL');
	after.saved.B2 = [];
	migrarTodos();
	disk.clock += HORA;
	put(R + '/01_PROJETOS/B2.aep', 'B2 DO COLEGA');
	does('migrateUndo');

	const guardado = R + '/05_EXTERNOS/_originais_migracao/B2.aep';

	eq(read(guardado), 'B2 ORIGINAL', 'o guardado');
	app.project.add('a.png', R + '/img/a.png');
	eq(migrar(true).others, 1, 'os outros projetos');
	does('migrateOthersStep');
	does('migrateOthersEnd');
	eq(read(guardado), 'B2 ORIGINAL', 'o guardado, depois da segunda migração');
	eq(does('migrateUndo').failed, [], 'as falhas');
	eq(read(R + '/B2.aep'), 'B2 DO COLEGA', 'o B2');
});

test('migrar: o .aep antigo que não sai é dito (#PAD_169); o projeto que não salva (#PAD_163) ainda se desfaz', function () {
	projetoA();
	disk.refuse = /ATR\/A\.aep$/;
	does('migrateBegin');
	does('migrateStep', { count: 9 });
	eq(avisos(run('migrateEnd'), 'PAD_169').length, 1, 'o aviso');
	disk.refuse = null;
	does('migrateUndo');
	eq(tree(R), ['A.aep', 'img/a.png'], 'a pasta');

	reset();
	projetoA();
	does('migrateBegin');
	does('migrateStep', { count: 9 });
	disk.refuse = /01_PROJETOS\/A\.aep$/;
	refuses('migrateEnd', {}, 'PAD_163');
	disk.refuse = null;
	eq(does('migrateUndo').failed, [], 'as falhas');
	eq(tree(R), ['A.aep', 'img/a.png'], 'a pasta depois da falha');
});

test('migrar: duas sequências de mesmo nome: a segunda vai inteira para a subpasta _2, com os quadros como eram', function () {
	const a = projetoA();
	const azul = sequencia(a, 'AZUL', R + '/azul', 3, function (i) { return 'azul' + i; });
	const verde = sequencia(a, 'VERDE', R + '/verde', 3, function (i) { return 'verde' + i; });
	const fora = sequencia(a, 'FORA', '/Users/d/fora', 3, function (i) { return 'fora' + i; });
	const antes = tree(R);

	eq(does('migratePlan').conflicts, 2, 'os nomes repetidos');
	eq(migrar().failed, [], 'as falhas');

	const vistos = [azul, verde, fora].map(function (it) {
		const dir = parentOf(it.file.fsName);

		eq(tree(dir), ['SEQ_0001.png', 'SEQ_0002.png', 'SEQ_0003.png'], 'os quadros de ' + it.name);

		return tree(dir).map(function (f) { return read(dir + '/' + f); }).join();
	});

	eq(vistos, ['azul1,azul2,azul3', 'verde1,verde2,verde3', 'fora1,fora2,fora3'], 'o que cada item mostra');
	does('migrateUndo');
	eq(tree(R), antes, 'desfeito');
});

test('migrar todos: o arquivo de fora que só o outro projeto usa é copiado, e o outro religado nele', function () {
	projetoA();
	put(R + '/B2.aep', 'AEP<B2>["/Users/d/fora/logo.png"]');
	put('/Users/d/fora/logo.png', 'logo');

	const res = migrar(true);

	eq(res.failed, [], 'as falhas');
	does('migrateOthersStep');
	does('migrateOthersEnd');
	ok(read(R + '/01_PROJETOS/B2.aep').indexOf(R + '/02_ARQUIVOS/IMAGENS/logo.png') > 0, 'o B2: ' + read(R + '/01_PROJETOS/B2.aep'));
});

test('religar os outros: o projeto aberto, mexido antes do passo, é salvo antes de sair da tela', function () {
	projetoA();
	put(R + '/B2.aep', 'B2 ORIGINAL');
	after.saved.B2 = [];
	after.saved.A = [R + '/img/a.png'];
	migrar(true);
	app.project.add('TRABALHO');
	app.project.dirty = true;
	does('migrateOthersStep');
	ok(/TRABALHO/.test(read(R + '/01_PROJETOS/A.aep')), 'o trabalho se perdeu');
});

test('migrar: o item cujo arquivo não chegou ao lugar novo aparece na resposta', function () {
	projetoA();
	does('migrateBegin');
	does('migrateStep', { count: 9 });
	delete disk.files[R + '/02_ARQUIVOS/IMAGENS/a.png'];
	eq(does('migrateEnd').naoReligados, ['a.png'], 'o item');
});

test('o registro que ficou só no arquivo da troca ainda vale; as sobras da gravação não são movidas nem ficam', function () {
	projetoA();
	migrar();

	const troca = R + '/_migracao_padeiro.troca-1700000000000-1.json';

	disk.files[troca] = disk.files[LOG];
	delete disk.files[LOG];
	put(R + '/_migracao_padeiro.novo-123-45.json', '{"mov');
	eq(does('migrateState'), { interrupted: false, undo: true }, 'o estado');
	eq(does('migratePlan').undo, true, 'o plano');
	eq(does('coletarList').migrated, true, 'a lista');
	eq(does('migratePlan').total, 0, 'as sobras no plano');
	refuses('migrateBegin', {}, 'PAD_106');
	eq(does('migrateUndo').failed, [], 'as falhas');
	eq(tree(R), ['A.aep', 'img/a.png'], 'a pasta');
});

test('nomes com & e #: a migração move e religa, e o coletar copia com o nome certo', function () {
	const p = projetoA();

	put(R + '/img/A&B #1.png', 'e comercial');

	const it = p.add('A&B', R + '/img/A&B #1.png');

	eq(migrar().naoReligados, [], 'os não religados');
	eq([it.file.fsName, read(it.file.fsName)], [R + '/02_ARQUIVOS/IMAGENS/A&B #1.png', 'e comercial'], 'o item');

	reset();

	const c = paraColetar();

	put('/Users/d/x/A&B #1.png', 'e comercial');
	c.items = [];
	c.add('A&B', '/Users/d/x/A&B #1.png');

	const q = does('coletarBegin');

	does('coletarStep', { coleta: q.coleta, ids: q.ids });
	eq(itens(), [R + '/02_ARQUIVOS/IMAGENS/A&B #1.png'], 'o item coletado');
});

// a pasta e os arquivos com %XX de verdade no nome, e do lado a pasta que o new Folder abriria no lugar dela
const PORCENTO = [['A%20B', 'A B'], ['A%20B', ''], ['x%41', 'xA'], ['A%2520B', 'A%20B'], ['A%2520B', 'A B'], ['100% FLU', '']];

function pastaPorcento(par) {
	const P = '/Users/d/PROGRAMAS/';
	const r = P + par[0];

	reset();
	['1.png', 'x%41.png', 'xA.png'].forEach(function (n) { put(r + '/img/' + n, n); });
	put(r + '/A.aep', 'A');
	if (par[1]) {
		put(P + par[1] + '/img/1.png', 'da vizinha');
		put(P + par[1] + '/V.aep', 'V');
	}

	const p = show(new Project('A', r + '/A.aep'));

	['1.png', 'x%41.png', 'xA.png'].forEach(function (n) { p.add(n, r + '/img/' + n); });

	return {
		r: r,
		p: p,
		confere: function (quando) {
			eq(p.items.map(function (i) { return read(i.file.fsName); }), p.items.map(function (i) { return i.name; }), par + ', ' + quando + ': o que cada item mostra');
			if (par[1]) eq([tree(P + par[1]), read(P + par[1] + '/img/1.png')], [['V.aep', 'img/1.png'], 'da vizinha'], par + ', ' + quando + ': a vizinha');
			eq(Object.keys(disk.folders).filter(function (f) { return parentOf(f) + '/' === P; }).sort(), par.filter(Boolean).map(function (n) { return P + n; }).sort(), par + ', ' + quando + ': as pastas');
		}
	};
}

test('pasta e arquivo com %XX de verdade no nome: migrar e desfazer não saem dela, e cada item fica com o arquivo dele', function () {
	PORCENTO.forEach(function (par) {
		const c = pastaPorcento(par);
		const antes = tree(c.r);
		const om = { file: new File({ fsName: c.r + '/RENDER/x%41.mov' }) };

		put(c.r + '/RENDER/x%41.mov', 'render');
		put(c.r + '/z%20z/w%20w.png', 'fora do projeto');
		put(c.r + '/02_ARQUIVOS/IMAGENS/1.png', 'já estava'); // sem uso: vai para os externos, e o lugar dele não é livre
		put('/Users/d/fora/q%20q.png', 'q%20q.png');
		put('/Users/d/fora/q q.png', 'outro');
		c.p.add('q%20q.png', '/Users/d/fora/q%20q.png');
		c.p.renderQueue = { numItems: 1, item: function () { return { numOutputModules: 1, outputModule: function () { return om; } }; } };

		eq([migrar().failed, does('coletarList').migrated, does('migrateState').undo], [[], true, true], par + ': as falhas e o registro');
		ok(has(c.r + '/_migracao_padeiro.json'), par + ': o registro na pasta');
		eq(read(om.file.fsName), 'render', par + ': o output');
		eq(['img', 'RENDER', 'z%20z'].filter(function (n) { return disk.folders[c.r + '/' + n]; }), [], par + ': as pastas vazias');
		c.confere('migrado');

		const res = does('migrateUndo');

		eq([res.failed, res.mantidos, om.file.fsName], [[], [], c.r + '/RENDER/x%41.mov'], par + ': o desfazer');
		c.confere('desfeito');
		eq(tree(c.r), antes.concat(['02_ARQUIVOS/IMAGENS/1.png', 'RENDER/x%41.mov', 'z%20z/w%20w.png']).sort(), par + ': a pasta como era');
	});
});

test('pasta com %XX de verdade no nome, com todos os projetos: o original guardado, o religado e o desfazer', function () {
	PORCENTO.forEach(function (par) {
		const c = pastaPorcento(par);

		put(c.r + '/B%20B.aep', 'B ORIGINAL');
		after.saved['B%20B'] = [];
		eq([migrarTodos().projects, read(c.r + '/05_EXTERNOS/' + vm.runInContext('PAD_MIGRATION_BACKUP', ctx) + '/B%20B.aep')], [1, 'B ORIGINAL'], par + ': o religado e o guardado');
		does('migrateUndo');
		eq([read(c.r + '/B%20B.aep'), tree(c.r)], ['B ORIGINAL', ['A.aep', 'B%20B.aep', 'img/1.png', 'img/x%41.png', 'img/xA.png']], par + ': a pasta como era');
		if (par[1]) eq(tree(parentOf(c.r) + '/' + par[1]), ['V.aep', 'img/1.png'], par + ': a vizinha');
	});
});

test('pasta e arquivo com %XX de verdade no nome: o coletar copia para ela, também a sequência e a pasta escolhida', function () {
	PORCENTO.forEach(function (par) { ['', 'escolhida'].forEach(function (como) {
		const c = pastaPorcento(par);

		['x%41.mov', 'xA.mov', 'v%20v.png', 'v v.png'].forEach(function (n) {
			put('/Users/d/fora/' + n, n);
			c.p.add(n, '/Users/d/fora/' + n);
		});
		['S%20S', 'S S'].forEach(function (n) {
			[1, 2, 3].forEach(function (i) { put('/Users/d/seq/' + n + '_000' + i + '.png', n + i); });

			const s = c.p.add(n + '1', '/Users/d/seq/' + n + '_0001.png');

			s.mainSource.isStill = false;
			s.duration = 3;
			s.frameRate = 1;
		});

		const q = does('coletarBegin', como ? { path: c.r } : {});
		const s = does('coletarStep', { coleta: q.coleta, ids: q.ids });

		eq([s.skipped, s.missing, s.files, s.sequences, s.frames], [[], [], 4, 2, 6], par + ' ' + como + ': o passo');
		eq(does('coletarEnd', { coleta: q.coleta }).saved, true, par + ': salvo');
		ok(c.p.items.every(function (i) { return i.file.fsName.indexOf(c.r + '/') === 0; }), par + ' ' + como + ': fora da pasta: ' + itens());
		eq(does('coletarList').items.filter(function (i) { return i.state !== 'ok'; }), [], par + ': o estado na lista');
		c.confere('coletado ' + como);
	}); });
});

test('pasta com %XX de verdade no nome: a migração parada no meio, também com a cópia sem marca e o diário estragado', function () {
	PORCENTO.forEach(function (par) { [false, true].forEach(function (estragado) { comRelogio(function (anda) {
		const c = pastaPorcento(par);
		const antes = tree(c.r);

		put('/Users/d/fora/q%20q.png', 'q%20q.png');
		c.p.add('q%20q.png', '/Users/d/fora/q%20q.png');
		does('migrateBegin');
		does('migrateStep', { count: 99 });
		eq(does('migrateState'), { interrupted: true, undo: true }, par + ': o estado');

		// a gravação das marcas da cópia caiu
		const diario = c.r + '/_migracao_padeiro.andamento';

		put(diario, read(diario).split('\n').filter(function (l) { return !/^\["f".*\d\]$/.test(l); }).join('\n'));
		if (estragado) {
			put(diario, '["v",1,17');
			refuses('migrateUndo', {}, 'PAD_108');
			anda(70000);
			refuses('migrateUndo', {}, 'PAD_108');
			ok(!has(diario) && tree(c.r).some(function (f) { return /^_migracao_padeiro\.estragado/.test(f); }), par + ': o estragado, guardado: ' + tree(c.r));

			return;
		}

		const res = does('migrateUndo');

		eq([res.failed, res.mantidos, tree(c.r)], [[], [], antes], par + ': o desfazer');
		c.confere('desfeito');
	}); }); });
});

test('coletar sem o .aep salvo: a pasta com %XX de verdade no nome gravada nos dados é a usada', function () {
	PORCENTO.forEach(function (par) {
		const c = pastaPorcento(par);
		const n = show(new Project('NOVO'));

		put('/Users/d/fora/q.png', 'q');
		n.add('q', '/Users/d/fora/q.png');
		n.xmpPacket = JSON.stringify({ pasta: c.r });
		coletarTudo();
		eq(itens(), [c.r + '/02_ARQUIVOS/IMAGENS/q.png'], par + ': o item');
		c.confere('coletado');
	});
});

test('religar: o arquivo achado com %XX de verdade no nome é o que entra', function () {
	const c = pastaPorcento(['A%20B', 'A B']);

	put(c.r + '/no%20vo/k%20k.png', 'k%20k.png');
	put(c.r + '/no%20vo/k k.png', 'outro');
	c.p.add('k%20k.png', '/Volumes/fora/k%20k.png'); // só a busca na pasta do projeto acha

	const f = does('coletarReligarFind');

	eq(f.found.map(function (x) { return x.to; }), [c.r + '/no%20vo/k%20k.png'], 'o achado');
	does('coletarReligar', { busca: f.busca, to: { [f.found[0].id]: f.found[0].to } });
	c.confere('religado');
});

// um item faltando com o caminho que o After guardou; discos: os arquivos que há. → o que a busca acha, [caminho, como]
function achados(guardado, discos) {
	reset();
	discos.forEach(function (f) { put(f, f); });

	const p = projetoA();
	const it = p.add('faltando', '/nada');

	it.file = null;
	Object.defineProperty(it, 'footageMissing', { get() { return !this.file; } });
	it.mainSource.missingFootagePath = guardado;

	const f = does('coletarReligarFind');
	const res = f.found.map(function (x) { return [x.to, x.how]; });

	// sem o 'to', o religar procura de novo pelo mesmo caminho
	eq(does('coletarReligar', { busca: f.busca }).religados, res.filter(function (x) { return x[1] === 'volume'; }).length, guardado + ': o religar');

	return res;
}

test('religar: o caminho guardado puro ou codificado acha o arquivo dele, e o que sumiu não vira o vizinho', function () {
	const P = '/Users/d/T/';
	const codifica = function (t) { return encodeURI(t).replace(/&/g, '%26').replace(/#/g, '%23'); };

	['A B/logo.png', 'FOGO & FUMAÇA/ação #1.png', 'T/logo 2.png', 'A%20B/x%41.png', 'T/x%41.png', '100% FLU/50%.png'].forEach(function (f) {
		const vizinhos = [P + 'A B/xA.png', P + 'T/xA.png'];

		eq(achados(P + f, vizinhos.concat(P + f)), [[P + f, 'volume']], f + ', puro');
		eq(achados(P + codifica(f), vizinhos.concat(P + f)), [[P + f, 'volume']], f + ', codificado');
	});
	eq(achados(P + 'T/x%41.png', [P + 'T/xA.png']), [], 'sumiu da pasta, com o xA.png ao lado');
	eq(achados(P + 'x%41/logo.png', [P + 'xA/logo.png', P + 'x%41/outro.png']).filter(function (x) { return x[1] === 'volume'; }), [], 'sumiu da x%41');
	eq(achados(P + 'A%20B/logo%202.png', [P + 'A B/logo 2.png', P + 'A%20B/outro.png']), [], 'sumiu da A%20B, que existe');
	eq(achados(P + 'A%20B/ação%202.png', [P + 'A B/ação 2.png']), [], 'com um acento, não é uma URI');
	eq(achados('/Users/d/T/U/A%20B/velha/k.png', ['/Users/d/T/U/A B/nova/k.png']), [['/Users/d/T/U/A B/nova/k.png', 'busca']], 'a busca parte da pasta de cima, também codificada');
});

test('religar: no Mac, o compartilhamento que só monta agora também acha o caminho puro e o codificado', function () {
	[['A B/logo 2.png', 'A%20B/logo%202.png'], ['A%20B/x%41.png', 'A%20B/x%41.png']].forEach(function (c) {
		reset();

		const monta = vm.runInContext('padMountedPath', ctx);

		ctx.padMountedPath = function (p) { put('/Volumes/NOVO/arte/' + c[0], 'certo'); return p; };
		try {
			eq(vm.runInContext('padReligarCandidate(' + JSON.stringify('/Volumes/NOVO/arte/' + c[1]) + ', {})', ctx).fsName, '/Volumes/NOVO/arte/' + c[0]);
		} finally {
			ctx.padMountedPath = monta;
		}
	});
});

test('o item com o acento separado (NFD) e a pasta com ele junto (NFC): o arquivo movido religa', function () {
	const p = projetoA();

	put(R + '/img/ação.png', 'ação');

	const it = p.add('ação', R + '/img/ação.png');
	const nfd = R + '/img/' + 'ação.png'.normalize('NFD');

	disk.files[nfd] = disk.files[R + '/img/ação.png'];
	it.file = new File(nfd);

	const files = Folder.prototype.getFiles;

	// a pasta lista o nome junto; o item guarda o separado (os dois abrem o mesmo arquivo)
	Folder.prototype.getFiles = function () { return files.call(this).filter(function (f) { return f.fsName !== nfd; }); };

	try {
		migrar();
	} finally {
		Folder.prototype.getFiles = files;
	}
	eq(it.file.fsName, R + '/02_ARQUIVOS/IMAGENS/ação.png', 'o item');
});

test('coletar: dois letterings num quadro transparente (só uma faixa difere) ficam separados', function () {
	const vazio = '\0'.repeat(600000);
	const p = paraColetar();

	p.items = [];
	['JOAO', 'ANA!'].forEach(function (t, i) {
		put('/Users/d/v' + i + '/lettering.tga', vazio + t.repeat(500) + vazio + vazio);
		p.add(t, '/Users/d/v' + i + '/lettering.tga');
	});

	const q = does('coletarBegin');

	does('coletarStep', { coleta: q.coleta, ids: q.ids });
	eq(itens().map(function (f) { return read(f).replace(/\0/g, '').slice(0, 4); }), ['JOAO', 'ANA!'], 'o que cada item mostra');
});

test('coletar: o vídeo grande é comparado por trechos do começo ao fim: a diferença no meio separa, e nem tudo é lido', function () {
	const p = paraColetar();
	const antes = ctx.PAD_SAME_BYTES_WHOLE + ',' + ctx.PAD_SAME_BYTES_CHUNK + ',' + ctx.PAD_SAME_BYTES_SPOTS;

	vm.runInContext('PAD_SAME_BYTES_WHOLE = 1000; PAD_SAME_BYTES_CHUNK = 10; PAD_SAME_BYTES_SPOTS = 5;', ctx); // trechos em 0, 498, 995…

	try {
		p.items = [];
		put('/Users/d/v0/take.mov', 'v'.repeat(2000));
		put('/Users/d/v1/take.mov', 'v'.repeat(995) + 'MEIO' + 'v'.repeat(1001));
		put('/Users/d/v2/take.mov', 'v'.repeat(2000));
		[0, 1, 2].forEach(function (i) { p.add('take', '/Users/d/v' + i + '/take.mov'); });

		const q = does('coletarBegin');

		disk.bytes = 0;
		does('coletarStep', { coleta: q.coleta, ids: q.ids });
		eq(itens().map(function (f) { return f.replace(/.*\//, ''); }), ['take.mov', 'take_2.mov', 'take.mov'], 'os três');
		ok(disk.bytes < 1000, 'leu ' + disk.bytes);
	} finally {
		const v = antes.split(',');

		vm.runInContext('PAD_SAME_BYTES_WHOLE = ' + v[0] + '; PAD_SAME_BYTES_CHUNK = ' + v[1] + '; PAD_SAME_BYTES_SPOTS = ' + v[2] + ';', ctx);
	}
});

test('coletar: o segundo item da mesma sequência (e do mesmo arquivo) não lê os arquivos de novo', function () {
	const p = paraColetar();

	p.items = [];
	put('/Users/d/x/um.png', 'z'.repeat(9000));
	p.add('um', '/Users/d/x/um.png');
	p.add('um de novo', '/Users/d/x/um.png');
	sequencia(p, 'S1', '/Users/d/s', 8, function () { return 'q'.repeat(9000); });
	sequencia(p, 'S2', '/Users/d/s', 8, function () { return 'q'.repeat(9000); });

	const q = does('coletarBegin');

	disk.bytes = 0;

	const res = does('coletarStep', { coleta: q.coleta, ids: q.ids });

	ok(disk.bytes < 9000, 'leu ' + disk.bytes + ' bytes');
	eq([res.files, res.sequences, res.skipped], [2, 2, []], 'a resposta');
	eq([itens()[0] === itens()[1], itens()[2] === itens()[3]], [true, true], 'os itens');

	// outra sequência de mesmo nome, que só difere no último quadro: o segundo item dela vai direto para a _2
	p.items = [];
	sequencia(p, 'S3', '/Users/d/t', 8, function (i) { return (i === 8 ? 'w' : 'q').repeat(9000); });
	sequencia(p, 'S4', '/Users/d/t', 8, function (i) { return (i === 8 ? 'w' : 'q').repeat(9000); });

	const q3 = does('coletarBegin');

	does('coletarStep', { coleta: q3.coleta, ids: [q3.ids[0]] });
	disk.bytes = 0;
	does('coletarStep', { coleta: q3.coleta, ids: [q3.ids[1]] });
	eq([/SEQ_2$/.test(parentOf(itens()[1])), disk.bytes < 9000], [true, true], 'a segunda da _2');
	p.items = [];
	p.add('um', '/Users/d/x/um.png');
	p.add('um de novo', '/Users/d/x/um.png');
	sequencia(p, 'S1', '/Users/d/s', 8, function () { return 'q'.repeat(9000); });
	sequencia(p, 'S2', '/Users/d/s', 8, function () { return 'q'.repeat(9000); });

	// coletar de novo (outra vez, sem a memória): uma leitura só de cada arquivo
	const q2 = does('coletarBegin');

	disk.bytes = 0;
	does('coletarStep', { coleta: q2.coleta, ids: q2.ids });
	ok(disk.bytes < 9000 * 2 * 9 + 9000, 'leu ' + disk.bytes + ' bytes na segunda coleta');
});

test('coletar em passos: a sequência longa devolve a vez no meio, continua de onde parou, e o host recarregado não perde o lugar', function () {
	const p = paraColetar();
	const s = sequencia(p, 'S', '/Users/d/s', 9, function (i) { return 'quadro ' + i; });
	const q = does('coletarBegin');
	const sum = { files: 0, sequences: 0, frames: 0 };
	let ids = q.ids;
	let passos = 0;

	// o tempo de cada passo acaba logo no primeiro arquivo
	vm.runInContext('var DateAntes = Date; var relogio = Date.now(); Date = function (v) { return v === undefined ? new DateAntes(relogio += 10) : new DateAntes(v); }; Date.now = DateAntes.now;', ctx);

	try {
		while (ids.length) {
			ok(++passos < 60, 'não termina');

			const r = does('coletarStep', { coleta: q.coleta, ids: ids, ms: 1 });

			ok(tree(R).length < 40 && r.resta.length <= ids.length, 'o que falta');
			sum.files += r.files;
			sum.sequences += r.sequences;
			sum.frames += r.frames;
			ids = r.resta;
			if (passos === 5) loadHost();
		}
	} finally {
		vm.runInContext('Date = DateAntes;', ctx);
	}

	ok(passos > 5, 'os passos: ' + passos);
	eq(sum, { files: 2, sequences: 1, frames: 9 }, 'a soma');
	eq(tree(parentOf(s.file.fsName)).length, 9, 'os quadros');

	// só os itens pedidos; e o passo sem ms faz tudo de uma vez
	reset();

	const p2 = paraColetar();

	eq(does('coletarBegin', { ids: [p2.items[1].id] }).ids, [p2.items[1].id], 'os pedidos');
	eq(does('coletarStep', { coleta: does('coletarBegin').coleta, ids: p2.items.map(function (i) { return i.id; }) }).files, 2, 'sem ms');
});

test('coletar: com o host recarregado, outro projeto aberto no meio continua recusado', function () {
	paraColetar();

	const q = does('coletarBegin');

	loadHost();
	show(projetoB());
	refuses('coletarStep', { coleta: q.coleta, ids: q.ids }, 'PAD_160');
});

test('coletar: a cópia cortada sai do disco; o projeto que não salva é dito (#PAD_168)', function () {
	paraColetar();
	disk.corta = /um\.png$/;

	const q = does('coletarBegin');

	eq(does('coletarStep', { coleta: q.coleta, ids: q.ids }).skipped, ['um.png'], 'os pulados');
	ok(!has(R + '/02_ARQUIVOS/IMAGENS/um.png'), 'a cópia cortada ficou');
	disk.corta = null;
	disk.refuse = /A\.aep$/;

	const fim = does('coletarEnd', { coleta: q.coleta, files: 1 });

	eq([fim.saved, /^#PAD_168/.test(fim.warnings[0])], [false, true], 'o fim: ' + JSON.stringify(fim));
});

test('host recarregado no meio: a leitura dos outros projetos e o religar deles continuam', function () {
	projetoA();
	put(R + '/B2.aep', 'B2 ORIGINAL');
	after.saved.B2 = [];
	does('migrateReadBegin');
	loadHost();
	does('migrateReadStep');
	does('migrateReadEnd');
	does('migrateBegin', { all: true });
	does('migrateStep', { count: 99 });
	does('migrateEnd');
	loadHost();
	eq(does('migrateOthersStep').done, 1, 'o religar');
	does('migrateOthersEnd');
});

test('projectCurrent: o nunca salvo e vazio, seguido de um convertido, é outro projeto; com o host recarregado, o mesmo é o mesmo', function () {
	show(new Project('novo'));

	const vazio = does('projectCurrent').aberto;

	loadHost();
	eq(does('projectCurrent').aberto, vazio, 'o mesmo, com o host recarregado');
	app.project.add('COMP 1');
	eq(does('projectCurrent').aberto, vazio, 'o mesmo, com uma comp');

	show(new Project('novo 2'));

	const outro = does('projectCurrent').aberto;
	const conv = new Project('convertido');

	ok(outro !== vazio, 'outro vazio');
	conv.add('COMP');
	conv.xmpPacket = JSON.stringify({ atracao: 'OUTRA ATR' });
	show(conv);
	refuses('projectSave', { atracao: 'ATR', what: 'X', root: R, aberto: outro }, 'PAD_160');

	// o outro nunca salvo, sem dados do padeiro
	show(new Project('novo 4'));

	const semDados = does('projectCurrent').aberto;
	const comItens = new Project('de outra pessoa');

	comItens.add('COMP');
	show(comItens);
	refuses('projectSave', { atracao: 'ATR', what: 'X', root: R, aberto: semDados }, 'PAD_160');

	// o mesmo objeto de projeto que ganhou os dados de uma atração (o After converteu no lugar do vazio)
	show(new Project('novo 3'));

	const antes = does('projectCurrent').aberto;

	app.project.add('COMP');
	app.project.xmpPacket = JSON.stringify({ atracao: 'OUTRA ATR' });
	ok(does('projectCurrent').aberto !== antes, 'o convertido no lugar do vazio');
});

test('a guarda pergunta ao After se o item ainda vale (isValid), quando ele responde por um projeto fechado', function () {
	const a = paraColetar();
	const q = does('coletarBegin');
	const b = projetoB();

	// outro projeto com um item de mesmo id e nome, e os itens do antigo ainda respondendo
	b.items = [];
	a.items.forEach(function (it) { b.add(it.name, it.file.fsName, it.id); });
	show(b);
	a.gone = false;
	ctx.isValid = function (it) { return b.items.indexOf(it) >= 0; };

	try {
		refuses('coletarStep', { coleta: q.coleta, ids: q.ids }, 'PAD_160');
	} finally {
		delete ctx.isValid;
	}
});

// ---------------------------------------------------------------
// as quedas, em cenas sorteadas
// ---------------------------------------------------------------

// ---------------------------------------------------------------
// as duas versões convivendo
// ---------------------------------------------------------------

test('duas versões: a de antes desfaz o que esta migrou, com o .aep já no lugar ou não, e o .aep continua no disco', function () {
	['/A.aep', '/01_PROJETOS/A.aep'].forEach(function (onde) {
		[false, true].forEach(function (parou) {
			reset();

			const a = projetoA();

			delete disk.files[R + '/A.aep'];
			mk(R + '/01_PROJETOS');
			a.file = new File(R + onde);
			a.save();
			if (parou) disk.refuse = /_migracao_padeiro\.(json|novo-[\d-]+\.json)/; // só o diário
			migrar();
			disk.refuse = null;
			ok(has(parou ? DIARIO : LOG) && !has(parou ? LOG : DIARIO), 'o registro');
			eq(desfazerNaMain().failed, [], 'as falhas');

			const aeps = tree(R).filter(function (f) { return /\.aep$/.test(f); });

			eq(aeps.length, 1, 'o .aep (' + onde + (parou ? ', pelo diário' : '') + ')');
			eq(itens(), [R + '/img/a.png'], 'os itens');
			ok(read(R + '/' + aeps[0]).indexOf('/img/a.png') > 0, 'o que está salvo: ' + read(R + '/' + aeps[0]));
		});
	});
});

test('duas versões: a de antes desfaz, e nada do que alguém fez depois se perde (a cópia, o outro projeto, o .aep ao lado)', function () {
	[false, true].forEach(function (parou) {
		reset();

		const a = projetoA();

		put('/Users/d/fora/arte.psd', 'psd');
		a.add('arte.psd', '/Users/d/fora/arte.psd');
		put(R + '/B2.aep', 'B2 ORIGINAL');
		put(R + '/C2.aep', 'C2 ORIGINAL');
		after.saved.B2 = [];
		after.saved.C2 = [];
		if (parou) disk.refuse = /_migracao_padeiro\.(json|novo-[\d-]+\.json)/;
		migrarTodos();
		disk.refuse = null;
		disk.clock += 60000; // 1 min depois
		put(R + '/02_ARQUIVOS/IMAGENS/arte.psd', 'psd EDITADO');
		put(R + '/01_PROJETOS/B2.aep', 'B2 COM TRABALHO');

		// a versão de antes não confere qual .aep está aberto
		app.open(R + '/01_PROJETOS/C2.aep');
		desfazerNaMain();

		const tem = Object.keys(disk.files).map(function (f) { return disk.files[f].data; });

		['psd EDITADO', 'B2 COM TRABALHO', 'B2 ORIGINAL', 'C2 ORIGINAL'].forEach(function (c) { ok(tem.indexOf(c) >= 0, 'perdeu "' + c + '"' + (parou ? ' (diário)' : '')); });
		ok(tem.some(function (c) { return /^AEP<A>/.test(c); }), 'perdeu o A');
	});
});

test('duas versões: a queda desta no meio do religar dos outros, desfeita pela de antes, não troca o projeto pela cópia cortada', function () {
	projetoA();
	put(R + '/B2.aep', 'B2 ORIGINAL');
	after.saved.B2 = [];
	migrar(true);
	disk.corta = /_originais_migracao/;
	disk.refuse = /01_PROJETOS\/B2\.aep$/; // nem chega a salvar
	does('migrateOthersStep');

	const guardado = tree(R).filter(function (f) { return /_originais_migracao/.test(f); });

	eq(guardado.length, 1, 'o guardado cortado');
	app.open(R + '/01_PROJETOS/A.aep');
	disk.corta = disk.refuse = null;
	desfazerNaMain();
	eq(read(R + '/B2.aep'), 'B2 ORIGINAL', 'o B2');
});

test('duas versões: esta desfaz o registro da de antes; o .aep antigo que não tinha saído não prende, e fica ao lado', function () {
	const a = projetoA();

	put('/Users/d/fora/arte.psd', 'psd');
	a.add('arte.psd', '/Users/d/fora/arte.psd');
	disk.refuse = /ATR\/A\.aep$/; // o antigo em uso: não sai
	disk.clock += 5000;
	migrar();
	disk.refuse = null;
	registroDaMain();

	const res = does('migrateUndo');

	eq(res.failed, [], 'as falhas');
	eq(does('migrateState').undo, false, 'o registro');
	eq([read(R + '/A_2.aep'), /^AEP<A>/.test(read(R + '/A.aep')), has(R + '/01_PROJETOS/A.aep')], ['A ORIGINAL', true, false], 'os .aep');
	eq(res.mantidos.sort(), ['A_2.aep', 'arte.psd'], 'os mantidos');

	// posto no lugar de antes DEPOIS da migração: esse é de alguém, e prende
	reset();
	projetoA();
	migrar();
	registroDaMain();
	disk.clock += 60000;
	put(R + '/A.aep', 'OUTRO');
	eq(does('migrateUndo').failed, ['01_PROJETOS/A.aep'], 'as falhas com o de alguém');
	eq(read(R + '/A.aep'), 'OUTRO', 'o de alguém');
});

test('duas versões: o registro e o diário não levam nada nas chaves que a de antes apaga', function () {
	const a = projetoA();

	put('/Users/d/fora/arte.psd', 'psd');
	a.add('arte.psd', '/Users/d/fora/arte.psd');
	disk.refuse = /_migracao_padeiro\.(json|novo-[\d-]+\.json)/;
	migrar();
	disk.refuse = null;
	ok(!linhasDoDiario().some(function (l) { return l[0] === 'c' || l[0] === 'p'; }), 'o diário: ' + read(DIARIO));
	eq(diarioNaMain().date, 1, 'a data no diário');
	reset();
	projetoA();
	put('/Users/d/fora/arte.psd', 'psd');
	app.project.add('arte.psd', '/Users/d/fora/arte.psd');
	migrar();

	const log = JSON.parse(read(LOG));

	eq([log.project, log.copies, log.date, log.deFora.length, log.aberto[1]], [undefined, undefined, 1, 1, '01_PROJETOS/A.aep'], 'o registro');
});

// ---------------------------------------------------------------
// a leitura que não responde
// ---------------------------------------------------------------

test('coletar: a leitura vazia dos dois lados não prova que é o mesmo arquivo: copia de novo, com _2', function () {
	const p = paraColetar();

	put(R + '/02_ARQUIVOS/IMAGENS/um.png', 'xx'); // o mesmo tamanho, outro conteúdo
	sequencia(p, 'S', '/Users/d/s', 3, function (i) { return 'novo ' + i; });
	[1, 2, 3].forEach(function (i) { put(R + '/02_ARQUIVOS/IMAGENS/SEQ/SEQ_000' + i + '.png', 'velh ' + i); });
	disk.vazia = /um\.png$|SEQ_/;
	coletarTudo();
	disk.vazia = null;
	eq(itens().map(read), ['um', 'dois', 'novo 1'], 'o que os itens mostram');
	eq(read(R + '/02_ARQUIVOS/IMAGENS/um.png'), 'xx', 'o que já estava lá');
});

test('desfazer: a leitura vazia não apaga nenhum dos dois lados', function () {
	projetoA();
	migrar();
	put(R + '/02_ARQUIVOS/IMAGENS/a.png', 'EDITADO!');
	put(R + '/img/a.png', 'EXPORTA!');
	disk.vazia = /a\.png$/;
	eq(does('migrateUndo').failed, ['02_ARQUIVOS/IMAGENS/a.png'], 'as falhas');
	eq([read(R + '/02_ARQUIVOS/IMAGENS/a.png'), read(R + '/img/a.png')], ['EDITADO!', 'EXPORTA!'], 'os dois');

	// o de tamanho 0 que não é vazio de verdade
	const f = { exists: true, length: 0, open() { return true; }, read() { return 'x'; }, close() {} };

	eq(ctx.padCopiaCortada(f, new File(R + '/img/a.png')), false, 'tamanho 0 com conteúdo');
});

test('comparar: a leitura curta conta como diferente; o WAV grande é lido inteiro, e o vídeo só por trechos com a mesma data', function () {
	const grande = 'x'.repeat(5000);
	const troca = grande.slice(0, 700) + 'y' + grande.slice(701);
	const antes = [ctx.PAD_SAME_BYTES_WHOLE, ctx.PAD_SAME_BYTES_CHUNK, ctx.PAD_SAME_BYTES_SPOTS];
	const igual = function (nome, outraData) {
		put('/Users/d/x/' + nome, grande);
		if (outraData) disk.clock += 5000;
		put('/Users/d/y/' + nome, troca);

		return ctx.padSameFile(new File('/Users/d/x/' + nome), new File('/Users/d/y/' + nome), true);
	};

	vm.runInContext('PAD_SAME_BYTES_WHOLE = 1000; PAD_SAME_BYTES_CHUNK = 10; PAD_SAME_BYTES_SPOTS = 5;', ctx);

	try {
		eq([igual('a.wav'), igual('a.aif'), igual('a.psd'), igual('a.mov'), igual('b.mov', true)], [false, false, false, true, false], 'wav, aif, psd, mov, mov com outra data');
	} finally {
		vm.runInContext('PAD_SAME_BYTES_WHOLE = ' + antes[0] + '; PAD_SAME_BYTES_CHUNK = ' + antes[1] + '; PAD_SAME_BYTES_SPOTS = ' + antes[2] + ';', ctx);
	}

	// os valores de verdade: até 64 MB inteiro, e no vídeo maior 128 trechos
	eq([antes[0], antes[2]], [64 * 1024 * 1024, 128], 'os limites');
	put('/Users/d/x/c', 'abc');
	put('/Users/d/y/c', 'abc');
	eq(ctx.padSameBytes(new File('/Users/d/x/c'), new File('/Users/d/y/c'), 9), false, 'curta dos dois lados');
	eq(ctx.padSameBytes(new File('/Users/d/x/c'), new File('/Users/d/y/c'), 3), true, 'inteira');
});

// ---------------------------------------------------------------
// duas coletas ao mesmo tempo
// ---------------------------------------------------------------

test('coletar em duas janelas: cada uma com a sua guarda; a que termina não solta a outra', function () {
	const a = paraColetar();
	const barra = does('coletarBegin');
	const catador = does('coletarBegin', { path: '/Users/d/outra pasta' });

	ok(barra.coleta && barra.coleta !== catador.coleta, 'os números');
	does('coletarStep', { coleta: barra.coleta, ids: [barra.ids[0]] });
	does('coletarEnd', { coleta: barra.coleta });
	refuses('coletarStep', { coleta: barra.coleta, ids: [] }, 'PAD_160'); // já terminou

	const b = projetoB();

	b.items = [];
	b.add('logo.png', '/Users/d/OUTRA/logo.png', a.items[1].id);
	show(b);
	refuses('coletarStep', { coleta: catador.coleta, ids: [catador.ids[1]] }, 'PAD_160');
	refuses('coletarEnd', { coleta: catador.coleta }, 'PAD_160');
	semMexerNoB(b);
	show(a);
	eq(does('coletarStep', { coleta: catador.coleta, ids: [catador.ids[1]] }).files, 1, 'de volta ao A');
	ok(itens()[1].indexOf('/Users/d/outra pasta/') === 0, 'na pasta da segunda: ' + itens()[1]);
	refuses('coletarStep', { target: R, ids: catador.ids }, 'PAD_160'); // a janela de antes, sem o número
});

test('religar os faltando: com outro projeto aberto entre a busca e o religar, recusa', function () {
	const a = paraColetar();

	a.add('sumiu.png', '/Users/d/x/sumiu.png');

	const busca = does('coletarReligarFind');
	const b = projetoB();
	const to = {};

	to[b.items[0].id] = '/Users/d/x/um.png';
	show(b);
	refuses('coletarReligar', { busca: busca.busca, ids: [b.items[0].id], to: to }, 'PAD_160');
	semMexerNoB(b);
	show(a);
	to[a.items[2].id] = '/Users/d/x/um.png';
	eq(does('coletarReligar', { busca: busca.busca, ids: [a.items[2].id], to: to }).religados, 1, 'no A');
});

// ---------------------------------------------------------------
// o disco que diferencia maiúsculas e acentos (o deste teste)
// ---------------------------------------------------------------

test('disco que diferencia: logo.png e LOGO.png (e ação em NFC e NFD) continuam dois arquivos no coletar e no migrar', function () {
	const nomes = ['logo.png', 'LOGO.png', 'a\u00e7\u00e3o.png', 'ac\u0327a\u0303o.png'];
	const mostra = function () { return app.project.items.map(function (i) { return read(i.file.fsName); }); };

	// as origens em pastas que só diferem na caixa: a cópia tem o mesmo nome
	let p = paraColetar();

	p.items = [];
	nomes.forEach(function (n, i) { put('/Users/d/f/' + n, 'c' + i); p.add(n, '/Users/d/f/' + n); });
	put('/Users/d/F/logo.png', 'c4');
	p.add('logo.png', '/Users/d/F/logo.png');
	coletarTudo();
	eq(mostra(), ['c0', 'c1', 'c2', 'c3', 'c4'], 'coletar');

	reset();
	p = projetoA();
	p.items = [];
	nomes.forEach(function (n, i) { put(R + '/img/' + n, 'c' + i); p.add(n, R + '/img/' + n); });
	nomes.forEach(function (n, i) { put('/Users/d/f/' + n, 'f' + i); p.add(n, '/Users/d/f/' + n); });
	migrar();
	eq(mostra(), ['c0', 'c1', 'c2', 'c3', 'f0', 'f1', 'f2', 'f3'], 'migrar');
	eq(itens().filter(function (f) { return f.indexOf(R + '/02_ARQUIVOS/') !== 0; }), [], 'os lugares');
	does('migrateUndo');
	eq(mostra(), ['c0', 'c1', 'c2', 'c3', 'f0', 'f1', 'f2', 'f3'], 'desfazer');
	eq(itens()[1], R + '/img/LOGO.png', 'o lugar de antes');
});

test('disco que diferencia: SEQ_0001 e seq_0001 na mesma pasta: cada sequência leva os seus quadros', function () {
	const p = paraColetar();

	p.items = [];
	sequencia(p, 'S', '/Users/d/s', 3, function (i) { return 'MAI ' + i; });
	[1, 2, 3].forEach(function (i) { put('/Users/d/s/seq_000' + i + '.png', 'min ' + i); });

	const s = p.add('s', '/Users/d/s/seq_0001.png');

	s.mainSource.isStill = false;
	s.duration = 3;
	s.frameRate = 1;
	coletarTudo();
	eq(p.items.map(function (i) { return tree(parentOf(i.file.fsName)).map(function (f) { return read(parentOf(i.file.fsName) + '/' + f); }); }), [['MAI 1', 'MAI 2', 'MAI 3'], ['min 1', 'min 2', 'min 3']], 'os quadros');
});

// ---------------------------------------------------------------
// o que só não respondeu, o que saiu no meio e o que mudou lá fora
// ---------------------------------------------------------------

test('desfazer: o que só não respondeu continua no registro (sem #PAD_166), e a próxima tentativa volta', function () {
	projetoA();
	put(R + '/img/b.png', 'imagem b');
	migrar();
	disk.some = /IMAGENS\/a\.png$/;

	const r = run('migrateUndo');

	eq(r.data.failed, ['02_ARQUIVOS/IMAGENS/a.png'], 'as falhas');
	ok(JSON.stringify(r.notes || []).indexOf('PAD_166') < 0, 'o aviso: ' + r.notes);
	disk.some = null;
	eq(does('migrateUndo').failed, [], 'a segunda');
	eq([itens(), has(LOG)], [[R + '/img/a.png'], false], 'no fim');
});

test('coletar: o arquivo que saiu do lugar entre o começo e o passo é dito (#PAD_093)', function () {
	paraColetar();

	const q = does('coletarBegin');

	delete disk.files['/Users/d/x/um.png'];

	const s = does('coletarStep', { coleta: q.coleta, ids: q.ids });

	eq([s.files, s.missing], [1, ['um.png']], 'o passo');
	ok(/^#PAD_093.*um\.png/.test(does('coletarEnd', { coleta: q.coleta, files: 1, missing: s.missing }).warnings[0]), 'o aviso');
});

test('desfazer: com o original de fora trocado depois da migração, a cópia (a versão do projeto) fica; só com outra data, sai', function () {
	[['OUTRA VERSÃO', ['arte.psd']], ['psd', []]].forEach(function (c) {
		reset();

		const a = projetoA();

		put('/Users/d/fora/arte.psd', 'psd');
		a.add('arte.psd', '/Users/d/fora/arte.psd');
		migrar();
		disk.clock += HORA;
		put('/Users/d/fora/arte.psd', c[0]);
		eq(does('migrateUndo').mantidos, c[1], 'os mantidos');
		eq(read(a.items[1].file.fsName), 'psd', 'o que o item mostra');
	});
});

test('coletar: a sequência curta igual ao começo da que já está na pasta não ganha os quadros dela', function () {
	const p = paraColetar();

	p.items = [];
	sequencia(p, 'LONGA', '/Users/d/s', 6, function (i) { return 'q' + i; });
	coletarTudo();

	const curta = sequencia(p, 'CURTA', '/Users/d/t', 3, function (i) { return 'q' + i; });

	coletarTudo();
	eq(tree(parentOf(curta.file.fsName)).length, 3, 'os quadros da curta: ' + curta.file.fsName);
});

test('coletar de novo: a sequência já copiada não é lida outra vez; mexida, é', function () {
	const p = paraColetar();

	p.items = [];
	sequencia(p, 'S', '/Users/d/s', 6, function (i) { return ('q' + i).repeat(500); });
	coletarTudo();

	const pasta = parentOf(p.items[0].file.fsName);

	p.items[0].file = new File('/Users/d/s/SEQ_0001.png');
	disk.bytes = 0;
	coletarTudo();
	eq([p.items[0].file.fsName, disk.bytes < 1000], [pasta + '/SEQ_0001.png', true], 'sem mexer (' + disk.bytes + ' bytes)');
	disk.clock += 5000;
	put('/Users/d/s/SEQ_0004.png', ('Z4').repeat(500));
	p.items[0].file = new File('/Users/d/s/SEQ_0001.png');
	coletarTudo();
	eq(read(parentOf(p.items[0].file.fsName) + '/SEQ_0004.png'), 'Z4'.repeat(500), 'o quadro novo');

	// a cópia retocada na pasta do projeto não serve mais pela original
	const pasta2 = parentOf(p.items[0].file.fsName);

	disk.clock += 5000;
	put(pasta2 + '/SEQ_0002.png', 'RT'.repeat(500));
	p.items[0].file = new File('/Users/d/s/SEQ_0001.png');
	coletarTudo();
	eq([read(parentOf(p.items[0].file.fsName) + '/SEQ_0002.png'), read(pasta2 + '/SEQ_0002.png')], ['q2'.repeat(500), 'RT'.repeat(500)], 'o retocado');
});

test('coletar em passos: o prazo vale também na comparação; a origem trocada no meio e o outro item começam a sua sequência', function () {
	const p = paraColetar();

	p.items = [];

	const s = sequencia(p, 'S', '/Users/d/s', 9, function (i) { return 'quadro ' + i; });
	const t = sequencia(p, 'T', '/Users/d/t', 9, function (i) { return 'outro ' + i; });

	coletarTudo([s.id]);
	s.file = new File('/Users/d/s/SEQ_0001.png');
	vm.runInContext('padCopias = { n: 0, lista: {} }; var DateAntes = Date; var relogio = Date.now(); Date = function (v) { return v === undefined ? new DateAntes(relogio += 10) : new DateAntes(v); }; Date.now = DateAntes.now;', ctx);

	try {
		const q = does('coletarBegin');
		const passo = function (id) { return does('coletarStep', { coleta: q.coleta, ids: [id], ms: 1 }).resta.length; };

		disk.bytes = 0;
		eq(passo(s.id), 1, 'parou na comparação');
		ok(disk.bytes < 60, 'leu ' + disk.bytes + ' bytes num passo');
		// outro item entra no meio da comparação do primeiro
		eq(passo(t.id), 1, 'o T começa');
		for (let i = 0; i < 40 && passo(t.id); i++);
		// o designer troca a origem do S no meio
		passo(s.id);
		for (let i = 1; i <= 9; i++) put('/Users/d/z/SEQ_000' + i + '.png', 'trocado' + i);
		s.file = new File('/Users/d/z/SEQ_0001.png');
		for (let i = 0; i < 40 && passo(s.id); i++);
	} finally {
		vm.runInContext('Date = DateAntes;', ctx);
	}

	const quadros = function (it) { return tree(parentOf(it.file.fsName)).map(function (f) { return read(parentOf(it.file.fsName) + '/' + f); }); };

	eq([quadros(t)[8], quadros(t).length], ['outro 9', 9], 'o T');
	eq([quadros(s)[0], quadros(s)[8], quadros(s).length], ['trocado1', 'trocado9', 9], 'o S com a origem nova');
	ok(s.file.fsName.indexOf(R) === 0 && t.file.fsName.indexOf(R) === 0, 'os lugares');
});

test('coletar em passos: o outro item da mesma sequência, com menos quadros, não herda a que parou no meio', function () {
	const p = paraColetar();

	p.items = [];

	const s = sequencia(p, 'S', '/Users/d/s', 9, function (i) { return 'quadro ' + i; });
	const curto = p.add('curto', '/Users/d/s/SEQ_0001.png');

	curto.mainSource.isStill = false;
	curto.duration = 4;
	curto.frameRate = 1;

	const q = does('coletarBegin');

	vm.runInContext('var DateAntes = Date; var relogio = Date.now(); Date = function (v) { return v === undefined ? new DateAntes(relogio += 10) : new DateAntes(v); }; Date.now = DateAntes.now;', ctx);

	try {
		eq(does('coletarStep', { coleta: q.coleta, ids: [s.id], ms: 1 }).resta.length, 1, 'parou no meio');
	} finally {
		vm.runInContext('Date = DateAntes;', ctx);
	}

	eq(does('coletarStep', { coleta: q.coleta, ids: [curto.id] }).frames, 4, 'os quadros do curto');
	eq(does('coletarStep', { coleta: q.coleta, ids: [s.id] }).frames, 9, 'os do outro');
});

test('coletar: o próprio arquivo não é copiado; o que só difere na caixa, num disco que diferencia, não é ele', function () {
	put('/Volumes/VFX/x/a.png', 'um');
	put('/Volumes/VFX/x/A.png', 'do');
	eq([['VFX', 'VFX-1/x/a.png'], ['VFX', 'VFX/x/A.png']].map(function (c) {
		return ctx.padColetarMesmo(new File('/Volumes/' + c[0] + '/x/a.png'), new File('/Volumes/' + c[1]), ctx.padColetarMemoria(), 0);
	}), [true, false], 'o mesmo?');
});

test('desfazer: o outro .aep que a rede só arredondou a data não é dito no #PAD_165; o salvo depois, sim', function () {
	[[1000, 0], [60000, 1]].forEach(function (c) {
		reset();
		projetoA();
		put(R + '/01_PROJETOS/VELHO.aep', 'VELHO');
		migrar();
		disk.files[R + '/01_PROJETOS/VELHO.aep'].mtime += c[0];
		eq(avisos(run('migrateUndo'), 'PAD_165').length, c[1], c[0] + ' ms');
	});
});

test('duas versões: o diário da de antes, com o projeto e a cópia, desfaz nesta', function () {
	projetoA();

	const antes = tree(R);

	disk.refuse = /_migracao_padeiro\.(json|novo-[\d-]+\.json)/;
	migrar();
	disk.refuse = null;
	put(DIARIO, linhasDoDiario().filter(function (l) { return l[0] !== 'a'; }).map(function (l) {
		return JSON.stringify(l[0] === 'v' ? ['v', 1, l[3]] : l[0] === 'o' ? ['p', l[1], l[2]] : l);
	}).join('\n') + '\n');
	does('migrateUndo');
	eq(tree(R), antes, 'o disco');
});

test('desfazer: a cópia que alguém apagou não prende o item, nem com o original trocado', function () {
	const a = projetoA();

	put('/Users/d/fora/arte.psd', 'psd');

	const arte = a.add('arte.psd', '/Users/d/fora/arte.psd');

	migrar();
	delete disk.files[real(arte.file.fsName)];
	disk.clock += HORA;
	put('/Users/d/fora/arte.psd', 'psd novo');
	does('migrateUndo');
	eq(arte.file.fsName, '/Users/d/fora/arte.psd', 'o item');
});

// ---------------------------------------------------------------
// a origem que muda enquanto é lida, e o diário que não veio inteiro
// ---------------------------------------------------------------

// Troca fn(no arquivo) logo depois da operação número 'n' de 'op' (copy ou read) numa das origens, e devolve o de antes
function enquanto(op, re, vezes, muda, fn) {
	const antes = File.prototype[op];
	let k = 0;

	File.prototype[op] = function (a) {
		const res = antes.call(this, a);

		if (re.test(this.fsName) && k++ < vezes) muda(this.fsName, k);

		return res;
	};

	try {
		return fn();
	} finally {
		File.prototype[op] = antes;
	}
}

const renderPorCima = function (f, k) {
	disk.files[real(f)] = { data: 'V' + (k + 1) + read(f).slice(2), mtime: disk.files[real(f)].mtime + 7000 };
};

test('coletar: o render que passa por cima no meio da cópia ou da comparação entra (parado e sequência)', function () {
	[false, true].forEach(function (seq) {
		['copy', 'read'].forEach(function (op) {
			reset();

			const p = paraColetar();
			const origem = seq ? '/Users/d/s/SEQ_0001.png' : '/Users/d/s/l.png';

			p.items = [];
			if (seq) sequencia(p, 'S', '/Users/d/s', 3, function (i) { return 'V1 ' + i; });
			else {
				put(origem, 'V1 1');
				p.add('l', origem);
			}
			if (op === 'read') { // a pasta já tem a cópia da versão 1
				put(R + '/02_ARQUIVOS/IMAGENS/' + (seq ? 'SEQ/SEQ_0001.png' : 'l.png'), 'V1 1');
			}

			const fim = enquanto(op, /\/s\/(SEQ_0001|l)\.png$/, 1, renderPorCima, coletarTudo);

			eq([fim.warnings || [], p.items[0].file.fsName.indexOf(R + '/')], [[], 0], 'coletado na segunda tentativa, sem aviso: ' + seq + ', ' + op);
			eq(read(p.items[0].file.fsName), 'V2 1', (seq ? 'sequência' : 'parado') + ', ' + op);
			p.items[0].file = new File(origem);
			coletarTudo();
			eq(read(p.items[0].file.fsName), 'V2 1', (seq ? 'sequência' : 'parado') + ', ' + op + ', de novo');
		});
	});
});

test('coletar: a origem que não para de mudar não vira cópia, e o aviso (#PAD_093) diz que ainda está sendo gravada', function () {
	[false, true].forEach(function (seq) {
		reset();

		const p = paraColetar();
		const origem = seq ? '/Users/d/s/SEQ_0002.png' : '/Users/d/s/l.png';

		p.items = [];
		if (seq) sequencia(p, 'S', '/Users/d/s', 3, function (i) { return 'V1 ' + i; });
		else {
			put(origem, 'V1 1');
			p.add('l', origem);
		}

		const de = p.items[0].file.fsName;
		const fim = enquanto('copy', /\/s\/(SEQ_0002|l)\.png$/, 99, renderPorCima, coletarTudo);

		ok(/^#PAD_093.*ainda está sendo gravado/.test(fim.warnings[0]), 'o aviso: ' + fim.warnings);
		eq(p.items[0].file.fsName, de, 'o item');
		eq(tree(R).filter(function (f) { return /SEQ_0002|l\.png/.test(f); }), [], 'a cópia');
	});
});

test('coletar: a origem gravada há menos de 5 s não é lembrada (o render refeito com a mesma data entra)', function () {
	[[1000, 'V2'], [60000, 'V1']].forEach(function (c) { // com 1 min, o mesmo tamanho e a mesma data: aceito como igual
		reset();

		const p = paraColetar();

		p.items = [];
		put('/Users/d/s/l.png', 'V1');
		disk.files['/Users/d/s/l.png'].mtime = Date.now() - c[0];
		p.add('l', '/Users/d/s/l.png');
		coletarTudo();
		disk.files['/Users/d/s/l.png'].data = 'V2';
		p.items[0].file = new File('/Users/d/s/l.png');
		coletarTudo();
		eq(read(p.items[0].file.fsName), c[1], c[0] + ' ms');
	});
});

test('migrar: o original de fora trocado durante a cópia não é tomado pelo copiado: o desfazer não perde a versão do projeto', function () {
	const a = projetoA();

	put('/Users/d/fora/arte.psd', 'V1');

	const arte = a.add('arte.psd', '/Users/d/fora/arte.psd');

	enquanto('copy', /fora\/arte\.psd$/, 1, renderPorCima, function () { migrar(); });
	eq(read(arte.file.fsName), 'V2', 'a cópia é a do fim');
	does('migrateUndo');
	eq(read(arte.file.fsName), 'V2', 'depois do desfazer');
});

test('desfazer: o diário ou o registro vazio ou cortado: recusa (#PAD_108) sem apagar nada', function () {
	[DIARIO, LOG].forEach(function (qual) {
		['vazio', 'metade', 'texto pela metade', 'zero'].forEach(function (modo) {
			reset();

			const a = projetoA();

			for (let i = 0; i < 5; i++) put(R + '/soltos/f' + i + '.txt', 'x' + i);
			if (qual === DIARIO) disk.refuse = /_migracao_padeiro\.(json|novo-[\d-]+\.json)/;
			migrar();
			disk.refuse = null;

			const inteiro = read(qual);

			if (modo === 'zero') disk.files[qual].data = '';

			const antes = tree(R);
			const leitura = File.prototype.read;

			File.prototype.read = function (n) {
				const t = leitura.call(this, n);

				if (this.fsName !== qual || modo === 'zero') return t;
				if (modo === 'texto pela metade' && this.encoding === 'BINARY') return t; // só a segunda leitura falha

				return modo === 'vazio' ? '' : t.slice(0, t.length >> 1);
			};

			try {
				ok(/tente desfazer de novo/.test(refuses('migrateUndo', {}, 'PAD_108')), 'a mensagem diz para tentar de novo');
				eq([does('migrateState').undo, does('migratePlan').undo], [true, true], 'a janela continua oferecendo o desfazer');
			} finally {
				File.prototype.read = leitura;
			}

			eq(tree(R), antes, 'o disco, ' + modo);
			disk.files[qual].data = inteiro;
			does('migrateUndo');
			eq(itens(), [R + '/img/a.png'], modo + ': a leitura boa desfaz');
			ok(a.items.length === 1 && !has(qual), 'o registro saiu');
		});
	});
});

test('desfazer: a leitura que falha uma vez só é refeita; a última linha cortada pela queda não prende', function () {
	projetoA();
	disk.refuse = /_migracao_padeiro\.(json|novo-[\d-]+\.json)/;
	migrar();
	disk.refuse = null;
	disk.files[DIARIO].data += '["q","/x/a\u00e7';

	const leitura = File.prototype.read;
	let k = 0;

	File.prototype.read = function (n) {
		const t = leitura.call(this, n);

		return this.fsName === DIARIO && !k++ ? '' : t;
	};

	try {
		does('migrateUndo');
	} finally {
		File.prototype.read = leitura;
	}
	eq([itens(), has(DIARIO)], [[R + '/img/a.png'], false], 'desfeito');
});

test('desfazer: o registro ilegível com o diário ainda na pasta: o diário vale', function () {
	projetoA();
	disk.refuse = /_migracao_padeiro\.(json|novo-[\d-]+\.json)/;
	migrar();
	disk.refuse = null;
	put(LOG, '');
	does('migrateUndo');
	eq([itens(), has(LOG), has(DIARIO)], [[R + '/img/a.png'], false, false], 'desfeito');
});

test('migrar: o After que cai ao começar o diário não deixa um diário vazio na pasta', function () {
	for (let n = 1; n < 12; n++) {
		reset();
		projetoA();
		disk.queda = n;
		run('migrateBegin');

		if (has(DIARIO)) ok(linhasDoDiario()[0][0] === 'v' && linhasDoDiario().slice(-1)[0][0] === 'a', 'queda ' + n + ': ' + read(DIARIO));
	}
});

test('migrar: com os itens em outra caixa que o disco, a pasta é listada uma vez, não uma por arquivo', function () {
	const conta = function (outra) {
		reset();

		const p = projetoA();
		const listar = Folder.prototype.getFiles;
		let n = 0;

		p.items = [];
		for (let i = 0; i < 60; i++) {
			put(R + '/img/f' + i + '.png', 'f' + i);
			p.add('f' + i, R + '/img/f' + i + '.png');
			if (outra) Object.defineProperty(p.items[i], 'footageMissing', { value: false }); // o disco que não diferencia
			if (outra) {
				p.items[i].file = new File(R + '/IMG/F' + i + '.png');
				Object.defineProperty(p.items[i].file, 'exists', { value: true });
			}
		}
		Folder.prototype.getFiles = function () { n++; return listar.call(this); };

		try {
			does('migratePlan');
		} finally {
			Folder.prototype.getFiles = listar;
		}

		return n;
	};
	const igual = conta(false);
	const outra = conta(true);

	ok(outra <= igual + 6, 'listagens: ' + igual + ' e, em outra caixa, ' + outra);
});

test('coletar em passos: recoletar lendo tudo devolve a vez a cada passo, sem reler o que já foi comparado', function () {
	const p = paraColetar();

	p.items = [];
	sequencia(p, 'S', '/Users/d/s', 9, function (i) { return ('q' + i).repeat(500); });
	coletarTudo();
	p.items[0].file = new File('/Users/d/s/SEQ_0001.png');
	// o After reaberto: sem a memória; e origens novas demais para lembrar
	vm.runInContext('padCopias = { n: 0, lista: {} }; PAD_COPIA_NOVA_MS = 1e12; var DateAntes = Date; var relogio = Date.now(); Date = function (v) { return v === undefined ? new DateAntes(relogio += 10) : new DateAntes(v); }; Date.now = DateAntes.now;', ctx);
	disk.bytes = 0;

	let passos = 0;
	let maior = 0;

	try {
		const q = does('coletarBegin');
		let ids = q.ids;

		while (ids.length && passos < 60) {
			const de = disk.bytes;

			ids = does('coletarStep', { coleta: q.coleta, ids: ids, ms: 1 }).resta;
			maior = Math.max(maior, disk.bytes - de);
			passos++;
		}
	} finally {
		vm.runInContext('Date = DateAntes; PAD_COPIA_NOVA_MS = 5000;', ctx);
	}
	ok(passos > 5 && maior <= 4000, passos + ' passos, o maior leu ' + maior);
	ok(disk.bytes <= 9 * 2000, 'leu ' + disk.bytes + ': cada quadro (o de lá e o de cá) uma vez só');
});

// Coleta em passos de um bloco cada (o relógio anda 10 ms por consulta, e o prazo é de 1 ms), com blocos de 100 bytes.
// entre: o que acontece depois de cada passo (n, o número dele). → { passos, maior (o que mais leu), fim }
function aosBlocos(entre, trechoDesde) {
	vm.runInContext('padCopias = { n: 0, lista: {} }; PAD_COPIA_NOVA_MS = 1e12; PAD_SAME_BYTES_CHUNK = 100; PAD_SAME_BYTES_SPOTS = 4; PAD_SAME_BYTES_WHOLE = ' + (trechoDesde || 1e12) + '; var DateAntes = Date; var relogio = Date.now(); Date = function (v) { return v === undefined ? new DateAntes(relogio += 10) : new DateAntes(v); }; Date.now = DateAntes.now;', ctx);

	const out = { passos: 0, maior: 0, fim: null };

	disk.bytes = 0;

	try {
		const q = does('coletarBegin');
		const soma = { coleta: q.coleta, files: 0, sequences: 0, frames: 0, skipped: [], missing: [] };
		let ids = q.ids;

		while (ids.length) {
			const de = disk.bytes;
			const x = does('coletarStep', { coleta: q.coleta, ids: ids, ms: 1 });

			out.maior = Math.max(out.maior, disk.bytes - de);
			if (++out.passos > 400) throw new Error('não termina');
			['files', 'sequences', 'frames'].forEach(function (k) { soma[k] += x[k]; });
			soma.skipped = soma.skipped.concat(x.skipped);
			ids = x.resta;
			if (entre) entre(out.passos);
		}
		out.fim = does('coletarEnd', soma);
	} finally {
		vm.runInContext('Date = DateAntes; PAD_COPIA_NOVA_MS = 5000; PAD_SAME_BYTES_CHUNK = 512 * 1024; PAD_SAME_BYTES_SPOTS = 128; PAD_SAME_BYTES_WHOLE = 64 * 1024 * 1024;', ctx);
	}

	return out;
}

const LA = '/Users/d/s/v.mov';
const GRANDE = 'abcdefghij'.repeat(200); // 20 blocos

// um vídeo só, com a cópia dele já na pasta, de outra data
function umVideo(copia) {
	reset();

	const p = paraColetar();

	p.items = [];
	put(LA, GRANDE);
	p.add('v', LA);
	coletarTudo();
	p.items[0].file = new File(LA);

	const la = Object.keys(disk.files).filter(function (f) { return f.indexOf(R) === 0 && /\/v\.mov$/.test(f); });

	eq(la.length, 1, 'a cópia');
	disk.files[la[0]].data = copia || GRANDE;
	disk.files[la[0]].mtime += 90000;

	return { p: p, copia: la[0] };
}

test('coletar em passos: um arquivo grande só é comparado em partes, sem reler, e continua de onde parou', function () {
	[0, 500].forEach(function (trechos) { // 500: com os trechos espalhados antes do arquivo inteiro
		const v = umVideo();
		const x = aosBlocos(null, trechos);

		ok(x.maior <= (trechos ? 400 : 200), 'o maior passo leu ' + x.maior); // dos trechos para o arquivo inteiro: um bloco de cada
		ok(x.passos >= 20, x.passos + ' passos');
		ok(disk.bytes <= 2 * (GRANDE.length + (trechos ? 400 : 0)), 'leu ' + disk.bytes);
		eq([v.p.items[0].file.fsName, x.fim.files, x.fim.warnings], [v.copia, 1, []], 'reaproveitou a cópia');
	});

	// a diferença no segundo bloco, fora dos trechos: a leitura inteira começa do começo
	const outra = umVideo(GRANDE.slice(0, 150) + '#' + GRANDE.slice(151));

	aosBlocos(null, 500);
	ok(outra.p.items[0].file.fsName !== outra.copia, 'a cópia diferente não vale');
});

test('coletar em passos: a origem ou a cópia que muda entre os passos recomeça a comparação', function () {
	const muda = function (f, em, texto) {
		return function (n) {
			if (n === em) disk.files[f] = { data: texto, mtime: disk.files[f].mtime + 7000 };
		};
	};
	const outro = 'Z' + GRANDE.slice(1); // a diferença está num bloco que já tinha sido comparado
	let v = umVideo();

	aosBlocos(muda(LA, 10, outro));
	ok(v.p.items[0].file.fsName !== v.copia && read(v.p.items[0].file.fsName) === outro, 'a origem nova entra: ' + v.p.items[0].file.fsName);

	v = umVideo();
	aosBlocos(muda(v.copia, 10, outro));
	ok(v.p.items[0].file.fsName !== v.copia && read(v.p.items[0].file.fsName) === GRANDE, 'a cópia mexida não vale');

	v = umVideo();

	const x = aosBlocos(muda(LA, 10, GRANDE));

	eq(v.p.items[0].file.fsName, v.copia, 'só a data mudou: recomeça e reaproveita');
	ok(disk.bytes > 1.4 * 2 * GRANDE.length, 'recomeçou: ' + disk.bytes + ', ' + x.passos);
});

test('coletar em passos: a origem que muda a cada passo não prende a coleta', function () {
	const v = umVideo();
	const x = aosBlocos(function () { disk.files[LA].mtime += 1000; });

	ok(x.passos < 20, x.passos + ' passos');
	eq(read(v.p.items[0].file.fsName), GRANDE, 'o item');
});

test('coletar em passos: o nome já descartado (outro arquivo, diferente só no fim) não é comparado de novo a cada passo', function () {
	const v = umVideo(GRANDE.slice(0, -1) + 'X');

	put(v.copia.replace('v.mov', 'v_2.mov'), GRANDE);
	disk.files[v.copia.replace('v.mov', 'v_2.mov')].mtime += 90000;

	const x = aosBlocos();

	eq(v.p.items[0].file.fsName, v.copia.replace('v.mov', 'v_2.mov'), 'a segunda é a dele');
	ok(disk.bytes <= 4 * GRANDE.length && x.maior <= 400, 'leu ' + disk.bytes + ', o maior passo ' + x.maior);
});

test('coletar em passos: o quadro grande da sequência também para no meio', function () {
	const p = paraColetar();

	p.items = [];
	sequencia(p, 'S', '/Users/d/s', 3, function (i) { return i + GRANDE; });
	coletarTudo();

	const copia = p.items[0].file.fsName;

	p.items[0].file = new File('/Users/d/s/SEQ_0001.png');

	const x = aosBlocos();

	ok(x.maior <= 200, 'o maior passo leu ' + x.maior);
	eq([p.items[0].file.fsName, x.fim.frames], [copia, 3], 'reaproveitou');
});

test('coletar: num disco que diferencia, logo.png e LOGO.png iguais por dentro ganham cada um a sua cópia', function () {
	const p = paraColetar();

	p.items = [];
	['logo.png', 'LOGO.png'].forEach(function (n) {
		put('/Users/d/s/' + n, 'igual');
		p.add(n, '/Users/d/s/' + n);
	});
	coletarTudo();
	eq(p.items.map(function (it) { return it.file.fsName.replace(/.*\//, ''); }), ['logo.png', 'LOGO.png'], 'as cópias');
});

// O relógio do host: anda(ms) soma ao de verdade (negativo: para trás), até o fim de fn
function comRelogio(fn) {
	let salto = 0;

	ctx.padSaltoDoRelogio = function () { return salto; };
	vm.runInContext('var DateAntes = Date; Date = function (v) { return v === undefined ? new DateAntes(DateAntes.now() + padSaltoDoRelogio()) : new DateAntes(v); }; Date.now = DateAntes.now;', ctx);

	try {
		return fn(function (ms) { salto += ms; });
	} finally {
		vm.runInContext('Date = DateAntes;', ctx);
	}
}

const estragados = function () { return tree(R).filter(function (f) { return /estragado/.test(f); }); };

test('desfazer: o registro (ou o diário) estragado de verdade é guardado com outro nome depois de um minuto igual, com aviso', function () {
	[[LOG, 'lixo'], [LOG, 'zero'], [LOG, 'cortado'], [DIARIO, 'zero'], [DIARIO, 'lixo'], [DIARIO, 'cortado']].forEach(function (c) { comRelogio(function (anda) {
		reset();
		projetoA();
		if (c[0] === DIARIO) disk.refuse = /_migracao_padeiro\.(json|novo-[\d-]+\.json)/;
		migrar();
		disk.refuse = null;

		// cortado: os das cenas presas (a de antes caiu na primeira linha do diário, ou antes do primeiro arquivo do registro)
		const partes = { lixo: '}lixo{}\n', zero: '', cortado: c[0] === LOG ? '{"version":1,"date":1,"project":["A.aep","01_PROJETOS/A.aep"],"moves":[["img/a.png","02_' : '["v",1,1798' };

		disk.files[c[0]].data = partes[c[1]];

		const antes = tree(R).filter(function (f) { return !/_migracao_padeiro/.test(f); });

		[0, 1000, 50000].forEach(function (ms) {
			anda(ms);
			ok(/tente desfazer de novo daqui a um minuto/.test(refuses('migrateUndo', {}, 'PAD_108')), 'antes do minuto, pede para tentar de novo');
			ok(has(c[0]), 'antes do minuto, não mexe');
		});
		anda(10000);

		const erro = refuses('migrateUndo', {}, 'PAD_108');
		const guardado = tree(R).filter(function (f) { return /_migracao_padeiro/.test(f); });

		eq(guardado.length, 1, 'só o guardado');
		ok(/estragado/.test(guardado[0]) && erro.indexOf(guardado[0]) > 0 && /1 item do projeto aberto usa/.test(erro), erro);
		eq(read(R + '/' + guardado[0]), partes[c[1]], 'inteiro como estava');
		eq(tree(R).filter(function (f) { return !/_migracao_padeiro/.test(f); }), antes, 'os arquivos ficam');
		eq(does('migrateState'), { interrupted: false, undo: false }, 'a pasta está livre');

		// migrar e desfazer de novo não leva nem apaga o guardado
		put(R + '/solto.png', 'solto');
		app.project.add('solto', R + '/solto.png');
		migrar();
		eq(read(R + '/' + guardado[0]), partes[c[1]], 'a migração não o leva');
		does('migrateUndo');
		eq(read(R + '/' + guardado[0]), partes[c[1]], 'o desfazer não o apaga');
	}); });
});

test('desfazer: a rede que volta entre as duas leituras: o diário bom, sem registro nem sobra ao lado, não é tomado por estragado', function () {
	comRelogio(function (anda) {
		projetoA();
		disk.refuse = /_migracao_padeiro\.(json|novo-[\d-]+\.json)/;
		migrar();
		disk.refuse = null;
		eq(tree(R).filter(function (f) { return /_migracao/.test(f); }), ['_migracao_padeiro.andamento'], 'só o diário');

		const diario = read(DIARIO);

		[0, 1000, 120000].forEach(function (ms) {
			anda(ms);
			eq(vm.runInContext('padUndoEstragado(' + JSON.stringify(R) + ')', ctx), null, 'vale o erro de antes');
			eq([read(DIARIO), estragados()], [diario, []], 'o diário fica');
		});
		eq(does('migrateUndo').failed, [], 'e o desfazer segue');
	});
});

// Um computador migra um pedaço, outro (com a pasta aberta) desfaz, e o que migrava segue e cai. migra, desfaz: o host
// de cada um (aqui é um After só: a migração de quem migra fica guardada enquanto o outro desfaz)
test('dois computadores: o que migra recria o diário sem o começo e cai: o desfazer volta tudo e avisa', function () {
	const a = projetoA();

	for (let i = 0; i < 8; i++) {
		put(R + '/img/f' + i + '.png', 'f' + i);
		a.add('f' + i, R + '/img/f' + i + '.png');
	}

	const antes = tree(R);

	does('migrateBegin');
	does('migrateStep', { count: 2 });

	const plano = vm.runInContext('padMigration', ctx);

	does('migrateUndo');
	eq([tree(R), has(DIARIO)], [antes, false], 'o outro desfez');

	ctx.padDeAntes = plano;
	vm.runInContext('padMigration = padDeAntes;', ctx);
	plano.guarda = ctx.padGuardarProjeto();
	does('migrateStep', { count: 4 });
	ok(linhasDoDiario().length && linhasDoDiario().every(function (l) { return l[0] !== 'v'; }), 'o diário sem o começo');
	vm.runInContext('padMigration = null;', ctx); // o After dele caiu

	const res = run('migrateUndo');

	ok(res.ok, JSON.stringify(res));
	ok(res.notes.some(function (n) { return /#PAD_108.*incompleto/.test(n); }), 'avisa: ' + res.notes);
	eq([tree(R), res.data.failed], [antes, []], 'tudo de volta');
	ok(a.items.every(function (it) { return has(it.file.fsName); }), 'nenhum item sem arquivo');
});

test('dois computadores: o diário da de antes, sem o começo, também desfaz', function () {
	projetoA();
	mk(R + '/02_ARQUIVOS/IMAGENS');
	disk.files[R + '/02_ARQUIVOS/IMAGENS/a.png'] = disk.files[R + '/img/a.png'];
	delete disk.files[R + '/img/a.png'];
	put(DIARIO, '["m","img/a.png","02_ARQUIVOS/IMAGENS/a.png"]\n');

	const res = run('migrateUndo');

	ok(res.ok, JSON.stringify(res));
	eq([read(R + '/img/a.png'), has(DIARIO)], ['imagem a', false], 'voltou');
});

test('desfazer: o registro cortado no disco: na segunda tentativa volta o que se lê dele, a cópia fica, e o aviso diz', function () {
	const a = projetoA();

	put(R + '/img/b.png', 'imagem b');
	a.add('b.png', R + '/img/b.png');
	put('/Users/d/fora/c.png', 'imagem c');
	a.add('c.png', '/Users/d/fora/c.png');
	migrar();

	const inteiro = read(LOG);
	const cortado = inteiro.slice(0, inteiro.indexOf('"queue"') + 4); // as cópias chegaram, os outros projetos não

	disk.files[LOG].data = cortado;
	refuses('migrateUndo', {}, 'PAD_108');
	eq(read(LOG), cortado, 'a primeira não mexe');

	const res = run('migrateUndo');
	const guardado = tree(R).filter(function (f) { return /estragado/.test(f); });

	ok(res.ok, JSON.stringify(res));
	eq([read(R + '/img/a.png'), read(R + '/img/b.png')], ['imagem a', 'imagem b'], 'os movidos voltaram');
	ok(tree(R).some(function (f) { return /c\.png$/.test(f); }) && has('/Users/d/fora/c.png'), 'a cópia fica: outro projeto pode usar');
	eq([guardado.length, read(R + '/' + guardado[0]), has(LOG)], [1, cortado, false], 'o cortado guardado');
	ok(res.notes.some(function (n) { return /#PAD_108.*incompleto/.test(n) && n.indexOf(guardado[0]) > 0; }), 'avisa: ' + res.notes);
});

test('desfazer: o registro cortado que não pôde ser refeito volta para o lugar; o que falta desfazer continua marcado', function () {
	const a = projetoA();

	put(R + '/img/b.png', 'imagem b');
	a.add('b.png', R + '/img/b.png');
	migrar();

	const inteiro = read(LOG);
	const cortado = inteiro.slice(0, inteiro.indexOf('"queue"') + 4);

	disk.files[LOG].data = cortado;
	refuses('migrateUndo', {}, 'PAD_108');
	disk.refuse = /_migracao_padeiro\.novo-/;
	refuses('migrateUndo', {}, 'PAD_108');
	eq([read(LOG), tree(R).filter(function (f) { return /estragado/.test(f); })], [cortado, []], 'de volta ao lugar');
	disk.refuse = null;

	put(R + '/img/b.png', 'outro'); // o lugar de antes ocupado: este não volta
	eq(does('migrateUndo').failed.length, 1, 'um ficou');
	ok(/estragado/.test(JSON.parse(read(LOG)).parcial), 'o que ficou continua marcado: ' + read(LOG));
	delete disk.files[R + '/img/b.png'];
	eq(does('migrateUndo').failed, [], 'agora sim');
	eq([read(R + '/img/b.png'), has(LOG)], ['imagem b', false], 'voltou');
});

test('desfazer: a queda em qualquer ponto de aproveitar o registro cortado não deixa a pasta sem ele', function () {
	let quedas = 0;

	for (let n = 1; n < 40; n++) {
		reset();

		const a = projetoA();

		put(R + '/img/b.png', 'imagem b');
		a.add('b.png', R + '/img/b.png');
		migrar();

		const inteiro = read(LOG);

		disk.files[LOG].data = inteiro.slice(0, inteiro.indexOf('"queue"') + 4);
		refuses('migrateUndo', {}, 'PAD_108');
		disk.escritas = 0;
		disk.queda = n;
		run('migrateUndo');
		if (!disk.caiu) break;
		quedas++;
		disk.queda = 0;
		disk.caiu = false;

		// o After reaberto, com o .aep que está no disco
		vm.runInContext('padEstragadoVisto = null;', ctx);
		app.project.file = new File(has(R + '/01_PROJETOS/A.aep') ? R + '/01_PROJETOS/A.aep' : R + '/A.aep');
		for (let i = 0; i < 3 && does('migrateState').undo; i++) run('migrateUndo');
		eq([read(R + '/img/a.png'), read(R + '/img/b.png')], ['imagem a', 'imagem b'], 'queda ' + n);
	}
	ok(quedas > 5, quedas + ' quedas');
});

test('desfazer: a rede que cai ao guardar o registro estragado: a mensagem diz o nome em que ele ficou', function () {
	projetoA();
	migrar();
	put(LOG, '');
	put(DIARIO, '');

	const troca = File.prototype.rename;
	let erro = '';

	comRelogio(function (anda) {
		refuses('migrateUndo', {}, 'PAD_108');
		anda(61000);

		let n = 0;

		File.prototype.rename = function (nome) { return n++ ? false : troca.call(this, nome); };

		try {
			erro = refuses('migrateUndo', {}, 'PAD_108');
		} finally {
			File.prototype.rename = troca;
		}
	});
	eq(estragados().length, 1, 'um ficou com outro nome');
	ok(erro.indexOf(estragados()[0]) > 0 && !/nada foi mexido/.test(erro), erro);
});

test('desfazer: o diário bom que veio curto, com o tamanho também curto, não é apagado: o resto volta depois', function () {
	[1, 2, 3, 4, 5].forEach(function (linhas) {
		[false, true].forEach(function (ocupado) { // ocupado: um arquivo não volta, e o que falta iria para o registro
			reset();

			const a = projetoA();

			for (let i = 0; i < 5; i++) {
				put(R + '/img/f' + i + '.png', 'f' + i);
				a.add('f' + i, R + '/img/f' + i + '.png');
			}

			const antes = tree(R);

			does('migrateBegin');
			does('migrateStep', { count: 9 });
			vm.runInContext('padMigration = null;', ctx); // o After caiu

			const bom = read(DIARIO);
			const curto = bom.split('\n').slice(0, 2 + linhas).join('\n') + '\n';
			const leitura = File.prototype.read;
			const tamanho = Object.getOwnPropertyDescriptor(File.prototype, 'length');
			const vale = function (f) { return f.fsName === DIARIO && read(DIARIO) === bom; };

			if (ocupado) put(R + '/img/a.png', 'outro');
			File.prototype.read = function (n) { return vale(this) ? curto : leitura.call(this, n); };
			Object.defineProperty(File.prototype, 'length', { configurable: true, get() { return vale(this) ? curto.length : tamanho.get.call(this); } });

			let res;

			try {
				res = run('migrateUndo');
			} finally {
				File.prototype.read = leitura;
				Object.defineProperty(File.prototype, 'length', tamanho);
			}
			ok(res.ok && res.notes.some(function (n) { return /#PAD_108.*desfaça de novo/.test(n); }), 'avisa: ' + JSON.stringify(res));
			ok(has(DIARIO), 'o diário fica');
			if (ocupado) delete disk.files[R + '/img/a.png'];
			eq(does('migrateUndo').failed, [], 'o resto');
			eq([tree(R), has(DIARIO)], [antes, false], linhas + ' linhas: tudo de volta');
		});
	});
});

test('desfazer: o diário em que não dá para gravar (disco cheio): os arquivos voltam, e o aviso diz o motivo certo', function () {
	projetoA();

	const antes = tree(R);

	does('migrateBegin');
	does('migrateStep', { count: 9 });
	vm.runInContext('padMigration = null;', ctx); // o After caiu
	disk.refuse = /_migracao_padeiro\.andamento$/;

	const res = run('migrateUndo');
	const aviso = (res.notes || []).filter(function (n) { return /#PAD_108/.test(n); }).join();

	disk.refuse = null;
	ok(res.ok && /os arquivos voltaram.*não deu para gravar no registro.*desfaça de novo/.test(aviso) && !/rede|outro computador/.test(aviso), JSON.stringify(res));
	eq([read(R + '/img/a.png'), has(DIARIO)], ['imagem a', true], 'voltou, e o diário fica');
	does('migrateUndo');
	eq([tree(R), has(DIARIO)], [antes, false], 'liberado, termina');
});

// Cada caso: o que muda entre as tentativas; o registro bom volta no fim e desfaz
test('desfazer: a leitura curta que muda, ou que volta a ler bem, nunca tira o registro do lugar', function () {
	const mudancas = {
		texto: function (n, f) { f.data = f.inteiro.slice(0, 20 + n % 2) + (n % 2 ? '' : ' '); },
		tamanho: function (n, f) { f.data = f.inteiro.slice(0, 20 + n); },
		data: function (n, f) { f.mtime += 1; },
		'volta a ler': function (n, f) { f.data = n % 2 ? f.inteiro : f.inteiro.slice(0, 20); },
		'some da rede': function (n) { disk.vazia = n % 2 ? /_migracao_padeiro\.json$/ : null; }
	};

	Object.keys(mudancas).forEach(function (qual) {
		reset();
		projetoA();
		migrar();

		const f = disk.files[LOG];

		f.inteiro = f.data;
		f.data = f.inteiro.slice(0, 20);

		// o projeto errado aberto: a leitura boa não chega a desfazer
		const certo = app.project;
		const errado = new Project('B', '');

		put(R + '/B.aep', 'B');
		errado.file = new File(R + '/B.aep');
		app.project = errado;

		comRelogio(function (anda) {
			for (let n = 1; n < 8; n++) {
				run('migrateUndo');
				anda(61000);
				mudancas[qual](n, f);
			}
		});
		disk.vazia = null;
		eq([estragados(), has(LOG)], [[], true], qual);
		app.project = certo;
		f.data = f.inteiro;
		does('migrateUndo');
		eq(itens(), [R + '/img/a.png'], qual + ': desfeito');
	});
});

test('desfazer: o relógio que anda para trás não prende nem adianta a espera do registro estragado', function () {
	projetoA();
	migrar();
	disk.files[LOG].data = disk.files[LOG].data.slice(0, 20);

	comRelogio(function (anda) {
		refuses('migrateUndo', {}, 'PAD_108');
		anda(-3600000);
		refuses('migrateUndo', {}, 'PAD_108'); // recomeça daqui
		anda(50000);
		refuses('migrateUndo', {}, 'PAD_108');
		eq(estragados(), [], 'não adianta');
		anda(11000);
		refuses('migrateUndo', {}, 'PAD_108');
		eq(estragados().length, 1, 'não prende');
	});
});

test('desfazer: a rede que ora lê o registro, ora não: o registro bom nunca é posto de lado', function () {
	[LOG, DIARIO].forEach(function (qual) {
		for (let bits = 0; bits < 256; bits++) {
			reset();
			projetoA();
			if (qual === DIARIO) disk.refuse = /_migracao_padeiro\.(json|novo-[\d-]+\.json)/;
			migrar();
			disk.refuse = null;

			const ler = ctx.padLerInteiro;
			let n = 0;

			// cada leitura do registro falha ou não, conforme os bits
			ctx.padLerInteiro = function (p) {
				return p === qual && bits >> (n++ % 8) & 1 ? null : ler(p);
			};

			try {
				for (let i = 0; i < 4 && !run('migrateUndo').ok; i++);
			} finally {
				ctx.padLerInteiro = ler;
			}
			ok(!tree(R).some(function (f) { return /estragado/.test(f); }), qual + ', ' + bits);
		}
	});
});

test('desfazer: a rede que não lê o registro, por mais que se tente, não o tira do lugar', function () {
	['vazio', 'metade', 'zero para todos'].forEach(function (modo) {
		reset();
		projetoA();
		migrar();

		const leitura = File.prototype.read;
		const tamanho = Object.getOwnPropertyDescriptor(File.prototype, 'length');
		const zero = modo === 'zero para todos';

		File.prototype.read = function (n) {
			const t = leitura.call(this, n);

			if (zero) return '';
			if (this.fsName !== LOG) return t;

			return modo === 'vazio' ? '' : t.slice(0, t.length >> 1);
		};
		if (zero) Object.defineProperty(File.prototype, 'length', { configurable: true, get() { return 0; } });

		try {
			for (let i = 0; i < 4; i++) refuses('migrateUndo', {}, 'PAD_108');
		} finally {
			File.prototype.read = leitura;
			Object.defineProperty(File.prototype, 'length', tamanho);
		}
		ok(has(LOG), modo + ': o registro está no lugar');
		does('migrateUndo');
		eq(itens(), [R + '/img/a.png'], modo + ': desfeito');
	});
});

// uma cena: arquivos da pasta, de fora e de outro projeto; a queda cai em qualquer escrita do migrar ou do desfazer
function cenaComQueda(seed) {
	let x = seed * 7919 + 17;
	const sorte = function (n) { x = (x * 1103515245 + 12345) % 2147483648; return Math.floor(x / 65536) % n; };

	reset();

	const conteudos = [];
	const novo = function (path, texto) { put(path, texto); conteudos.push(texto); };
	const p = new Project('A', R + '/A.aep');

	for (let i = 0; i < 1 + sorte(3); i++) {
		novo(R + '/img' + sorte(2) + '/f' + i + '.png', 'dentro ' + i);
		p.add('f' + i, Object.keys(disk.files).pop());
	}
	for (let i = 0; i < sorte(3); i++) {
		novo('/Users/d/fora' + i + '/f0.png', 'fora ' + i);
		p.add('fora' + i, '/Users/d/fora' + i + '/f0.png');
	}
	if (sorte(2)) {
		for (let i = 1; i <= 2; i++) novo(R + '/s/SEQ_000' + i + '.png', 'quadro ' + i);
	}
	novo(R + '/solto.txt', 'solto');

	const todos = sorte(2) === 1;

	if (sorte(2) || todos) novo(R + '/B2.aep', 'AEP<B2>' + JSON.stringify([p.items[0].file.fsName]));
	show(p);
	p.save();

	const antes = tree(R);
	const eram = itens();
	const faz = function (fn) {
		try {
			fn();
		} catch (err) {
			if (!disk.caiu && !/queda/.test(err.message)) throw err;
		}
	};
	const volta = function () {
		disk.caiu = false;
		disk.queda = 0;
		disk.escritas = 0;
		vm.runInContext('padMigration = null; padMigrationRead = null; padMigrationRest = null;', ctx);
		app.open(has(R + '/01_PROJETOS/A.aep') ? R + '/01_PROJETOS/A.aep' : R + '/A.aep');
	};
	const inteiro = function (quando) {
		const tem = Object.keys(disk.files).map(function (f) { return disk.files[f].data; });

		conteudos.forEach(function (c) { ok(tem.indexOf(c) >= 0, quando + ': perdeu "' + c + '"'); });
	};

	disk.queda = 1 + sorte(60);
	faz(function () { if (todos) migrarTodos(); else migrar(); });
	inteiro('depois do migrar');
	volta();
	disk.queda = sorte(2) ? 1 + sorte(30) : 0;
	if (does('migrateState').undo) faz(function () { run('migrateUndo'); });
	inteiro('depois do desfazer');

	for (let i = 0; i < 3; i++) {
		volta();
		if (!does('migrateState').undo) break;
		does('migrateUndo');
		inteiro('no desfazer ' + (i + 2));
	}
	eq(does('migrateState').undo, false, 'o registro não sai');
	eq(itens(), eram, 'os itens');
	eq(antes.filter(function (f) { return !has(R + '/' + f); }), [], 'o que não voltou');
}

test('quedas: em 400 cenas sorteadas, nada se perde, e o desfazer devolve tudo', function () {
	for (let seed = 1; seed <= 400; seed++) {
		try {
			cenaComQueda(seed);
		} catch (err) {
			throw new Error('semente ' + seed + ': ' + err.stack.split('\n').slice(0, 3).join(' | '));
		}
	}
});

// ---------------------------------------------------------------
// as idas à rede
// ---------------------------------------------------------------

const EQUIPE = '/Volumes/VFX/PADEIRO/O_PADEIRO_GLOBAL_config.json';
const NA_REDE = '/Volumes/VFX/PROGRAMAS/ATR';

// a configuração da equipe e um projeto na rede, com n vídeos dentro da pasta dele
function projetoNaRede(n) {
	put(EQUIPE, JSON.stringify({ DRIVES: { drives: [{ letter: 'L', path: '//srv/VFX' }], shares: [{ share: 'VFX', server: 'srv' }], defaultServer: 'srv' } }));
	put('/userData/O PADEIRO script/shared_config.txt', EQUIPE);
	put(NA_REDE + '/01_PROJETOS/ATR.aep', 'AEP');
	ctx.padConfigInvalidate();

	const p = new Project('ATR', NA_REDE + '/01_PROJETOS/ATR.aep');

	p.xmpPacket = JSON.stringify({ atracao: 'ATR', pasta: NA_REDE });
	p.revision = 1;
	for (let i = 0; i < n; i++) {
		put(NA_REDE + '/02_ARQUIVOS/VIDEOS/v' + i + '.mov', 'vídeo ' + i);
		p.add('v' + i + '.mov', NA_REDE + '/02_ARQUIVOS/VIDEOS/v' + i + '.mov');
	}

	return show(p);
}

test('mostrar um caminho não vai à rede, e o texto é o do volume que tem o arquivo, sem o sufixo', function () {
	projetoNaRede(0);
	does('appearance');
	mk('/Volumes/OUT/SAIDA');

	const mostra = {
		'/Volumes/VFX/PROGRAMAS/ATR/01_PROJETOS/ATR.aep': '/Volumes/VFX/PROGRAMAS/ATR/01_PROJETOS/ATR.aep',
		'/Volumes/VFX-2/PROGRAMAS/ATR/': '/Volumes/VFX/PROGRAMAS/ATR',
		'/Volumes/VFX/NAO/EXISTE': '/Volumes/VFX/NAO/EXISTE',
		'\\\\srv\\VFX\\PROGRAMAS\\ATR': '/Volumes/VFX/PROGRAMAS/ATR',
		'L:\\PROGRAMAS\\ATR\\01_PROJETOS\\ATR.aep': '/Volumes/VFX/PROGRAMAS/ATR/01_PROJETOS/ATR.aep',
		'/Users/d/a.mov': '/Users/d/a.mov'
	};

	Object.keys(mostra).forEach(function (p) {
		eq(idas(function () { eq(ctx.padDisplayPath(p), mostra[p], p); }), 0, p + ': as idas');
		eq(ctx.padNoVolumeSuffix(new Folder(ctx.padPath(p)).fsName), mostra[p], p + ': o do padPath, que procura');
	});
	// com um %XX no nome, só o disco diz qual é a pasta: aí pergunta
	mk('/Volumes/VFX/A%20B');
	eq(ctx.padDisplayPath('/Volumes/VFX/A%20B'), '/Volumes/VFX/A%20B', 'a pasta com % no nome');
});

test('os relógios da barra e d\'O PROJETISTA: só a data do .aep, e o projeto salvo em outro lugar muda na volta seguinte', function () {
	const p = projetoNaRede(3);

	does('appearance');
	eq(idas(function () { eq(does('projectStatus').state, 'ok'); }) <= 2, true, 'projectStatus: ' + rede.lista);
	eq(idas(function () { eq(does('projectCurrent').created, true); }) <= 2, true, 'projectCurrent: ' + rede.lista);

	// com o volume montado de novo (VFX-1), é a mesma pasta
	p.file = new File({ fsName: '/Volumes/VFX-1/PROGRAMAS/ATR/01_PROJETOS/ATR.aep' });
	eq([does('projectStatus').state, does('projectCurrent').file], ['ok', NA_REDE + '/01_PROJETOS/ATR.aep']);
	p.save('/Users/d/Desktop/ATR.aep');
	eq([does('projectStatus').state, does('projectCurrent').outside], ['out', true]);
});

// o texto da configuração da equipe, com a data dela um segundo depois
function trocaAConfiguracao(fn) {
	const c = JSON.parse(read(EQUIPE));

	fn(c);
	disk.clock += 1000;
	put(EQUIPE, JSON.stringify(c));
}

const BARRA = ['appearance', 'projectStatus', 'barLinks', 'coletarStatus'];

test('com o servidor sem responder, os relógios param de insistir; a rede de volta e um clique são notados', function () {
	projetoNaRede(5);
	BARRA.forEach(function (m) { does(m); });
	eq(does('barLinks').localMode, false);
	rede.agora += 60000;
	rede.fora = true;
	rede.lenta = 5000;

	// um minuto da barra: antes eram mais de 40 idas em cada volta
	const n = idas(function () {
		for (let t = rede.agora + 60000; rede.agora < t; rede.agora += 2000) BARRA.forEach(function (m) { relogio(m); });
	});

	eq(rede.lista.filter(function (l) { return l.indexOf('/Volumes/VFX/PADEIRO') >= 0; }).length, 2, 'as da configuração: o arquivo e a pasta dele');
	ok(n > 0 && n <= 4, n + ' idas: ' + rede.lista.join(', '));
	eq(relogio('barLinks').localMode, true, 'sem a rede, o modo local');

	// a rede volta: o clique (não é um relógio) pergunta na hora, e a volta seguinte da barra já sabe
	rede.fora = false;
	rede.lenta = 0;
	rede.agora += 2000;
	eq(does('ping').localMode, false, 'o clique');
	eq(relogio('barLinks').localMode, false, 'a barra depois dele');
});

test('sem nenhum clique, os relógios notam a volta da rede em até 10 vezes o que a última pergunta demorou', function () {
	projetoNaRede(1);
	relogio('barLinks');
	rede.agora += 60000;
	rede.fora = true;
	rede.lenta = 2000;

	const demorou = 2000 * idas(function () { eq(relogio('barLinks').localMode, true); });

	rede.fora = false;
	rede.lenta = 0;
	rede.agora += 10 * demorou - 1000;
	eq(idas(function () { eq(relogio('barLinks').localMode, true); }), 0, 'antes da hora');
	rede.agora += 2500; // com folga: o tempo de verdade do teste também conta, 10 vezes
	eq(relogio('barLinks').localMode, false);

	// por mais que tenha demorado, no máximo 2 min
	rede.fora = true;
	rede.lenta = 60000;
	rede.agora += 1500;
	eq(relogio('barLinks').localMode, true);
	rede.fora = false;
	rede.lenta = 0;
	rede.agora += 120000;
	eq(relogio('barLinks').localMode, false, '2 min');
});

test('a pessoa (abrir, o foco, depois de uma ação) nunca recebe a resposta guardada para o relógio', function () {
	projetoNaRede(3);

	const estados = function (l) { return l.items.map(function (i) { return i.state; }).join(); };

	rede.fora = true;
	rede.lenta = 30000;
	eq(estados(relogio('coletarList')), 'missing,missing,missing');
	rede.fora = false;
	rede.lenta = 0;
	rede.agora += 2000;
	eq(estados(relogio('coletarList')), 'missing,missing,missing', 'o relógio ainda espera');
	eq(estados(does('coletarList')), 'ok,ok,ok', 'a pessoa');
	eq(estados(relogio('coletarList')), 'ok,ok,ok', 'o relógio, depois dela');
});

test('com o relógio do computador atrasado no meio, o que estava guardado não vale mais', function () {
	projetoNaRede(3);
	rede.fora = true;
	rede.lenta = 5000;

	const lista = relogio('coletarList');

	relogio('projectStatus');
	rede.fora = false;
	rede.lenta = 0;
	rede.agora -= 86400000;
	eq(relogio('barLinks').localMode, false, 'a configuração');
	ok(relogio('projectStatus').key.indexOf('|') > 0, 'a data do projeto');

	const agora = relogio('coletarList', { chave: lista.chave });

	eq(agora.items[0].state, 'ok', 'a lista');
	delete disk.files[NA_REDE + '/02_ARQUIVOS/VIDEOS/v1.mov'];
	rede.agora -= 86400000;
	eq(relogio('coletarList', { chave: agora.chave }).items[1].state, 'missing', 'a lista inteira de antes');
});

test('o render logo depois de uma volta do relógio que falhou, com a rede já de volta, vai para o output do projeto', function () {
	const OUTPUT = '/Volumes/VFX/OUTPUT/ATR';
	const outputLocal = ctx.padOutputLocal;

	ctx.padOutputLocal = function () { return '/Users/d/OUT'; };

	// o relógio e a leitura do foco acabam de falhar; prepara: a ação, com a rede como 'volta' a deixou
	const depoisDaQueda = function (volta) {
		const p = projetoNaRede(1);
		const c = p.add('ATR - CARTELA');

		mk(OUTPUT);
		mk('/Users/d/OUT');
		p.xmpPacket = JSON.stringify({ atracao: 'ATR', pasta: NA_REDE, output: OUTPUT });
		c.numLayers = 0;
		p.selection = [c];
		p.renderQueue.items.add = function () { return { outputModule() { return { templates: [], applyTemplate() {} }; } }; };
		relogio('barLinks');
		rede.agora += 20000;
		rede.fora = true;
		rede.lenta = 5000;
		eq(relogio('barLinks').localMode, true, 'o relógio');
		eq(JSON.parse(ctx.PADX_call('barLinks', '{}', false)).data.localMode, true, 'o foco');
		rede.agora += 20;
		volta();
	};
	const boa = function () { rede.fora = false; rede.lenta = 0; };
	const fila = function () {
		vm.runInContext("PADX_run = { templateData: { outputPath: ['" + OUTPUT + "'] }, newComps: [] };", ctx);

		return does('queueBegin', { outputTemplate: 'H.264' }).outputs;
	};

	try {
		depoisDaQueda(boa);

		const render = does('renderQueue');

		eq([render.local, render.folder], [false, OUTPUT], 'o render final');
		depoisDaQueda(boa);
		eq(fila(), [OUTPUT], 'a fila d\'A FORMA');

		// a rede ainda fora: a configuração é conferida uma vez, no começo da ação, por mais que ela pergunte
		depoisDaQueda(function () {});
		idas(function () { eq(fila(), ['/Users/d/OUT'], 'sem a rede, o output local'); });
		eq(rede.lista.filter(function (l) { return l === 'exists ' + EQUIPE; }).length, 1, 'as conferências');

		// a leitura do foco não insiste: aproveita a conferência que acabou agora
		depoisDaQueda(function () {});
		eq(idas(function () { ctx.PADX_call('appearance', '{}', false); }), 0, 'o foco seguinte');
	} finally {
		ctx.padOutputLocal = outputLocal;
	}
});

test('o painel novo com o host e o carregador de antes ainda na memória do After: nada quebra, e o carregador novo põe o relógio', function () {
	projetoNaRede(1);

	// o embrulho de antes (dois argumentos), numa sessão em que o código ainda não foi recarregado (um fluxo no meio)
	const atual = ctx.PADX_call;

	ctx.PADX_call = function (method, argsJson) { return atual(method, argsJson); };
	eq([relogio('barLinks').localMode, does('barLinks').localMode], [false, false]);

	// a janela seguinte avalia o loader.jsx de novo e, com a assinatura mudada, o index.jsx
	vm.runInContext(readSource(path.join(HOST, 'loader.jsx')), ctx, { filename: 'loader.jsx' });
	eq(vm.runInContext('PADX_hostState("/x", "node|outra")', ctx), 'load');
	loadHost();
	rede.fora = true;
	rede.lenta = 5000;
	relogio('barLinks');
	rede.agora += 2000;
	eq(idas(function () { relogio('barLinks'); }), 0, 'o relógio chegou ao host');
});

test('a configuração que demora: a troca de outra pessoa e o segundo lugar são olhados; só a pasta que falta pula o resto', function () {
	projetoNaRede(1);

	const texto = read(EQUIPE);
	const troca = EQUIPE.replace('.json', '.troca-' + disk.clock + '-1.json');

	// o After acabou de abrir, com a troca no meio: nenhuma leitura de antes
	put('/userData/O PADEIRO script/config_copy.json', texto);
	rede.lenta = 600;
	delete disk.files[EQUIPE];
	put(troca, texto);
	eq(relogio('barLinks').localMode, false, 'a troca no meio');
	delete disk.files[troca];

	// o caminho do instalador num servidor que não responde, e o arquivo ao lado da extensão
	put(new Folder(vm.runInContext('PADX_HOST_PATH', ctx)).parent.parent.fsName + '/O_PADEIRO_GLOBAL_config.json', texto);
	put('/userData/O PADEIRO script/shared_config.txt', '/Volumes/VELHO/x/O_PADEIRO_GLOBAL_config.json');
	ctx.padConfigInvalidate();
	eq(relogio('barLinks').localMode, false, 'o segundo lugar');
	rede.agora += 1000;
	eq(does('ping').localMode, false, 'o clique depois');
});

test('o arquivo da equipe que some por um instante, com os relógios esperando a rede lenta: não entra em modo local', function () {
	projetoNaRede(1);
	rede.lenta = 1500;

	const demorou = 1500 * idas(function () { relogio('barLinks'); });

	// a hora de perguntar chega depois dos 10 s de tolerância; nela, outra pessoa está salvando
	rede.agora += 10 * demorou + 2000;

	const doc = disk.files[EQUIPE];

	delete disk.files[EQUIPE];
	eq(idas(function () { eq(relogio('barLinks').localMode, false); }) > 0, true, 'não perguntou');
	disk.files[EQUIPE] = doc;
});

test('quem salvou: a data guardada de um projeto que volta, ou a que a rede não deu, não anota ninguém', function () {
	const anota = ctx.padEditorsNote;
	let notas = 0;

	vm.runInContext("PAD_SAVE_SEEN = { path: '', time: 0 };", ctx);
	ctx.padEditorsNote = function () { notas++; };
	try {
		projetoNaRede(1);
		rede.lenta = 800;
		relogio('projectStatus');
		put(NA_REDE + '/01_PROJETOS/B.aep', 'AEP');
		show(new Project('B', NA_REDE + '/01_PROJETOS/B.aep'));
		relogio('projectStatus');

		// um colega salva o primeiro enquanto o segundo está aberto
		disk.clock += 60000;
		put(NA_REDE + '/01_PROJETOS/ATR.aep', 'DO COLEGA');

		const a = new Project('ATR', NA_REDE + '/01_PROJETOS/ATR.aep');

		show(a);
		for (let i = 0; i < 20; i++, rede.agora += 2000) relogio('projectStatus');
		eq(notas, 0, 'o projeto que voltou');

		// a rede cai e volta: nada; o salvar feito com ela fora é notado na volta
		rede.agora += 120000;
		rede.fora = true;
		relogio('projectStatus');
		rede.fora = false;
		rede.agora += 120000;
		relogio('projectStatus');
		eq(notas, 0, 'a rede que voltou');

		rede.fora = true;
		rede.agora += 120000;
		relogio('projectStatus');
		rede.fora = false;
		disk.clock += 60000;
		a.save();
		rede.agora += 120000;
		relogio('projectStatus');
		eq(notas, 1, 'o salvar com a rede fora');

		// aberto com a rede fora: a primeira data que chega é a de partida
		rede.fora = true;
		show(new Project('B', NA_REDE + '/01_PROJETOS/B.aep'));
		relogio('projectStatus');
		eq(idas(function () { relogio('projectStatus'); }), 0, 'insistiu');
		rede.fora = false;
		rede.agora += 120000;
		relogio('projectStatus');
		eq(notas, 1, 'aberto com a rede fora');
	} finally {
		ctx.padEditorsNote = anota;
	}
});

test('com a rede boa, a configuração mudada por outra pessoa e o projeto salvo aparecem como antes', function () {
	const p = projetoNaRede(1);
	const letra = function () { return ctx.padPath('M:/x'); };

	rede.lenta = 5; // 5 ms por ida
	const antes = does('projectStatus').key;

	eq(letra(), 'M:/x');
	trocaAConfiguracao(function (c) { c.DRIVES.drives.push({ letter: 'M', path: '//srv/NOVO' }); });
	disk.clock += 1000;
	p.save();
	ok(does('projectStatus').key !== antes, 'o projeto salvo não foi notado na volta seguinte');
	rede.agora += 1501;
	does('appearance');
	eq(letra(), '/Volumes/NOVO/x', 'a configuração, 1,5 s depois');
});

test('com a rede lenta, outro projeto aberto não herda a data do que estava', function () {
	projetoNaRede(1);
	rede.lenta = 1000;

	const um = relogio('projectStatus').key;

	eq(idas(function () { eq(relogio('projectStatus').key, um); }), 0, 'a volta seguinte');
	disk.clock += 5000;
	put(NA_REDE + '/01_PROJETOS/B.aep', 'AEP');
	show(new Project('B', NA_REDE + '/01_PROJETOS/B.aep'));
	eq(relogio('projectStatus').key, NA_REDE + '/01_PROJETOS/B.aep|' + disk.clock);
});

test('salvar a configuração com a rede lenta confere o que está nela agora: a mudança de outra pessoa não é apagada', function () {
	projetoNaRede(0);
	trocaAConfiguracao(function (c) { c.PRODUCTIONS = [{ name: 'A', templatesPath: '//srv/VFX/A' }]; });
	ctx.padConfigInvalidate();

	const aberta = does('configuracaoDaEquipe');

	rede.lenta = 1000;
	rede.agora += 5000;
	relogio('appearance'); // o relógio conferiu, e vai esperar
	trocaAConfiguracao(function (c) { c.PRODUCTIONS = [{ name: 'B', templatesPath: '//srv/VFX/B' }]; });
	refuses('saveConfiguracaoDaEquipe', { productions: [{ name: 'C', templatesPath: '//srv/VFX/C' }], stamp: aberta.stamp }, 'PAD_065');
	eq(JSON.parse(read(EQUIPE)).PRODUCTIONS[0].name, 'B');
});

test('O CATADOR aberto: sem mudança, uma ida por volume, e nenhum processo do sistema', function () {
	projetoNaRede(300);

	const sistema = ctx.system.callSystem;
	let processos = 0;

	ctx.system.callSystem = function (c) { processos++; return sistema(c); };
	try {
		let lista = does('coletarList');

		eq([lista.items.length, processos], [300, 1], 'a primeira');
		eq(idas(function () { ok(does('coletarList', { chave: lista.chave }).igual, 'não disse que está igual'); }) <= 1, true, 'as idas');
		eq(processos, 1, 'os processos');

		// sem a revisão do projeto (o After não diz), a leitura é sempre inteira
		delete app.project.revision;
		lista = does('coletarList');
		eq([lista.chave, !!does('coletarList', { chave: lista.chave }).igual], ['', false]);
	} finally {
		ctx.system.callSystem = sistema;
	}
});

test('O CATADOR: a edição, a troca de projeto, a configuração e o volume que sai e volta aparecem na volta seguinte', function () {
	const p = projetoNaRede(3);
	let lista = does('coletarList');
	const volta = function () {
		const r = does('coletarList', { chave: lista.chave });

		if (!r.igual) lista = r;

		return r.igual ? 'igual' : r.items.map(function (i) { return i.state; }).join();
	};

	eq(volta(), 'igual');

	// religado para um arquivo de fora
	put('/Users/d/x.mov', 'x');
	p.items[0].file = new File({ fsName: '/Users/d/x.mov' });
	p.revision++;
	eq(volta(), 'local,ok,ok', 'a edição');
	eq(volta(), 'igual');

	trocaAConfiguracao(function (c) { c.COLETAR = { folders: [{ name: '01_PROJETOS', parent: '', contents: ['projeto'] }, { name: 'SOM', parent: '', contents: ['audio'] }] }; });
	rede.agora += 1501;
	eq(volta(), 'skip,ok,ok', 'a configuração');

	// o volume sai e volta
	const volume = disk.folders['/Volumes/VFX'];

	delete disk.folders['/Volumes/VFX'];
	disk.some = /^\/Volumes\/VFX\/PROGRAMAS/;
	eq(volta(), 'skip,missing,missing', 'o volume saiu');
	disk.folders['/Volumes/VFX'] = volume;
	disk.some = null;
	eq(volta(), 'skip,ok,ok', 'o volume voltou');

	// outro projeto, com a mesma revisão e o mesmo número de itens
	const b = new Project('B', NA_REDE + '/01_PROJETOS/B.aep');

	for (let i = 0; i < 3; i++) b.add('b' + i + '.mov', '/Users/d/x.mov');
	b.revision = p.revision;
	show(b);
	eq(volta(), 'skip,skip,skip', 'outro projeto');
});

test('O CATADOR: o arquivo apagado por fora do After aparece em até 1 min, e na hora com a leitura inteira', function () {
	projetoNaRede(3);

	const lista = does('coletarList');

	delete disk.files[NA_REDE + '/02_ARQUIVOS/VIDEOS/v1.mov'];
	eq(does('coletarList').items[1].state, 'missing', 'a leitura inteira (o foco)');

	put(NA_REDE + '/02_ARQUIVOS/VIDEOS/v1.mov', 'x');
	rede.agora += 59000;
	eq(does('coletarList', { chave: lista.chave }).igual, true);
	rede.agora += 1500;
	eq(does('coletarList', { chave: lista.chave }).items[1].state, 'ok', '1 min depois');
});

test('O CATADOR com o servidor sem responder: não pergunta por arquivo nenhum dele', function () {
	projetoNaRede(300);
	does('coletarList');
	rede.agora += 120000;
	rede.fora = true;
	rede.lenta = 5000;

	const n = idas(function () { eq(does('coletarList').items[7].state, 'missing'); });

	ok(n <= 6, n + ' idas');
});

// 40 vídeos de fora, para coletar no projeto da rede → o coletarBegin
function coletaNaRede() {
	const p = projetoNaRede(0);

	for (let i = 0; i < 40; i++) {
		put('/Users/d/v' + i + '.mov', 'vídeo ' + i);
		p.add('v' + i + '.mov', '/Users/d/v' + i + '.mov');
	}

	return does('coletarBegin');
}

const DESTINO = NA_REDE + '/02_ARQUIVOS/VIDEOS';

test('coletar 40 arquivos: a pasta de destino é achada uma vez, e não a cada arquivo', function () {
	const c = coletaNaRede();

	idas(function () { eq(does('coletarStep', { coleta: c.coleta, ids: c.ids }).files, 40); });
	eq(rede.lista.filter(function (l) { return /^getFiles/.test(l); }).length <= 2, true, 'as listagens');
	eq(app.project.items.filter(function (it) { return it.file.fsName.indexOf(DESTINO + '/') !== 0; }), [], 'fora do destino');
});

test('coletar com a pasta de destino renomeada ou apagada no meio: os arquivos vão para a de agora', function () {
	const c = coletaNaRede();

	does('coletarStep', { coleta: c.coleta, ids: c.ids.slice(0, 10) });

	// outra pessoa trocou 02_ARQUIVOS por 02 ARQUIVOS (a mesma pasta para a estrutura)
	const nova = function (p) { return p.replace('/02_ARQUIVOS', '/02 ARQUIVOS'); };

	[disk.files, disk.folders].forEach(function (d) {
		Object.keys(d).filter(function (f) { return f.indexOf(NA_REDE + '/02_ARQUIVOS') === 0; }).forEach(function (f) { d[nova(f)] = d[f]; delete d[f]; });
	});
	eq(does('coletarStep', { coleta: c.coleta, ids: c.ids.slice(10, 20) }).files, 10);
	eq([!!disk.folders[NA_REDE + '/02_ARQUIVOS'], has(nova(DESTINO) + '/v15.mov')], [false, true], 'a pasta antiga nasceu de novo');

	// apagada: criada de novo
	Object.keys(disk.files).filter(function (f) { return f.indexOf(nova(DESTINO)) === 0; }).forEach(function (f) { delete disk.files[f]; });
	delete disk.folders[nova(DESTINO)];
	eq(does('coletarStep', { coleta: c.coleta, ids: c.ids.slice(20) }).files, 20);
	eq(has(nova(DESTINO) + '/v30.mov'), true);
});

console.log('');

if (failed) {
	console.log(failed + ' de ' + (failed + passed) + ' casos falharam no coletar e migrar.');
	process.exit(1);
}

console.log('coletar e migrar: ' + passed + ' casos passaram.');
