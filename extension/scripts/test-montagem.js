#!/usr/bin/env node
/*

---------------------------------------------------------------
> O PADEIRO — o teste da montagem dos volumes (macOS)
---------------------------------------------------------------

No Mac, montar um compartilhamento que não responde (um servidor que só abre na rede
da Globo) abre o diálogo do macOS "There was a problem connecting to the server…" e trava o After Effects até o OK.
Este teste carrega a cadeia do host/index.jsx num contexto à parte (vm), com stubs mínimos do ExtendScript (File,
Folder, $, app, system) num Mac sem nenhum volume montado, e confere:

- o que só lista ou confere (as pastas de um nível, os quadros, o plano do projeto novo, as pastas dos filmes) nunca
  monta nem testa a rede: o caminho fora dos volumes montados é "não acessível agora";
- uma ação (abrir uma pasta, abrir um .aep) testa antes se o servidor responde (nc, uns 2 s) e, sem resposta, não
  monta: o erro diz qual servidor e que ele só abre na rede da Globo; o servidor fora fica lembrado (sem testar de
  novo a cada clique);
- o painel pode avisar antes (o Node dele testa o servidor: PADX.servidorFora), e o host nem testa;
- com o servidor respondendo, monta;
- no modo local (ligado à mão), nem testa nem monta.

E o plano do projeto novo (PADX.projectPlan) com o caminho do tipo terminando numa pasta de projetos de outra grafia
(…/01 PROJETOS, existe …/01_PROJETOS): a de projetos é a que existe, e o .aep que já está nela aparece.

E o que vai ao disco no Criar e no Salvar d'O PROJETISTA: o "… N" (mode: increment) nunca salva por cima de um .aep, e
o output que não pôde ser criado vira aviso, sem ir para os dados do projeto.

Roda em Node, sem dependências, sem navegador e sem After: não é teste no After de verdade.

uso: node extension/scripts/test-montagem.js   (sai com 1 se algum caso falhar)

*/

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const HOST = path.resolve(__dirname, '..', 'host');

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

function readSource(file) {
	const buf = fs.readFileSync(file);
	const text = buf[0] === 0xff && buf[1] === 0xfe ? buf.toString('utf16le') : buf.toString('utf8');

	return text.replace(/^﻿/, '');
}

// ---------------------------------------------------------------
// o ExtendScript de mentira: um Mac com um disco na memória e as chamadas ao sistema
// ---------------------------------------------------------------

const disk = { files: {}, folders: { '/': true, '/Volumes': true } };
const calls = [];
const reads = []; // as pastas lidas pelo host (getFiles)
const net = { reachable: false }; // o servidor responde ao nc? (fora da rede da Globo: não)

function parentOf(p) {
	return String(p).replace(/\/[^\/]*$/, '') || '/';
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
Object.defineProperty(File.prototype, 'modified', { get() { return new Date(1000); } });
Object.defineProperty(File.prototype, 'length', { get() { return (disk.files[this.fsName] || '').length; } });
File.prototype.open = function (mode) { if (mode == 'w') disk.files[this.fsName] = ''; return true; };
File.prototype.read = function () { return disk.files[this.fsName] || ''; };
File.prototype.write = function (t) { disk.files[this.fsName] = (disk.files[this.fsName] || '') + t; return true; };
File.prototype.close = function () { return true; };
File.prototype.remove = function () { delete disk.files[this.fsName]; return true; };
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
Folder.prototype.getFiles = function () {
	reads.push(this.fsName);
	const me = this.fsName;
	const out = [];

	Object.keys(disk.folders).forEach(function (f) { if (f != me && parentOf(f) == me) out.push(new Folder(f)); });
	Object.keys(disk.files).forEach(function (f) { if (parentOf(f) == me) out.push(new File(f)); });

	return out;
};

// as chamadas ao sistema: o mount (nada montado), o login, o teste de alcance (nc) e a montagem (osascript)
function callSystem(cmd) {
	calls.push(cmd);
	if (/^\/sbin\/mount/.test(cmd)) return '';
	if (/^id -un/.test(cmd)) return 'designer';
	if (/\bnc\b/.test(cmd)) return net.reachable ? 'ok' : 'no';
	if (/mount volume/.test(cmd)) {
		// a montagem que dá certo cria o volume
		const m = cmd.match(/@?([^@\/"]+)\/([^\/"]+)"/);

		if (net.reachable && m) {
			disk.folders['/Volumes/' + m[2]] = true;
			disk.folders['/Volumes/' + m[2] + '/PROJETOS'] = true;
		}
	}

	return '';
}

const anything = new Proxy(function () {}, {
	get(target, key) {
		if (key === Symbol.toPrimitive) return function () { return 0; };
		if (key === 'length' || key === 'numProperties' || key === 'numKeys' || key === 'numLayers' || key === 'numItems') return 0;
		if (key === 'value') return [0, 0, 0];
		if (key === 'name' || key === 'expression' || key === 'matchName') return '';
		return anything;
	},
	set() { return true; },
	apply() { return anything; },
	construct() { return anything; }
});

const ctx = vm.createContext({
	File, Folder,
	TextLayer: function () {}, CompItem: function () {}, FolderItem: function () {}, LightLayer: function () {}, CameraLayer: function () {},
	Shape: function () {}, KeyframeEase: function () {}, ExternalObject: function () {},
	PREFType: { PREF_Type_MACHINE_INDEPENDENT: 0 },
	$: { fileName: HOST + '/index.jsx', os: 'Macintosh OS 14', global: {}, hiresTimer: 1500000, sleep: function () {} },
	app: {
		version: '24.0', buildName: '24.0x1',
		project: { activeItem: anything, numItems: 0, selection: [], file: null },
		preferences: { getPrefAsString: function () { return ''; }, getPrefAsLong: function () { return 0; } },
		settings: { haveSetting: function () { return false; }, getSetting: function () { return ''; }, saveSetting: function () {} },
		executeCommand: function () {}, findMenuCommandId: function () { return 0; },
		beginUndoGroup: function () {}, endUndoGroup: function () {},
		beginSuppressDialogs: function () {}, endSuppressDialogs: function () {},
		open: function () { return null; }
	},
	system: { userName: 'designer', callSystem: callSystem },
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

// a configuração da equipe (o padrão do código é vazio: os servidores ficam só no arquivo da equipe, na rede), com o
// mapa de drives de mentira: o share_exemplo no 192.0.2.13
vm.runInContext("DRIVE_MAP = { 'P:': '//192.0.2.13/share_exemplo' }; PAD_MAPA_DE_DRIVES = { drives: [{ letter: 'P', path: '//192.0.2.13/share_exemplo' }], shares: [], defaultServer: PAD_DEFAULT_SERVER };", ctx);
disk.files[vm.runInContext('padSharedConfigPath()', ctx)] = JSON.stringify({
	PRODUCTIONS: [],
	DRIVES: { drives: [{ letter: 'P', path: '//192.0.2.13/share_exemplo' }], shares: [{ share: 'share_exemplo', server: '192.0.2.13' }], defaultServer: '' }
});

const PADX = ctx.PADX;

// uma chamada do painel, pelo caminho de verdade (PADX_call: a configuração aplicada, os avisos em notes)
// → { ok, data, error, notes }
function run(method, args) {
	return JSON.parse(ctx.PADX_call(method, JSON.stringify(args || {})));
}
const SP = '/Volumes/share_exemplo/PROJETOS/SUMMER BEATS/2026';

function reset() {
	calls.length = 0;
	net.reachable = false;
	Object.keys(disk.folders).forEach(function (f) { if (/^\/Volumes\/./.test(f)) delete disk.folders[f]; });
	vm.runInContext('if (typeof PS_SERVIDORES != "undefined") PS_SERVIDORES = {}; PAD_MOUNT_FAILED = {};', ctx);
}

function mounts() {
	return calls.filter(function (c) { return /mount volume|open smb:/.test(c); });
}

function probes() {
	return calls.filter(function (c) { return /\bnc\b/.test(c); });
}

// ---------------------------------------------------------------

test('a cadeia do host/index.jsx carrega sem erro', function () {
	if (loadErrors.length) throw new Error(loadErrors.join('\n'));
});

// escolher um card (ou uma atração) n'O PROJETISTA lista as pastas da atração, os quadros e o plano (JÁ NA PASTA):
// nada disso monta nem testa a rede
[
	['projectFolders (as pastas de um nível)', function () { return run('projectFolders', { path: SP }); }],
	['projectQuadros (os quadros de outros anos)', function () { return run('projectQuadros', { root: '/Volumes/share_exemplo/PROJETOS/SUMMER BEATS', depth: 1, here: SP }); }],
	['projectPlan (o plano do projeto novo, sem ler)', function () { return run('projectPlan', { atracao: 'SUMMER BEATS', path: SP, what: 'CHAMADA', list: false, output: '/Volumes/share_exemplo/OUT/SUMMER BEATS' }); }],
	['projectPlan (o plano, o host lendo: plano B)', function () { return run('projectPlan', { atracao: 'SUMMER BEATS', path: SP, what: 'CHAMADA' }); }],
	['projectFilmsParents (as pastas das letras)', function () { return run('projectFilmsParents', { parents: ['/Volumes/share_exemplo/FILMES/_S_'] }); }],
	['projectFilmsDone (as pastas dos filmes, plano B)', function () { return run('projectFilmsDone', { items: [{ parent: '/Volumes/share_exemplo/FILMES/_S_', title: 'SUMMER', year: 2026 }] }); }]
].forEach(function (c) {
	test('listar não monta nem testa a rede: ' + c[0], function () {
		reset();
		c[1]();
		if (mounts().length || probes().length) throw new Error('chamou o sistema: ' + calls.join(' | '));
	});
});

// a bolinha do coletar na barra roda sozinha, de tempos em tempos: conferir a pasta gravada no projeto não monta
test('a bolinha do coletar (padColetarReady, de tempos em tempos) não monta a pasta gravada no projeto', function () {
	reset();
	vm.runInContext('var padMetaReadAntes = padMetaRead; padMetaRead = function () { return { pasta: ' + JSON.stringify(SP) + ' }; };', ctx);
	try {
		vm.runInContext('padColetarReady()', ctx);
	} finally {
		vm.runInContext('padMetaRead = padMetaReadAntes;', ctx);
	}
	if (mounts().length || probes().length) throw new Error('chamou o sistema: ' + calls.join(' | '));
});

// com o Node do painel (ADR 0003), o host só converte os caminhos: nenhuma pasta é lida por ele
test('com o Node do painel, o host não lê pastas: as de um nível (list: false e names) e os quadros (list: false)', function () {
	reset();
	disk.folders['/Volumes/share_exemplo'] = true;
	disk.folders['/Volumes/share_exemplo/PROJETOS'] = true;
	disk.folders['/Volumes/share_exemplo/PROJETOS/SUMMER BEATS'] = true;
	disk.folders[SP] = true;
	reads.length = 0;

	const conv = run('projectFolders', { path: SP, list: false }).data;
	const lista = run('projectFolders', { path: SP, names: ['ESTREIA', '01_PROJETOS', '.DS_Store', 'Adobe After Effects Auto-Save', 'FINAL'] }).data;
	const quadros = run('projectQuadros', { root: '/Volumes/share_exemplo/PROJETOS/SUMMER BEATS', depth: 1, here: SP, list: false }).data;
	const uteis = run('pastasUteis', { names: ['2025', 'OLD', '.x'], plain: true }).data;

	if (reads.length) throw new Error('o host leu: ' + reads.join(' | '));
	if (conv.listed !== false || conv.rootFs !== SP) throw new Error('conversão: ' + JSON.stringify(conv));
	if (lista.folders.map(function (f) { return f.name; }).join() !== 'ESTREIA,FINAL') throw new Error('lista: ' + JSON.stringify(lista.folders));
	if (quadros.listed !== false || quadros.rootFs !== '/Volumes/share_exemplo/PROJETOS/SUMMER BEATS' || quadros.hereFs !== SP) throw new Error('quadros: ' + JSON.stringify(quadros));
	if (uteis.names.join() !== '2025') throw new Error('úteis: ' + JSON.stringify(uteis));
});

test('sem o Node, a pasta com muitos arquivos é listada sem perguntar ao disco por arquivo; o atalho de pasta entra', function () {
	const real = Folder.prototype.getFiles;
	const exists = Object.getOwnPropertyDescriptor(Folder.prototype, 'exists');
	const probed = [];
	let lista;

	Object.defineProperty(Folder.prototype, 'exists', { configurable: true, get() { probed.push(this.fsName); return /ATALHO$/.test(this.fsName) || exists.get.call(this); } });
	Folder.prototype.getFiles = function () {
		const out = [new Folder(SP + '/ESTREIA'), new Folder(SP + '/VT.2026'), new File(SP + '/ATALHO'), new File(SP + '/LEIAME')];

		for (let i = 0; i < 3000; i++) out.push(new File(SP + '/quadro_' + i + '.png'));

		return out;
	};
	try {
		lista = run('projectFolders', { path: SP }).data;
	} finally {
		Folder.prototype.getFiles = real;
		Object.defineProperty(Folder.prototype, 'exists', exists);
	}
	if (lista.folders.map(function (f) { return f.name; }).join() !== 'ATALHO,ESTREIA,VT.2026') throw new Error('lista: ' + JSON.stringify(lista.folders));
	if (probed.some(function (p) { return /quadro_/.test(p); })) throw new Error('perguntou ao disco por arquivo: ' + probed.length);
});

test('abrir uma pasta com o servidor fora: testa uma vez, não monta e diz qual servidor', function () {
	reset();

	const res = run('openFolder', { path: SP });
	const msg = (res.error || '') + ' ' + (res.notes || []).join(' ');

	if (mounts().length) throw new Error('montou: ' + mounts().join(' | '));
	if (probes().length !== 1) throw new Error('testes de alcance: ' + probes().length);
	if (!/192\.0\.2\.13/.test(msg) || !/share_exemplo/.test(msg) || !/rede da Globo/.test(msg)) throw new Error('mensagem: ' + msg);
});

test('o servidor fora fica lembrado: o segundo clique nem testa', function () {
	reset();
	run('openFolder', { path: SP });
	calls.length = 0;
	run('openFolder', { path: SP });
	if (probes().length || mounts().length) throw new Error('chamou o sistema de novo: ' + calls.join(' | '));
});

test('abrir o .aep com o servidor fora: não monta', function () {
	reset();
	run('projectOpenFile', { path: SP + '/01_PROJETOS/SUMMER BEATS CHAMADA.aep' });
	if (mounts().length) throw new Error('montou: ' + mounts().join(' | '));
});

test('o painel avisa que o servidor está fora (o Node testou): o host nem testa', function () {
	reset();
	run('servidorFora', { servidores: ['192.0.2.13'] });
	run('openFolder', { path: SP });
	if (probes().length || mounts().length) throw new Error('chamou o sistema: ' + calls.join(' | '));
});

test('o painel pergunta quais servidores uma ação vai montar (sem montar nem testar)', function () {
	reset();

	const res = run('servidoresParaMontar', { paths: [SP, '/Volumes/share_exemplo/OUT', '/Users/designer/x'] }).data || {};

	if (JSON.stringify(res.servidores) !== JSON.stringify([{ servidor: '192.0.2.13', share: 'share_exemplo' }])) throw new Error(JSON.stringify(res));
	if (calls.some(function (c) { return /\bnc\b|mount volume/.test(c); })) throw new Error('chamou o sistema: ' + calls.join(' | '));
});

test('com o servidor respondendo (na rede da Globo), a ação monta', function () {
	reset();
	net.reachable = true;
	run('openFolder', { path: SP });
	if (mounts().length !== 1) throw new Error('montagens: ' + mounts().length + ' (' + calls.join(' | ') + ')');
});

test('no modo local (ligado à mão), nem testa nem monta', function () {
	reset();
	net.reachable = true;
	vm.runInContext('var padLocalForcedAntes = padLocalForced; padLocalForced = function () { return true; };', ctx);
	try {
		run('openFolder', { path: SP });
	} finally {
		vm.runInContext('padLocalForced = padLocalForcedAntes;', ctx);
	}
	if (probes().length || mounts().length) throw new Error('chamou o sistema: ' + calls.join(' | '));
});

// o plano do projeto novo com o caminho do tipo terminando numa pasta de projetos de outra grafia (pede …/01 PROJETOS
// ou …/PROJETOS, existe …/01_PROJETOS): a de projetos é a que existe, e o .aep que já está nela aparece (JÁ NA PASTA,
// Abrir projeto). antes, o plano dizia "não existe" e o Criar projeto parava no "já existe"
const ATR_FIM = '/Volumes/share_exemplo/PROJETOS/INSTITUCIONAL/FIM DE ANO/2026/ATRACAO TESTE';

function fimDeAno() {
	reset();
	['/Volumes/share_exemplo', '/Volumes/share_exemplo/PROJETOS', '/Volumes/share_exemplo/PROJETOS/INSTITUCIONAL', '/Volumes/share_exemplo/PROJETOS/INSTITUCIONAL/FIM DE ANO', '/Volumes/share_exemplo/PROJETOS/INSTITUCIONAL/FIM DE ANO/2026', ATR_FIM, ATR_FIM + '/01_PROJETOS', ATR_FIM + '/01_PROJETOS/Adobe After Effects Auto-Save'].forEach(function (f) {
		disk.folders[f] = true;
	});
	disk.files[ATR_FIM + '/01_PROJETOS/ATRACAO TESTE.aep'] = 'aep';
}

['', '/01_PROJETOS', '/01 PROJETOS', '/PROJETOS'].forEach(function (tail) {
	test('o plano acha o .aep que já está em 01_PROJETOS (o caminho do tipo: …/ATRACAO TESTE' + tail + ')', function () {
		fimDeAno();

		const res = run('projectPlan', { atracao: 'ATRACAO TESTE', path: ATR_FIM + tail, what: '', list: false });
		const plan = res.data || {};

		if (!res.ok) throw new Error(res.error);
		if (plan.root !== ATR_FIM || !plan.rootExists) throw new Error('raiz: ' + JSON.stringify(plan));
		if (!plan.projectsExists || plan.projectsFs !== ATR_FIM + '/01_PROJETOS') throw new Error('pasta de projetos: ' + JSON.stringify(plan));

		const listed = run('projectPlan', { atracao: 'ATRACAO TESTE', path: ATR_FIM + tail, what: '' }).data || {};

		if (!listed.exists || (listed.existing || []).map(function (f) { return f.name; }).join() !== 'ATRACAO TESTE') throw new Error('o .aep da pasta: ' + JSON.stringify(listed.existing));
	});
});

// as pastas que a leitura do JÁ NA PASTA pelo host deixa de fora: a "X.aep Logs" que o After cria ao lado do .aep
test('PAD_PASTA_LIXO.ehLixo: a pasta "X.aep Logs" do After e NÃO VALE ficam de fora; as do projeto, não', function () {
	const junk = function (n) { return vm.runInContext('PAD_PASTA_LIXO.ehLixo(' + JSON.stringify(n) + ')', ctx); };
	const out = ['ATRACAO TESTE.aep Logs', 'Logs', 'Adobe After Effects Auto-Save', 'NÃO VALE', 'nao_vale', 'OLD'];
	const stay = ['CHAMADAS', 'VERSOES', 'BLOG', 'ATRACAO TESTE.aep'];

	out.forEach(function (n) { if (!junk(n)) throw new Error('devia ficar de fora: ' + n); });
	stay.forEach(function (n) { if (junk(n)) throw new Error('devia entrar: ' + n); });
});

// só o Criar projeto (projectCreate) e o Salvar do editor (projectSave) criam no disco: montar o caminho com uma
// pasta nova (o Enter, a "nova pasta", a outra atração, o pedido da janela PROMeiro) só lê. desistir não deixa nada
test('montar o caminho com pastas novas não cria nada no disco (só o Criar e o Salvar criam)', function () {
	fimDeAno();

	const antes = Object.keys(disk.folders).sort().join('|');
	const nova = ATR_FIM + '/BASTIDORES/FINAL';
	const out = '/Volumes/share_exemplo/OUT/INSTITUCIONAL/FIM DE ANO/2026/ATRACAO TESTE/BASTIDORES';

	run('projectFolders', { path: nova });
	run('projectFolders', { path: nova, names: ['X'] });
	run('projectQuadros', { root: ATR_FIM, depth: 1, here: nova });
	run('projectPlan', { atracao: 'ATRACAO TESTE', path: nova, what: 'VT', list: false, output: out });
	run('projectPlan', { atracao: 'ATRACAO TESTE', path: nova, what: 'VT', output: out });
	run('pastasUteis', { names: ['BASTIDORES', 'FINAL'], plain: true });
	run('pastaMaisProxima', { path: nova });
	run('pastaMaisProxima', { path: out });
	run('projectFilmsDone', { items: [{ parent: '/Volumes/share_exemplo/FILMES/_N_', title: 'NOVO', year: 2026 }] });

	const depois = Object.keys(disk.folders).sort().join('|');
	const mkdir = calls.filter(function (c) { return /mkdir/.test(c); });

	if (depois !== antes) throw new Error('criou pasta: ' + Object.keys(disk.folders).filter(function (f) { return antes.split('|').indexOf(f) < 0; }).join(', '));
	if (mkdir.length) throw new Error('chamou o mkdir: ' + mkdir.join(' | '));
});

// O TIPÓGRAFO: a pasta de fontes do projeto com outra grafia (02ARQUIVOS/FONT no lugar de 02_ARQUIVOS/FONTS), como na
// pasta de PABLO E LUISÃO. de tempos em tempos (fontsProject) o host não lê pastas: manda a raiz e o caminho, e o Node
// do painel acha a grafia (test-fontes-do-projeto.js); no clique (fontsInstall, from: 'projectFolder') o host acha a pasta que existe
test('a pasta de fontes do projeto com outra grafia (02ARQUIVOS/FONT): o clique acha; de tempos em tempos, nada é lido', function () {
	reset();

	const atr = '/Volumes/VFX/imagem/drive_l/Fileserver_1/SERIES nacionais/PABLO E LUISA\u0303O';
	const fonts = atr + '/02ARQUIVOS/FONT/FONTS';

	['/Volumes/VFX', '/Volumes/VFX/imagem', '/Volumes/VFX/imagem/drive_l', '/Volumes/VFX/imagem/drive_l/Fileserver_1',
		'/Volumes/VFX/imagem/drive_l/Fileserver_1/SERIES nacionais', atr, atr + '/01PROJETOS', atr + '/02ARQUIVOS',
		atr + '/02ARQUIVOS/FONT', fonts, atr + '/02ARQUIVOS/IMAGENS'].forEach(function (f) { disk.folders[f] = true; });
	disk.files[atr + '/01PROJETOS/PABLO E LUISAO_ (converted).aep'] = '';
	disk.files[fonts + '/Supra W03 BoldRoundedItalic.ttf'] = 'x';
	disk.files[fonts + '/Supra W03 BlackRoundedItalic.ttf'] = 'x';

	vm.runInContext('var padMetaReadAntes = padMetaRead; padMetaRead = function () { return {}; };', ctx);
	ctx.app.project.file = new File(atr + '/01PROJETOS/PABLO E LUISAO_ (converted).aep');
	ctx.app.project.usedFonts = [];
	ctx.app.fonts = { allFonts: [] };

	try {
		reads.length = 0;

		const info = PADX.fontsProject();

		if (reads.length) throw new Error('fontsProject leu pastas: ' + reads.join(', '));
		if (info.projectFonts !== atr + '/02_ARQUIVOS/FONTS') throw new Error('projectFonts: ' + info.projectFonts);
		if (info.projectRoots[0] !== atr || info.projectFontsSub !== '02_ARQUIVOS/FONTS') throw new Error('raízes: ' + JSON.stringify(info.projectRoots) + ' ' + info.projectFontsSub);

		const found = vm.runInContext('padProjectFontsFolder(true)', ctx);

		if (found !== atr + '/02ARQUIVOS/FONT') throw new Error('a pasta achada no clique: ' + found);

		const files = vm.runInContext('getFontFiles(new Folder(padProjectFontsFolder(true)), []).length', ctx);

		if (files !== 2) throw new Error('as fontes de FONT/FONTS (com subpastas): ' + files);
	} finally {
		vm.runInContext('padMetaRead = padMetaReadAntes;', ctx);
		ctx.app.project.file = null;
		delete ctx.app.project.usedFonts;
		delete ctx.app.fonts;
	}
});

// o nome do volume vai para o AppleScript (mount volume "…") dentro do shell: um nome com aspas ou outros caracteres
// fecharia a string e rodaria outro comando. só monta o nome com letras, números e _ . $ -
test('o volume com aspas no nome não é montado (nem testado), e o painel recebe o aviso', function () {
	reset();
	net.reachable = true;

	const ruim = 'x" & do shell script "touch /tmp/pwned';
	const res = vm.runInContext('psMountShare("10.0.0.1", ' + JSON.stringify(ruim) + ')', ctx);

	if (res !== '') throw new Error('devolveu: ' + res);
	if (mounts().length || probes().length) throw new Error('chamou o sistema: ' + calls.join(' | '));
});

test('os volumes da configuração (VFX, EDIT_IN_PLACE, promo_ber, cdesign, edit_output) e o $ do share oculto montam', function () {
	['VFX', 'EDIT_IN_PLACE', 'promo_ber', 'cdesign', 'edit_output', 'C$'].forEach(function (share) {
		if (!vm.runInContext('psNomeMontavel("servidor.exemplo", ' + JSON.stringify(share) + ')', ctx)) throw new Error('recusou: ' + share);
	});
	['a b', 'x"y', 'x\\y', "x'y", 'x;y', ''].forEach(function (share) {
		if (vm.runInContext('psNomeMontavel("servidor.exemplo", ' + JSON.stringify(share) + ')', ctx)) throw new Error('aceitou: ' + share);
	});
	if (vm.runInContext('psNomeMontavel("srv\\" ; x", "VFX")', ctx)) throw new Error('aceitou o servidor com aspas');
});

test('o endereço no AppleScript: a barra invertida e as aspas escapadas', function () {
	const out = vm.runInContext('psAppleScriptText(' + JSON.stringify('smb://corp\\a"b') + ')', ctx);

	if (out !== 'smb://corp\\\\a\\"b') throw new Error('veio: ' + out);
});

// o EDIT_IN_PLACE é o mesmo armazenamento em qualquer servidor do mapa: o servidor vem do mapa de drives (a letra
// primeiro), não de um nome fixo no código; fora do mapa, o servidor padrão dele
test('o servidor do EDIT_IN_PLACE (e do -2) vem da letra do mapa de drives; fora do mapa, do servidor padrão', function () {
	const servidor = function (p) {
		const w = vm.runInContext('psServidorDoCaminho(' + JSON.stringify(p) + ', "", "")', ctx);

		return w && w.server + ' ' + w.share;
	};

	vm.runInContext("var mapaAntes = DRIVE_MAP, sharesAntes = PAD_SHARE_SERVERS, padraoAntes = PAD_DEFAULT_SERVER, mapaDeDrivesAntes = PAD_MAPA_DE_DRIVES; DRIVE_MAP = { 'V:': '//servidor-a.exemplo/EDIT_IN_PLACE' }; PAD_SHARE_SERVERS = { EDIT_IN_PLACE: 'servidor-b.exemplo' }; PAD_DEFAULT_SERVER = 'servidor-padrao.exemplo'; PAD_MAPA_DE_DRIVES = { drives: [{ letter: 'V', path: '//servidor-a.exemplo/EDIT_IN_PLACE' }], shares: [{ share: 'EDIT_IN_PLACE', server: 'servidor-b.exemplo' }], defaultServer: 'servidor-padrao.exemplo' };", ctx);

	try {
		if (servidor('/Volumes/EDIT_IN_PLACE/PROMO') !== 'servidor-a.exemplo EDIT_IN_PLACE') throw new Error('EDIT_IN_PLACE: ' + servidor('/Volumes/EDIT_IN_PLACE/PROMO'));
		if (servidor('/Volumes/EDIT_IN_PLACE-2/PROMO') !== 'servidor-a.exemplo EDIT_IN_PLACE') throw new Error('EDIT_IN_PLACE-2: ' + servidor('/Volumes/EDIT_IN_PLACE-2/PROMO'));

		vm.runInContext("DRIVE_MAP = {}; PAD_SHARE_SERVERS = {}; PAD_MAPA_DE_DRIVES = { drives: [], shares: [], defaultServer: 'servidor-padrao.exemplo' };", ctx);

		if (servidor('/Volumes/EDIT_IN_PLACE/PROMO') !== 'servidor-padrao.exemplo EDIT_IN_PLACE') throw new Error('fora do mapa: ' + servidor('/Volumes/EDIT_IN_PLACE/PROMO'));
		if (servidor('/Volumes/OUTRO/x') !== null) throw new Error('um volume fora do mapa não tem servidor: ' + servidor('/Volumes/OUTRO/x'));
	} finally {
		vm.runInContext('DRIVE_MAP = mapaAntes; PAD_SHARE_SERVERS = sharesAntes; PAD_DEFAULT_SERVER = padraoAntes; PAD_MAPA_DE_DRIVES = mapaDeDrivesAntes;', ctx);
	}
});

// O PROJETISTA gravando: o After de mentira põe o .aep no disco, e os dados do padeiro ficam num objeto
function gravando(fn) {
	const project = ctx.app.project;
	const saves = [];

	vm.runInContext('var metaReadAntes = padMetaRead, metaWriteAntes = padMetaWrite, DADOS = {}; padMetaRead = function () { return DADOS; };' +
		'padMetaWrite = function (d) { for (var k in d) if (d[k] != null) DADOS[k] = d[k]; };', ctx);
	project.save = function (f) {
		const to = f || project.file;

		saves.push(to.fsName);
		disk.files[to.fsName] = 'novo';
		project.file = to;
	};

	try {
		fn(saves);
	} finally {
		vm.runInContext('padMetaRead = metaReadAntes; padMetaWrite = metaWriteAntes;', ctx);
		delete project.save;
		project.file = null;
	}
}

[99, 100, 250].forEach(function (last) {
	test('criar com o nome repetido (increment), com BASE e BASE 2 a ' + last + ' na pasta: salva no próximo livre, nunca por cima', function () {
		fimDeAno();

		const dir = ATR_FIM + '/01_PROJETOS/';

		for (let n = 2; n <= last; n++) disk.files[dir + 'ATRACAO TESTE ' + n + '.aep'] = 'de antes';

		try {
			gravando(function (saves) {
				const res = run('projectCreate', { atracao: 'ATRACAO TESTE', path: ATR_FIM, what: '', mode: 'increment' });

				if (!res.ok) throw new Error(res.error);
				if (saves.join() !== dir + 'ATRACAO TESTE ' + (last + 1) + '.aep') throw new Error('salvou em ' + saves.join());
				if (disk.files[dir + 'ATRACAO TESTE ' + last + '.aep'] !== 'de antes') throw new Error('gravou por cima do ' + last);
			});
		} finally {
			for (let n = 2; n <= last + 1; n++) delete disk.files[dir + 'ATRACAO TESTE ' + n + '.aep'];
		}
	});
});

test('criar com o nome repetido: sem achar um nome livre (tudo responde "existe"), erro claro, e nada é salvo', function () {
	fimDeAno();

	const exists = Object.getOwnPropertyDescriptor(File.prototype, 'exists');

	Object.defineProperty(File.prototype, 'exists', { configurable: true, get() { return /ATRACAO TESTE( \d+)?\.aep$/.test(this.fsName) || exists.get.call(this); } });
	try {
		gravando(function (saves) {
			const res = run('projectCreate', { atracao: 'ATRACAO TESTE', path: ATR_FIM, what: '', mode: 'increment' });

			if (res.ok || !/^#PAD_092/.test(res.error)) throw new Error(JSON.stringify(res).slice(0, 200));
			if (saves.length) throw new Error('salvou em ' + saves.join());
		});
	} finally {
		Object.defineProperty(File.prototype, 'exists', exists);
	}
});

// o Salvar do editor com o output da atração nova (outputCreate)
const OUT_NOVO = '/Volumes/share_exemplo/OUT/ATRACAO TESTE';

function salvarComOutput(recusa, fn) {
	fimDeAno();
	disk.folders['/Volumes/share_exemplo/OUT'] = true;

	const create = Folder.prototype.create;

	Folder.prototype.create = function () { return recusa && this.fsName.indexOf(OUT_NOVO) === 0 ? false : create.call(this); };
	try {
		gravando(function (saves) {
			vm.runInContext('DADOS = { atracao: "OUTRA", output: "/Volumes/share_exemplo/OUT/OUTRA" };', ctx);

			const res = run('projectSave', { atracao: 'ATRACAO TESTE', what: 'VT', root: ATR_FIM, output: OUT_NOVO, outputCreate: true });

			if (!res.ok) throw new Error(res.error);
			if (saves.join() !== ATR_FIM + '/01_PROJETOS/ATRACAO TESTE VT.aep') throw new Error('salvou em ' + saves.join());
			fn(res.data, vm.runInContext('DADOS', ctx));
		});
	} finally {
		Folder.prototype.create = create;
		delete disk.files[ATR_FIM + '/01_PROJETOS/ATRACAO TESTE VT.aep'];
	}
}

test('salvar o projeto aberto com a pasta de output que não pôde ser criada: salva, avisa, e o output não vai para os dados', function () {
	salvarComOutput(true, function (cur, dados) {
		if (dados.output !== '' || cur.output !== '') throw new Error('o output nos dados: ' + JSON.stringify([dados.output, cur.output]));
		if (!cur.warnings || cur.warnings.length !== 1 || !/^#PAD_091/.test(cur.warnings[0]) || cur.warnings[0].indexOf(OUT_NOVO) < 0) throw new Error('o aviso: ' + JSON.stringify(cur.warnings));
	});
});

test('salvar o projeto aberto com o output novo que pôde ser criado: a pasta existe, está nos dados, e nenhum aviso', function () {
	salvarComOutput(false, function (cur, dados) {
		if (!disk.folders[OUT_NOVO]) throw new Error('a pasta não foi criada');
		if (dados.output !== OUT_NOVO || cur.output !== OUT_NOVO) throw new Error('o output: ' + JSON.stringify([dados.output, cur.output]));
		if (cur.warnings) throw new Error('aviso: ' + JSON.stringify(cur.warnings));
	});
});

[true, false].forEach(function (recusa) {
	test('criar o projeto com o output novo que ' + (recusa ? 'não pôde ser criado: cria, avisa, e o output não vai para os dados' : 'pôde ser criado: nos dados, sem aviso'), function () {
		fimDeAno();
		disk.folders['/Volumes/share_exemplo/OUT'] = true;

		const create = Folder.prototype.create;

		Folder.prototype.create = function () { return recusa && this.fsName.indexOf(OUT_NOVO) === 0 ? false : create.call(this); };
		try {
			gravando(function (saves) {
				const res = run('projectCreate', { atracao: 'ATRACAO TESTE', path: ATR_FIM, what: 'VT', output: OUT_NOVO, outputCreate: true });
				const output = vm.runInContext('DADOS.output', ctx);

				if (!res.ok) throw new Error(res.error);
				if (saves.join() !== ATR_FIM + '/01_PROJETOS/ATRACAO TESTE VT.aep') throw new Error('salvou em ' + saves.join());
				if (output !== (recusa ? '' : OUT_NOVO)) throw new Error('o output nos dados: ' + output);

				const w = res.data.warnings;

				if (!recusa && w) throw new Error('aviso: ' + JSON.stringify(w));
				if (recusa && (!w || w.length !== 1 || !/^#PAD_091/.test(w[0]) || w[0].indexOf(OUT_NOVO) < 0)) throw new Error('o aviso: ' + JSON.stringify(w));
			});
		} finally {
			Folder.prototype.create = create;
			delete disk.files[ATR_FIM + '/01_PROJETOS/ATRACAO TESTE VT.aep'];
		}
	});
});

console.log('');

if (failed) {
	console.log(failed + ' de ' + (failed + passed) + ' casos falharam na montagem dos volumes.');
	process.exit(1);
}

console.log('montagem dos volumes: ' + passed + ' casos passaram.');
