#!/usr/bin/env node
/*

---------------------------------------------------------------
> O PADEIRO — o teste dos arquivos no host (coletar, configuração, abrir pasta, instalador)
---------------------------------------------------------------

Carrega a cadeia do host/index.jsx num contexto à parte (vm), com um disco na memória em que cada arquivo tem o
conteúdo e a data de modificação, e confere:

- o coletar: o arquivo de mesmo nome e mesmo tamanho já na pasta só é reaproveitado se for o mesmo (a mesma data ou
  os mesmos bytes); senão, o nome livre _2. a sequência de imagens com um quadro de mesmo nome e outro conteúdo vai
  para a subpasta livre;
- a configuração da equipe que existe e não pôde ser lida não é regravada (#PAD_143): as seções que não estão no
  editor não somem;
- o arquivo da equipe sem as seções só da rede (DRIVES, WEBHOOK_DO_PROJETO, PROJETOS_RECENTES,
  WEBHOOKS_DO_PROJETISTA): o searchInfo diz quais faltam e o host avisa uma vez (#PAD_146); com elas, ou sem o arquivo,
  nenhum aviso;
- o arquivista: o item do projeto que aponta para a pasta por outro caminho (L:, /Volumes/VFX-1) é religado; o registro do
  desfazer que não grava vira aviso;
- abrir pasta no Windows: o caminho vai entre aspas para o explorer;
- o instalador: a limpeza das cópias do padeiro nas pastas de extensões pula um clone do repositório (com .git).

Roda em Node, sem dependências, sem navegador e sem After: não é teste no After de verdade.

uso: node extension/scripts/test-arquivos-do-host.js   (sai com 1 se algum caso falhar)

*/

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const HOST = path.resolve(__dirname, '..', 'host');
const INSTALADOR = path.resolve(__dirname, '..', '..', 'INSTALAR O PADEIRO.jsx');

let failed = 0;
let passed = 0;

function test(name, fn) {
	try {
		fn();
		passed++;
		console.log('✓ ' + name);
	} catch (err) {
		failed++;
		console.log('✗ ' + name + '\n    ' + String(err && err.message ? err.message : err).split('\n').join('\n    '));
	}
}

function ok(cond, msg) {
	if (!cond) throw new Error(msg);
}

function readSource(file) {
	const buf = fs.readFileSync(file);
	const text = buf[0] === 0xff && buf[1] === 0xfe ? buf.toString('utf16le') : buf.toString('utf8');

	return text.replace(/^﻿/, '');
}

// ---------------------------------------------------------------
// o ExtendScript de mentira: um disco na memória ({ data, mtime } por arquivo)
// ---------------------------------------------------------------

const disk = { files: {}, folders: { '/': true } };
const calls = [];

function parentOf(p) {
	return String(p).replace(/\/[^\/]*$/, '') || '/';
}

function put(p, data, mtime) {
	disk.files[p] = { data: data, mtime: mtime || 1000 };
}

function File(p) {
	if (!(this instanceof File)) return new File(p);
	this.fsName = String(p && p.fsName ? p.fsName : p);
	this.name = this.fsName.replace(/.*\//, '');
	this.displayName = this.name;
	this.path = parentOf(this.fsName);
	this.encoding = 'UTF-8';
}
Object.defineProperty(File.prototype, 'exists', { configurable: true, get() { return disk.files.hasOwnProperty(this.fsName); } });
Object.defineProperty(File.prototype, 'parent', { get() { return new Folder(this.path); } });
Object.defineProperty(File.prototype, 'modified', { get() { return new Date((disk.files[this.fsName] || {}).mtime || 0); } });
Object.defineProperty(File.prototype, 'length', { get() { return ((disk.files[this.fsName] || {}).data || '').length; } });
File.prototype.open = function (mode) {
	if (mode == 'w') put(this.fsName, '', Date.now());
	this.pos = 0;
	return mode == 'w' || this.exists;
};
File.prototype.seek = function (pos) { this.pos = pos; return true; };
File.prototype.read = function (n) {
	const data = (disk.files[this.fsName] || {}).data || '';
	const from = this.pos || 0;
	const out = n === undefined ? data.slice(from) : data.slice(from, from + n);

	this.pos = from + out.length;

	return out;
};
File.prototype.write = function (t) { disk.files[this.fsName].data += t; return true; };
File.prototype.close = function () { return true; };
File.prototype.remove = function () { delete disk.files[this.fsName]; return true; };
File.prototype.copy = function (dest) { put(String(dest.fsName || dest), disk.files[this.fsName].data, Date.now()); return true; };
// como no ExtendScript: não passa por cima de um arquivo que existe; o File passa a apontar para o nome novo
File.prototype.rename = function (nome) {
	const novo = this.path + '/' + nome;

	if (!this.exists || disk.files.hasOwnProperty(novo)) return false;
	disk.files[novo] = disk.files[this.fsName];
	delete disk.files[this.fsName];
	this.fsName = novo;
	this.name = nome;

	return true;
};
File.decode = function (s) { return decodeURI(s); };

function Folder(p) {
	if (!(this instanceof Folder)) return new Folder(p);
	this.fsName = String(p && p.fsName ? p.fsName : p);
	this.name = this.fsName.replace(/.*\//, '');
	this.displayName = this.name;
	this.path = parentOf(this.fsName);
}
Object.defineProperty(Folder.prototype, 'exists', { get() { return disk.folders.hasOwnProperty(this.fsName); } });
Object.defineProperty(Folder.prototype, 'parent', { get() { return new Folder(this.path); } });
Folder.prototype.create = function () { disk.folders[this.fsName] = true; return true; };
Folder.prototype.remove = function () { delete disk.folders[this.fsName]; return true; };
Folder.prototype.getFiles = function () {
	const me = this.fsName;
	const out = [];

	Object.keys(disk.folders).forEach(function (f) { if (f != me && parentOf(f) == me) out.push(new Folder(f)); });
	Object.keys(disk.files).forEach(function (f) { if (parentOf(f) == me) out.push(new File(f)); });

	return out;
};
Folder.decode = function (s) { return decodeURI(s); };

const ctx = vm.createContext({
	File, Folder,
	TextLayer: function () {}, CompItem: function () {}, FolderItem: function () {}, FootageItem: function () {}, LightLayer: function () {}, CameraLayer: function () {},
	Shape: function () {}, KeyframeEase: function () {}, ExternalObject: function () {},
	PREFType: { PREF_Type_MACHINE_INDEPENDENT: 0 },
	$: { fileName: HOST + '/index.jsx', os: 'Macintosh OS 14', global: {}, hiresTimer: 1500000, sleep: function () {} },
	app: {
		version: '24.0', buildName: '24.0x1',
		project: { numItems: 0, selection: [], file: null, item: function () { return null; } },
		preferences: { getPrefAsString: function () { return ''; }, getPrefAsLong: function () { return 0; } },
		settings: { haveSetting: function () { return false; }, getSetting: function () { return ''; }, saveSetting: function () {} },
		executeCommand: function () {}, findMenuCommandId: function () { return 0; },
		beginUndoGroup: function () {}, endUndoGroup: function () {},
		beginSuppressDialogs: function () {}, endSuppressDialogs: function () {}
	},
	system: { userName: 'designer', callSystem: function (cmd) { calls.push(cmd); return ''; } },
	alert: function () {},
	console
});
ctx.Folder.userData = new Folder('/userdata');
ctx.Folder.temp = new Folder('/tmp');
ctx.Folder.desktop = new Folder('/desk');
ctx.Folder.myDocuments = new Folder('/docs');
vm.runInContext("String.prototype.toSource = function () { return '(new String(' + JSON.stringify(String(this)) + '))'; };", ctx);

const index = readSource(path.join(HOST, 'index.jsx'));
const loadErrors = [];

index.split('\n').forEach(function (line) {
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

function run(method, args) {
	return JSON.parse(ctx.PADX_call(method, JSON.stringify(args || {})));
}

function freeFile(folder, name, src) {
	return vm.runInContext('padFreeFile(' + JSON.stringify(folder) + ', ' + JSON.stringify(name) + ', new File(' + JSON.stringify(src) + ')).fsName', ctx);
}

// ---------------------------------------------------------------

test('a cadeia do host/index.jsx carrega sem erro', function () {
	if (loadErrors.length) throw new Error(loadErrors.join('\n'));
});

test('coletar: o mesmo arquivo (mesmo tamanho e mesma data) já na pasta é reaproveitado', function () {
	put('/origem/foto.png', 'AAAA', 5000);
	put('/projeto/IMAGENS/foto.png', 'AAAA', 5000);
	ok(freeFile('/projeto/IMAGENS', 'foto.png', '/origem/foto.png') === '/projeto/IMAGENS/foto.png', 'devia reaproveitar');
});

test('coletar: a cópia de antes, com a data da cópia, é reaproveitada pelos bytes', function () {
	put('/origem/foto.png', 'AAAA', 5000);
	put('/projeto/IMAGENS/foto.png', 'AAAA', 9000);
	ok(freeFile('/projeto/IMAGENS', 'foto.png', '/origem/foto.png') === '/projeto/IMAGENS/foto.png', 'devia reaproveitar');
});

test('coletar: outro arquivo com o mesmo nome e o mesmo tamanho vai para o nome livre _2', function () {
	put('/origem/foto.png', 'AAAA', 5000);
	put('/projeto/IMAGENS/foto.png', 'BBBB', 9000);

	const got = freeFile('/projeto/IMAGENS', 'foto.png', '/origem/foto.png');

	ok(got === '/projeto/IMAGENS/foto_2.png', 'veio ' + got);
});

test('coletar: o arquivo grande que só muda no meio também vai para o _2', function () {
	const size = 400 * 1024;
	const a = 'x'.repeat(size);
	const b = a.slice(0, size / 2) + 'y' + a.slice(size / 2 + 1);

	put('/origem/video.mov', a, 5000);
	put('/projeto/VIDEOS/video.mov', b, 9000);

	const got = freeFile('/projeto/VIDEOS', 'video.mov', '/origem/video.mov');

	ok(got === '/projeto/VIDEOS/video_2.mov', 'veio ' + got);
});

test('coletar: a sequência com um quadro de mesmo nome e outro conteúdo vai para a subpasta livre (_2)', function () {
	put('/origem/seq/render_0001.png', 'A1', 5000);
	put('/origem/seq/render_0002.png', 'A2', 5000);
	disk.folders['/projeto/IMAGENS'] = true;
	disk.folders['/projeto/IMAGENS/render'] = true;
	put('/projeto/IMAGENS/render/render_0001.png', 'B1', 9000);

	const it = new ctx.FootageItem();

	// copia a sequência do item → a pasta para onde ele foi
	const coleta = function () {
		it.id = 1;
		it.file = new File('/origem/seq/render_0001.png');
		it.duration = 2;
		it.frameRate = 1;
		it.mainSource = {};
		it.replaceWithSequence = function (f) { it.file = f; };
		ctx.itemDoTeste = it;
		ok(vm.runInContext('padCopySequence(itemDoTeste, "/projeto/IMAGENS", padColetarMemoria(), 0)', ctx).ok, 'não copiou');

		return it.file.fsName.replace(/\/[^\/]*$/, '');
	};
	const got = coleta();

	ok(got === '/projeto/IMAGENS/render_2', 'veio ' + got);

	// a mesma sequência já coletada antes (o mesmo conteúdo): a subpasta de antes
	put('/projeto/IMAGENS/render/render_0001.png', 'A1', 9000);
	ok(coleta() === '/projeto/IMAGENS/render', 'devia reaproveitar');
});

// O ARQUIVISTA: o projeto aponta para a mesma pasta por outro caminho (a letra do mapa de drives, o /Volumes/VFX-1)
function noProjeto(caminhos, fn) {
	const itens = caminhos.map(function (p, i) {
		const it = new ctx.FootageItem();

		it.id = i + 1;
		it.name = p.replace(/.*[\\\/]/, '');
		it.file = new File(p);
		it.mainSource = {};
		it.replace = function (f) { it.file = f; };

		return it;
	});
	const antes = ctx.app.project;

	ctx.app.project = { numItems: itens.length, selection: [], file: null, item: function (i) { return itens[i - 1]; }, itemByID: function (id) { return itens[id - 1] || null; } };
	vm.runInContext('var mapaAntes = PAD_MAPA_DE_DRIVES; var padApplyConfigAntes = padApplyConfig; padApplyConfig = function () {}; PAD_MAPA_DE_DRIVES = { drives: [{ letter: "L", path: "//srv/VFX/imagem/drive_l" }], shares: [{ share: "VFX", server: "srv" }], defaultServer: "srv" };', ctx);

	try {
		fn(itens);
	} finally {
		vm.runInContext('PAD_MAPA_DE_DRIVES = mapaAntes; padApplyConfig = padApplyConfigAntes;', ctx);
		ctx.app.project = antes;
	}
}

test('arquivista no Windows: o item em L: é religado quando a pasta foi aberta pelo caminho de rede, e aparece como usado', function () {
	const PASTA = '//srv/VFX/imagem/drive_l/ARTE';

	disk.folders[PASTA] = true;
	put(PASTA + '/Foto Velha.png', 'A');
	vm.runInContext("var appOsAntes = appOs; appOs = 'Win';", ctx);

	try {
		noProjeto(['L:\\ARTE\\Foto Velha.png', 'L:\\OUTRA\\Foto Velha.png'], function (itens) {
			const list = run('filesList', { path: PASTA });

			ok(list.ok && list.data.items[0].use === true, 'a lista não mostra que o projeto usa: ' + JSON.stringify(list).slice(0, 200));

			const res = run('filesRename', { path: PASTA, items: [{ dir: '', name: 'Foto Velha', ext: 'png', kind: 'file', to: 'Foto NOVA' }] });

			ok(res.ok && res.data.count === 1 && res.data.religados === 1, JSON.stringify(res).slice(0, 200));
			ok(/^(L:|\/\/srv\/VFX\/imagem\/drive_l)\/ARTE\/Foto NOVA\.png$/.test(itens[0].file.fsName.replace(/\\/g, '/')), 'com a caixa certa: ' + itens[0].file.fsName);
			ok(itens[1].file.fsName === 'L:\\OUTRA\\Foto Velha.png', 'o de outra pasta fica');
			ok(run('filesUndo').data.religados === 1 && /Foto Velha\.png$/.test(itens[0].file.fsName), 'o desfazer religa de volta: ' + itens[0].file.fsName);
		});
	} finally {
		vm.runInContext('appOs = appOsAntes;', ctx);
	}
});

test('arquivista no Mac: o item em /Volumes/VFX-1 é religado quando a pasta foi aberta em /Volumes/VFX', function () {
	const PASTA = '/Volumes/VFX/ARTE';

	['/Volumes', '/Volumes/VFX', PASTA, PASTA + '/Fotos'].forEach(function (f) { disk.folders[f] = true; });
	put(PASTA + '/Fotos/a.png', 'A');
	put(PASTA + '/b.png', 'B');
	noProjeto(['/Volumes/VFX-1/ARTE/b.png'], function (itens) {
		const res = run('filesRename', { path: PASTA, items: [{ dir: '', name: 'b', ext: 'png', kind: 'file', to: 'B NOVO' }] });

		ok(res.ok && res.data.religados === 1 && itens[0].file.fsName === PASTA + '/B NOVO.png', JSON.stringify(res).slice(0, 200) + ' ' + itens[0].file.fsName);
	});
});

test('arquivista: o item de outro disco (SSD-2) ou de outro servidor com o mesmo caminho não é religado nem marcado', function () {
	[['/Volumes/SSD-1/ARTE', '/Volumes/SSD-2/ARTE/b.png'], ['//srv/VFX/ARTE', '//outro/VFX/ARTE/b.png']].forEach(function (c) {
		c[0].split('/').forEach(function (x, i, a) { disk.folders[a.slice(0, i + 1).join('/')] = true; });
		put(c[0] + '/b.png', 'B');
		noProjeto([c[1]], function (itens) {
			ok(!ctx.padFilesUsedInside(ctx.padFilesUsed(), c[0]), 'marcado: ' + c[1]);
			put(c[0] + '/novo.png', 'B');
			ok(ctx.padFilesReligar([{ from: c[0] + '/b.png', to: c[0] + '/novo.png' }]).religados === 0 && itens[0].file.fsName === c[1], 'religado: ' + itens[0].file.fsName);
		});
	});
});

test('arquivista no Mac: o share fora do mapa que montou como ACERVO-1 é religado; o item que ainda abre fica como está', function () {
	const muda = function (item, montado) {
		disk.folders = { '/Volumes': true, '/Volumes/ACERVO': true, '/Volumes/ACERVO/ARTE': true };
		if (montado) disk.folders['/Volumes/ACERVO-1'] = true;
		disk.files = {};
		put('/Volumes/ACERVO/ARTE/b.png', 'B');
		if (montado) put(item, 'B');
		vm.runInContext('PAD_VOLUMES_DE_AGORA.em = 0;', ctx); // a lista dos volumes vale 2 s

		let fim = '';

		noProjeto([item], function (itens) {
			ok(run('filesRename', { path: '/Volumes/ACERVO/ARTE', items: [{ dir: '', name: 'b', ext: 'png', kind: 'file', to: 'NOVO' }] }).ok, 'renomear');
			fim = itens[0].file.fsName;
		});

		return fim;
	};

	ok(muda('/Volumes/ACERVO-1/ARTE/b.png', false) === '/Volumes/ACERVO/ARTE/NOVO.png', 'o que não abre mais é religado');
	ok(muda('/Volumes/ACERVO-1/ARTE/b.png', true) === '/Volumes/ACERVO-1/ARTE/b.png', 'os dois montados são dois lugares');

	// a lista dos volumes vale 2 s, e só: um volume montado depois aparece
	const volumes = function (idade) {
		return vm.runInContext('PAD_VOLUMES_DE_AGORA = { em: new Date().getTime() - ' + idade + ', volumes: ["VELHO"] }; padChaveDoLugar("/Volumes/ACERVO/a.png"); PAD_VOLUMES_DE_AGORA.volumes.join()', ctx);
	};

	ok(volumes(500) === 'VELHO', 'antes dos 2 s, a mesma lista');
	ok(volumes(2500) !== 'VELHO', 'a lista velha não foi refeita');
	// o mesmo lugar (VFX é do mapa), mas o item ainda abre pelo caminho dele
	disk.folders['/Volumes/VFX'] = true;
	put('/Volumes/VFX-1/ARTE/b.png', 'B');
	put('/Volumes/VFX/ARTE/NOVO.png', 'B');
	noProjeto(['/Volumes/VFX-1/ARTE/b.png'], function (itens) {
		ok(ctx.padFilesReligar([{ from: '/Volumes/VFX/ARTE/b.png', to: '/Volumes/VFX/ARTE/NOVO.png' }]).religados === 0, 'religou o que abre: ' + itens[0].file.fsName);
	});
});

test('arquivista: 3.000 itens de outras pastas não perguntam nada ao disco', function () {
	const muitos = [];

	for (let i = 0; i < 3000; i++) muitos.push('/Volumes/VFX/x/f' + i + '.mov');
	noProjeto(muitos, function () {
		const d = Object.getOwnPropertyDescriptor(File.prototype, 'exists');
		let n = 0;

		Object.defineProperty(File.prototype, 'exists', { configurable: true, get() { n++; return d.get.call(this); } });

		try {
			ctx.padFilesReligar([{ from: '/Volumes/VFX/y/a.tga', to: '/Volumes/VFX/y/b.tga' }]);
		} finally {
			Object.defineProperty(File.prototype, 'exists', d);
		}
		ok(n === 0, n + ' perguntas ao disco');
	});
});

test('arquivista: o registro do desfazer que não grava vira aviso na resposta, e os lotes seguintes não se juntam ao de antes', function () {
	const PASTA = '/disco/ARTE';

	disk.folders[PASTA] = true;
	put(PASTA + '/a.png', 'A');
	vm.runInContext('var padGravarJsonAntes = padGravarJson; padGravarJson = function () { throw new Error("#PAD_170 - não foi possível gravar"); };', ctx);

	try {
		const res = run('filesRename', { path: PASTA, items: [{ dir: '', name: 'a', ext: 'png', kind: 'file', to: 'B' }] });

		ok(res.ok && res.data.count === 1, JSON.stringify(res).slice(0, 200));
		ok(res.data.registrado === false && res.data.warnings.length === 1 && /^#PAD_172/.test(res.data.warnings[0]), 'o aviso: ' + JSON.stringify(res.data));
	} finally {
		vm.runInContext('padGravarJson = padGravarJsonAntes;', ctx);
	}
});

test('configuração da equipe que existe e não pôde ser lida: não grava (#PAD_143) e o arquivo fica como estava', function () {
	const EQUIPE = '/rede/O_PADEIRO_GLOBAL_config.json';

	put(EQUIPE, '{ "PRODUCTIONS": [ { "name": "A"', 5000); // cortado no meio (a rede caiu na leitura)
	vm.runInContext('var padConfigFileAntes = padConfigFile; padConfigFile = function () { return new File(' + JSON.stringify(EQUIPE) + '); };', ctx);

	try {
		const res = run('saveConfiguracaoDaEquipe', { productions: [{ name: 'NOVA', templatesPath: '//servidor/share/templates' }], stamp: 5000 });

		ok(!res.ok && /^#PAD_143/.test(res.error), 'devia recusar: ' + JSON.stringify(res).slice(0, 200));
		ok(disk.files[EQUIPE].data === '{ "PRODUCTIONS": [ { "name": "A"', 'o arquivo da equipe mudou');
	} finally {
		vm.runInContext('padConfigFile = padConfigFileAntes;', ctx);
	}
});

// o arquivo da equipe da rede como ele era antes da revisão: sem as seções que só existem nele (os endereços do n8n e os
// servidores saíram do código, que é público). sem elas, a lista dos projetos recentes, os filmes, o "sumiu", o
// registro e o mapa de drives ficam sem endereço: o host diz quais faltam e avisa uma vez (#PAD_146)
function comEquipe(doc, fn) {
	const EQUIPE = '/rede/O_PADEIRO_GLOBAL_config.json';

	put(EQUIPE, JSON.stringify(doc), Date.now());
	vm.runInContext('var padConfigFileAntes = padConfigFile; padConfigFile = function () { return new File(' + JSON.stringify(EQUIPE) + '); }; padConfigInvalidate(); PAD_NAO_CONFIGURADAS_AVISADO = false;', ctx);

	try {
		fn();
	} finally {
		vm.runInContext('padConfigFile = padConfigFileAntes; padConfigInvalidate();', ctx);
		ctx.app.project.file = null;
	}
}

const EQUIPE_ANTIGA = { PRODUCTIONS: [], LOG: { mode: 'webhook', webhook: 'https://n8n.exemplo.com/webhook/log' }, SEARCH: { url: 'https://n8n.exemplo.com/webhook/buscar' } };

test('arquivo da equipe de antes (só com SEARCH e LOG): os webhooks d\'O PROJETISTA saem do endereço da busca; faltam o mapa e o servidor pela pasta, e o aviso sai uma vez (#PAD_146)', function () {
	comEquipe(EQUIPE_ANTIGA, function () {
		const res = run('searchInfo');

		ok(res.ok, JSON.stringify(res).slice(0, 200));
		ok(res.data.recentes === 'https://n8n.exemplo.com/webhook/projetos-recentes' && res.data.recentesLigado === true && res.data.films === 'https://n8n.exemplo.com/webhook/filmes-recentes' && res.data.sumiu === 'https://n8n.exemplo.com/webhook/projetos-recentes-sumiu', 'endereços: ' + JSON.stringify([res.data.recentes, res.data.films, res.data.sumiu]));
		ok(JSON.stringify(res.data.naoConfiguradas) === JSON.stringify(['mapaDeDrives', 'servidorPorPasta']), 'naoConfiguradas: ' + JSON.stringify(res.data.naoConfiguradas));
		ok(res.notes && res.notes.length === 1 && /^#PAD_146/.test(res.notes[0]) && /DRIVES/.test(res.notes[0]) && /SERVIDOR_POR_PASTA/.test(res.notes[0]) && !/PROJETOS_RECENTES/.test(res.notes[0]), 'o aviso: ' + JSON.stringify(res.notes));
		ok(!run('searchInfo').notes, 'o aviso saiu de novo na mesma sessão');
	});
});

test('arquivo da equipe de antes: o registro do .aep aberto vai ao webhook do projeto achado ao lado da busca', function () {
	comEquipe(EQUIPE_ANTIGA, function () {
		ctx.app.project.file = new File('/Volumes/VFX/imagem/SHOWS/EXEMPLO/01_PROJETOS/EXEMPLO.aep');

		const res = run('projectRegistro');

		ok(res.ok && res.data.envio && res.data.envio.url === 'https://n8n.exemplo.com/webhook/projeto', 'o registro não foi montado: ' + JSON.stringify(res).slice(0, 300));
	});
});

test('arquivo da equipe sem endereço nenhum do n8n (sem SEARCH): o registro não vai, os recentes ficam sem endereço e o aviso diz quais faltam (#PAD_146)', function () {
	comEquipe({ PRODUCTIONS: [], LOG: EQUIPE_ANTIGA.LOG }, function () {
		const res = run('searchInfo');

		ok(res.data.url === '' && res.data.recentes === '' && res.data.films === '' && res.data.sumiu === '', JSON.stringify([res.data.url, res.data.recentes, res.data.films, res.data.sumiu]));
		ok(JSON.stringify(res.data.naoConfiguradas) === JSON.stringify(['mapaDeDrives', 'buscaDeCaminhos', 'webhookDoProjeto', 'projetosRecentes', 'webhooksDoProjetista', 'servidorPorPasta']), 'naoConfiguradas: ' + JSON.stringify(res.data.naoConfiguradas));
		ok(res.notes && res.notes.length === 1 && /SEARCH/.test(res.notes[0]) && /PROJETOS_RECENTES/.test(res.notes[0]) && /WEBHOOK_DO_PROJETO/.test(res.notes[0]) && /WEBHOOKS_DO_PROJETISTA/.test(res.notes[0]), 'o aviso: ' + JSON.stringify(res.notes));

		const baixar = run('searchDownload');

		ok(!baixar.ok && /^#PAD_058/.test(baixar.error) && /não tem endereço/.test(baixar.error), JSON.stringify(baixar).slice(0, 200));

		ctx.app.project.file = new File('/Volumes/VFX/imagem/SHOWS/EXEMPLO/01_PROJETOS/EXEMPLO.aep');

		const registro = run('projectRegistro');

		ok(registro.ok && registro.data.envio === null, 'o registro foi montado sem endereço: ' + JSON.stringify(registro).slice(0, 200));
	});
});

test('arquivo da equipe com as seções (mesmo desligadas ou vazias): nada falta e nenhum aviso', function () {
	comEquipe(Object.assign({}, EQUIPE_ANTIGA, {
		DRIVES: { drives: [{ letter: 'L', path: '//srv.exemplo.local/VFX/imagem/drive_l' }], shares: [], defaultServer: '' },
		WEBHOOK_DO_PROJETO: { url: 'https://n8n.exemplo.com/webhook/projeto' },
		PROJETOS_RECENTES: { ligado: false, leitura: '' },
		WEBHOOKS_DO_PROJETISTA: { filmes: 'https://n8n.exemplo.com/webhook/filmes', sumiu: '' },
		SERVIDOR_POR_PASTA: []
	}), function () {
		const res = run('searchInfo');

		ok(JSON.stringify(res.data.naoConfiguradas) === '[]' && !res.notes, JSON.stringify([res.data.naoConfiguradas, res.notes]));
		ok(res.data.films === 'https://n8n.exemplo.com/webhook/filmes' && res.data.sumiu === '' && res.data.recentes === '' && res.data.recentesLigado === false, JSON.stringify(res.data).slice(0, 200));
	});
});

test('sem o arquivo da equipe (a rede fora): não é falta de configuração, nenhum aviso #PAD_146', function () {
	vm.runInContext('var padConfigFileAntes = padConfigFile; padConfigFile = function () { return new File("/rede/nao-existe.json"); }; padConfigInvalidate(); PAD_NAO_CONFIGURADAS_AVISADO = false;', ctx);
	try {
		const res = run('searchInfo');

		ok(JSON.stringify(res.data.naoConfiguradas) === '[]' && !(res.notes || []).some(function (n) { return /#PAD_146/.test(n); }), JSON.stringify([res.data.naoConfiguradas, res.notes]));
	} finally {
		vm.runInContext('padConfigFile = padConfigFileAntes; padConfigInvalidate();', ctx);
	}
});

test('abrir pasta no Windows: o caminho vai entre aspas para o explorer', function () {
	calls.length = 0;
	vm.runInContext("var appOsAntes = appOs; appOs = 'Win';", ctx);

	try {
		vm.runInContext('openFolder("C:/PROJETOS/A & B, C")', ctx);
	} finally {
		vm.runInContext('appOs = appOsAntes;', ctx);
	}

	const cmd = calls.filter(function (c) { return /^explorer/.test(c); })[0] || '';

	ok(/^explorer "[^"]*A & B, C"$/.test(cmd), 'comando: ' + cmd);
});

test('instalador: a limpeza das cópias nas pastas de extensões pula o clone do repositório (com .git)', function () {
	const src = readSource(INSTALADOR);
	const m = src.match(/\tfunction removeStrayCopies\(\) \{[\s\S]*?\n\t\}\n/);

	ok(m, 'removeStrayCopies não encontrada no instalador');

	const EXT = '/userdata/Adobe/CEP/extensions';
	const manifest = '<ExtensionManifest ExtensionBundleId="com.jmbillard.opadeiro">';

	['/userdata', '/userdata/Adobe', '/userdata/Adobe/CEP', EXT, EXT + '/o-padeiro', EXT + '/o-padeiro/CSXS', EXT + '/o-padeiro/.git', EXT + '/worktree', EXT + '/worktree/CSXS', EXT + '/copia-velha', EXT + '/copia-velha/CSXS', EXT + '/opadeiro'].forEach(function (f) { disk.folders[f] = true; });
	put(EXT + '/o-padeiro/CSXS/manifest.xml', manifest);
	put(EXT + '/worktree/CSXS/manifest.xml', manifest);
	put(EXT + '/worktree/.git', 'gitdir: /outro/lugar');
	put(EXT + '/copia-velha/CSXS/manifest.xml', manifest);

	const removed = [];
	// eslint-disable-next-line no-new-func
	const removeStrayCopies = new Function('dest', 'src', 'userData', 'IS_MAC', 'Folder', 'File', 'readText', 'removeExtensionFolder', m[0] + '\nreturn removeStrayCopies();');
	const out = removeStrayCopies(new Folder(EXT + '/opadeiro'), new Folder('/rede/padeiro'), '/userdata', true, Folder, File,
		function (f) { return disk.files[f.fsName].data; },
		function (f) { removed.push(f.fsName); delete disk.folders[f.fsName]; });

	ok(JSON.stringify(removed) === JSON.stringify([EXT + '/copia-velha']), 'removidas: ' + JSON.stringify(removed));
	ok(out.removed === 1, 'contagem: ' + JSON.stringify(out));
});

// o erro de programação no envio do projeto não fica igual a "nada a enviar": vai ao painel como aviso (#PAD_152)
test('webhook do projeto: o erro ao montar o envio vira aviso (#PAD_152), não null calado', function () {
	vm.runInContext('var envioAntes = PAD_WEBHOOK_DO_PROJETO.envio; PAD_WEBHOOK_DO_PROJETO.envio = function () { throw new Error("quebrou"); }; PADX_alerts = [];', ctx);

	try {
		const envio = vm.runInContext('padEnvioDoProjeto("alterado", { atracao: "X" }, "", "", "/Volumes/VFX/X.aep")', ctx);
		const avisos = vm.runInContext('PADX_alerts.slice()', ctx);

		ok(envio === null, 'o envio devia ser null');
		ok(avisos.length === 1 && /^#PAD_152 - webhook do projeto: .*quebrou/.test(avisos[0]), 'sem o aviso: ' + JSON.stringify(avisos));
	} finally {
		vm.runInContext('PAD_WEBHOOK_DO_PROJETO.envio = envioAntes; PADX_alerts = null;', ctx);
	}
});

console.log('');

if (failed) {
	console.log(failed + ' de ' + (failed + passed) + ' casos falharam nos arquivos do host.');
	process.exit(1);
}

console.log('arquivos do host: ' + passed + ' casos passaram.');
