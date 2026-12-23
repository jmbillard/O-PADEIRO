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
- os itens que o After não religou aparecem na resposta;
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

// queda: a escrita número tal derruba o After (nada mais vai ao disco até o reabrir); bytes: quantos foram lidos
const disk = { files: {}, folders: {}, clock: 0, refuse: null, queda: 0, escritas: 0, caiu: false, bytes: 0, corta: null };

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
	this.fsName = norm(p);
	this.name = encodeURIComponent(this.fsName.replace(/.*\//, '')); // o & e o # também (%26, %23)
	this.displayName = decodeURIComponent(this.name);
	this.path = parentOf(this.fsName);
	this.encoding = 'UTF-8';
}
Object.defineProperty(File.prototype, 'exists', { get() { return has(this.fsName); } });
Object.defineProperty(File.prototype, 'parent', { get() { return new Folder(this.path); } });
Object.defineProperty(File.prototype, 'modified', { get() { return new Date(has(this.fsName) ? disk.files[real(this.fsName)].mtime : 0); } });
Object.defineProperty(File.prototype, 'length', { get() { return (read(this.fsName) || '').length; } });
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
	const out = n === undefined ? data.slice(from) : data.slice(from, from + n);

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
	const to = norm(dest);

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
	this.fsName = norm(p) || '/';
	this.name = encodeURIComponent(this.fsName.replace(/.*\//, ''));
	this.displayName = decodeURIComponent(this.name);
	this.path = parentOf(this.fsName);
}
Object.defineProperty(Folder.prototype, 'exists', { get() { return !!disk.folders[real(this.fsName)]; } });
Object.defineProperty(Folder.prototype, 'parent', { get() { return this.fsName === '/' ? null : new Folder(this.path); } });
Folder.prototype.create = function () { if (!this.exists) escrita(); mk(this.fsName); return true; };
Folder.prototype.remove = function () {
	if (this.getFiles().length) return false;
	escrita();
	delete disk.folders[real(this.fsName)];

	return true;
};
Folder.prototype.getFiles = function () {
	const me = real(this.fsName);
	const shown = this.fsName;
	const out = [];
	const base = function (f) { return shown + '/' + f.replace(/.*\//, ''); };

	Object.keys(disk.folders).forEach(function (f) { if (f !== me && parentOf(f) === me) out.push(new Folder(base(f))); });
	Object.keys(disk.files).forEach(function (f) { if (parentOf(f) === me) out.push(new File(base(f))); });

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
	this.file = file ? new File(file) : null;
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
		it.file = new File(file);
		it.mainSource = new FileSource();
		it.mainSource.isStill = !/\.(mov|mp4)$/.test(file);
		it.mainSource.file = it.file;
		it.hasVideo = true;
		it.hasAudio = false;
		Object.defineProperty(it, 'footageMissing', { get() { return !this.file.exists; } });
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
	after.closed = [];
	after.saved = {};
	app.project = new Project('vazio');
	['/userData', '/temp', '/desktop', '/myDocuments'].forEach(mk);
	if (ctx.PADX_call) vm.runInContext('PADX_run = null; padMigration = null; padMigrationRead = null; padMigrationRest = null;', ctx);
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

loadHost();

test('a cadeia do host/index.jsx carrega sem erro', function () {
	if (loadErrors.length) throw new Error(loadErrors.join('\n'));
});

// ---------------------------------------------------------------
// coletar
// ---------------------------------------------------------------

function paraColetar() {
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

	does('coletarStep', { target: q.target, ids: [q.ids[0]] });
	show(b);

	const texto = refuses('coletarStep', { target: q.target, ids: [q.ids[1]] }, 'PAD_160');

	ok(/A\.aep/.test(texto), 'a mensagem diz qual projeto abrir: ' + texto);
	refuses('coletarEnd', { target: q.target }, 'PAD_160');
	semMexerNoB(b);
	show(a);
});

test('coletar: o Salvar como no meio (e o primeiro salvar do projeto) não interrompe', function () {
	const p = paraColetar();
	const q = does('coletarBegin');

	does('coletarStep', { target: q.target, ids: [q.ids[0]] });
	p.save(R + '/01_PROJETOS/A 2.aep');
	eq(does('coletarStep', { target: q.target, ids: [q.ids[1]] }).files, 1, 'o segundo passo');
	eq(does('coletarEnd', { target: q.target, files: 2 }).saved, true, 'salvo');

	// nunca salvo, com a pasta do projeto nos dados do padeiro
	const n = new Project('NOVO');

	n.add('um.png', '/Users/d/x/um.png');
	n.xmpPacket = JSON.stringify({ pasta: R });
	show(n);

	const qn = does('coletarBegin');

	n.save('/Users/d/NOVO.aep');
	does('coletarStep', { target: qn.target, ids: qn.ids });
	does('coletarEnd', { target: qn.target, files: 1 });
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
	eq(does('coletarStep', { target: q.target, ids: q.ids }).files, 1, 'copiado');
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

		does('coletarStep', { target: q.target, ids: q.ids });
		does('coletarEnd', { target: q.target });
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

	const log = JSON.parse(read(LOG));

	log.copies = log.copies.map(function (c) { return c.slice(0, 2); });
	put(LOG, JSON.stringify(log));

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

		const log = JSON.parse(read(LOG));

		log.backups = log.backups.map(function (b) { return b.slice(0, 2); });
		put(LOG, JSON.stringify(log));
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

	const troca = R + '/_migracao_padeiro.troca.json';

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

	does('coletarStep', { target: q.target, ids: q.ids });
	eq(itens(), [R + '/02_ARQUIVOS/IMAGENS/A&B #1.png'], 'o item coletado');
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

	does('coletarStep', { target: q.target, ids: q.ids });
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
		does('coletarStep', { target: q.target, ids: q.ids });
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

	const res = does('coletarStep', { target: q.target, ids: q.ids });

	ok(disk.bytes < 9000, 'leu ' + disk.bytes + ' bytes');
	eq([res.files, res.sequences, res.skipped], [2, 2, []], 'a resposta');
	eq([itens()[0] === itens()[1], itens()[2] === itens()[3]], [true, true], 'os itens');

	// outra sequência de mesmo nome, que só difere no último quadro: o segundo item dela vai direto para a _2
	p.items = [];
	sequencia(p, 'S3', '/Users/d/t', 8, function (i) { return (i === 8 ? 'w' : 'q').repeat(9000); });
	sequencia(p, 'S4', '/Users/d/t', 8, function (i) { return (i === 8 ? 'w' : 'q').repeat(9000); });

	const q3 = does('coletarBegin');

	does('coletarStep', { target: q3.target, ids: [q3.ids[0]] });
	disk.bytes = 0;
	does('coletarStep', { target: q3.target, ids: [q3.ids[1]] });
	eq([/SEQ_2$/.test(parentOf(itens()[1])), disk.bytes < 9000], [true, true], 'a segunda da _2');
	p.items = [];
	p.add('um', '/Users/d/x/um.png');
	p.add('um de novo', '/Users/d/x/um.png');
	sequencia(p, 'S1', '/Users/d/s', 8, function () { return 'q'.repeat(9000); });
	sequencia(p, 'S2', '/Users/d/s', 8, function () { return 'q'.repeat(9000); });

	// coletar de novo (outra vez, sem a memória): uma leitura só de cada arquivo
	const q2 = does('coletarBegin');

	disk.bytes = 0;
	does('coletarStep', { target: q2.target, ids: q2.ids });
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

			const r = does('coletarStep', { target: q.target, ids: ids, ms: 1 });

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

	// só os itens pedidos; e o painel aberto antes dos passos (sem ms) recebe tudo de uma vez
	reset();

	const p2 = paraColetar();

	eq(does('coletarBegin', { ids: [p2.items[1].id] }).ids, [p2.items[1].id], 'os pedidos');
	eq(does('coletarStep', { target: R, ids: p2.items.map(function (i) { return i.id; }) }).files, 2, 'sem ms');
});

test('coletar: com o host recarregado, outro projeto aberto no meio continua recusado', function () {
	paraColetar();

	const q = does('coletarBegin');

	loadHost();
	show(projetoB());
	refuses('coletarStep', { target: q.target, ids: q.ids }, 'PAD_160');
});

test('coletar: a cópia cortada sai do disco; o projeto que não salva é dito (#PAD_168)', function () {
	paraColetar();
	disk.corta = /um\.png$/;

	const q = does('coletarBegin');

	eq(does('coletarStep', { target: q.target, ids: q.ids }).skipped, ['um.png'], 'os pulados');
	ok(!has(R + '/02_ARQUIVOS/IMAGENS/um.png'), 'a cópia cortada ficou');
	disk.corta = null;
	disk.refuse = /A\.aep$/;

	const fim = does('coletarEnd', { target: q.target, files: 1 });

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
		refuses('coletarStep', { target: q.target, ids: q.ids }, 'PAD_160');
	} finally {
		delete ctx.isValid;
	}
});

// ---------------------------------------------------------------
// as quedas, em cenas sorteadas
// ---------------------------------------------------------------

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

console.log('');

if (failed) {
	console.log(failed + ' de ' + (failed + passed) + ' casos falharam no coletar e migrar.');
	process.exit(1);
}

console.log('coletar e migrar: ' + passed + ' casos passaram.');
