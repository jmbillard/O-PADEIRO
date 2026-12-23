#!/usr/bin/env node
/*

---------------------------------------------------------------
> O PADEIRO — o teste da gravação e da leitura da configuração da equipe
---------------------------------------------------------------

Carrega a cadeia do host/index.jsx num contexto à parte (vm), com um disco na memória que falha quando o teste manda
(a escrita cortada no meio, sem permissão, o rename recusado), e confere, pelo caminho de verdade (PADX_call):

- salvar: o arquivo novo é gravado à parte, conferido e só então trocado de lugar; falhando em qualquer ponto, o de
  antes continua valendo, o .bak.json não se perde e o painel recebe o erro (nunca "salvo");
- os outros computadores: quem lê no instante da troca (sem o arquivo) usa a versão de antes, não entra no modo local
  e não traz de volta o arquivo da versão antiga;
- o arquivo ilegível: salvar é recusado (#PAD_143) com o jeito de recuperar pela cópia; ler usa a última leitura boa ou
  a cópia deste computador, e tenta de novo sozinho;
- duas pessoas editando: a mudança da outra nunca é apagada sem o #PAD_065;
- duas pessoas salvando juntas (dois hosts no mesmo disco, um salvando inteiro em cada passo de disco do outro): sempre
  há um arquivo na rede, só uma vê "salvo" e o que ficou é o dela;
- as outras gravações do host: a essencial avisa com erro; a acessória (pedido entre janelas, lista de recentes, cópia
  da árvore, marcas do registro) não derruba a ação.

Roda em Node, sem dependências, sem navegador e sem After: não é teste no After de verdade, nem na rede de verdade.

uso: node extension/scripts/test-configuracao-da-equipe.js   (sai com 1 se algum caso falhar)

*/

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const HOST = path.resolve(__dirname, '..', 'host');

let failed = 0;
let passed = 0;

function test(name, fn) {
	try {
		novoDisco();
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

function eq(got, want, msg) {
	const a = JSON.stringify(got);
	const b = JSON.stringify(want);

	if (a !== b) throw new Error((msg ? msg + ': ' : '') + 'veio ' + a + ', esperado ' + b);
}

function readSource(file) {
	const buf = fs.readFileSync(file);
	const text = buf[0] === 0xff && buf[1] === 0xfe ? buf.toString('utf16le') : buf.toString('utf8');

	return text.replace(/^\uFEFF/, '');
}

// ---------------------------------------------------------------
// o disco na memória, com as falhas que o teste liga
// ---------------------------------------------------------------

const disk = { files: {}, folders: {}, clock: 0 };

// cada ida ao disco da rede é um passo: o teste pode pôr outra pessoa para agir ali (disk.noPasso)
function passo(p) {
	if (disk.noPasso && /^\/Volumes\//.test(p)) disk.noPasso(p);
}

function parentOf(p) {
	return String(p).replace(/\/[^\/]*$/, '') || '/';
}

function put(p, data, mtime) {
	disk.files[p] = { data: data, mtime: mtime || (disk.clock += 5000) };
}

function File(p) {
	if (!(this instanceof File)) return new File(p);
	this.fsName = String(p && p.fsName ? p.fsName : p);
	this.name = this.fsName.replace(/.*\//, '');
	this.displayName = this.name;
	this.path = parentOf(this.fsName);
	this.absoluteURI = this.fsName;
	this.encoding = 'UTF-8';
}
// some: os caminhos que este computador não vê agora (o "não existe" lembrado pela rede do Mac)
Object.defineProperty(File.prototype, 'exists', { get() { passo(this.fsName); return disk.files.hasOwnProperty(this.fsName) && !(disk.some && disk.some.test(this.fsName)); } });
Object.defineProperty(File.prototype, 'parent', { get() { return new Folder(this.path); } });
Object.defineProperty(File.prototype, 'modified', { get() { passo(this.fsName); return new Date((disk.files[this.fsName] || {}).mtime || 0); } });
Object.defineProperty(File.prototype, 'length', { get() { return ((disk.files[this.fsName] || {}).data || '').length; } });
File.prototype.open = function (mode) {
	passo(this.fsName);
	if (mode == 'w' && disk.nega && disk.nega.open && disk.nega.open.test(this.fsName)) return false;
	if (mode == 'w' && disk.semCriar && !disk.files[this.fsName] && disk.semCriar.test(this.fsName)) return false;
	if (mode == 'r') return this.exists;
	if (disk.semEscrita && disk.semEscrita.test(this.fsName)) return false;
	if (mode == 'w') put(this.fsName, '');
	else if (!this.exists) put(this.fsName, '');

	return true;
};
File.prototype.read = function () {
	const text = this.exists ? disk.files[this.fsName].data : '';

	return disk.leituraDoWindows && disk.leituraDoWindows.test(this.fsName) ? '\uFEFF' + text.replace(/\n/g, '\r\n') : text;
};
File.prototype.write = function (t) {
	passo(this.fsName);
	if (!disk.files[this.fsName] || (disk.semEscrita && disk.semEscrita.test(this.fsName))) return false;

	// a rede caiu no meio: metade do texto entra, e o write diz que deu certo (como num cache da rede)
	if (disk.corta && disk.corta.test(this.fsName)) disk.files[this.fsName].data += String(t).slice(0, String(t).length / 2);
	else disk.files[this.fsName].data += t;

	return !(disk.nega && disk.nega.write && disk.nega.write.test(this.fsName));
};
File.prototype.writeln = function (t) { return this.write(t + '\n'); };
File.prototype.close = function () { return !(disk.nega && disk.nega.close && disk.nega.close.test(this.fsName)); };
File.prototype.remove = function () {
	passo(this.fsName);
	if (!disk.files[this.fsName] || (disk.semApagar && disk.semApagar.test(this.fsName))) return false;

	return delete disk.files[this.fsName];
};
File.prototype.copy = function (dest) { put(String(dest.fsName || dest), disk.files[this.fsName].data); return true; };
// como no ExtendScript: não passa por cima de um arquivo que existe; o File passa a apontar para o nome novo
File.prototype.rename = function (nome) {
	const novo = this.path + '/' + nome;

	passo(this.fsName);
	if (!disk.files[this.fsName] || disk.files.hasOwnProperty(novo)) return false;
	if (disk.semTroca && disk.semTroca(this.fsName, novo)) return false;
	disk.files[novo] = disk.files[this.fsName];
	delete disk.files[this.fsName];
	this.fsName = novo;
	this.name = nome;
	if (disk.depoisDaTroca) disk.depoisDaTroca(novo);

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
Folder.prototype.getFiles = function () { return []; };
Folder.decode = function (s) { return decodeURI(s); };

function novoContexto() { return vm.createContext({
	File, Folder,
	TextLayer: function () {}, CompItem: function () {}, FolderItem: function () {}, FootageItem: function () {}, LightLayer: function () {}, CameraLayer: function () {},
	Shape: function () {}, KeyframeEase: function () {}, ExternalObject: function () {},
	PREFType: { PREF_Type_MACHINE_INDEPENDENT: 0 },
	$: { fileName: HOST + '/index.jsx', os: 'Macintosh OS 14', global: {}, hiresTimer: 1500000, sleep: function () { if (disk.noSleep) disk.noSleep(); }, getenv: function () { return ''; } },
	app: {
		version: '24.0', buildName: '24.0x1',
		project: { numItems: 0, selection: [], file: null, item: function () { return null; } },
		preferences: { getPrefAsString: function () { return ''; }, getPrefAsLong: function () { return 0; } },
		executeCommand: function () {}, findMenuCommandId: function () { return 0; },
		beginUndoGroup: function () {}, endUndoGroup: function () {},
		beginSuppressDialogs: function () {}, endSuppressDialogs: function () {}
	},
	system: { userName: 'designer', machineName: 'mac', callSystem: function () { return ''; } },
	alert: function () {},
	console
}); }

const ctx = novoContexto();

ctx.$.global = ctx;
ctx.Folder.userData = new Folder('/userdata');
ctx.Folder.temp = new Folder('/tmp');
ctx.Folder.desktop = new Folder('/desk');
ctx.Folder.myDocuments = new Folder('/docs');

const loadErrors = [];

function carrega(ctx) {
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
}

carrega(ctx);

function run(method, args, quem) {
	return JSON.parse((quem || ctx).PADX_call(method, JSON.stringify(args || {})));
}

// ---------------------------------------------------------------
// a rede de mentira
// ---------------------------------------------------------------

const REDE = '/Volumes/VFX/padeiro';
const EQUIPE = REDE + '/O_PADEIRO_GLOBAL_config.json';
const COPIA = REDE + '/O_PADEIRO_GLOBAL_config.bak.json';
const ANTIGO = REDE + '/O_PADEIRO_config.json';
const DADOS = vm.runInContext('scriptPreferencesPath', ctx);
const COPIA_DAQUI = DADOS + '/config_copy.json';

function producoes(nomes) {
	return nomes.map(function (n) { return { name: n, templatesPath: '//srv/VFX/' + n }; });
}

function doc(nomes) {
	return JSON.stringify({ PRODUCTIONS: producoes(nomes), CHAVE_NOVA: 1 });
}

function nomes(texto) {
	return JSON.parse(texto).PRODUCTIONS.map(function (p) { return p.name; }).join(',');
}

function novoDisco() {
	disk.files = {};
	disk.folders = { '/': true, '/Volumes': true, '/Volumes/VFX': true, '/tmp': true, '/userdata': true };
	disk.folders[REDE] = true;
	disk.folders[DADOS] = true;
	disk.clock = 1.7e12;
	disk.some = disk.corta = disk.semEscrita = disk.semTroca = disk.depoisDaTroca = disk.noSleep = null;
	disk.noPasso = disk.nega = disk.semCriar = disk.semApagar = disk.leituraDoWindows = null;
	put(DADOS + '/shared_config.txt', EQUIPE);
	put(EQUIPE, doc(['UM', 'DOIS']));
	outroComputador();
}

// outra pessoa, noutro computador: outro host, com a pasta de dados dela, no mesmo disco
let outraPessoa = null;

function aOutra() {
	if (!outraPessoa) {
		outraPessoa = novoContexto();
		outraPessoa.$.global = outraPessoa;
		Folder.userData = new Folder('/userdata2');
		carrega(outraPessoa);
		Folder.userData = new Folder('/userdata');
	}

	const dados = vm.runInContext('scriptPreferencesPath', outraPessoa);

	disk.folders['/userdata2'] = disk.folders[dados] = true;
	put(dados + '/shared_config.txt', EQUIPE);
	vm.runInContext(MEMORIA_LIMPA, outraPessoa);

	return outraPessoa;
}

const MEMORIA_LIMPA = 'PAD_CONFIG_CACHE = { path: "", stamp: -1, data: null, error: null, checked: 0, visto: 0, avisou: false }; PAD_CONFIG_APLICADA = null; PAD_DESTE_COMPUTADOR_CACHE = {};';

// o host como acabou de abrir (outro computador, ou o After reiniciado): nada na memória
function outroComputador() {
	vm.runInContext(MEMORIA_LIMPA, ctx);
}

// passou 1,5 s desde a última conferência do arquivo da rede
function espera() {
	vm.runInContext('PAD_CONFIG_CACHE.checked = 0;', ctx);
}

function abre() {
	const res = run('configuracaoDaEquipe');

	ok(res.ok, 'abrir: ' + res.error);

	return res.data;
}

function lista(res) {
	return res.productions.map(function (p) { return p.name; }).join(',');
}

function sobras(pasta) {
	return Object.keys(disk.files).filter(function (f) { return parentOf(f) === pasta && f !== EQUIPE && f !== COPIA && f !== ANTIGO; });
}

function salva(quais, stamp) {
	return run('saveConfiguracaoDaEquipe', { productions: producoes(quais), stamp: stamp });
}

// ---------------------------------------------------------------

test('a cadeia do host/index.jsx carrega sem erro', function () {
	ok(!loadErrors.length, loadErrors.join('\n'));
});

console.log('\nsalvar');

test('salvar: o arquivo novo no lugar, o de antes no .bak.json e nenhum arquivo de passagem na pasta', function () {
	const res = salva(['UM', 'DOIS', 'TRÊS 🎬'], abre().stamp);

	ok(res.ok, res.error);
	eq(nomes(disk.files[EQUIPE].data), 'UM,DOIS,TRÊS 🎬', 'na rede');
	eq(JSON.parse(disk.files[EQUIPE].data).CHAVE_NOVA, 1, 'a chave que o editor não conhece fica');
	eq(nomes(disk.files[COPIA].data), 'UM,DOIS', 'a cópia');
	eq(sobras(REDE), [], 'sobras');
	eq(res.data.stamp, disk.files[EQUIPE].mtime, 'o stamp devolvido');
	ok(salva(['UM'], res.data.stamp).ok, 'salvar de novo, com o stamp devolvido');
});

test('a escrita cortada no meio (rede, disco cheio): #PAD_055, o arquivo e o .bak.json de antes ficam', function () {
	put(COPIA, doc(['ANTERIOR']));

	const stamp = abre().stamp;

	disk.corta = /^\/Volumes\//;

	const res = salva(['UM', 'DOIS', 'TRES'], stamp);

	ok(!res.ok && /^#PAD_055/.test(res.error), 'devia recusar: ' + JSON.stringify(res).slice(0, 200));
	eq(nomes(disk.files[EQUIPE].data), 'UM,DOIS', 'na rede');
	eq(nomes(disk.files[COPIA].data), 'ANTERIOR', 'a cópia boa não é trocada por uma cortada');
	eq(sobras(REDE), [], 'sobras');
});

test('sem permissão de escrita na pasta: #PAD_055, nunca "salvo"', function () {
	const stamp = abre().stamp;

	disk.semEscrita = /^\/Volumes\//;

	const res = salva(['UM', 'DOIS', 'TRES'], stamp);

	ok(!res.ok && /^#PAD_055/.test(res.error), 'devia recusar: ' + JSON.stringify(res).slice(0, 200));
	eq(nomes(disk.files[EQUIPE].data), 'UM,DOIS', 'na rede');
});

test('a troca falha tirando o arquivo de antes (aberto noutro computador): ele fica, com o #PAD_055', function () {
	const stamp = abre().stamp;

	disk.semTroca = function (de) { return de === EQUIPE; };

	const res = salva(['TRES'], stamp);

	ok(!res.ok && /^#PAD_055/.test(res.error), 'devia recusar: ' + JSON.stringify(res).slice(0, 200));
	eq(nomes(disk.files[EQUIPE].data), 'UM,DOIS', 'na rede');
	eq(sobras(REDE), [], 'sobras');
});

test('a troca falha pondo o novo no lugar: o arquivo de antes volta', function () {
	const stamp = abre().stamp;

	disk.semTroca = function (de, para) { return para === EQUIPE && !/UM/.test(disk.files[de].data); };

	const res = salva(['TRES'], stamp);

	ok(!res.ok && /^#PAD_055/.test(res.error), 'devia recusar: ' + JSON.stringify(res).slice(0, 200));
	eq(nomes(disk.files[EQUIPE].data), 'UM,DOIS', 'na rede');
	eq(sobras(REDE), [], 'sobras');
});

test('o arquivo da equipe ilegível: #PAD_143 dizendo como recuperar pela cópia; nem ele nem a cópia mudam', function () {
	const stamp = abre().stamp;

	put(EQUIPE, '{ "PRODUCTIONS": [ { "na');
	put(COPIA, doc(['BOA']));
	espera();

	const res = salva(['NOVA'], stamp);

	ok(!res.ok && /^#PAD_143/.test(res.error) && /O_PADEIRO_GLOBAL_config\.bak\.json/.test(res.error), 'erro: ' + JSON.stringify(res).slice(0, 300));
	eq(disk.files[EQUIPE].data, '{ "PRODUCTIONS": [ { "na', 'o arquivo');
	eq(nomes(disk.files[COPIA].data), 'BOA', 'a cópia');

	// "null" é JSON válido, mas não é uma configuração: gravar por cima apagaria tudo do mesmo jeito
	put(EQUIPE, 'null');
	espera();
	ok(/^#PAD_143/.test(salva(['NOVA'], disk.files[EQUIPE].mtime).error || ''), 'o arquivo com "null"');
	eq(nomes(disk.files[COPIA].data), 'BOA', 'a cópia, com o "null"');
});

test('sem a cópia, o #PAD_143 não manda recuperar por ela', function () {
	const stamp = abre().stamp;

	put(EQUIPE, '{');
	espera();

	const res = salva(['NOVA'], stamp);

	ok(/^#PAD_143/.test(res.error || '') && !/bak\.json/.test(res.error), 'erro: ' + res.error);
});

test('a rede some entre abrir e salvar: a cópia deste computador nunca é gravada como se fosse a da equipe', function () {
	const stamp = abre().stamp;
	const antes = disk.files[COPIA_DAQUI].data;

	disk.some = /^\/Volumes\//;
	delete disk.folders[REDE];

	const res = salva(['UM', 'TRES'], stamp);

	ok(!res.ok, 'devia recusar: ' + JSON.stringify(res).slice(0, 200));
	eq(disk.files[COPIA_DAQUI].data, antes, 'a cópia deste computador');
});

console.log('\no outro computador no instante da troca');

test('ler no instante sem o arquivo: a versão de antes, sem modo local e sem trazer o arquivo da versão antiga', function () {
	put(ANTIGO, doc(['VELHISSIMA']));

	const stamp = abre().stamp;
	let lido = null;
	let meu = null;

	disk.depoisDaTroca = function (novo) {
		if (disk.files[EQUIPE] || meu) return;

		// o outro computador lê agora, com a memória dele; depois, volta a deste ('meu' também evita entrar aqui de novo)
		meu = vm.runInContext('[PAD_CONFIG_CACHE, PAD_CONFIG_APLICADA, PADX_alerts]', ctx);
		outroComputador();
		lido = { novo: novo, res: abre(), local: run('ping').data.localMode };
		ctx.__meu = meu;
		vm.runInContext('PAD_CONFIG_CACHE = __meu[0]; PAD_CONFIG_APLICADA = __meu[1]; PADX_alerts = __meu[2];', ctx);
	};

	const res = salva(['UM', 'DOIS', 'TRES'], stamp);

	ok(res.ok, 'salvar: ' + res.error);
	ok(lido, 'a troca não passou por um instante sem o arquivo (o teste não testou nada)');
	eq([lista(lido.res), lido.res.fromCopy, lido.local, lido.res.error], ['UM,DOIS', false, false, null], 'o que o outro leu');
	eq(nomes(disk.files[EQUIPE].data), 'UM,DOIS,TRES', 'na rede, no fim');

	outroComputador();
	eq(lista(abre()), 'UM,DOIS,TRES', 'o outro, na leitura seguinte');
});

test('o arquivo não aparece por uns segundos (a pasta está lá): vale a última leitura, sem modo local, e volta sozinho', function () {
	abre();
	disk.some = /O_PADEIRO_GLOBAL/;
	espera();
	eq(run('ping').data.localMode, false, 'modo local no instante');

	disk.some = null;
	put(EQUIPE, doc(['UM', 'DOIS', 'TRES']));
	espera();
	eq(lista(abre()), 'UM,DOIS,TRES', 'depois');
});

test('a rede fora de verdade (a pasta também sumiu): o modo local na hora, como sempre', function () {
	abre();
	disk.some = /^\/Volumes\//;
	delete disk.folders[REDE];
	espera();
	eq(run('ping').data.localMode, true, 'modo local');
});

test('quem salvava caiu no meio da troca: os outros leem a versão de antes, e o próximo salvar conserta', function () {
	const stamp = abre().stamp;

	disk.semTroca = function (de) { return de !== EQUIPE; }; // tira o de antes e mais nada funciona

	const caiu = salva(['TRES'], stamp);

	ok(!caiu.ok && !disk.files[EQUIPE] && /^#PAD_055/.test(caiu.error), 'a queda: ' + JSON.stringify(caiu).slice(0, 200));
	disk.semTroca = null;
	outroComputador();

	const res = abre();

	eq([lista(res), res.fromCopy], ['UM,DOIS', false], 'o que os outros leem');

	const conserto = salva(['UM', 'DOIS', 'QUATRO'], res.stamp);

	ok(conserto.ok, 'o próximo salvar: ' + conserto.error);
	eq(nomes(disk.files[EQUIPE].data), 'UM,DOIS,QUATRO', 'na rede');
});

console.log('\nler');

test('lida no meio da gravação: vale a última leitura boa, e o erro não fica preso com a mesma data', function () {
	abre();
	put(EQUIPE, '{ "PRODUCTIONS": [ { "na', 1.8e12);
	espera();

	const meio = abre();

	eq(lista(meio), 'UM,DOIS', 'no meio da gravação');
	ok(/^#PAD_150/.test(meio.error || ''), 'o editor sabe que não leu: ' + meio.error);

	put(EQUIPE, doc(['UM', 'DOIS', 'TRES']), 1.8e12); // terminou no mesmo segundo: a data não mudou
	espera();

	const fim = abre();

	eq([lista(fim), fim.error], ['UM,DOIS,TRES', null], 'depois');
});

test('lida no meio da gravação logo ao abrir o After: a cópia deste computador, e o arquivo bom na leitura seguinte', function () {
	abre();
	put(EQUIPE, '{ "PRODUC', 1.8e12);
	outroComputador();
	eq([lista(abre()), run('ping').data.localMode], ['UM,DOIS', false], 'pela cópia');
	eq(nomes(disk.files[COPIA_DAQUI].data), 'UM,DOIS', 'a cópia deste computador não é trocada pelo arquivo cortado');

	put(EQUIPE, doc(['TRES']), 1.8e12);
	espera();
	eq(lista(abre()), 'TRES', 'depois');
});

test('o arquivo de outra equipe (o caminho mudou) não herda a leitura do anterior', function () {
	abre();
	delete disk.files[COPIA_DAQUI];
	put('/Volumes/VFX/outra/O_PADEIRO_GLOBAL_config.json', '{');
	disk.folders['/Volumes/VFX/outra'] = true;
	put(DADOS + '/shared_config.txt', '/Volumes/VFX/outra/O_PADEIRO_GLOBAL_config.json');
	espera();
	eq(lista(abre()), '', 'as produções');
});

console.log('\nduas pessoas, por seção');

// salva só o que mudou, com a base de cada seção (o que o editor leu)
function salvaSecoes(lido, minhas, quem) {
	const base = {};

	Object.keys(minhas).forEach(function (k) { base[k] = lido[k]; });

	return run('saveConfiguracaoDaEquipe', { secoes: minhas, base: base }, quem);
}

function links(nome) {
	return [{ name: nome, url: 'https://' + nome + '.exemplo.com', icon: '' }];
}

function naRede() { return JSON.parse(disk.files[EQUIPE].data); }

test('cada uma mudou uma seção: as duas ficam, sem o #PAD_065', function () {
	const lido = abre();

	ok(salvaSecoes(JSON.parse(JSON.stringify(lido)), { links: links('dela') }, aOutra()).ok, 'a outra');

	const res = salvaSecoes(lido, { productions: producoes(['UM', 'DOIS', 'MINHA']) });

	ok(res.ok, res.error);
	eq([res.data.gravadas, res.data.conflitos], [['productions'], []], 'a resposta');
	eq([nomes(disk.files[EQUIPE].data), naRede().LINKS[0].name, naRede().CHAVE_NOVA], ['UM,DOIS,MINHA', 'dela', 1], 'na rede');
	eq(res.data.links[0].name, 'dela', 'o editor recebe a dela');
	eq(res.data.stamp, disk.files[EQUIPE].mtime, 'o stamp');
	eq(sobras(REDE), [], 'sobras');
});

test('as duas mudaram a mesma: a da rede fica, vem com a hora em que mudou, e as outras seções são salvas', function () {
	const lido = abre();

	ok(salvaSecoes(lido, { links: links('dela') }, aOutra()).ok, 'a outra');

	const quando = disk.files[EQUIPE].mtime;
	const res = salvaSecoes(lido, { links: links('minha'), promeiro: { url: 'https://promeiro.exemplo.com' } });

	ok(res.ok, res.error);
	eq([res.data.gravadas, res.data.conflitos, res.data.redeEm], [['promeiro'], ['links'], quando], 'a resposta');
	eq([naRede().LINKS[0].name, naRede().PROMEIRO.url], ['dela', 'https://promeiro.exemplo.com'], 'na rede');

	// escolheu a dela: a base é a da rede que ela viu
	const escolha = salvaSecoes(res.data, { links: links('minha') });

	ok(escolha.ok && escolha.data.gravadas[0] === 'links', JSON.stringify(escolha).slice(0, 200));
	eq(naRede().LINKS[0].name, 'minha', 'na rede, depois da escolha');
});

test('só conflito: nada é gravado (nem o .bak.json)', function () {
	const lido = abre();

	ok(salvaSecoes(lido, { links: links('dela') }, aOutra()).ok, 'a outra');

	const antes = JSON.stringify([disk.files[EQUIPE], disk.files[COPIA]]);
	const res = salvaSecoes(lido, { links: links('minha') });

	ok(res.ok && !res.data.gravadas.length && res.data.conflitos[0] === 'links', JSON.stringify(res).slice(0, 200));
	eq(JSON.stringify([disk.files[EQUIPE], disk.files[COPIA]]), antes, 'os arquivos');
});

test('a outra salva em cada passo de disco deste: nenhuma mudança se perde, e a mesma seção vira conflito', function () {
	// quantos passos tem um salvar
	const conta = abre();
	let passos = 0;

	disk.noPasso = function () { passos++; };
	ok(salvaSecoes(conta, { productions: producoes(['UM', 'X']) }).ok, 'o salvar sozinho');
	disk.noPasso = null;
	ok(passos > 5, 'os passos: ' + passos);

	for (let n = 1; n <= passos; n++) {
		novoDisco();

		const lido = abre();
		const outra = aOutra();
		const lidoDela = run('configuracaoDaEquipe', {}, outra).data;
		let i = 0;
		let dela = null;

		disk.noPasso = function () {
			if (++i !== n) return;

			disk.noPasso = null;
			dela = salvaSecoes(lidoDela, { links: links('dela') }, outra);
		};

		const res = salvaSecoes(lido, { productions: producoes(['UM', 'X']) });

		disk.noPasso = null;
		ok(dela, 'passo ' + n + ': a outra não salvou');
		ok(disk.files[EQUIPE], 'passo ' + n + ': sem o arquivo na rede');
		if (res.ok) eq(nomes(disk.files[EQUIPE].data), 'UM,X', 'passo ' + n + ': a minha, com "salvo"');
		if (dela.ok) eq((naRede().LINKS || [{}])[0].name, 'dela', 'passo ' + n + ': a dela, com "salvo"');
		ok(res.ok || dela.ok, 'passo ' + n + ': nenhuma salvou: ' + res.error + ' / ' + dela.error);
	}
});

test('a rede cai entre abrir e salvar por seção: #PAD_185, e nada é gravado em lugar nenhum', function () {
	const lido = abre();
	const antes = disk.files[COPIA_DAQUI].data;

	disk.some = /^\/Volumes\//;
	delete disk.folders[REDE];
	espera();

	const res = salvaSecoes(lido, { links: links('minha') });

	ok(!res.ok && /^#PAD_185/.test(res.error), JSON.stringify(res).slice(0, 200));
	eq(disk.files[COPIA_DAQUI].data, antes, 'a cópia deste computador');
});

test('o arquivo da equipe some, ou não se lê, ao salvar por seção: não nasce um só com o que a pessoa mudou', function () {
	const lido = abre();

	delete disk.files[EQUIPE];
	ok(!salvaSecoes(lido, { links: links('minha') }).ok, 'sumiu');
	ok(!disk.files[EQUIPE], 'criou um arquivo novo: ' + JSON.stringify(disk.files[EQUIPE]));

	put(EQUIPE, '{ "PRODUC');
	espera();

	const res = salvaSecoes(lido, { links: links('minha') });

	ok(/^#PAD_143/.test(res.error || ''), 'ilegível: ' + JSON.stringify(res).slice(0, 200));
	eq(disk.files[EQUIPE].data, '{ "PRODUC', 'o arquivo');
});

test('por seção: o valor que não serve não grava nada, e o que não pôde ser gravado diz #PAD_055', function () {
	const lido = abre();
	const antes = disk.files[EQUIPE].data;

	ok(/^#PAD_051/.test(salvaSecoes(lido, { productions: [], links: links('minha') }).error || ''), 'a limpeza');
	eq(disk.files[EQUIPE].data, antes, 'o arquivo');
	disk.semEscrita = /^\/Volumes\//;
	ok(/^#PAD_055/.test(salvaSecoes(lido, { links: links('minha') }).error || ''), 'sem permissão');
	eq(disk.files[EQUIPE].data, antes, 'o arquivo');
});

test('modo local ligado: salvar por seção continua recusado com o #PAD_096', function () {
	const lido = abre();

	put(DADOS + '/computador_config.json', JSON.stringify({ localMode: true }));
	outroComputador();
	ok(/^#PAD_096/.test(salvaSecoes(lido, { links: links('minha') }).error || ''));
});

test('de que arquivo é a configuração aberta: o mesmo com a rede, pela cópia deste computador e no meio da troca', function () {
	eq(abre().equipe, EQUIPE, 'com a rede');

	disk.files[EQUIPE.replace('.json', '.troca.json')] = disk.files[EQUIPE];
	delete disk.files[EQUIPE];
	outroComputador();
	eq(abre().equipe, EQUIPE, 'no meio da troca');

	disk.some = /^\/Volumes\//;
	delete disk.folders[REDE];
	outroComputador();

	const copia = abre();

	eq([copia.fromCopy, copia.equipe], [true, EQUIPE], 'pela cópia');
});

console.log('\nexportar');

const EXPORTADA = '/desk/O_PADEIRO_config_2026-12-23.json';

function exporta(path) {
	return run('exportarConfiguracaoDaEquipe', { path: path || EXPORTADA });
}

test('exportar: o que está na rede agora, sem o que a tabela não conhece nem a chave deste computador, e sem mexer no da equipe', function () {
	abre();
	put(DADOS + '/computador_promeiro.json', JSON.stringify({ CHAVE: { chave: 'segredo' } }));
	put(EQUIPE, doc(['UM', 'DA OUTRA'])); // outra pessoa salvou agora

	const antes = disk.files[EQUIPE].data;
	const res = exporta();

	ok(res.ok, res.error);
	eq(JSON.parse(disk.files[EXPORTADA].data).PRODUCTIONS.map(function (p) { return p.name; }), ['UM', 'DA OUTRA'], 'as produções');
	eq(res.data.fora, ['CHAVE_NOVA'], 'o que ficou de fora');
	ok(!/segredo|CHAVE_NOVA/.test(disk.files[EXPORTADA].data), 'vazou: ' + disk.files[EXPORTADA].data);
	eq(disk.files[EQUIPE].data, antes, 'o da equipe');
	eq(sobras('/desk'), [EXPORTADA], 'sobras');

	const lida = run('readProducoesFile', { path: EXPORTADA });

	ok(lida.ok && lida.data.productions.length === 2, 'o arquivo tem o formato do da equipe');
});

test('exportar por cima da configuração da equipe, da cópia dela ou da de outra equipe: #PAD_189, sem gravar', function () {
	abre();
	[EQUIPE, COPIA, ANTIGO, EQUIPE.toLowerCase(), '/Volumes/VFX/outra/O_PADEIRO_GLOBAL_config.json', COPIA_DAQUI].forEach(function (p) {
		const antes = JSON.stringify(disk.files);
		const res = exporta(p);

		ok(!res.ok && /^#PAD_189/.test(res.error), p + ': ' + JSON.stringify(res).slice(0, 200));
		eq(JSON.stringify(disk.files), antes, p);
	});
});

test('exportar sem a rede ou com o arquivo ilegível: #PAD_188; sem permissão no destino: #PAD_187', function () {
	abre();
	disk.semEscrita = /^\/desk\//;
	ok(/^#PAD_187/.test(exporta().error || ''), 'sem permissão');
	disk.semEscrita = null;
	put(EQUIPE, '{ "PRO');
	ok(/^#PAD_188/.test(exporta().error || ''), 'ilegível');
	disk.some = /^\/Volumes\//;
	delete disk.folders[REDE];
	espera();
	ok(/^#PAD_188/.test(exporta().error || ''), 'sem a rede');
	ok(!disk.files[EXPORTADA], 'gravou assim mesmo');
});

console.log('\nduas pessoas');

test('recarregar logo depois de outra pessoa salvar: vem a lista nova, e a mudança dela não se perde', function () {
	abre();
	put(EQUIPE, doc(['UM', 'DOIS', 'DA OUTRA'])); // salvou agora; menos de 1,5 s da leitura daqui

	const res = abre();

	eq(lista(res), 'UM,DOIS,DA OUTRA', 'o que o editor mostra');
	eq(res.stamp, disk.files[EQUIPE].mtime, 'o stamp é o do conteúdo mostrado');
});

test('a outra pessoa salva depois de o editor abrir: #PAD_065, sem gravar', function () {
	const stamp = abre().stamp;

	put(EQUIPE, doc(['UM', 'DOIS', 'DA OUTRA']));

	const res = salva(['UM', 'DOIS', 'MINHA'], stamp);

	ok(/^#PAD_065/.test(res.error || ''), 'devia recusar: ' + JSON.stringify(res).slice(0, 200));
	eq(nomes(disk.files[EQUIPE].data), 'UM,DOIS,DA OUTRA', 'na rede');
});

test('o editor aberto com o arquivo ilegível (a última leitura no lugar) não grava por cima quando ele volta: #PAD_065', function () {
	abre();
	put(EQUIPE, '{ "PRODUC');

	const stamp = abre().stamp;

	put(EQUIPE, doc(['UM', 'DOIS', 'DA OUTRA']));
	espera();

	const res = salva(['UM', 'DOIS', 'MINHA'], stamp);

	ok(/^#PAD_065/.test(res.error || ''), 'devia recusar: ' + JSON.stringify(res).slice(0, 200));
	eq(nomes(disk.files[EQUIPE].data), 'UM,DOIS,DA OUTRA', 'na rede');
});

test('abrir o editor no instante sem o arquivo: a lista e o stamp da última leitura, sem modo local', function () {
	const stamp = abre().stamp;

	disk.some = /O_PADEIRO_GLOBAL/;
	espera();

	const res = abre();

	eq([lista(res), res.stamp, res.fromCopy], ['UM,DOIS', stamp, false]);
});

test('duas salvando juntas: a outra salva inteira em cada passo desta; há sempre um arquivo, e só uma vê "salvo"', function () {
	let passos = 1e9;

	for (let at = 0; at < passos; at++) {
		novoDisco();

		const b = aOutra();
		const stamp = abre().stamp;
		const stampB = run('configuracaoDaEquipe', {}, b).data.stamp;
		let n = 0;
		let dela = null;

		disk.noPasso = function () {
			if (n++ !== at || dela) return;
			dela = true; // o que ela faz não conta como passo desta
			vm.runInContext('PAD_CONFIG_CACHE.checked = 0', b);
			dela = run('saveConfiguracaoDaEquipe', { productions: producoes(['DELA']), stamp: stampB }, b);
		};
		espera();

		const meu = salva(['MINHA'], stamp);

		disk.noPasso = null;
		if (!dela) break;
		passos = Math.min(passos, 400);

		const rede = disk.files[EQUIPE] ? nomes(disk.files[EQUIPE].data) : '(sem arquivo)';
		const quem = [meu.ok, dela.ok, rede];

		ok(!(meu.ok && dela.ok), 'passo ' + at + ': as duas viram "salvo": ' + rede);
		eq(rede, meu.ok ? 'MINHA' : dela.ok ? 'DELA' : 'UM,DOIS', 'passo ' + at + ' ' + JSON.stringify(quem));
		ok(meu.ok || dela.ok || /^#PAD_(065|055)/.test(meu.error), 'passo ' + at + ': ' + meu.error);
		ok(at < 399, 'o salvar nunca acaba?');
	}
	ok(passos === 400, 'nenhum passo de disco contado (o teste não testou nada)');
});

test('a outra salva entre a conferência da data e a troca: #PAD_065, e a dela fica', function () {
	const stamp = abre().stamp;
	let feito = false;

	disk.noPasso = function (p) {
		if (feito || !/config\.novo-/.test(p)) return;
		feito = true;
		put(EQUIPE, doc(['DA OUTRA']));
	};

	const res = salva(['MINHA'], stamp);

	ok(feito && /^#PAD_065/.test(res.error || ''), JSON.stringify(res).slice(0, 200));
	eq(nomes(disk.files[EQUIPE].data), 'DA OUTRA');
	eq(sobras(REDE), []);
});

test('o arquivo ilegível por um minuto: o stamp do painel não muda (não recarrega) e o #PAD_150 sai uma vez', function () {
	abre();
	put(EQUIPE, '{ "PRO');

	const vistos = {};
	let avisos = 0;

	for (let i = 0; i < 30; i++) {
		espera();

		const res = run('selectedProducao');

		vistos[res.data.stamp] = true;
		avisos += (res.notes || []).filter(function (x) { return /^#PAD_150/.test(x); }).length;
	}
	eq([Object.keys(vistos).length, avisos], [1, 1], 'stamps diferentes e avisos');

	const editor = run('configuracaoDaEquipe');

	eq([String(editor.data.stamp), /^#PAD_150/.test(editor.data.error), editor.notes || null], [Object.keys(vistos)[0], true, null], 'o editor aberto no meio');

	put(EQUIPE, doc(['UM']));
	espera();
	eq(run('selectedProducao').data.stamp, disk.files[EQUIPE].mtime, 'o arquivo voltou');
	put(EQUIPE, '{');
	espera();
	eq((run('selectedProducao').notes || []).length, 1, 'outra queda, outro aviso');
});

console.log('\nas falhas do disco');

test('open, write ou close que devolvem false: #PAD_055, nunca "salvo", e o de antes fica', function () {
	['open', 'write', 'close'].forEach(function (qual) {
		novoDisco();

		const stamp = abre().stamp;

		disk.nega = {};
		disk.nega[qual] = /config\.novo-/;

		const res = salva(['TRES'], stamp);

		ok(!res.ok && /^#PAD_055/.test(res.error), qual + ': ' + JSON.stringify(res).slice(0, 200));
		eq([nomes(disk.files[EQUIPE].data), sobras(REDE)], ['UM,DOIS', []], qual);
	});
});

test('a pasta que deixa editar mas não criar: a mensagem diz o que pedir, sem o nome do arquivo de passagem', function () {
	const stamp = abre().stamp;

	disk.semCriar = /^\/Volumes\//;

	const res = salva(['TRES'], stamp);

	ok(/^#PAD_055.*peça permissão para criar/.test(res.error || '') && !/novo-/.test(res.error), res.error);
});

test('a releitura com BOM e \\r\\n (Windows) e com emoji é o mesmo texto', function () {
	put(EQUIPE, JSON.stringify({ PRODUCTIONS: producoes(['UM 🎬']) }, null, 2));
	disk.leituraDoWindows = /^\/Volumes\//;

	const res = salva(['UM 🎬', 'DOIS 🥖'], abre().stamp);

	ok(res.ok, res.error);
	eq(nomes(disk.files[EQUIPE].data), 'UM 🎬,DOIS 🥖');
	ok(!/[\uD800-\uDFFF]/.test(disk.files[EQUIPE].data), 'o emoji vai como \\u');
});

test('o rename que falha duas vezes (o antivírus com o arquivo aberto) e depois passa: salva', function () {
	const stamp = abre().stamp;
	const vezes = {};

	disk.semTroca = function (de) { return (vezes[de] = (vezes[de] || 0) + 1) < 3; };

	const res = salva(['TRES'], stamp);

	ok(res.ok, res.error);
	eq([nomes(disk.files[EQUIPE].data), sobras(REDE)], ['TRES', []]);
});

test('a sobra .troca que não se apaga não trava os próximos salvamentos', function () {
	const TROCA = REDE + '/O_PADEIRO_GLOBAL_config.troca.json';

	put(TROCA, doc(['VELHA']), 1);
	disk.semApagar = /\.troca/;

	let stamp = abre().stamp;

	['A', 'B', 'C', 'D'].forEach(function (nome) {
		const res = salva([nome], stamp);

		ok(res.ok, nome + ': ' + res.error);
		eq(nomes(disk.files[EQUIPE].data), nome);
		stamp = res.data.stamp;
	});
});

test('quem salvava caiu no meio da troca, com uma sobra antiga ao lado: vale o arquivo de antes, não a sobra', function () {
	const stamp = abre().stamp;

	put(REDE + '/O_PADEIRO_GLOBAL_config.troca.json', doc(['SOBRA'])); // com a data mais nova que a do arquivo
	disk.semApagar = /\.troca/;
	disk.semTroca = function (de) { return de !== EQUIPE; };
	ok(!salva(['TRES'], stamp).ok && !disk.files[EQUIPE], 'a queda');

	disk.semTroca = disk.semApagar = null;
	outroComputador();

	const res = abre();

	eq(lista(res), 'UM,DOIS', 'o que os outros leem');
	ok(salva(['QUATRO'], res.stamp).ok, 'o próximo salvar');
	eq([nomes(disk.files[EQUIPE].data), sobras(REDE).filter(function (f) { return /troca/.test(f); })], ['QUATRO', []], 'e as sobras saem');
});

test('a rede cai logo depois da troca: não diz "salvo" nem que a de antes vale', function () {
	const stamp = abre().stamp;

	disk.depoisDaTroca = function (novo) {
		if (novo !== EQUIPE) return;
		disk.some = /^\/Volumes\//;
		delete disk.folders[REDE];
		disk.semTroca = function (de) { return /^\/Volumes\//.test(de); };
	};

	const res = salva(['TRES'], stamp);

	ok(/^#PAD_055 - não deu para confirmar/.test(res.error || '') && !/continua valendo/.test(res.error), JSON.stringify(res).slice(0, 300));
	eq(nomes(disk.files[EQUIPE].data), 'TRES', 'o que ficou na rede');
});

test('{} e [] não trocam um .bak.json bom; o [] é recusado como ilegível', function () {
	put(COPIA, doc(['BOA']));
	put(EQUIPE, '{}');
	ok(salva(['A'], abre().stamp).ok, 'o {}');
	eq(nomes(disk.files[COPIA].data), 'BOA', 'a cópia, com o {}');

	put(EQUIPE, '[]');
	espera();
	ok(/^#PAD_143/.test(salva(['A'], disk.files[EQUIPE].mtime).error || ''), 'o []');
	eq(nomes(disk.files[COPIA].data), 'BOA', 'a cópia, com o []');
});

test('o After caiu gravando os ajustes ou a config do template: valem os de antes (.troca)', function () {
	ok(run('savePrefsDesteComputador', { sigla: 'ABC' }).ok, 'os ajustes');
	put(REDE + '/T.aep', '');
	put(REDE + '/T_config.troca.json', JSON.stringify({ configName: 'A TARJA', outputPath: [] }));
	disk.files[DADOS + '/computador_config.troca.json'] = disk.files[DADOS + '/computador_config.json'];
	delete disk.files[DADOS + '/computador_config.json'];
	outroComputador();
	eq(run('prefsDesteComputador').data.sigla, 'ABC', 'a sigla');

	const info = run('templateInfo', { uri: REDE + '/T.aep' });

	eq([info.data.hasConfig, info.data.config && info.data.config.configName], [true, 'A TARJA'], info.error || 'o template');
});

test('o instalador: com o .troca ou só o .bak ao lado, o arquivo da versão antiga não volta', function () {
	const src = readSource(path.resolve(HOST, '../../INSTALAR O PADEIRO.jsx')).match(/function saveSharedListPath\(\) \{[\s\S]*?\n\t\}/)[0];
	const instala = function () {
		return vm.runInContext('(function () { var sharedList = new File("' + EQUIPE + '"), oldList = new File("' + ANTIGO + '"), prefsFolder = new Folder("' + DADOS + '"), writeText = function () {};\n' + src + '\nreturn saveSharedListPath(); })()', ctx);
	};

	put(ANTIGO, doc(['VELHISSIMA']));
	put(REDE + '/O_PADEIRO_GLOBAL_config.troca.json', doc(['UM']));
	delete disk.files[EQUIPE];
	eq([instala(), !!disk.files[EQUIPE]], [true, false], 'com o .troca');

	delete disk.files[REDE + '/O_PADEIRO_GLOBAL_config.troca.json'];
	put(COPIA, doc(['UM']));
	eq([instala(), !!disk.files[EQUIPE]], [false, false], 'só com o .bak');

	delete disk.files[COPIA];
	eq([instala(), nomes(disk.files[EQUIPE].data)], [true, 'VELHISSIMA'], 'só com o antigo');
});

console.log('\nas outras gravações do host');

test('os ajustes deste computador que não puderam ser gravados: erro, e o arquivo de antes fica', function () {
	ok(run('savePrefsDesteComputador', { sigla: 'ABC' }).ok, 'a primeira gravação');

	const arquivo = DADOS + '/computador_config.json';
	const antes = disk.files[arquivo].data;

	disk.corta = /computador_config/;

	const res = run('savePrefsDesteComputador', { sigla: 'XYZ' });

	ok(!res.ok && /^#PAD_170/.test(res.error), 'devia avisar: ' + JSON.stringify(res).slice(0, 200));
	eq(disk.files[arquivo].data, antes, 'o arquivo');
	eq(run('prefsDesteComputador').data.sigla, 'ABC', 'a sigla que vale');
});

test('a config do template que não pôde ser gravada: #PAD_045, e a de antes fica', function () {
	const cfg = { atracao: { name: 'X' }, configName: 'A', compName: 'B', textCase: 'upperCase', refTime: 0, inputLayers: [], outputPath: ['~/Desktop'] };

	put(REDE + '/T.aep', '');
	ok(run('saveTemplateConfig', { uri: REDE + '/T.aep', config: cfg }).ok, 'a primeira');

	const antes = disk.files[REDE + '/T_config.json'].data;

	disk.corta = /T_config/;

	const res = run('saveTemplateConfig', { uri: REDE + '/T.aep', config: Object.assign({}, cfg, { configName: 'OUTRA' }) });

	ok(!res.ok && /^#PAD_045/.test(res.error), 'devia avisar: ' + JSON.stringify(res).slice(0, 200));
	eq(disk.files[REDE + '/T_config.json'].data, antes, 'a config');
});

test('sem poder gravar neste computador, o que é acessório não derruba a ação; o que se perde vira aviso', function () {
	disk.semEscrita = /^\/(userdata|tmp)/;

	[
		['setProducao', { name: 'UM' }, true],
		['promeiroPedir', { para: 'configuracao', dados: { aba: 'rename' } }, true],
		['saveTemplateLists', { production: 'UM', favorites: ['a'] }, true],
		['saveTemplateTreeCache', { production: 'UM', text: '{}' }, false] // só uma cópia: nada a avisar
	].forEach(function (c) {
		const res = run(c[0], c[1]);

		ok(res.ok, c[0] + ' derrubou a ação: ' + res.error);
		eq(!!(res.notes && /^#PAD_170/.test(res.notes[0])), c[2], c[0] + ': o aviso (' + JSON.stringify(res.notes) + ')');
	});

	eq(run('padNada').ok, false, 'conferência do próprio teste');

	const aep = vm.runInContext('(function () { try { padRegistroMarcar("/Volumes/VFX/A.aep"); return "ok"; } catch (err) { return err.message; } })()', ctx);

	eq(aep, 'ok', 'a marca do registro (dentro do criar e do abrir projeto)');
});

test('a fila do PROMeiro: a que não se lê fica de lado (nada se perde) e a que não grava não entra como guardada', function () {
	const FILA = DADOS + '/promeiro-fila.json';
	const item = { aviso: 'pad-1', producao: 'P1' };

	put(EQUIPE, JSON.stringify({ PRODUCTIONS: [], PROMEIRO: { url: 'https://promeiro.exemplo.com' } }));
	espera();
	ok(run('promeiroInfo').data.url, 'o endereço do PROMeiro no teste');

	put(FILA, '[{ "aviso": "pad-0", "prod');

	const res = run('promeiroQueueAdd', item);

	ok(res.ok && res.data.queued, JSON.stringify(res));
	eq(JSON.parse(disk.files[FILA].data).map(function (x) { return x.aviso; }), ['pad-1'], 'a fila');
	eq(Object.keys(disk.files).filter(function (f) { return /promeiro-fila-ilegivel/.test(f) && /pad-0/.test(disk.files[f].data); }).length, 1, 'a cortada, de lado');
	ok(res.notes && /^#PAD_171/.test(res.notes[0]), 'o aviso: ' + JSON.stringify(res.notes));

	disk.semEscrita = /promeiro-fila/;

	const cheia = run('promeiroQueueAdd', { aviso: 'pad-2', producao: 'P2' });

	ok(cheia.ok && cheia.data.queued === false, 'sem gravar, não está na fila: ' + JSON.stringify(cheia));
	eq(JSON.parse(disk.files[FILA].data).length, 1, 'a fila de antes fica');
});

test('a fila do PROMeiro boa, com uma leitura que falhou: nada sai do lugar; só ler nunca a põe de lado', function () {
	const FILA = DADOS + '/promeiro-fila.json';
	const ler = File.prototype.read;
	let falhas = 1;

	put(EQUIPE, JSON.stringify({ PRODUCTIONS: [], PROMEIRO: { url: 'https://promeiro.exemplo.com' } }));
	espera();
	put(FILA, '[{ "aviso": "pad-0", "producao": "P", "abertoEm": "2099" }]');
	File.prototype.read = function () { return this.fsName === FILA && falhas-- > 0 ? '' : ler.call(this); };

	try {
		eq(run('promeiroQueue').data.itens.length, 1, 'a leitura');
		falhas = 1;
		eq(run('promeiroQueueAdd', { aviso: 'pad-1', producao: 'P1' }).data, { queued: true, itens: 2 }, 'o que entra');
	} finally {
		File.prototype.read = ler;
	}

	put(FILA, '[{ "avi');
	eq(run('promeiroQueue').data.itens, [], 'a cortada, só ler');
	ok(disk.files[FILA] && !Object.keys(disk.files).some(function (f) { return /ilegivel/.test(f); }), 'saiu do lugar só por ler');
});

test('O CONFEITEIRO por cima de um template que já existe, em pasta com % e #: #PAD_045, e a config de antes fica', function () {
	const pasta = '/Volumes/VFX/50% #1';

	disk.folders[pasta] = true;
	put(pasta + '/T 100%_config.json', '{"configName":"DE ANTES"}');
	ctx.__pasta = pasta;
	vm.runInContext(`(function () {
		var comp = new CompItem();
		comp.name = 'C'; comp.comment = '';
		__guardado = [padConfeiteiroComp, padConfeiteiroSaveTarget, app.project, fontCopyTo];
		padConfeiteiroComp = function () { return comp; };
		fontCopyTo = function () {};
		app.project = { file: null, save: function (f) { this.file = f; f.open('w'); f.close(); }, numItems: 0, selection: [], item: function () { return null; } };
		padConfeiteiroSaveTarget = function () { return { saveDlg: function () { var f = new File(__pasta + '/T 100%.aet'); f.name = encodeURI('T 100%.aet'); return f; } }; };
	})()`, ctx);

	const config = { configName: 'NOVA', atracao: { name: 'X' }, prefix: 'T' };

	try {
		disk.corta = /_config/;

		const res = run('confeiteiroSave', { compId: 1, layers: [], config: config });

		ok(/^#PAD_045/.test(res.error || ''), JSON.stringify(res).slice(0, 300));
		eq(disk.files[pasta + '/T 100%_config.json'].data, '{"configName":"DE ANTES"}', 'a de antes');

		disk.corta = null;

		const bom = run('confeiteiroSave', { compId: 1, layers: [], config: config });

		ok(bom.ok, bom.error);
		eq(JSON.parse(disk.files[pasta + '/T 100%_config.json'].data).configName, 'NOVA', 'salvar de novo');
	} finally {
		vm.runInContext('padConfeiteiroComp = __guardado[0]; padConfeiteiroSaveTarget = __guardado[1]; app.project = __guardado[2]; fontCopyTo = __guardado[3];', ctx);
	}
});

test('saveTextFile e writeFileContent dos _script.js: não lançam (o script segue), mas a falha vira aviso', function () {
	disk.semEscrita = /negado/;

	const res = JSON.parse(vm.runInContext('PADX.__teste = function () { return { nome: saveTextFile("x", "/desk/negado.txt").name, bom: saveTextFile("x", "/desk/bom.txt").name }; }; PADX_call("__teste", "{}")', ctx));

	eq([res.ok, res.data], [true, { nome: 'negado.txt', bom: 'bom.txt' }], 'a resposta');
	ok(res.notes && res.notes.length === 1 && /^#PAD_170/.test(res.notes[0]) && /negado\.txt/.test(res.notes[0]), 'o aviso: ' + JSON.stringify(res.notes));
});

console.log('');

if (failed) {
	console.log(failed + ' de ' + (failed + passed) + ' casos falharam na configuração da equipe.');
	process.exit(1);
}

console.log('configuração da equipe: ' + passed + ' casos passaram (Node; não é teste no After nem na rede de verdade).');
