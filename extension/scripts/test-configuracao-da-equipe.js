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
Object.defineProperty(File.prototype, 'exists', { configurable: true, get() { passo(this.fsName); return disk.files.hasOwnProperty(this.fsName) && !(disk.some && disk.some.test(this.fsName)); } });
Object.defineProperty(File.prototype, 'parent', { get() { return new Folder(this.path); } });
Object.defineProperty(File.prototype, 'modified', { configurable: true, get() { passo(this.fsName); return disk.files[this.fsName] ? new Date(disk.files[this.fsName].mtime) : null; } }); // sem o arquivo, nulo (como no After)
Object.defineProperty(File.prototype, 'length', { configurable: true, get() { return ((disk.files[this.fsName] || {}).data || '').length; } });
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
// o File passa a apontar para o nome novo. com um arquivo já nesse nome, recusa ou (disk.porCima) passa por cima, calado: não
// se sabe o que o After faz em cada sistema, e a troca tem de aguentar os dois
File.prototype.rename = function (nome) {
	const novo = this.path + '/' + nome;

	passo(this.fsName);
	if (!disk.files[this.fsName] || (disk.files.hasOwnProperty(novo) && !disk.porCima)) return false;
	if (disk.semTroca && disk.semTroca(this.fsName, novo)) return false;
	disk.files[novo] = disk.files[this.fsName];
	delete disk.files[this.fsName];
	this.fsName = novo;
	this.name = nome;
	if (disk.depoisDaTroca) disk.depoisDaTroca(novo);

	return true;
};
// o que não é um código válido fica como está, sem erro, como no ExtendScript
File.decode = function (s) {
	return String(s).replace(/(%[0-9a-f]{2})+/gi, function (part) {
		try { return decodeURI(part); } catch (err) { return part; }
	});
};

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
Folder.prototype.getFiles = function () {
	const daPasta = Object.keys(disk.files).filter((f) => parentOf(f) === this.fsName && !(disk.some && disk.some.test(f)));

	return daPasta.map(function (f) { return new File(f); });
};
Folder.decode = File.decode;

function novoContexto() { return vm.createContext({
	File, Folder,
	TextLayer: function () {}, CompItem: function () {}, FolderItem: function () {}, FootageItem: function () {}, LightLayer: function () {}, CameraLayer: function () {},
	Shape: function () {}, KeyframeEase: function () {}, ExternalObject: function () {},
	PREFType: { PREF_Type_MACHINE_INDEPENDENT: 0 },
	$: { fileName: HOST + '/index.jsx', os: 'Macintosh OS 14', global: {}, hiresTimer: 1500000, sleep: function (ms) { if (disk.noSleep) disk.noSleep(ms); }, getenv: function () { return ''; } },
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
// a sobra de uma troca antiga (padGravarTrocando, lib/disco.js)
const TROCA = REDE + '/O_PADEIRO_GLOBAL_config.troca-1600000000000-1.json';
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
	disk.porCima = disk.noPasso = disk.nega = disk.semCriar = disk.semApagar = disk.leituraDoWindows = null;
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

const MEMORIA_LIMPA = 'PAD_CONFIG_CACHE = { path: "", stamp: -1, data: null, error: null, checked: 0, visto: 0, avisou: false }; PAD_LISTAS_MOSTRADAS = []; PAD_CONFIG_APLICADA = null; PAD_DESTE_COMPUTADOR_CACHE = {};';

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
// vários computadores intercalados, passo a passo de disco
// ---------------------------------------------------------------

// O host não sabe parar no meio. Para passar a vez, o passo seguinte lança e o que ele fizer depois não vale; na vez
// dele, o programa roda de novo do começo, com as respostas guardadas dos passos que já deu. 'ativo' é quem está rodando.
let ativo = null;

// a hora de todos. parado: o tempo não ajuda ninguém a perceber que ficou para trás (o pior caso)
const relogio = { agora: 1.7e12, parado: false };

function intercalavel(fn) {
	if (!ativo) return fn();

	const c = ativo;

	if (c.n < c.log.length) return c.log[c.n++];
	if (c.parou || c.log.length >= c.ate) {
		c.parou = true;
		throw new Error('(a vez é de outro)');
	}

	ativo = null; // o que o próprio passo faz por dentro não é outro passo

	const v = fn();

	ativo = c;
	if (!relogio.parado) relogio.agora += 10; // cada passo na rede
	c.log.push(v);
	c.n++;

	return v;
}

['open', 'write', 'remove', 'close', 'read'].forEach(function (nome) {
	const original = File.prototype[nome];

	File.prototype[nome] = function (x) { return intercalavel(() => original.call(this, x)); };
});

['exists', 'modified', 'length'].forEach(function (nome) {
	const original = Object.getOwnPropertyDescriptor(File.prototype, nome).get;

	Object.defineProperty(File.prototype, nome, { get() { return intercalavel(() => original.call(this)); } });
});

const listar = Folder.prototype.getFiles;
const renomear = File.prototype.rename;

Folder.prototype.getFiles = function () {
	return intercalavel(() => listar.call(this).map((f) => f.fsName)).map(function (f) { return new File(f); });
};
File.prototype.rename = function (nome) {
	const foi = intercalavel(() => renomear.call(new File(this.fsName), nome));

	if (foi) {
		this.fsName = this.path + '/' + nome;
		this.name = nome;
	}

	return foi;
};

// números sempre iguais para a mesma semente
function sorteio(semente) {
	let s = semente >>> 0;

	return function () {
		s = (s * 1664525 + 1013904223) >>> 0;

		return s / 4294967296;
	};
}

const COMPUTADORES = [];

function computador(i) {
	if (!COMPUTADORES[i]) {
		const c = COMPUTADORES[i] = { ctx: novoContexto(), dados: '' };

		c.ctx.$.global = c.ctx;
		Folder.userData = new Folder('/pc' + i);
		carrega(c.ctx);
		Folder.userData = new Folder('/userdata');
		c.dados = vm.runInContext('scriptPreferencesPath', c.ctx);
		// a hora e o sorteio do nome também entram nas respostas guardadas (sem isso, cada volta daria outro nome)
		vm.runInContext('Date = (function (D) { return function (v) { return new D(arguments.length ? v : __agora()); }; })(Date); Math.random = function () { return __sorteio(); };', c.ctx);
		c.ctx.__agora = function () { return intercalavel(function () { return relogio.agora; }); };
		c.ctx.$.sleep = function (ms) { intercalavel(function () { if (!relogio.parado) relogio.agora += ms; return 0; }); };
	}

	return COMPUTADORES[i];
}

// Todos abrem o editor e salvam a partir da mesma leitura. cortes: quantos passos cada vez dura, na ordem dos
// computadores (acabados os cortes, cada um vai até o fim). lerEm: a cada tantos passos, mais alguém lê a configuração.
// → { rede, res: [a resposta de cada um], leituras: [o que os outros leram] }
function todosSalvando(quantos, cortes, sorte, lerEm) {
	const cs = [];
	const leituras = [];

	for (let i = 0; i < quantos; i++) {
		const c = computador(i);

		disk.folders['/pc' + i] = disk.folders[c.dados] = true;
		put(c.dados + '/shared_config.txt', EQUIPE);
		vm.runInContext(MEMORIA_LIMPA, c.ctx);
		c.log = [];
		c.ate = Infinity;
		c.stamp = 0;
		c.res = null;
		c.ctx.__sorteio = function () { return intercalavel(sorte); };
		c.anda = function (passos) {
			c.n = 0;
			c.parou = false;
			c.ate = c.log.length + passos;
			vm.runInContext(MEMORIA_LIMPA, c.ctx);
			ativo = c;

			let res = null;

			try {
				res = run('saveConfiguracaoDaEquipe', { productions: producoes(['PC' + i]), stamp: c.stamp }, c.ctx);
			} catch (err) {
				if (!c.parou) throw err;
			} finally {
				ativo = null;
			}
			if (!c.parou) c.res = res;
		};
		cs.push(c);
	}
	cs.forEach(function (c) { c.stamp = disk.files[EQUIPE].mtime; });

	let passos = 0;

	for (let k = 0, vez = 0; cs.some(function (c) { return !c.res; }); k++, vez = (vez + 1) % quantos) {
		if (cs[vez].res) continue;

		let falta = k < cortes.length ? cortes[k] : Infinity;

		while (falta > 0 && !cs[vez].res) {
			const agora = Math.min(falta, lerEm ? lerEm - (passos % lerEm) : falta);

			cs[vez].anda(agora);
			passos += agora;
			falta -= agora;
			if (lerEm && falta >= 0) {
				outroComputador();
				leituras.push(lista(abre()));
			}
			if (agora === Infinity) break;
		}
	}

	return { rede: disk.files[EQUIPE] ? nomes(disk.files[EQUIPE].data) : '(sem arquivo)', res: cs.map(function (c) { return c.res; }), leituras: leituras };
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

test('por seção, no meio da troca de outra pessoa: espera ela acabar; se ela caiu, o arquivo de antes volta e a minha entra', function () {
	const lido = abre();

	disk.files[TROCA] = disk.files[EQUIPE];
	delete disk.files[EQUIPE];

	const res = salvaSecoes(lido, { links: links('minha') });

	ok(res.ok, res.error);
	eq([naRede().LINKS[0].name, nomes(disk.files[EQUIPE].data), sobras(REDE)], ['minha', 'UM,DOIS', []], 'na rede');
});

test('por seção, quem salvava caiu e a pasta não deixa trocar: uma espera só, e a mensagem diz o que houve; nada muda', function () {
	const lido = abre();
	const texto = disk.files[EQUIPE].data;
	let ms = 0;

	disk.files[TROCA] = disk.files[EQUIPE];
	delete disk.files[EQUIPE];
	disk.semTroca = function () { return true; };
	disk.semApagar = /^\/Volumes\//;
	disk.noSleep = function (x) { ms += x; };

	const res = salvaSecoes(lido, { links: links('minha') });

	ok(/^#PAD_055.*caiu no meio.*peça permissão/.test(res.error || ''), res.error);
	ok(ms < 8000, 'o After ficou preso ' + ms + ' ms');
	eq([disk.files[TROCA].data === texto, !!disk.files[EQUIPE], sobras(REDE)], [true, false, [TROCA]]);
});

// a hora do host é a de agora() (os ms desde o começo)
function comRelogio(agora, fn) {
	ctx.__antes = agora;
	vm.runInContext('var __Date = Date; Date = function (x) { return arguments.length ? new __Date(x) : new __Date(1.7e12 + __antes()); }; Date.prototype = __Date.prototype;', ctx);
	try {
		return fn();
	} finally {
		vm.runInContext('Date = __Date;', ctx);
	}
}

test('por seção, numa rede lenta (a primeira tentativa passa do prazo) e com outra pessoa gravando no meio: tenta de novo e salva', function () {
	const lido = abre();
	const gravar = ctx.padGravarTrocando;
	let ms = 0;
	let n = 0;

	disk.noPasso = function () { ms += 1000; };
	ctx.padGravarTrocando = function (file) {
		if (file.fsName === EQUIPE && !n++) put(EQUIPE, JSON.stringify(Object.assign(naRede(), { PROMEIRO: { url: 'https://p.exemplo.com' } })));

		return gravar.apply(this, arguments);
	};

	let res;

	try {
		res = comRelogio(function () { return ms; }, function () { return salvaSecoes(lido, { links: links('minha') }); });
	} finally {
		ctx.padGravarTrocando = gravar;
	}
	ok(res.ok, res.error);
	eq([n, naRede().LINKS[0].name, naRede().PROMEIRO.url], [2, 'minha', 'https://p.exemplo.com']);
});

test('por seção, uma pessoa atrás da outra salvando sem parar: o prazo é do salvar inteiro, não de cada espera', function () {
	const lido = abre();
	const texto = disk.files[EQUIPE].data;
	let ms = 0;
	let n = 1;
	const outraTroca = function () { return TROCA.replace('-1.json', '-' + n + '.json'); };

	delete disk.files[EQUIPE];
	put(outraTroca(), texto);
	disk.semTroca = function () { return true; };
	// a cada espera, a troca de antes acabou e outra começou
	disk.noSleep = function (x) {
		ms += x;
		delete disk.files[outraTroca()];
		n++;
		put(outraTroca(), texto);
	};

	const res = comRelogio(function () { return ms; }, function () { return salvaSecoes(lido, { links: links('minha') }); });

	ok(/^#PAD_065/.test(res.error || ''), res.error);
	ok(ms > 6000 && ms < 16000, 'o After ficou preso ' + ms + ' ms');
});

test('por seção, outra pessoa grava bem na hora da troca: tenta de novo e junta; gravando sem parar, #PAD_065 e nada sai', function () {
	[1, 99].forEach(function (vezes) {
		novoDisco();

		const lido = abre();
		const gravar = ctx.padGravarTrocando;
		let n = 0;

		ctx.padGravarTrocando = function (file) {
			if (file.fsName === EQUIPE && n++ < vezes) put(EQUIPE, JSON.stringify(Object.assign(naRede(), { PROMEIRO: { url: 'https://p' + n + '.exemplo.com' } })));

			return gravar.apply(this, arguments);
		};

		const res = salvaSecoes(lido, { links: links('minha') });

		ctx.padGravarTrocando = gravar;
		eq([n, naRede().PROMEIRO.url], vezes === 1 ? [2, 'https://p1.exemplo.com'] : [4, 'https://p4.exemplo.com'], 'as tentativas');
		if (vezes === 1) eq([res.ok, res.data && res.data.gravadas, naRede().LINKS[0].name], [true, ['links'], 'minha'], 'juntou');
		else eq([/^#PAD_065/.test(res.error || ''), naRede().LINKS], [true, undefined], 'recusou');
	});
});

// o #PAD_065 pode vir de qualquer passo do salvar (o conteúdo na rede não é o que foi ao editor, mesmo com a data igual):
// relê e junta por seção, com um número certo de tentativas
test('por seção, recusado com #PAD_065 na primeira e na segunda tentativa, em qualquer passo: relê, junta e grava', function () {
	['padConfigFileParaSalvar', 'padVoltarDaTroca', 'padConfigArquivo', 'padGravarJson'].forEach(function (passo) {
		[1, 2, 99].forEach(function (vezes) {
			novoDisco();

			const lido = abre();
			const antes = ctx[passo];
			let n = 0;

			ctx[passo] = function () {
				if (n++ < vezes) {
					// o conteúdo muda, e a data fica a mesma
					const data = disk.files[EQUIPE].mtime;

					put(EQUIPE, JSON.stringify(Object.assign(naRede(), { PROMEIRO: { url: 'https://p' + n + '.exemplo.com' } })));
					disk.files[EQUIPE].mtime = data;
					throw new Error('#PAD_065 - a lista foi alterada por outra pessoa depois que você abriu o editor.');
				}

				return antes.apply(this, arguments);
			};

			let res;

			try {
				res = salvaSecoes(lido, { links: links('minha'), promeiro: vezes === 2 ? { url: 'https://minha.exemplo.com' } : undefined });
			} finally {
				ctx[passo] = antes;
			}

			const onde = passo + ', ' + vezes;

			if (vezes === 99) {
				eq([/^#PAD_065/.test(res.error || ''), n >= 4 && n < 10, naRede().LINKS], [true, true, undefined], onde + ': para sem gravar (' + n + ')');
				return;
			}

			ok(res.ok, onde + ': ' + res.error);
			eq([res.data.gravadas, res.data.conflitos], [['links'], vezes === 2 ? ['promeiro'] : []], onde);
			eq([naRede().LINKS[0].name, naRede().PROMEIRO.url, sobras(REDE)], ['minha', 'https://p' + vezes + '.exemplo.com', []], onde + ', na rede');
		});
	});
});

test('por seção, o conteúdo muda entre ler e trocar com a data igual: junta com o de agora', function () {
	[1, 2].forEach(function (vezes) {
		novoDisco();

		const lido = abre();
		const antes = ctx.padGravarJson;
		let n = 0;

		ctx.padGravarJson = function (file) {
			if (file.fsName === EQUIPE && n++ < vezes) {
				const data = disk.files[EQUIPE].mtime;

				put(EQUIPE, JSON.stringify(Object.assign(naRede(), { PROMEIRO: { url: 'https://p' + n + '.exemplo.com' } })));
				disk.files[EQUIPE].mtime = data;
			}

			return antes.apply(this, arguments);
		};

		const res = salvaSecoes(lido, { links: links('minha') });

		ctx.padGravarJson = antes;
		ok(res.ok, res.error);
		eq([n, naRede().LINKS[0].name, naRede().PROMEIRO.url], [vezes + 1, 'minha', 'https://p' + vezes + '.exemplo.com'], 'na rede');
	});
});

test('por seção, com a primeira leitura sem o arquivo (um "não existe" sozinho): pergunta de novo e grava', function () {
	const lido = abre();
	const dado = disk.files[EQUIPE];
	const dormir = ctx.$.sleep;

	delete disk.files[EQUIPE];
	ctx.padConfigInvalidate();
	ctx.PAD_CONFIG_CACHE.path = '';
	ctx.$.sleep = function (ms) {
		disk.files[EQUIPE] = disk.files[EQUIPE] || dado;

		return dormir.call(this, ms);
	};

	const res = salvaSecoes(lido, { links: links('minha') });

	ctx.$.sleep = dormir;
	ok(res.ok, res.error);
	eq(naRede().LINKS[0].name, 'minha', 'na rede');
});

test('por seção, a rede mudou com a mesma data desde a leitura (o que recusa o salvar de todas): junta de primeira', function () {
	const lido = abre();
	const data = disk.files[EQUIPE].mtime;
	const gravar = ctx.padGravarJson;
	let n = 0;

	put(EQUIPE, JSON.stringify(Object.assign(naRede(), { PROMEIRO: { url: 'https://dela.exemplo.com' } })), data);
	eq(/^#PAD_065/.test(salva(['MINHA'], lido.stamp).error || ''), true, 'o de todas recusa');

	ctx.padGravarJson = function () { n++; return gravar.apply(this, arguments); };

	const res = salvaSecoes(lido, { links: links('minha') });

	ctx.padGravarJson = gravar;
	ok(res.ok, res.error);
	eq([n, naRede().LINKS[0].name, naRede().PROMEIRO.url, res.data.promeiro.url], [1, 'minha', 'https://dela.exemplo.com', 'https://dela.exemplo.com'], 'na rede');
});

test('por seção, não deu para confirmar: diz a rede ou outra pessoa, e salvar de novo não apaga a mudança de ninguém', function () {
	const lido = abre();

	disk.depoisDaTroca = function (novo) {
		if (novo === EQUIPE) Object.keys(disk.files).filter(function (f) { return /GLOBAL_config\.troca-/.test(f); }).forEach(function (f) { delete disk.files[f]; });
	};

	const res = salvaSecoes(lido, { links: links('minha') });

	disk.depoisDaTroca = null;
	ok(/^#PAD_055 - não deu para confirmar.*a rede caiu logo depois da troca, ou outra pessoa salvou junto/.test(res.error || ''), res.error);

	// outra pessoa tinha salvado junto: a minha não ficou, e a dela sim
	put(EQUIPE, JSON.stringify(Object.assign(JSON.parse(doc(['UM', 'DOIS'])), { PROMEIRO: { url: 'https://dela.exemplo.com' } })));

	const denovo = salvaSecoes(lido, { links: links('minha') });

	ok(denovo.ok, denovo.error);
	eq([naRede().LINKS[0].name, naRede().PROMEIRO.url], ['minha', 'https://dela.exemplo.com'], 'na rede');
});

test('por seção: a resposta leva o banco de fontes padrão, como a leitura', function () {
	const lido = abre();
	const res = salvaSecoes(lido, { links: links('minha') });

	ok(lido.fonts.defaultBank, 'sem o padrão na leitura');
	eq(res.data.fonts.defaultBank, lido.fonts.defaultBank, 'o padrão');
});

test('por seção, o arquivo some entre conferir e ler: #PAD_185, e não nasce um só com o que a pessoa mudou', function () {
	const lido = abre();
	const voltar = ctx.padVoltarDaTroca;
	let res;

	ctx.padVoltarDaTroca = function (p) {
		const ha = voltar(p);

		delete disk.files[EQUIPE];

		return ha;
	};

	try {
		res = salvaSecoes(lido, { links: links('minha') });
	} finally {
		ctx.padVoltarDaTroca = voltar;
	}

	ok(!res.ok && /^#PAD_185/.test(res.error), JSON.stringify(res).slice(0, 200));
	eq([disk.files[EQUIPE], sobras(REDE)], [undefined, []], 'na rede');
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

test('exportar: o item que a limpeza tira vem na resposta, pelo nome', function () {
	const d = JSON.parse(doc(['UM']));

	d.LINKS = [{ name: 'QUEBRADO', url: 'sem http' }];
	put(EQUIPE, JSON.stringify(d));
	eq(exporta().data.tirados, ['LINKS, item 1 (QUEBRADO)'], 'os tirados');
});

test('exportar por cima da configuração da equipe, da cópia dela ou da de outra equipe: #PAD_189, sem gravar', function () {
	abre();
	[EQUIPE, COPIA, ANTIGO, EQUIPE.toLowerCase(), '/Volumes/VFX/outra/O_PADEIRO_GLOBAL_config.json', COPIA_DAQUI, DADOS + '/computador_config.json', DADOS + '/computador_links.json', DADOS.toUpperCase() + '/novo.json', DADOS + '/shared_config.txt'].forEach(function (p) {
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
	let tirou = 0;

	disk.semTroca = function (de) { tirou += de === EQUIPE ? 1 : 0; };
	disk.noPasso = function (p) {
		if (feito || !/config\.novo-/.test(p)) return;
		feito = true;
		put(EQUIPE, doc(['DA OUTRA']));
	};

	const res = salva(['MINHA'], stamp);

	ok(feito && /^#PAD_065/.test(res.error || ''), JSON.stringify(res).slice(0, 200));
	eq(nomes(disk.files[EQUIPE].data), 'DA OUTRA');
	eq([tirou, sobras(REDE)], [0, []], 'o dela nem saiu do lugar');
});

// de quem salva: a troca (o arquivo de antes) e a passagem (o novo) têm o mesmo número
const DELA = { troca: REDE + '/O_PADEIRO_GLOBAL_config.troca-1700000000000-5.json', passagem: REDE + '/O_PADEIRO_GLOBAL_config.novo-1700000000000-5.json' };

function meuLado() {
	return Object.keys(disk.files).filter(function (f) { return /GLOBAL_config\.troca-/.test(f) && f !== DELA.troca; })[0];
}

[false, true].forEach(function (porCima) {
	const nome = porCima ? ' (o rename passa por cima)' : ' (o rename recusa)';

	test('com o meu já fora do lugar, aparece lá o de outra pessoa: #PAD_065, e o dela fica' + nome, function () {
		const stamp = abre().stamp;

		disk.porCima = porCima;
		disk.depoisDaTroca = function () {
			if (!disk.files[EQUIPE] && meuLado()) put(EQUIPE, doc(['DELA']));
		};

		const res = salva(['MINHA'], stamp);

		ok(/^#PAD_065/.test(res.error || ''), JSON.stringify(res).slice(0, 300));
		eq([nomes(disk.files[EQUIPE].data), sobras(REDE)], ['DELA', []]);
	});

	test('a outra pessoa ainda está trocando: espera ela acabar; o dela fica, e a resposta é o #PAD_065' + nome, function () {
		const stamp = abre().stamp;
		let vezes = 0;

		disk.porCima = porCima;
		disk.files[DELA.troca] = disk.files[EQUIPE];
		delete disk.files[EQUIPE];
		put(DELA.passagem, doc(['DELA']));
		disk.noSleep = function () {
			if (++vezes !== 3) return;
			disk.files[EQUIPE] = disk.files[DELA.passagem];
			delete disk.files[DELA.passagem];
			delete disk.files[DELA.troca];
		};

		const res = salva(['MINHA'], stamp);

		ok(vezes >= 3 && /^#PAD_065/.test(res.error || ''), vezes + ' ' + JSON.stringify(res).slice(0, 300));
		eq([nomes(disk.files[EQUIPE].data), sobras(REDE)], ['DELA', []]);
	});

	test('a outra pessoa parou no meio da troca e volta depois de eu salvar: o dela não entra por cima do meu' + nome, function () {
		const stamp = abre().stamp;

		disk.porCima = porCima;
		disk.files[DELA.troca] = disk.files[EQUIPE];
		delete disk.files[EQUIPE];
		put(DELA.passagem, doc(['DELA']));

		const res = salva(['MINHA'], stamp);

		ok(res.ok, res.error);
		eq([new File(DELA.passagem).rename('O_PADEIRO_GLOBAL_config.json'), nomes(disk.files[EQUIPE].data), sobras(REDE)], [false, 'MINHA', []]);
	});

	test('o meu entra, mas o de antes sumiu do nome desta troca: não diz "salvo"' + nome, function () {
		const stamp = abre().stamp;

		disk.porCima = porCima;
		disk.depoisDaTroca = function (novo) {
			if (novo === EQUIPE && meuLado()) delete disk.files[meuLado()];
		};
		ok(/^#PAD_055 - não deu para confirmar/.test(salva(['MINHA'], stamp).error || ''));
	});
});

test('outra pessoa abre e tira o meu do lugar antes de eu conferir: ele entrou, e é "salvo"', function () {
	const stamp = abre().stamp;

	disk.depoisDaTroca = function (novo) {
		if (novo !== EQUIPE) return;
		put(DELA.troca, disk.files[EQUIPE].data);
		delete disk.files[EQUIPE];
	};

	const res = salva(['MINHA'], stamp);

	ok(res.ok, res.error);
	disk.depoisDaTroca = null;
	outroComputador();
	eq(lista(abre()), 'MINHA', 'o que os outros leem no meio da troca dela');
});

test('outra pessoa salva logo depois de mim: a data que volta não é a do dela (salvar de novo daqui dá #PAD_065)', function () {
	const stamp = abre().stamp;
	let feito = false;

	disk.noPasso = function (p) {
		if (feito || p !== EQUIPE || nomes((disk.files[EQUIPE] || { data: doc(['-']) }).data) !== 'MINHA' || meuLado()) return;
		feito = true;
		put(EQUIPE, doc(['MINHA', 'DELA']));
	};

	const res = salva(['MINHA'], stamp);

	ok(feito && res.ok, feito + ' ' + res.error);
	comData(function () { return null; }, function () { ok(/^#PAD_065/.test(salva(['MINHA', 'OUTRA'], res.data.stamp).error || ''), 'o segundo salvar, sem a data'); });
	ok(/^#PAD_065/.test(salva(['MINHA', 'OUTRA'], res.data.stamp).error || ''), 'o segundo salvar');
	eq(nomes(disk.files[EQUIPE].data), 'MINHA,DELA');
});

// a data do arquivo da equipe como este computador a vê: fn(a de verdade) → a que ele recebe (null: não responde)
function comData(fn, faz) {
	const real = Object.getOwnPropertyDescriptor(File.prototype, 'modified');

	Object.defineProperty(File.prototype, 'modified', { configurable: true, get() {
		const d = real.get.call(this);

		return this.fsName === EQUIPE && d ? fn(d) : d;
	} });
	try {
		return faz();
	} finally {
		Object.defineProperty(File.prototype, 'modified', real);
	}
}

test('a outra salva, e a data não responde em 1 a 4 perguntas do salvar (ou em todas): #PAD_065, e a dela fica', function () {
	[1, 2, 3, 4, 99].forEach(function (quantas) {
		for (let de = 0; de < 6; de++) {
			novoDisco();

			const stamp = abre().stamp;
			let n = 0;

			put(EQUIPE, doc(['UM', 'DOIS', 'DELA']));
			espera();

			const res = comData(function (d) { n++; return n > de && n <= de + quantas ? null : d; }, function () { return salva(['MINHA'], stamp); });

			ok(/^#PAD_065/.test(res.error || ''), quantas + ' a partir da ' + de + ': ' + JSON.stringify(res).slice(0, 200));
			eq(nomes(disk.files[EQUIPE].data), 'UM,DOIS,DELA', 'na rede');
		}
	});
});

test('a outra salva, e a data que chega aqui é a velha (o cache da rede), também depois de um salvar meu: #PAD_065', function () {
	[false, true].forEach(function (depois) {
		novoDisco();

		const stamp = depois ? salva(['MEU'], abre().stamp).data.stamp : abre().stamp;
		const velha = new Date(disk.files[EQUIPE].mtime);

		put(EQUIPE, doc(['DELA']));
		espera();
		comData(function () { return velha; }, function () {
			ok(/^#PAD_065/.test(salva(['MINHA'], stamp).error || ''), 'o salvar');
			eq(nomes(disk.files[EQUIPE].data), 'DELA', 'na rede');
		});

		// o cache venceu: recarregar traz a lista dela, e salvar vale
		const de_novo = abre();

		eq(lista(de_novo), 'DELA', 'recarregar');
		ok(salva(['DELA', 'MINHA'], de_novo.stamp).ok, 'o salvar depois');
	});
});

test('duas listas com a mesma data: cada janela salva só por cima da que ela mostrou', function () {
	const um = abre();
	const data = disk.files[EQUIPE].mtime;

	put(EQUIPE, doc(['DELA']), data); // a mesma data (o relógio de segundo em segundo, ou o cache)
	vm.runInContext('padConfigInvalidate();', ctx);

	const dois = abre();

	eq([lista(um), lista(dois), um.stamp === dois.stamp], ['UM,DOIS', 'DELA', false], 'as janelas');
	eq([run('selectedProducao').data.stamp, abre().stamp], [dois.stamp, dois.stamp], 'o painel não recarrega à toa');
	ok(/^#PAD_065/.test(salva(['MINHA'], um.stamp).error || ''), 'a primeira');

	const meu = salva(['DELA', 'MINHA'], dois.stamp);

	ok(meu.ok, 'a segunda: ' + meu.error);
	disk.files[EQUIPE].mtime = data;
	vm.runInContext('padConfigInvalidate();', ctx);
	ok(salva(['OUTRA VEZ'], abre().stamp).ok, 'e o próximo, ainda com a mesma data');
});

test('o mesmo conteúdo com outra data, ou escrito de outro jeito, não é mudança de ninguém: salva', function () {
	[function (t) { return t; }, function (t) { return '\uFEFF' + JSON.stringify(JSON.parse(t), null, '\t') + '\r\n'; }].forEach(function (como, i) {
		novoDisco();

		const stamp = abre().stamp;

		put(EQUIPE, como(disk.files[EQUIPE].data));
		if (i) espera();

		const res = salva(['MINHA'], stamp);

		ok(res.ok, i + ': ' + res.error);
		eq([nomes(disk.files[EQUIPE].data), sobras(REDE)], ['MINHA', []], i + ': na rede');
	});
});

test('a data que não vinha ao abrir e volta em qualquer pergunta do salvar: ninguém mudou nada, e salva', function () {
	for (let volta = 0; volta < 8; volta++) {
		novoDisco();

		let n = 0;
		const res = comData(function (d) { return n++ < volta ? null : d; }, function () {
			n = -99;

			const stamp = abre().stamp;

			n = 0;

			return salva(['MINHA'], stamp);
		});

		ok(res.ok, volta + ': ' + res.error);
	}
});

test('o host recarregado entre abrir e salvar ainda recusa; com o After reiniciado, vale a data', function () {
	const stamp = abre().stamp;
	const velha = new Date(disk.files[EQUIPE].mtime);

	carrega(ctx);
	put(EQUIPE, doc(['DELA']));
	ok(/^#PAD_065/.test(comData(function () { return velha; }, function () { return salva(['MINHA'], stamp); }).error || ''), 'recarregado');
	outroComputador();
	ok(/^#PAD_065/.test(salva(['MINHA'], stamp).error || ''), 'reiniciado');
	eq(nomes(disk.files[EQUIPE].data), 'DELA', 'na rede');
});

test('a memória das listas: três janelas e cinco salvares cabem; dali em diante sai a mais velha', function () {
	const quantas = function () { return vm.runInContext('PAD_LISTAS_MOSTRADAS.length', ctx); };
	const primeira = abre().stamp;

	for (let i = 0; i < 2; i++) {
		espera();
		put(EQUIPE, doc(['JANELA ' + i]));
		abre();
	}
	for (let i = 0; i < 5; i++) {
		espera();
		ok(salva(['SALVO ' + i], abre().stamp).ok, 'o salvar ' + i);
	}
	eq(quantas(), 8, 'na memória');
	comData(function () { return null; }, function () { ok(/^#PAD_065/.test(salva(['MINHA'], primeira).error || ''), 'a primeira janela, sem a data'); });
	for (let i = 0; i < 20; i++) {
		espera();
		ok(salva(['MAIS ' + i], abre().stamp).ok, 'mais um ' + i);
	}
	eq(quantas(), 8, 'na memória, depois de mais 20');
	ok(/^#PAD_065/.test(salva(['MINHA'], primeira).error || ''), 'a que saiu da memória, pela data');

	const ultima = abre().stamp;

	put(EQUIPE, doc(['DELA']));
	espera();
	comData(function () { return null; }, function () { ok(/^#PAD_065/.test(salva(['MINHA'], ultima).error || ''), 'a mais nova fica, sem a data'); });
});

test('o vigia não compara o conteúdo a cada volta, também depois da queda da rede, do host recarregado e com duas listas da mesma data', function () {
	const vigia = function (quando) {
		run('selectedProducao');
		vm.runInContext('var compara_ = padMesmaLista, comparou = 0; padMesmaLista = function (a, b) { comparou++; return compara_(a, b); };', ctx);
		for (let i = 0; i < 5; i++) { espera(); run('selectedProducao'); }
		eq(vm.runInContext('padMesmaLista = compara_; comparou', ctx), 0, quando);
	};
	const file = disk.files[EQUIPE];

	abre();
	vigia('normal');
	put(EQUIPE, '{');
	espera();
	abre();
	disk.files[EQUIPE] = file;
	espera();
	vigia('a leitura quebrou e voltou');
	vm.runInContext('padConfigInvalidate();', ctx);
	vigia('relido');
	carrega(ctx);
	vigia('o host recarregado');
	put(EQUIPE, doc(['OUTRA']), file.mtime);
	vm.runInContext('padConfigInvalidate();', ctx);
	vigia('a mesma data, outra lista');
});

test('não deu para confirmar: a mensagem diz também que outra pessoa pode ter salvado junto', function () {
	const stamp = abre().stamp;

	disk.depoisDaTroca = function (novo) { if (novo === EQUIPE && meuLado()) delete disk.files[meuLado()]; };
	ok(/a rede caiu logo depois da troca, ou outra pessoa salvou junto/.test(salva(['MINHA'], stamp).error || ''));
});

[false, true].forEach(function (preso) { test('uma resposta "não existe" falsa, em qualquer ponto do salvar: ' + (preso ? 'com o arquivo preso e uma sobra ao lado, o erro é o #PAD_055' : 'salva') + ', nunca o #PAD_065', function () {
	const real = Object.getOwnPropertyDescriptor(File.prototype, 'exists');
	const recusas = [];
	let total = 1;

	try {
		for (let at = 0; at < total; at++) {
			novoDisco();

			const stamp = abre().stamp;
			let n = 0;

			espera();
			if (preso) {
				put(TROCA, doc(['SOBRA']), 1);
				disk.semTroca = function (de) { return de === EQUIPE; };
			}
			Object.defineProperty(File.prototype, 'exists', { configurable: true, get() {
				return /^\/Volumes\/.*GLOBAL_config/.test(this.fsName) && n++ === at ? false : real.get.call(this);
			} });

			const res = salva(['MINHA'], stamp);

			Object.defineProperty(File.prototype, 'exists', real);
			total = Math.max(total, n);
			if (preso ? !/^#PAD_055.*em uso/.test(res.error || '') : !res.ok) recusas.push(at + ': ' + (res.error || 'salvo'));
			else if (preso) eq(nomes(disk.files[EQUIPE].data), 'UM,DOIS', 'ponto ' + at);
			else eq(nomes(disk.files[EQUIPE].data), 'MINHA', 'ponto ' + at);
		}
	} finally {
		Object.defineProperty(File.prototype, 'exists', real);
	}
	ok(total > 10, 'só ' + total + ' perguntas (o teste não testou nada)');
	eq(recusas, []);
}); });

test('o meu entrou e outra pessoa já salvou e está trocando: o de antes não volta para o lugar vazio dela', function () {
	const stamp = abre().stamp;
	let passagem = '';
	let perguntas = 0;

	disk.semTroca = function (de, para) { if (para === EQUIPE) passagem = de; };
	disk.depoisDaTroca = function (novo) {
		if (novo === EQUIPE && passagem) put(EQUIPE, doc(['DELA']));
	};
	disk.noPasso = function (p) {
		if (!passagem || p !== passagem || !disk.files[EQUIPE] || ++perguntas < 2) return;
		disk.files[DELA.troca] = disk.files[EQUIPE];
		delete disk.files[EQUIPE];
	};

	const res = salva(['MINHA'], stamp);

	ok(/^#PAD_065/.test(res.error || ''), res.error);
	eq([!!disk.files[EQUIPE], nomes(disk.files[DELA.troca].data)], [false, 'DELA'], 'o lugar segue vazio, à espera dela');
});

test('ler: a troca que acaba entre a pergunta e a lista da pasta: vale o arquivo novo, não uma sobra', function () {
	const listar = Folder.prototype.getFiles;

	put(TROCA, doc(['SOBRA']), 1);
	delete disk.files[EQUIPE];
	Folder.prototype.getFiles = function () {
		const list = listar.call(this);

		if (!disk.files[EQUIPE]) put(EQUIPE, doc(['NOVA']));

		return list;
	};

	try {
		eq(vm.runInContext('padSharedConfigFile().fsName', ctx), EQUIPE);
	} finally {
		Folder.prototype.getFiles = listar;
	}
});

test('as sobras: só saem as bem mais velhas que o arquivo da equipe, e só as dele', function () {
	const dia = 86400000;
	const nova = REDE + '/O_PADEIRO_GLOBAL_config.troca-1600000000000-2.json';
	const outro = REDE + '/OUTRO_config.troca-1600000000000-3.json';

	put(TROCA, doc(['VELHA']), disk.clock - 2 * dia);
	put(TROCA.replace('troca', 'novo'), '{', disk.clock - 2 * dia);
	put(nova, doc(['DE HOJE']), disk.clock - 1000);
	put(outro, '{}', disk.clock - 2 * dia);
	ok(salva(['A'], abre().stamp).ok);
	eq(sobras(REDE).sort(), [nova, outro].sort());
});

test('sem o arquivo no lugar e com duas trocas na pasta: vale a mais nova; na mesma data, a da hora mais nova', function () {
	const a = REDE + '/O_PADEIRO_GLOBAL_config.troca-1700000000001-1.json';
	const b = REDE + '/O_PADEIRO_GLOBAL_config.troca-1700000000002-1.json';

	delete disk.files[EQUIPE];
	put(a, doc(['NOVA']), 1.7e12);
	put(b, doc(['VELHA']), 1.6e12);
	eq(lista(abre()), 'NOVA', 'pela data');
	put(a, doc(['VELHA']), 1.6e12);
	outroComputador();
	eq(lista(abre()), 'VELHA', 'pela hora');
	put(b, doc(['DA HORA']), 1.6e12);
	outroComputador();
	eq(lista(abre()), 'DA HORA', 'pela hora do nome');
});

test('a queda percebida primeiro pelo editor: o #PAD_150 vai uma vez só, no erro da resposta', function () {
	abre();
	put(EQUIPE, '{ "PRO');
	espera();

	const editor = run('configuracaoDaEquipe');

	eq([/^#PAD_150/.test(editor.data.error), editor.notes || null], [true, null]);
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

// quantas rodadas de cada caso misturado (CASOS=20000 para uma caçada)
const CASOS = Number(process.env.CASOS) || 150;

// o que nunca pode acontecer, em qualquer ordem dos passos → '' ou o que deu errado
function confereTodos(r) {
	const salvos = r.res.map(function (x, i) { return x.ok ? 'PC' + i : ''; }).filter(Boolean);
	const lidoErrado = r.leituras.filter(function (l) { return !/^(UM,DOIS|PC\d)$/.test(l); });

	if (!/^(UM,DOIS|PC\d)$/.test(r.rede)) return 'a rede ficou com ' + r.rede;
	if (salvos.length > 1) return salvos.join(' e ') + ' viram "salvo"';
	if (salvos.length && salvos[0] !== r.rede) return salvos[0] + ' viu "salvo", e ficou ' + r.rede;
	if (lidoErrado.length) return 'outro computador leu ' + lidoErrado[0];

	return '';
}

[['recusa', 'recusa o nome que existe'], ['porCima', 'passa por cima do que existe, calado']].forEach(function (modo) {
	test('dois e três computadores salvando, com os passos de disco misturados; o rename ' + modo[1], function () {
		const erros = [];
		let salvou = 0;

		for (let caso = 0; caso < CASOS; caso++) {
			const sorte = sorteio(caso * 7919 + 1);
			const quantos = 2 + (caso % 2);
			const cortes = [];

			for (let k = 0; k < 9; k++) cortes.push(Math.floor(k < quantos ? sorte() * 110 : Math.pow(sorte(), 2) * 40));
			novoDisco();
			disk.porCima = modo[0] === 'porCima';
			relogio.parado = caso % 4 < 2;

			const r = todosSalvando(quantos, cortes, sorte, caso % 5 ? 0 : 23);
			const errado = confereTodos(r);

			ok(!errado, 'caso ' + caso + ' ' + JSON.stringify(cortes) + ': ' + errado + ' ' + JSON.stringify(r.res.map(function (x) { return x.error || 'salvo'; })));
			salvou += r.res.some(function (x) { return x.ok; }) ? 1 : 0;
			r.res.forEach(function (x) { if (!x.ok && !/^#PAD_065/.test(x.error)) erros.push(caso + ': ' + x.error); });
		}
		ok(salvou > CASOS * 0.9, 'só ' + salvou + ' de ' + CASOS + ' rodadas salvaram');
		ok(erros.length <= CASOS * 0.01, 'quem perde a corrida recebe o #PAD_065: ' + erros.slice(0, 3).join('\n'));
	});
});

console.log('\nna rede lenta');

[false, true].forEach(function (quente) { test('a outra salva em cada passo de disco do abrir (' + (quente ? 'já lida' : 'a 1ª leitura') + '): a lista velha nunca vem com a data nova', function () {
	let at = 0;
	let feito = true;

	for (; feito; at++) {
		novoDisco();
		if (quente) {
			abre();
			espera();
		}

		let n = 0;

		feito = false;
		disk.noPasso = function () {
			if (n++ !== at || feito) return;
			feito = true;
			put(EQUIPE, doc(['UM', 'DOIS', 'DELA']));
			espera(); // a rede levou mais de 1,5 s neste passo
		};

		const res = abre();

		disk.noPasso = null;
		espera();

		const meu = salva(lista(res).split(',').concat('MINHA'), res.stamp);

		if (feito) ok(/DELA/.test(nomes(disk.files[EQUIPE].data)), 'passo ' + at + ': a mudança dela sumiu; ' + (meu.error || 'salvo'));
		ok(meu.ok || /^#PAD_065/.test(meu.error), 'passo ' + at + ': ' + meu.error);
	}
	ok(at > 2, 'só ' + at + ' passos (o teste não testou nada)');
}); });

[false, true].forEach(function (quente) { test('o arquivo sai do lugar em cada passo do abrir e volta logo (' + (quente ? 'já lida' : 'a 1ª leitura') + '): sem a data, nunca o #PAD_099', function () {
	let at = 0;

	for (let fim = false; !fim; at++) {
		novoDisco();
		if (quente) {
			abre();
			espera();
		}

		const fora = disk.files[EQUIPE];
		let n = 0;

		disk.noPasso = function () {
			if (n === at) delete disk.files[EQUIPE];
			if (n === at + 1) disk.files[EQUIPE] = fora;
			n++;
		};

		const res = run('configuracaoDaEquipe');

		disk.noPasso = null;
		ok(res.ok, 'passo ' + at + ': ' + res.error);
		if (quente) eq(lista(res.data), 'UM,DOIS', 'passo ' + at);
		fim = n <= at;
	}
	ok(at > 2, 'só ' + at + ' passos (o teste não testou nada)');
}); });

test('a outra salva logo depois de cada leitura daqui, e a rede demora: a data que vai ao editor é a do texto lido', function () {
	const ler = File.prototype.read;
	const datas = { 'UM,DOIS': disk.files[EQUIPE].mtime };
	let n = 0;

	File.prototype.read = function () {
		const texto = ler.call(this);

		if (this.fsName === EQUIPE) {
			put(EQUIPE, doc(['DELA' + (++n)]));
			datas['DELA' + n] = disk.files[EQUIPE].mtime;
			espera();
		}

		return texto;
	};

	let res = null;

	try {
		res = abre();
	} finally {
		File.prototype.read = ler;
	}
	ok(n > 0, 'nenhuma leitura (o teste não testou nada)');
	eq(res.stamp, datas[lista(res)], 'a data da lista ' + lista(res));
	espera();
	ok(/^#PAD_065/.test(salva(['MINHA'], res.stamp).error || ''), 'o salvar');
	eq(nomes(disk.files[EQUIPE].data), 'DELA' + n);
});

test('o arquivo sai do lugar entre o "existe" e a data, com nada na memória: lê o de antes, na troca', function () {
	const real = Object.getOwnPropertyDescriptor(File.prototype, 'modified');

	Object.defineProperty(File.prototype, 'modified', { configurable: true, get() {
		if (this.fsName === EQUIPE && disk.files[EQUIPE]) {
			disk.files[DELA.troca] = disk.files[EQUIPE];
			delete disk.files[EQUIPE];
		}

		return real.get.call(this);
	} });

	let res = null;

	try {
		res = abre();
	} finally {
		Object.defineProperty(File.prototype, 'modified', real);
	}
	eq([lista(res), res.error, res.fromCopy], ['UM,DOIS', null, false]);
});

test('outra pessoa tira o arquivo do lugar na hora em que eu ia tirar: #PAD_065', function () {
	const stamp = abre().stamp;

	disk.semTroca = function (de) {
		if (de !== EQUIPE) return false;
		disk.files[DELA.troca] = disk.files[EQUIPE];
		delete disk.files[EQUIPE];

		return true;
	};
	ok(/^#PAD_065/.test(salva(['MINHA'], stamp).error || ''));
	eq([!!disk.files[EQUIPE], nomes(disk.files[DELA.troca].data)], [false, 'UM,DOIS']);
});

test('uma data velha, em qualquer ponto do salvar (o cache da rede): pergunta de novo e salva', function () {
	const real = Object.getOwnPropertyDescriptor(File.prototype, 'modified');
	let total = 1;

	try {
		for (let at = 0; at < total; at++) {
			novoDisco();

			const stamp = abre().stamp;
			let n = 0;

			espera();
			Object.defineProperty(File.prototype, 'modified', { configurable: true, get() { return this.fsName === EQUIPE && n++ === at ? new Date(1.6e12) : real.get.call(this); } });

			const res = salva(['MINHA'], stamp);

			Object.defineProperty(File.prototype, 'modified', real);
			total = Math.max(total, n);
			ok(res.ok, 'ponto ' + at + ': ' + res.error);
		}
	} finally {
		Object.defineProperty(File.prototype, 'modified', real);
	}
	ok(total > 2, 'só ' + total + ' datas (o teste não testou nada)');
});

test('o "não existe" velho com o arquivo na lista da pasta: a sobra não volta por cima dele, nem é lida no lugar dele', function () {
	const real = Object.getOwnPropertyDescriptor(File.prototype, 'exists');
	const stamp = abre().stamp;
	let esperas = 0;

	put(TROCA, doc(['SOBRA']), 1);
	disk.porCima = true;
	disk.noSleep = function () { esperas++; };
	Object.defineProperty(File.prototype, 'exists', { configurable: true, get() { return this.fsName !== EQUIPE && real.get.call(this); } });

	try {
		vm.runInContext('padVoltarDaTroca("' + EQUIPE + '")', ctx);
		eq(vm.runInContext('padArquivoOuTroca(new File("' + EQUIPE + '")).fsName', ctx), EQUIPE, 'para ler');
	} finally {
		Object.defineProperty(File.prototype, 'exists', real);
	}
	eq([nomes(disk.files[EQUIPE].data), nomes(disk.files[TROCA].data), esperas], ['UM,DOIS', 'SOBRA', 0]);
	ok(salva(['MINHA'], stamp).ok);
});

test('a troca acaba na espera (só a lista da pasta mostra): a sobra dela não volta por cima do arquivo novo', function () {
	const real = Object.getOwnPropertyDescriptor(File.prototype, 'exists');

	disk.files[DELA.troca] = disk.files[EQUIPE];
	delete disk.files[EQUIPE];
	disk.porCima = true;
	disk.noSleep = function () { if (!disk.files[EQUIPE]) put(EQUIPE, doc(['DELA'])); };
	Object.defineProperty(File.prototype, 'exists', { configurable: true, get() { return this.fsName !== EQUIPE && real.get.call(this); } });

	try {
		vm.runInContext('padVoltarDaTroca("' + EQUIPE + '")', ctx);
	} finally {
		Object.defineProperty(File.prototype, 'exists', real);
	}
	eq(nomes(disk.files[EQUIPE].data), 'DELA');
});

test('na espera, a troca acaba e outra começa: a sobra da primeira não volta para o lugar da segunda', function () {
	const outra = REDE + '/O_PADEIRO_GLOBAL_config.troca-1700000009000-6.json';

	disk.files[DELA.troca] = disk.files[EQUIPE];
	delete disk.files[EQUIPE];
	disk.noSleep = function () { if (!disk.files[outra]) put(outra, doc(['DELA'])); };
	eq(vm.runInContext('padVoltarDaTroca("' + EQUIPE + '")', ctx), false);
	eq([!!disk.files[EQUIPE], !!disk.files[outra]], [false, true]);
});

test('ler: a troca some entre a lista da pasta e a leitura, e o arquivo ainda não aparece: o caminho é o do arquivo', function () {
	const listar = Folder.prototype.getFiles;

	put(DELA.troca, doc(['SOBRA']));
	delete disk.files[EQUIPE];
	Folder.prototype.getFiles = function () {
		const list = listar.call(this);

		delete disk.files[DELA.troca];

		return list;
	};

	try {
		eq(vm.runInContext('padArquivoOuTroca(new File("' + EQUIPE + '")).fsName', ctx), EQUIPE);
	} finally {
		Folder.prototype.getFiles = listar;
	}
});

test('o novo entrou e lê pela metade (não dá para saber): o de antes fica guardado ao lado', function () {
	const stamp = abre().stamp;

	disk.depoisDaTroca = function (novo) {
		if (novo === EQUIPE) disk.files[EQUIPE].data = disk.files[EQUIPE].data.slice(0, 20);
	};
	ok(/^#PAD_055 - não deu para confirmar/.test(salva(['MINHA'], stamp).error || ''));
	ok(meuLado(), 'o de antes foi apagado');
	eq(nomes(disk.files[meuLado()].data), 'UM,DOIS');
});

test('uma sobra mais velha que o arquivo não é outra pessoa; a troca dele, sim', function () {
	const data = disk.files[EQUIPE].mtime;
	const ha = function () { return vm.runInContext('padHaOutraPessoa("' + EQUIPE + '", { texto: "", data: ' + data + ' })', ctx); };

	put(TROCA, doc(['SOBRA']), 1);
	eq(ha(), false, 'a sobra');
	put(DELA.troca, doc(['UM']), data);
	eq(ha(), true, 'a troca');
});

test('só há a troca de outra pessoa, que não volta ao lugar: ninguém grava', function () {
	const stamp = abre().stamp;
	const texto = disk.files[EQUIPE].data;

	disk.files[DELA.troca] = disk.files[EQUIPE];
	delete disk.files[EQUIPE];
	disk.semTroca = function (de) { return de === DELA.troca; };

	const res = salva(['MINHA'], stamp);

	ok(/^#PAD_065/.test(res.error || ''), 'o salvar: ' + JSON.stringify(res).slice(0, 200));

	const erro = vm.runInContext('(function () { try { padGravarTrocando("' + EQUIPE + '", "{}"); return ""; } catch (err) { return err.message; } })()', ctx);

	ok(/outra pessoa está gravando/.test(erro), 'o gravar: ' + erro);
	eq([!!disk.files[EQUIPE], disk.files[DELA.troca].data === texto], [false, true]);
});

test('as idas à rede têm um teto (o After fica preso em cada uma), e não há espera com o arquivo no lugar', function () {
	let n = 0;
	let esperas = 0;
	const conta = function (fn) {
		n = 0;
		fn();

		return n;
	};

	put(COPIA, doc(['ANTERIOR']));
	disk.noPasso = function () { n++; };
	disk.noSleep = function () { esperas++; };

	let stamp = 0;
	const abrir = conta(function () { stamp = abre().stamp; });

	espera();

	const deNovo = conta(function () { run('ping'); });

	espera();

	const salvar = conta(function () { ok(salva(['MINHA'], stamp).ok); });

	ok(abrir > 0 && salvar > 0, 'nada contado (o teste não testou nada)');
	ok(abrir <= 7 && deNovo <= 2 && salvar <= 41 && !esperas, 'abrir ' + abrir + ' (teto 7), ler de novo ' + deNovo + ' (2), salvar ' + salvar + ' (41), esperas ' + esperas + ' (0)');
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

	put(TROCA, doc(['SOBRA']), disk.files[EQUIPE].mtime - 2 * 86400000);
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
	put(REDE + '/T_config.troca-1700000000000-7.json', JSON.stringify({ configName: 'A TARJA', outputPath: [] }));
	disk.files[DADOS + '/computador_config.troca-1700000000000-7.json'] = disk.files[DADOS + '/computador_config.json'];
	delete disk.files[DADOS + '/computador_config.json'];
	outroComputador();
	eq(run('prefsDesteComputador').data.sigla, 'ABC', 'a sigla');

	const info = run('templateInfo', { uri: REDE + '/T.aep' });

	eq([info.data.hasConfig, info.data.config && info.data.config.configName], [true, 'A TARJA'], info.error || 'o template');

	// na lista da pasta, o Mac devolve o acento separado da letra
	put(REDE + '/AÇÃO.aep', '');
	put(REDE + '/' + 'AÇÃO'.normalize('NFD') + '_config.troca-1700000000000-7.json', JSON.stringify({ configName: 'COM ACENTO', outputPath: [] }));
	eq(run('templateInfo', { uri: REDE + '/AÇÃO.aep' }).data.config.configName, 'COM ACENTO', 'o nome com acento');
});

test('o instalador: com o .troca ou só o .bak ao lado, o arquivo da versão antiga não volta', function () {
	const src = readSource(path.resolve(HOST, '../../INSTALAR O PADEIRO.jsx')).match(/function saveSharedListPath\(\) \{[\s\S]*?\n\t\}/)[0];
	const instala = function () {
		return vm.runInContext('(function () { var sharedList = new File("' + EQUIPE + '"), oldList = new File("' + ANTIGO + '"), prefsFolder = new Folder("' + DADOS + '"), writeText = function () {};\n' + src + '\nreturn saveSharedListPath(); })()', ctx);
	};

	put(ANTIGO, doc(['VELHISSIMA']));
	put(TROCA, doc(['UM']));
	delete disk.files[EQUIPE];
	eq([instala(), !!disk.files[EQUIPE]], [true, false], 'com o .troca');

	delete disk.files[TROCA];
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

test('a fila do PROMeiro que esvazia leva junto a sobra de uma gravação que caiu', function () {
	const FILA = DADOS + '/promeiro-fila.json';

	put(FILA, '[]');
	put(FILA.replace('.json', '.troca-1700000000000-1.json'), '[{ "aviso": "pad-0" }]');
	put(FILA.replace('.json', '.troca-1700000000000-2.json'), '[{ "aviso": "pad-1" }]');
	vm.runInContext('padPromeiroQueueWrite([])', ctx);
	eq(Object.keys(disk.files).filter(function (f) { return /promeiro-fila/.test(f); }), []);
});

test('O CONFEITEIRO por cima de um template que já existe, em pasta com % e #: #PAD_045, e a config de antes fica', function () {
	const pasta = '/Volumes/VFX/50% #1';

	disk.folders[pasta] = true;
	put(pasta + '/T 100%_config.json', '{"configName":"DE ANTES"}');
	put(pasta + '/T 100%.aet', 'x');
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
