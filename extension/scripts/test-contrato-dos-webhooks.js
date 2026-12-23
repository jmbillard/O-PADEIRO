#!/usr/bin/env node
/*

---------------------------------------------------------------
> O PADEIRO — o contrato dos webhooks d'O PROJETISTA
---------------------------------------------------------------

O PROJETISTA lê três webhooks do n8n: projetos-recentes, filmes-recentes e buscar. O mock do painel tem os dados dele,
e já escondeu três vezes uma mudança no formato real (o card de filme, os recentes). Este teste lê as respostas
gravadas em extension/scripts/contrato/ (o formato real, com todos os valores fictícios: contrato/formato.js diz os
campos) e passa cada uma pelo código de verdade, não pelo mock:

- o painel: js/attractions.js num contexto à parte (vm), com o Node do painel (PAD_NODE) servindo as respostas
  gravadas: os filmes recentes (recentFilms), os projetos recentes (recentProjects), a busca no índice (find: as
  atrações, os filmes e os cards de NO TRELLO) e o card de filme ligado ao filme recente (cardFilm);
- o host: a cadeia do host/index.jsx num contexto à parte, com um disco na memória: as atrações do índice
  (padIndexGroups, o que a janela de projeto lista).

Confere que cada lista sai cheia e com os campos que o padeiro usa. As datas dos cards ('at') são trocadas pela de
hoje antes, porque os cards só valem por 7 dias.

O formato real é conferido à parte, antes de cada envio ao main, por conferir-webhooks-reais.js (fora do CI: lê os
webhooks de verdade).

Roda em Node, sem navegador e sem After: não é teste no After de verdade.

uso: node extension/scripts/test-contrato-dos-webhooks.js   (sai com 1 se algum caso falhar)

*/

const fs = require('fs');
const os = require('os');
const path = require('path');
const vm = require('vm');
const FORMATO = require('./contrato/formato');

const RAIZ = path.resolve(__dirname, '..');
const CONTRATO = path.join(__dirname, 'contrato');
const HOJE = new Date().toISOString().slice(0, 10);

let failed = 0;
let passed = 0;

async function test(name, fn) {
	try {
		await fn();
		passed++;
		console.log('✓ ' + name);
	} catch (err) {
		failed++;
		console.log('✗ ' + name + '\n    ' + String(err && err.stack ? err.stack : err).split('\n').slice(0, 6).join('\n    '));
	}
}

function ok(cond, msg) {
	if (!cond) throw new Error(msg);
}

function readSource(file) {
	const buf = fs.readFileSync(file);
	const text = buf[0] === 0xff && buf[1] === 0xfe ? buf.toString('utf16le') : buf.toString('utf8');

	return text.replace(/^\uFEFF/, '');
}

// a resposta gravada de um webhook (o texto, como chega da rede); o buscar com os cards de hoje
function gravada(nome) {
	const text = fs.readFileSync(path.join(CONTRATO, FORMATO[nome].arquivo), 'utf8');

	if (nome !== 'buscar') return text;

	const data = JSON.parse(text);

	data.trello.forEach(function (c) {
		c.at = HOJE;
	});

	return JSON.stringify(data);
}

// os campos de cada item de uma lista: todos presentes e não vazios
function cheia(lista, campos, onde) {
	ok(Array.isArray(lista) && lista.length > 0, onde + ': a lista veio vazia');
	lista.forEach(function (it, i) {
		campos.forEach(function (k) {
			ok(it && it[k] !== undefined && it[k] !== null && it[k] !== '', onde + '[' + i + ']: sem "' + k + '" (' + JSON.stringify(it).slice(0, 160) + ')');
		});
	});
}

// ---------------------------------------------------------------
// o painel: attractions.js com o Node do painel servindo as respostas gravadas
// ---------------------------------------------------------------

const URL = {
	filmes: 'https://n8n.exemplo.com/webhook/filmes-recentes',
	recentes: 'https://n8n.exemplo.com/webhook/projetos-recentes',
	sumiu: 'https://n8n.exemplo.com/webhook/projetos-recentes-sumiu',
	busca: 'https://n8n.exemplo.com/webhook/buscar'
};

function painel(respostas) {
	const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'padeiro-contrato-'));
	const copia = path.join(pasta, 'busca_copia.json');

	fs.writeFileSync(copia, respostas.buscar);

	const info = { platform: 'Mac', mode: 'webhook', local: false, url: URL.busca, folders: [], foldersOnly: true, copia: copia, copiasAntigas: [], films: URL.filmes, recentes: URL.recentes, sumiu: URL.sumiu, recentesLigado: true, naoConfiguradas: [] };
	const host = {
		searchInfo: function () { return info; },
		// os .aep dos recentes: o caminho como está (nenhum existe neste disco: a conferência diz "fora")
		projectAepsExistem: function (a) { return { fs: a.paths.slice(), existem: a.paths.map(function () { return false; }), pastas: a.paths.map(function () { return false; }) }; }
	};
	const pedidos = [];
	const resposta = function (status, text) {
		return { status: status, headers: { 'content-type': 'application/json' }, text: function () { return text; }, base64: function () { return Buffer.from(text).toString('base64'); } };
	};
	const node = {
		fs: fs,
		path: path,
		request: function (url) {
			pedidos.push(url);
			if (url === URL.filmes) return Promise.resolve(resposta(200, respostas.filmes));
			if (url === URL.recentes) return Promise.resolve(resposta(200, respostas.recentes));

			return Promise.resolve(resposta(404, '{}'));
		}
	};

	node.fetchJson = function (url) {
		return node.request(url).then(function (res) {
			if (res.status !== 200) throw new Error('HTTP ' + res.status);

			// o JSON do contexto da página: uma lista de fora do vm não seria instanceof Array lá dentro
			return vm.runInContext('JSON', ctx).parse(res.text());
		});
	};
	node.postJson = function (url) {
		pedidos.push('POST ' + url);

		return Promise.resolve('{}');
	};

	const win = {
		console: console,
		setTimeout: setTimeout,
		clearTimeout: clearTimeout,
		Promise: Promise,
		addEventListener: function () {},
		document: { hidden: false, addEventListener: function () {} },
		PAD_BRIDGE: { call: function (method, args) { return Promise.resolve(host[method](args || {})); } },
		PAD_NODE: node,
		// só os ícones da interface (a parte de dados não usa)
		PAD_UTIL: { iconMarkup: function () { return ''; } }
	};

	win.window = win;

	const ctx = vm.createContext(win);

	['regras/texto.js', 'regras/tokens-do-caminho.js', 'regras/busca-da-atracao.js', 'regras/projetos-recentes.js', 'regras/configuracao.js', 'client/js/search-index.js', 'client/js/attractions.js'].forEach(function (f) {
		vm.runInContext(readSource(path.join(RAIZ, f)), ctx, { filename: f });
	});

	return { ATR: win.PAD_ATTRACTIONS, pedidos: pedidos, pasta: pasta };
}

// ---------------------------------------------------------------
// o host: a cadeia do host/index.jsx, com um disco na memória
// ---------------------------------------------------------------

function host() {
	const HOST = path.join(RAIZ, 'host');
	const disk = { files: {}, folders: { '/': true } };
	const parentOf = (p) => String(p).replace(/\/[^\/]*$/, '') || '/';

	function File(p) {
		if (!(this instanceof File)) return new File(p);
		this.fsName = String(p && p.fsName ? p.fsName : p);
		this.name = this.fsName.replace(/.*\//, '');
		this.path = parentOf(this.fsName);
		this.encoding = 'UTF-8';
	}
	Object.defineProperty(File.prototype, 'exists', { get() { return disk.files.hasOwnProperty(this.fsName); } });
	Object.defineProperty(File.prototype, 'parent', { get() { return new Folder(this.path); } });
	Object.defineProperty(File.prototype, 'modified', { get() { return new Date(Date.now()); } });
	Object.defineProperty(File.prototype, 'length', { get() { return (disk.files[this.fsName] || '').length; } });
	File.prototype.open = function (mode) { if (mode == 'w') disk.files[this.fsName] = ''; return mode == 'w' || this.exists; };
	File.prototype.read = function () { return disk.files[this.fsName] || ''; };
	File.prototype.write = function (t) { disk.files[this.fsName] += t; return true; };
	File.prototype.close = function () { return true; };
	File.prototype.remove = function () { delete disk.files[this.fsName]; return true; };
	File.decode = function (s) { return decodeURI(s); };

	function Folder(p) {
		if (!(this instanceof Folder)) return new Folder(p);
		this.fsName = String(p && p.fsName ? p.fsName : p);
		this.name = this.fsName.replace(/.*\//, '');
		this.path = parentOf(this.fsName);
	}
	Object.defineProperty(Folder.prototype, 'exists', { get() { return disk.folders.hasOwnProperty(this.fsName); } });
	Folder.prototype.create = function () { disk.folders[this.fsName] = true; return true; };
	Folder.prototype.getFiles = function () { return []; };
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
		system: { userName: 'designer', callSystem: function () { return ''; } },
		alert: function () {},
		console
	});

	ctx.Folder.userData = new Folder('/userdata');
	ctx.Folder.temp = new Folder('/tmp');
	ctx.Folder.desktop = new Folder('/desk');
	ctx.Folder.myDocuments = new Folder('/docs');
	vm.runInContext("String.prototype.toSource = function () { return '(new String(' + JSON.stringify(String(this)) + '))'; };", ctx);

	const erros = [];

	readSource(path.join(HOST, 'index.jsx')).split('\n').forEach(function (line) {
		const m = line.match(/^#include\s+"([^"]+)"/);

		if (m) {
			const file = path.resolve(HOST, m[1]);

			try {
				vm.runInContext(readSource(file).replace(/^#include.*$/gm, ''), ctx, { filename: file });
			} catch (err) {
				erros.push(m[1] + ': ' + err.message);
			}
		} else if (/^var /.test(line)) {
			vm.runInContext(line, ctx);
		}
	});

	return { ctx: ctx, disk: disk, erros: erros };
}

// ---------------------------------------------------------------

(async function () {
	const respostas = { buscar: gravada('buscar'), filmes: gravada('filmes-recentes'), recentes: gravada('projetos-recentes') };

	await test('as respostas gravadas têm o formato do contrato (contrato/formato.js)', function () {
		['buscar', 'filmes-recentes', 'projetos-recentes'].forEach(function (nome) {
			const r = FORMATO.conferir(nome, JSON.parse(fs.readFileSync(path.join(CONTRATO, FORMATO[nome].arquivo), 'utf8')));

			ok(!r.erros.length, r.erros.join('\n'));
			ok(!r.novos.length, 'campos fora do contrato: ' + r.novos.join(', '));
		});
	});

	await test('as respostas gravadas não têm endereço nem id de verdade (só exemplo.com e trello.com)', function () {
		fs.readdirSync(CONTRATO).filter((f) => /\.json$/.test(f)).forEach(function (f) {
			const text = fs.readFileSync(path.join(CONTRATO, f), 'utf8');
			const hosts = (text.match(/(?:https?:)?\/\/[A-Za-z0-9.-]+/g) || []).map((h) => h.replace(/^(?:https?:)?\/\//, ''));

			hosts.forEach(function (h) {
				ok(/(^|\.)exemplo\.com$/.test(h) || h === 'trello.com', f + ': endereço fora do exemplo: ' + h);
			});
		});
	});

	const p = painel(respostas);

	try {
		let filmes = [];

		await test('painel: os filmes recentes (recentFilms) saem cheios, com título, exibição, sessão e o link do card', async function () {
			filmes = await p.ATR.recentFilms();
			cheia(filmes, ['name', 'exib', 'exibIso', 'sessao', 'trello'], 'filmes');
			ok(filmes.some((f) => f.year) && filmes.some((f) => !f.year), 'o ano (com e sem) não passou');
			ok(filmes.some((f) => /^https:/.test(f.poster)) && filmes.some((f) => f.poster === ''), 'o pôster (com e sem) não passou');
		});

		await test('painel: o JSON inválido do n8n nos filmes é erro, não lista vazia', async function () {
			const q = painel({ buscar: respostas.buscar, filmes: '<html>fora do ar</html>', recentes: respostas.recentes });
			let erro = null;

			try {
				await q.ATR.recentFilms();
			} catch (err) {
				erro = err;
			}
			fs.rmSync(q.pasta, { recursive: true, force: true });
			ok(erro, 'devia rejeitar');
		});

		await test('painel: os projetos recentes (recentProjects) saem cheios, com o .aep, o designer e o momento', async function () {
			const lista = await p.ATR.recentProjects();

			cheia(lista, ['nome', 'aep', 'designer', 'sigla', 'login', 'quando', 'momento'], 'projetos');
			ok(lista.length === JSON.parse(respostas.recentes).projetos.length, 'a lista perdeu projetos: ' + lista.length);
		});

		let busca = null;

		await test('painel: o índice do buscar dá as atrações, os filmes e os cards de NO TRELLO', async function () {
			busca = await p.ATR.find('vento');
			ok(busca.matches.some((m) => /VENTO SUL/i.test(m.name) && m.path && m.out), 'a atração não saiu do índice: ' + JSON.stringify(busca.matches).slice(0, 200));
			cheia(busca.cards, ['claq', 'card', 'at', 'words'], 'cards');
			ok(busca.cards.every((c) => !/SAMBA/.test(c.claq)), 'o card finalizado devia ficar de fora');
			ok((await p.ATR.find('farol')).matches.some((m) => m.isFilm && /farol/i.test(m.name)), 'o filme do índice não saiu');
		});

		await test('painel: cada card de filme do buscar acha o filme recente (o id longo no card, o link curto no filme)', function () {
			const deFilme = busca.cards.filter((c) => c.fil);

			ok(deFilme.length >= 2, 'o contrato devia ter ao menos 2 cards de filme');
			deFilme.forEach(function (c) {
				ok(p.ATR.cardFilm(c, filmes), 'o card "' + c.claq + '" não achou o filme');
			});
			ok(p.ATR.cardFilm(deFilme.filter((c) => /VESP/.test(c.claq))[0], filmes).name === 'A Casa do Lago', 'S.VESP devia levar a A Casa do Lago (o título na claquete)');
			ok(p.ATR.cardFilm(deFilme.filter((c) => /SUPER/.test(c.claq))[0], filmes).name === 'O Farol', 'SUPER 20/12 devia levar a O Farol (a sessão e o dia)');
		});
	} finally {
		fs.rmSync(p.pasta, { recursive: true, force: true });
	}

	await test('host: as atrações do índice do buscar (padIndexGroups) saem cheias, com as pastas', function () {
		const h = host();

		ok(!h.erros.length, 'a cadeia do host não carregou: ' + h.erros.join('; '));
		h.disk.files['/copia/busca.json'] = respostas.buscar;
		vm.runInContext('psCopyToRead = function () { return new File("/copia/busca.json"); }; psCopyIsFresh = function () { return true; };', h.ctx);

		const tipos = vm.runInContext('padIndexGroups()', h.ctx);
		const grupos = tipos[0].groups;

		cheia(grupos, ['name', 'projetos', 'outputs'], 'atrações do host');
		ok(grupos.filter((g) => g.projetos.length && g.outputs.length).length >= 4, 'as atrações perderam as pastas');
	});

	console.log('');

	if (failed) {
		console.log(failed + ' de ' + (failed + passed) + ' casos falharam no contrato dos webhooks.');
		process.exit(1);
	}

	console.log('contrato dos webhooks: ' + passed + ' casos passaram.');
})();
