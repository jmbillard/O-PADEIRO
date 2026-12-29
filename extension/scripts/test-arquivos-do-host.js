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
- o instalador: a instalação de antes só sai com a nova inteira (lida da rede, gravada e conferida).
- o índice da busca pelo curl (plano B): só o JSON inteiro troca a cópia, e a de antes fica até a nova estar no lugar.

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
Object.defineProperty(Folder.prototype, 'exists', { configurable: true, get() { return disk.folders.hasOwnProperty(this.fsName); } });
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

// installExtension do instalador, com as funções de arquivo dele, no disco de mentira. os casos mexem no File e no Folder
// (outras: as funções trocadas) → { errors, installed(caminho) }
const REDE_EXT = '/rede/padeiro/extension';
const EXTENSOES = '/userdata/Adobe/CEP/extensions';
const INSTALADO = EXTENSOES + '/com.jmbillard.opadeiro.panel';
const MANIFEST = '<ExtensionManifest ExtensionBundleId="com.jmbillard.opadeiro">\n<MainPath>./client/index.html</MainPath>\n<MainPath>./client/bar.html</MainPath>\n</ExtensionManifest>\n';
const STUB = '<html><script>var ROOT = __PADEIRO_ROOT__; var PAGE = __PADEIRO_PAGE__;</script></html>\n';

// a instalação de antes: outra versão do carregador, com uma página a mais
const MANIFEST_ANTES = MANIFEST.replace('</ExtensionManifest>', '<MainPath>./client/velha.html</MainPath>\n</ExtensionManifest>');
const PAGINA_ANTES = (p) => '<html>antes "' + p + '"</html>\n';

function poeAntes(pasta) {
	['', '/CSXS', '/client'].forEach(function (f) { disk.folders[pasta + f] = true; });
	put(pasta + '/CSXS/manifest.xml', MANIFEST_ANTES);
	['index.html', 'bar.html', 'velha.html'].forEach(function (p) { put(pasta + '/client/' + p, PAGINA_ANTES(p)); });
}

function apagarPasta(p) {
	[disk.files, disk.folders].forEach(function (o) {
		Object.keys(o).forEach(function (f) { if (f === p || f.indexOf(p + '/') === 0) delete o[f]; });
	});
}

// cada operação de arquivo do instalador passa pela falha(op, caminho): true não faz nada, 'corta' grava ou lê a metade
let falha = null;

// segue: instala no disco como está, sem montar o cenário (tentar de novo)
function instala(prepara, mac, segue) {
	const src = readSource(INSTALADOR);
	const code = src.slice(src.indexOf('\tfunction quote('), src.indexOf('\tfunction enableDebugMode('));
	const proto = { open: File.prototype.open, read: File.prototype.read, write: File.prototype.write, remove: Folder.prototype.remove, exists: Object.getOwnPropertyDescriptor(File.prototype, 'exists') };

	if (!segue) {
		apagarPasta('/rede');
		apagarPasta('/userdata');
		['/userdata', EXTENSOES, REDE_EXT].forEach(function (f) { disk.folders[f] = true; });
		put(REDE_EXT + '/CSXS/manifest.xml', MANIFEST);
		put(REDE_EXT + '/loader/stub.html', STUB);
		put(REDE_EXT + '/.debug', '<debug/>');
		poeAntes(INSTALADO);
	}

	// como no After: o rename troca só o nome, na mesma pasta, e recusa o nome que existe
	Folder.prototype.rename = function (nome) {
		const from = this.fsName;
		const to = this.path + '/' + nome;

		if (!this.exists || disk.folders[to]) return false;
		[disk.files, disk.folders].forEach(function (o) {
			Object.keys(o).forEach(function (f) { if (f === from || f.indexOf(from + '/') === 0) { o[to + f.slice(from.length)] = o[f]; delete o[f]; } });
		});

		return true;
	};
	if (prepara) prepara();

	try {
		// eslint-disable-next-line no-new-func
		return new Function('EXT_ID', 'OLD_IDS', 'IS_MAC', 'dest', 'src', 'userData', 'File', 'Folder', 'system', code + '\nreturn installExtension();')(
			'com.jmbillard.opadeiro.panel', [], mac !== false, new Folder(INSTALADO), new Folder(REDE_EXT), '/userdata', File, Folder,
			{ callSystem: function (cmd) { const m = /^rm -rf "(.*)"$/.exec(cmd); if (m && !(falha && falha('rm', m[1]))) apagarPasta(m[1]); return ''; } });
	} finally {
		File.prototype.open = proto.open;
		File.prototype.read = proto.read;
		File.prototype.write = proto.write;
		Folder.prototype.remove = proto.remove;
		Object.defineProperty(File.prototype, 'exists', proto.exists);
		delete Folder.prototype.rename;
		delete Folder.prototype.alias;
	}
}

function dados(p) {
	return disk.files[p] ? disk.files[p].data : null;
}

function comoAntes() {
	ok(dados(INSTALADO + '/CSXS/manifest.xml') === MANIFEST_ANTES && dados(INSTALADO + '/client/index.html') === PAGINA_ANTES('index.html'), 'a instalação de antes mudou: ' + JSON.stringify([dados(INSTALADO + '/CSXS/manifest.xml'), dados(INSTALADO + '/client/index.html')]));
	ok(!disk.folders[INSTALADO + '.nova'] && !dados(INSTALADO + '.nova/CSXS/manifest.xml'), 'sobrou a pasta de passagem');
}

function instalouInteiro(errors) {
	ok(JSON.stringify(errors) === '[]', 'erros: ' + JSON.stringify(errors));
	ok(dados(INSTALADO + '/CSXS/manifest.xml') === MANIFEST, 'o manifest: ' + dados(INSTALADO + '/CSXS/manifest.xml'));
	['index.html', 'bar.html'].forEach(function (p) {
		ok(dados(INSTALADO + '/client/' + p) === STUB.replace('__PADEIRO_ROOT__', '"' + REDE_EXT + '"').replace('__PADEIRO_PAGE__', '"' + p + '"'), p + ': ' + dados(INSTALADO + '/client/' + p));
	});
	ok(dados(INSTALADO + '/.debug') === '<debug/>', 'o .debug');
	ok(!disk.folders[INSTALADO + '.nova'], 'sobrou a pasta de passagem');
}

test('instalador: instala por cima da de antes (Mac e Windows) e na máquina sem nada, sem sobra', function () {
	[true, false].forEach(function (mac) {
		instalouInteiro(instala(null, mac));
		ok(!dados(INSTALADO + '/client/velha.html'), 'a página que saiu continua');
	});
	instalouInteiro(instala(function () { apagarPasta('/userdata/Adobe'); }));
	ok(disk.folders['/userdata/Adobe/CEP'], 'as pastas de cima não foram criadas');
});

[
	['a rede cai entre o "existe" e a leitura (tudo volta vazio)', function () { const read = File.prototype.read; File.prototype.read = function () { return this.fsName.indexOf('/rede/') === 0 ? '' : read.apply(this, arguments); }; }],
	['a rede não deixa abrir o manifest', function () { const open = File.prototype.open; File.prototype.open = function () { return /^\/rede\/.*manifest/.test(this.fsName) ? false : open.apply(this, arguments); }; const read = File.prototype.read; File.prototype.read = function () { return /^\/rede\/.*manifest/.test(this.fsName) ? '' : read.apply(this, arguments); }; }],
	['o manifest veio cortado', function () { put(REDE_EXT + '/CSXS/manifest.xml', MANIFEST.slice(0, -30)); }],
	['o manifest sem nenhuma página', function () { put(REDE_EXT + '/CSXS/manifest.xml', '<ExtensionManifest></ExtensionManifest>'); }],
	['o stub veio cortado', function () { put(REDE_EXT + '/loader/stub.html', STUB.slice(0, -12)); }],
	['o stub sem uma das marcas', function () { put(REDE_EXT + '/loader/stub.html', STUB.replace('__PADEIRO_PAGE__', '""')); }],
	['o disco não grava', function () { File.prototype.write = function () { return false; }; }],
	['o disco enche no meio (a gravação diz que deu certo)', function () { let n = 0; const write = File.prototype.write; File.prototype.write = function (t) { return write.call(this, ++n > 1 ? t.slice(0, 10) : t); }; }]
].forEach(function (c) {
	test('instalador: ' + c[0] + ': erro claro, e a instalação de antes fica', function () {
		const errors = instala(c[1]);

		ok(errors.length === 1 && /continua como estava/.test(errors[0]), 'erros: ' + JSON.stringify(errors));
		comoAntes();
	});
});

test('instalador: a pasta de antes que não sai (Windows, em uso) ou não troca de nome: grava dentro dela, como antes', function () {
	instalouInteiro(instala(function () {
		const remove = Folder.prototype.remove;

		Folder.prototype.remove = function () { return this.fsName === INSTALADO ? false : remove.call(this); };
	}, false));
	instalouInteiro(instala(function () { Folder.prototype.rename = function () { return false; }; }));
});

// a de antes, misturada com a nova, não é mais a inteira
test('instalador: a gravação direta para no meio e mistura a de antes com a nova: a nova fica inteira na pasta de passagem', function () {
	const errors = instala(function () {
		const open = File.prototype.open;

		Folder.prototype.rename = function () { return false; };
		const write = File.prototype.write;
		const preso = function (f) { return f.fsName === INSTALADO + '/client/bar.html'; };

		File.prototype.open = function (mode) { return mode === 'w' && preso(this) ? false : open.apply(this, arguments); };
		File.prototype.write = function (t) { return preso(this) ? false : write.call(this, t); };
	});

	ok(errors.length === 1 && /não foi possível gravar/.test(errors[0]), 'erros: ' + JSON.stringify(errors));
	ok(!/continua como estava/.test(errors[0]), 'a de antes mudou: ' + errors[0]);
	ok(dados(INSTALADO + '.nova/CSXS/manifest.xml') === MANIFEST, 'a nova não ficou');
});

class Fechou extends Error { }

function comFalhas(quem) {
	const guardadas = [];
	const troca = function (proto, nome, op, corta) {
		const real = proto[nome];

		guardadas.push([proto, nome, real]);
		proto[nome] = function (a) {
			const r = falha && falha(typeof op === 'function' ? op(a) : op, this.fsName);

			if (r === 'corta' && corta) return corta.call(this, real, a);

			return r ? (op === 'ler' ? '' : false) : real.apply(this, arguments);
		};
	};

	troca(File.prototype, 'open', (m) => 'abrir-' + m);
	troca(File.prototype, 'read', 'ler', function (real) { const t = real.call(this); return t.slice(0, t.length / 2); });
	troca(File.prototype, 'write', 'gravar', function (real, t) { return real.call(this, t.slice(0, t.length / 2)); });
	troca(File.prototype, 'remove', 'apagar');
	troca(Folder.prototype, 'create', 'criar');
	troca(Folder.prototype, 'remove', 'apagar');
	// como no After: não abre para gravar onde a pasta não existe, não lê sem abrir, e não apaga a pasta com algo dentro
	const abrir = File.prototype.open, ler = File.prototype.read, gravar = File.prototype.write, apagar = Folder.prototype.remove;

	File.prototype.open = function (m) { this.aberto = (m !== 'w' || !!disk.folders[this.path]) && abrir.call(this, m); return this.aberto; };
	File.prototype.read = function () { return this.aberto ? ler.call(this) : ''; };
	File.prototype.write = function (t) { return this.aberto ? gravar.call(this, t) : false; };
	Folder.prototype.remove = function () { return this.getFiles().length ? false : apagar.call(this); };

	try {
		return quem();
	} finally {
		guardadas.forEach(function (g) { g[0][g[1]] = g[2]; });
		falha = null;
	}
}

// o rename é posto pelo instala: a falha dele entra no prepara
function renomeiaComFalha() {
	const rename = Folder.prototype.rename;

	Folder.prototype.rename = function (nome) { return falha && falha('renomear', this.fsName) ? false : rename.call(this, nome); };
}

// a pasta tem o manifest e as páginas dele, inteiros e da mesma versão? → 'nova', 'antes' ou ''
function versaoInteira(pasta) {
	const m = dados(pasta + '/CSXS/manifest.xml');
	const pagina = (p) => STUB.replace('__PADEIRO_ROOT__', '"' + REDE_EXT + '"').replace('__PADEIRO_PAGE__', '"' + p + '"');

	if (m === MANIFEST && ['index.html', 'bar.html'].every((p) => dados(pasta + '/client/' + p) === pagina(p))) return 'nova';
	if (m === MANIFEST_ANTES && ['index.html', 'bar.html', 'velha.html'].every((p) => dados(pasta + '/client/' + p) === PAGINA_ANTES(p))) return 'antes';

	return '';
}

const PASTAS = [INSTALADO, INSTALADO + '.nova', INSTALADO + '.nova2'];
const inteiras = () => PASTAS.map(versaoInteira).filter(Boolean);
const naNormal = () => JSON.stringify(Object.keys(disk.files).filter((f) => f.indexOf(INSTALADO + '/') === 0).sort().map((f) => [f, dados(f)]));
const PARTIDAS = {
	limpa: function () { apagarPasta(INSTALADO); },
	'atualização': function () { },
	'só a .nova': function () { apagarPasta(INSTALADO); poeAntes(INSTALADO + '.nova'); },
	'as duas': function () { poeAntes(INSTALADO + '.nova'); },
	'só a .nova2, e uma .nova pela metade': function () { apagarPasta(INSTALADO); poeAntes(INSTALADO + '.nova2'); put(INSTALADO + '.nova/client/index.html', '<ht'); ['', '/client'].forEach((f) => { disk.folders[INSTALADO + '.nova' + f] = true; }); },
	'a de antes misturada, e a .nova': function () { poeAntes(INSTALADO + '.nova'); put(INSTALADO + '/client/index.html', '<html>outra "index.html"</html>'); }
};

// a falha em cada operação, uma a uma: só nela (falha, corta, o After fecha), sempre naquele caminho, ou em tudo o que mexe
// no disco dali em diante (o disco que encheu, a permissão que saiu)
test('instalador: a falha em cada operação, de cada ponto de partida (Mac e Windows): sempre sobra uma cópia inteira, e tentar de novo instala', function () {
	const erros = {};
	let rodadas = 0;

	comFalhas(function () {
		[true, false].forEach(function (mac) {
			Object.keys(PARTIDAS).forEach(function (partida) {
				const prepara = function () { renomeiaComFalha(); PARTIDAS[partida](); tinha = inteiras().length > 0; normal = naNormal(); };
				let n = 0;
				let tinha = false;
				let normal = '';
				let total = 0;

				falha = function () { n++; };
				instalouInteiro(instala(prepara, mac));
				total = n;
				ok(total > 20, partida + ': só ' + total + ' operações');

				for (let k = 1; k <= total; k++) {
					['falha', 'corta', 'fecha', 'sempre nela', 'tudo dali em diante'].forEach(function (modo) {
						let alvo = '';
						let errors = null;

						n = 0;
						falha = function (op, caminho) {
							n++;
							if (n === k) alvo = op + ' ' + caminho;
							if (modo === 'tudo dali em diante') return n >= k && !/^(ler|abrir-r)$/.test(op);
							if (modo === 'sempre nela') return alvo === op + ' ' + caminho;
							if (n === k && modo === 'fecha') throw new Fechou();

							return n === k && (modo === 'corta' ? 'corta' : true);
						};
						try {
							errors = instala(prepara, mac);
						} catch (err) {
							if (!(err instanceof Fechou)) throw err;
						}
						falha = null;
						rodadas++;

						const cena = [mac ? 'Mac' : 'Windows', partida, modo, alvo.replace(EXTENSOES + '/com.jmbillard.opadeiro', '…')].join(' · ');
						const anota = function (oque) { (erros[oque] = erros[oque] || []).push(cena); };
						const agora = inteiras();

						if (tinha && !agora.length) anota('ficou sem nenhuma cópia inteira');
						if (errors && !errors.length && versaoInteira(INSTALADO) !== 'nova') anota('diz que instalou, e não está inteiro');
						if (errors && errors.length && /continua como estava/.test(errors[0]) && versaoInteira(INSTALADO) !== 'antes' && naNormal() !== normal) anota('diz que a de antes continua, e não continua');
						// com o disco recusando tudo, a que sobra não tem como sair
						if (errors && errors.length && versaoInteira(INSTALADO) && agora.length > 1 && modo !== 'tudo dali em diante') anota('o erro deixou duas inteiras');

						try {
							instalouInteiro(instala(renomeiaComFalha, mac, true));
							ok(!disk.folders[INSTALADO + '.nova2'], 'sobrou a .nova2');
						} catch (err) {
							anota('tentar de novo não recupera (' + err.message.slice(0, 80) + ')');
						}
					});
				}
			});
		});
	});

	ok(!Object.keys(erros).length, Object.keys(erros).map((e) => e + ': ' + erros[e].length + ' de ' + rodadas + '\n  ' + erros[e].slice(0, 4).join('\n  ')).join('\n'));
	console.log('  (' + rodadas + ' rodadas)');
});

test('instalador: só a .nova inteira, e o disco cheio: ela volta para o lugar e continua funcionando (Mac e Windows)', function () {
	[true, false].forEach(function (mac) {
		const errors = instala(function () { PARTIDAS['só a .nova'](); File.prototype.write = function () { return false; }; }, mac);

		ok(errors.length === 1 && /continua como estava/.test(errors[0]), 'erros: ' + JSON.stringify(errors));
		comoAntes();
	});
});

test('instalador: a de antes não sai nem aceita gravação: a .nova sai, e o erro diz que a de antes continua (Mac e Windows)', function () {
	[true, false].forEach(function (mac) {
		comFalhas(function () {
			falha = function (op, caminho) { return !/^(ler|abrir-r)$/.test(op) && (caminho + '/').indexOf(INSTALADO + '/') === 0; };

			const errors = instala(renomeiaComFalha, mac);

			ok(errors.length === 1 && /em uso ou sem permissão/.test(errors[0]) && /a instalação de antes continua como estava/.test(errors[0]), 'erros: ' + JSON.stringify(errors));
			comoAntes();
		});
	});
});

test('instalador: a de antes é um link que não saiu (o repositório de quem desenvolve): nada é gravado dentro dele', function () {
	const errors = instala(function () { Object.defineProperty(Folder.prototype, 'alias', { configurable: true, get() { return this.fsName === INSTALADO; } }); }, false);

	ok(errors.length === 1 && /link/.test(errors[0]), 'erros: ' + JSON.stringify(errors));
	comoAntes();
});

// o plano B da busca: o curl grava o índice baixado no arquivo que a linha dele diz (-o)
const INDICE = JSON.stringify({ v: 2, generated: '2026-01-01', roots: { p: '//srv/VFX' }, items: [{ n: 'BOA {' }, { n: 'NOVA' }] });

function baixaIndice(baixado, prepara) {
	const copia = vm.runInContext('psCopyFile().fsName', ctx);
	const pasta = parentOf(copia) + '/';
	const callSystem = ctx.system.callSystem;
	const rename = File.prototype.rename;
	const res = {};

	Object.keys(disk.files).forEach(function (f) { if (f.indexOf(copia) === 0) delete disk.files[f]; });
	put(copia, 'A BOA');
	vm.runInContext("var urlAntes = PS_INDEX_URL, localAntes = padLocalMode, aplicaAntes = padApplyConfig; padApplyConfig = function () {}; PS_INDEX_URL = 'https://n8n.exemplo.com/webhook/buscar'; padLocalMode = function () { return false; };", ctx);
	ctx.system.callSystem = function (cmd) {
		const m = /-o '([^']+)'/.exec(cmd);

		if (m && baixado !== null) put(m[1], baixado);

		return '';
	};
	if (prepara) prepara(copia);

	try {
		res.res = run('searchDownload');
	} finally {
		ctx.system.callSystem = callSystem;
		File.prototype.rename = rename;
		vm.runInContext('PS_INDEX_URL = urlAntes; padLocalMode = localAntes; padApplyConfig = aplicaAntes;', ctx);
	}
	res.copia = dados(copia);
	res.sobras = Object.keys(disk.files).filter(function (f) { return f.indexOf(pasta) === 0 && f.indexOf(copia) === 0 && f !== copia; });

	return res;
}

test('busca (plano B): o índice inteiro troca a cópia, sem sobra', function () {
	const r = baixaIndice(INDICE);

	ok(r.res.ok && r.res.data.downloaded === true && r.res.data.text === INDICE, JSON.stringify(r.res).slice(0, 200));
	ok(r.copia === INDICE && !r.sobras.length, JSON.stringify([r.copia, r.sobras]));
});

[
	['cortado no meio', INDICE.slice(0, 70)],
	['cortado logo depois de um }', INDICE.slice(0, INDICE.indexOf('},{') + 1)],
	['uma página de erro', '<html>502</html>'],
	['vazio', ''],
	['que não veio', null]
].forEach(function (c) {
	test('busca (plano B): o índice ' + c[0] + ' não troca a cópia boa', function () {
		const r = baixaIndice(c[1]);

		ok(r.copia === 'A BOA', 'a cópia virou: ' + r.copia);
		ok(r.res.ok && r.res.data.downloaded === false && r.res.data.text === 'A BOA', JSON.stringify(r.res).slice(0, 200));
		ok(!r.sobras.length, 'sobras: ' + r.sobras);
	});
});

test('busca (plano B): a nova que não entra no lugar não apaga a boa', function () {
	const r = baixaIndice(INDICE, function (copia) {
		const rename = File.prototype.rename;

		// o arquivo baixado está preso: só a cópia boa troca de nome
		File.prototype.rename = function (nome) { return copia.indexOf('/' + nome) > 0 && dados(this.fsName) === INDICE ? false : rename.call(this, nome); };
	});

	ok(r.copia === 'A BOA', 'a cópia virou: ' + r.copia);
	ok(r.res.ok && r.res.data.text === INDICE, 'o índice baixado inteiro vale nesta busca: ' + JSON.stringify(r.res).slice(0, 200));
	ok(!r.sobras.length, 'sobras: ' + r.sobras);
});

// a fila de render com 31 comps prontas, cada uma com o final e o preview
test('Copiar output: 30 comps com dois arquivos saem todas da fila, a 31ª fica de fora, e o mount é lido uma vez só (o lote inteiro, pela hora da fila ou pela data do arquivo)', function () {
	const antes = ctx.app.project.renderQueue;
	const pasta = '/Volumes/EDIT_IN_PLACE/PROMO/';
	const itens = Array.from({ length: 31 }, function (x, i) {
		const oms = [' FINAL.mov', '_preview.mp4'].map(function (fim) {
			return { name: 'preset', file: new File(pasta + 'CHAMADA ' + (i + 1) + fim), getSettings: function () { return {}; } };
		});

		return {
			status: 3019, numOutputModules: 2, startTime: new Date(1e12 + i * 40000), elapsedSeconds: 40, timeSpanDuration: 30,
			comp: { name: 'CHAMADA ' + (i + 1), width: 1920, height: 1080, frameRate: 30 },
			outputModule: function (k) { return oms[k - 1]; }, getSettings: function () { return {}; }
		};
	});

	ctx.RQItemStatus = { DONE: 3019, ERR_STOPPED: 3018, USER_STOPPED: 3016 };
	ctx.GetSettingsFormat = { STRING: 1, NUMBER: 2 };
	ctx.app.project.renderQueue = { numItems: 31, item: function (i) { return itens[i - 1]; } };
	calls.length = 0;

	try {
		const res = run('ultimoRender');

		ok(res.ok, res.error);
		ok(res.data.arquivos.length === 60 && res.data.itens.length === 30 && res.data.fora === 1, [res.data.arquivos.length, res.data.itens.length, res.data.fora].join(', '));
		ok(res.data.itens[0].comp === 'CHAMADA 2' && res.data.arquivos[59].nome === 'CHAMADA 31_preview.mp4', JSON.stringify(res.data.itens[0]));
		ok(calls.filter(function (c) { return /mount/.test(c); }).length === 1, calls.join('\n'));

		// uma pausa de 6 minutos (do fim da 10 ao começo da 11), com um render de 20 minutos depois dela
		itens.forEach(function (it, i) { if (i < 10) it.startTime = new Date(1e12 + i * 40000 - 360000); });
		itens[20].startTime = new Date(1e12 + 20 * 40000);
		itens[20].elapsedSeconds = 1200;
		itens.slice(21).forEach(function (it, i) { it.startTime = new Date(1e12 + 20 * 40000 + 1200000 + i * 40000); });
		ok(run('ultimoRender').data.itens.length === 21, 'com a hora da fila: ' + run('ultimoRender').data.itens.length);

		// sem a hora da fila (o projeto reaberto): a data do arquivo, com a mesma regra
		itens.forEach(function (it, i) {
			it.startTime = it.elapsedSeconds = null;
			put(it.outputModule(1).file.fsName, 'x', 1e12 + i * 240000 + (i < 25 ? 0 : 120000));
		});
		ok(run('ultimoRender').data.itens.length === 6, 'com a data do arquivo: ' + run('ultimoRender').data.itens.length);

		// a fila com um Date inválido: também a data do arquivo
		itens.forEach(function (it) { it.startTime = new Date(NaN); it.elapsedSeconds = 40; });
		ok(run('ultimoRender').data.itens.length === 6, 'com o Date inválido: ' + run('ultimoRender').data.itens.length);

		// 10 minutos de render que falhou ou foi interrompido (a 30) entre a 29 e a 31: a fila não parou
		itens.forEach(function (it, i) { it.startTime = new Date(1e12 + i * 40000 + (i > 29 ? 560000 : 0)); });
		itens[29].elapsedSeconds = 600;
		[3016, 3018].forEach(function (parou) {
			itens[29].status = parou;

			const data = run('ultimoRender').data;

			ok(data.itens.length === 30 && data.fora === 0 && !data.itens.some(function (x) { return x.indice === 30; }), parou + ': ' + data.itens.length + ', fora ' + data.fora);
		});
		itens[29].startTime = null;
		ok(run('ultimoRender').data.itens.length === 1, 'sem a hora do que falhou, a pausa separa: ' + run('ultimoRender').data.itens.length);
	} finally {
		ctx.app.project.renderQueue = antes;
		itens.forEach(function (it) { delete disk.files[it.outputModule(1).file.fsName]; });
	}
});

// o projeto reaberto (sem a hora da fila), com sequências de imagens: a hora sai de um quadro
test('Copiar output: a sequência sem a hora na fila entra no lote pela data de um quadro, sem listar a pasta à toa; sem saber a hora, conta no aviso', function () {
	const antes = ctx.app.project.renderQueue;
	const getFiles = Folder.prototype.getFiles;
	const tempo = ctx.PAD_LISTAR_QUADROS_MS;
	const pasta = '/Volumes/EDIT_IN_PLACE/QUADROS';
	const T = 1e12;
	const M = 60000;
	let listas = 0;
	const seq = (nome, comeca) => ({
		status: 3019, numOutputModules: 1, startTime: null, elapsedSeconds: null, timeSpanStart: comeca || 0, timeSpanDuration: 4,
		comp: { name: nome, width: 1920, height: 1080, frameRate: 30, displayStartTime: 0 },
		outputModule: () => ({ name: 'PNG', file: new File(pasta + '/' + nome + '_[#####].png'), getSettings: () => ({}) }), getSettings: () => ({})
	});
	const quadros = (nome, de, ate, hora) => { for (let i = de; i <= ate; i++) put(pasta + '/' + nome + '_' + ('0000' + i).slice(-5) + '.png', 'x', hora); };
	const roda = (itens) => {
		listas = 0;
		ctx.app.project.renderQueue = { numItems: itens.length, item: (i) => itens[i - 1] };

		const r = run('ultimoRender');

		ok(r.ok, r.error);

		return [r.data.itens.map((x) => x.comp).join(), r.data.semHora, listas].join(' · ');
	};
	const espera = (tem, quero) => ok(tem === quero, tem + '\n    esperado: ' + quero);

	disk.folders['/Volumes/EDIT_IN_PLACE'] = disk.folders['/Volumes/EDIT_IN_PLACE/OUTRA PASTA'] = disk.folders[pasta] = true;
	Folder.prototype.getFiles = function () { if (this.fsName === pasta) listas++; return getFiles.apply(this, arguments); };

	try {
		quadros('CONTA', 0, 119, T); // numerada de 0
		quadros('TRECHO', 300, 419, T + 2 * M); // o quadro da linha do tempo (a área começa em 10 s)
		quadros('VELHA', 0, 119, T - 60 * M);
		espera(roda([seq('VELHA'), seq('CONTA'), seq('TRECHO', 10)]), 'CONTA,TRECHO · 0 · 0');

		// outra numeração: a lista. os quadros de uma sequência parecida não contam, nem a sobra de um render mais longo
		quadros('OUTRA', 5000, 5119, T + 3 * M);
		quadros('OUTRA', 5120, 5200, T - 90 * M);
		quadros('OUTRA_2', 5000, 5300, T + 90 * M);
		espera(roda([seq('CONTA'), seq('OUTRA')]), 'CONTA,OUTRA · 0 · 1');

		// o acento separado no disco do Mac
		quadros('AC\u0327A\u0303O', 7000, 7010, T + M);
		espera(roda([seq('CONTA'), seq('A\u00c7\u00c3O')]), 'CONTA,A\u00c7\u00c3O · 0 · 1');

		// apagada: sai calada. sem tempo para listar, ou a pasta fora do ar: conta no aviso
		espera(roda([seq('APAGADA'), seq('CONTA')]), 'CONTA · 0 · 1');
		ctx.PAD_LISTAR_QUADROS_MS = 0;
		espera(roda([seq('OUTRA'), seq('CONTA')]), 'CONTA · 1 · 0');
		espera(roda([seq('OUTRA'), seq('OUTRA'), seq('A\u00c7\u00c3O')]), 'A\u00c7\u00c3O · 2 · 0');
		// a pasta apagada, com o volume no ar: também sai calada. o volume fora do ar (no Mac, a pasta vazia em /Volumes): conta
		delete disk.folders[pasta];
		espera(roda([seq('OUTRA'), seq('CONTA')]), 'CONTA · 0 · 0');
		Object.keys(disk.files).forEach((f) => { if (f.indexOf(pasta + '/') === 0) delete disk.files[f]; });
		Object.keys(disk.folders).forEach((f) => { if (f.indexOf('/Volumes/EDIT_IN_PLACE/') === 0) delete disk.folders[f]; });
		espera(roda([seq('OUTRA'), seq('CONTA')]), 'CONTA · 1 · 0');
	} finally {
		ctx.app.project.renderQueue = antes;
		ctx.PAD_LISTAR_QUADROS_MS = tempo;
		Folder.prototype.getFiles = getFiles;
		apagarPasta(pasta);
	}
});

// o projeto reaberto: cada pergunta ao disco trava o After
test('Copiar output: sem a hora na fila, o volume fora do ar é perguntado uma vez, a pasta é listada uma vez, o tempo é por volume, e a sobra velha não tira a sequência do lote', function () {
	const antes = ctx.app.project.renderQueue;
	const tempo = ctx.PAD_PERGUNTAR_MS;
	const getFiles = Folder.prototype.getFiles;
	const existe = [File, Folder].map((K) => Object.getOwnPropertyDescriptor(K.prototype, 'exists'));
	const pasta = '/Volumes/PERGUNTAS/PROMO';
	const T = 1e12;
	const M = 60000;
	let perguntas = [];
	let listas = [];
	let espera = () => 0;
	const item = (nome, em, o) => ({
		status: 3019, numOutputModules: 1, startTime: null, elapsedSeconds: null, timeSpanStart: (o && o.ini) || 0, timeSpanDuration: 4,
		comp: { name: nome.replace(/[_.].*/, ''), width: 1920, height: 1080, frameRate: 30, displayStartTime: 0 },
		outputModule: () => ({ name: 'P', file: new File(em + '/' + nome), getSettings: () => ({}) }), getSettings: () => ({})
	});
	const seq = (nome, em, o) => item(nome + '_[#####].png', em, o);
	const quadros = (nome, de, ate, hora) => { for (let i = de; i <= ate; i++) put(pasta + '/' + nome + '_' + ('0000' + i).slice(-5) + '.png', 'x', hora); };
	const varios = (n, f) => Array.from({ length: n }, (x, i) => f(i));
	const roda = (itens) => {
		perguntas = [];
		listas = [];
		ctx.app.project.renderQueue = { numItems: itens.length, item: (i) => itens[i - 1] };

		const r = run('ultimoRender');

		ok(r.ok, r.error);

		return r.data.itens.map((x) => x.comp).join() + ' · ' + r.data.semHora;
	};
	const igual = (tem, quero, que) => ok(tem === quero, que + ': ' + tem + '\n    esperado: ' + quero);

	disk.folders['/Volumes/PERGUNTAS'] = disk.folders[pasta] = true;
	[File, Folder].forEach((K, n) => Object.defineProperty(K.prototype, 'exists', {
		configurable: true,
		get() {
			if (/^\/Volumes\/(PERGUNTAS|CAIU)/.test(this.fsName)) {
				perguntas.push(this.fsName);
				for (const ate = Date.now() + espera(this.fsName); Date.now() < ate;);
			}

			return existe[n].get.call(this);
		}
	}));
	Folder.prototype.getFiles = function (filtro) { if (/^\/Volumes\/PERGUNTAS/.test(this.fsName)) listas.push(filtro); return getFiles.apply(this, arguments); };

	try {
		varios(100, (i) => put(pasta + '/M' + i + '.mov', 'x', T + i * M / 2));

		// metade em volume caído: a versão de antes das sequências (df93689) fazia 100 perguntas
		[(n) => n + '.mov', (n) => n + '_[#####].png'].forEach((nome) => {
			const res = roda(varios(100, (i) => i % 2 ? item('M' + i + '.mov', pasta) : item(nome('Z' + i), '/Volumes/CAIU/P')));

			ok(/ · 50$/.test(res) && res.split(',').length === 50, res);
			ok(perguntas.filter((p) => /CAIU/.test(p)).length <= 2 && perguntas.length <= 55, perguntas.length + ' perguntas, no volume caído: ' + perguntas.filter((p) => /CAIU/.test(p)));
		});

		// o volume lento para no tempo dele, com os mais recentes lidos; o caído que demora não gasta o tempo dos outros
		ctx.PAD_PERGUNTAR_MS = 100;
		espera = (p) => (/CAIU/.test(p) ? 150 : /M9/.test(p) ? 0 : 20);
		igual(roda(varios(100, (i) => item('M' + i + '.mov', pasta))).replace(/^.*,(M99)/, '… $1'), '… M99 · ' + (100 - perguntas.length), 'o volume lento');
		ok(perguntas.length >= 11 && perguntas.length <= 16, 'o volume lento: ' + perguntas.length + ' perguntas');
		espera = (p) => (/CAIU/.test(p) ? 150 : 0);
		igual(roda([item('M1.mov', pasta), item('M2.mov', pasta), item('Z.mov', '/Volumes/CAIU/P')]), 'M1,M2 · 1', 'o caído que demora');
		espera = () => 0;
		ctx.PAD_PERGUNTAR_MS = tempo;

		// no Windows, a raiz do compartilhamento (ou da letra) pode dizer que não existe com o volume no ar: a primeira pasta
		// do caminho decide. só o volume fora do ar conta como sem hora
		[['//srv/share', true], ['L:', true], ['//srv/caiu', false], ['M:', false]].forEach(([volume, noAr]) => {
			let feitas = 0;
			const file = { fsName: (volume + '/PROMO/SUMIU.mov').replace(/\//g, '\\'), get exists() { feitas++; return false; } };
			const RealFolder = ctx.Folder;

			ctx.Folder = function (p) { return { exists: noAr && String(p).replace(/\\/g, '/') === volume + '/PROMO', getFiles: () => null }; };
			try {
				const hora = ctx.padHoraDoArquivo(file, { datas: {}, volumes: {} });

				ok(noAr ? hora === null : hora !== hora, volume + ' (' + (noAr ? 'no ar' : 'fora do ar') + '): ' + hora);
				ok(feitas === 1, volume + ': ' + feitas + ' perguntas pelo arquivo');
			} finally {
				ctx.Folder = RealFolder;
			}
		});

		// 30 sequências apagadas da mesma pasta: uma lista, com o filtro do que elas têm em comum; uma só: o nome dela
		igual(roda(varios(30, (i) => seq('SUMIU ' + (10 + i), pasta)).concat(item('M1.mov', pasta))), 'M1 · 0', 'apagadas');
		igual(listas.join(), 'SUMIU *.png', 'as listas');
		roda([seq('SUMIU 1', pasta), item('M1.mov', pasta)]);
		igual(listas.join(), 'SUMIU 1_*.png', 'uma só');

		// a pasta apagada: uma pergunta por ela, sem lista nem aviso
		igual(roda([item('V.mov', pasta + '/FOI'), seq('A', pasta + '/FOI'), seq('B', pasta + '/FOI'), item('M1.mov', pasta)]), 'M1 · 0', 'a pasta apagada');
		ok(!listas.length && perguntas.filter((p) => /FOI$/.test(p)).length === 1, perguntas.join('\n'));

		// a sobra velha no número calculado (a área numerada de 0 com quadros de antes até o 899; 15 fps na comp de 30)
		quadros('AREA', 0, 119, T + M);
		quadros('AREA', 120, 899, T - 600 * M);
		quadros('QUINZE', 0, 59, T + M);
		quadros('QUINZE', 60, 119, T - 600 * M);
		quadros('ANTIGA', 0, 119, T - 900 * M);
		igual(roda([seq('ANTIGA', pasta), seq('AREA', pasta, { ini: 10 }), item('M1.mov', pasta), seq('QUINZE', pasta)]), 'AREA,M1,QUINZE · 0', 'a sobra velha');
	} finally {
		ctx.app.project.renderQueue = antes;
		ctx.PAD_PERGUNTAR_MS = tempo;
		Folder.prototype.getFiles = getFiles;
		[File, Folder].forEach((K, n) => Object.defineProperty(K.prototype, 'exists', existe[n]));
		apagarPasta(pasta);
	}
});

console.log('');

if (failed) {
	console.log(failed + ' de ' + (failed + passed) + ' casos falharam nos arquivos do host.');
	process.exit(1);
}

console.log('arquivos do host: ' + passed + ' casos passaram.');
