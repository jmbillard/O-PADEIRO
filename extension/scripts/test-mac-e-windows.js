#!/usr/bin/env node
/*

---------------------------------------------------------------
> O PADEIRO — o teste do que muda entre o Mac e o Windows
---------------------------------------------------------------

Roda as funções de verdade do host (a cadeia do host/index.jsx, num contexto à parte: vm) com o sistema trocado
(novoHost({ os: 'Mac' | 'Win' })), um disco na memória e o system.callSystem que só guarda a linha de comando. O File e
o Folder de mentira devolvem o name codificado, como o ExtendScript (o '&' como %26, o '#' como %23, o '%' como %25), e o
fsName decodificado, na grafia do sistema. Confere:

- o webhook do registro de uso (sendToWebhookWithCurl): o corpo num arquivo, com aspas, barra e acento inteiros, e os
  limites de tempo nos dois sistemas;
- instalar fontes no Windows: a aspa tipográfica no caminho, a fonte que já está instalada e a que não apareceu na
  pasta do sistema (nunca conta como instalada);
- abrir pasta: vírgula, '&' e '%' no nome, a raiz de um drive e o caminho de rede; e o conversor com '%' no nome;
- O CONFEITEIRO numa pasta com '%', '&' e '#';
- o volume de rede com espaço no nome, já montado;
- o painel: a pasta de ícones (iconDir), o nome dos atalhos, as teclas pedidas ao CEP e o caminho das preferências;
- o CSS: o que o Chromium 88 (o do After Effects 2022) não conhece só entra com um plano B;
- os instaladores de desenvolvimento: o nome do arquivo da equipe e a pasta de rede.

Roda em Node, sem dependências, sem navegador e sem After: não é teste no After, no macOS nem no Windows de verdade.

uso: node extension/scripts/test-mac-e-windows.js   (sai com 1 se algum caso falhar)

*/

const fs = require('fs');
const os = require('os');
const path = require('path');
const vm = require('vm');
const assert = require('assert');
const childProcess = require('child_process');

const EXT = path.resolve(__dirname, '..');
const HOST = path.join(EXT, 'host');
const CLIENT = path.join(EXT, 'client');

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

	return text.replace(/^\uFEFF/, '');
}

// ---------------------------------------------------------------
// o host de verdade com o sistema trocado
// ---------------------------------------------------------------

// decodifica como o File.decode: o que não é um código válido fica como está, sem erro
function decode(text) {
	return String(text).replace(/(%[0-9a-f]{2})+/gi, (part) => {
		try {
			return decodeURIComponent(part);
		} catch (err) {
			return part;
		}
	});
}

const encode = (text) => encodeURI(text).replace(/#/g, '%23').replace(/&/g, '%26');

// os: 'Mac' ou 'Win'; sys(linha, host): o que o system.callSystem responde (e faz no disco)
function novoHost({ os: system, sys }) {
	const win = system === 'Win';
	const home = win ? 'C:/Users/ana' : '/Users/ana';
	const userData = home + (win ? '/AppData/Roaming' : '/Library/Application Support');
	const disk = new Map(); // a chave (sem diferenciar maiúsculas) → { path, folder, text }
	const calls = [];
	const host = { calls, disk };

	const slash = (p) => {
		const s = String(p).replace(/\\/g, '/');

		return /^([A-Za-z]:)?\/$/.test(s) ? s : s.replace(/(.)\/+$/, '$1');
	};
	const key = (p) => slash(p).normalize('NFC').toLowerCase();
	const parentOf = (p) => {
		const s = slash(p);

		// a raiz do disco, do drive (L:/) e do compartilhamento (//servidor/pasta) não têm pasta de cima
		if (/^([A-Za-z]:)?\/$/.test(s) || /^\/\/[^\/]+\/[^\/]+$/.test(s)) return null;

		const up = s.replace(/\/[^\/]*$/, '');

		return up === '' || /^[A-Za-z]:$/.test(up) ? up + '/' : up;
	};

	function add(p, folder, text) {
		const s = slash(p);

		if (!disk.has(key(s))) disk.set(key(s), { path: s, folder, text: text || '' });

		const up = parentOf(s);

		if (up && !disk.has(key(up))) add(up, true);

		return disk.get(key(s));
	}

	host.addFile = (p, text) => { add(p, false).text = text === undefined ? 'x' : text; };
	host.addFolder = (p) => { add(p, true); };
	host.text = (p) => (disk.get(key(p)) || {}).text;
	host.has = (p) => disk.has(key(p));
	host.files = () => [...disk.values()].filter((d) => !d.folder).map((d) => d.path);

	class Item {
		constructor(p) {
			// um texto é um caminho ou uma URI (decodifica); { fsName }: o caminho como ele é, sem decodificar
			this._path = slash(p && p.fsName ? p.fsName : decode(p == null ? '' : p)).replace(/^~/, home);
		}
		get fsName() { return win ? this._path.replace(/\//g, '\\') : this._path; }
		get absoluteURI() { return encode(this._path); }
		get name() { return encode(this.displayName); }
		get displayName() { return this._path.replace(/.*\/(?=.)/, ''); }
		get path() { return encode(parentOf(this._path) || this._path); }
		get parent() {
			const up = parentOf(this._path);

			return up ? new Folder({ fsName: up }) : null;
		}
		get exists() {
			const d = disk.get(key(this._path));

			return !!d && d.folder === this instanceof FolderItem;
		}
		get modified() { return new Date(1000); }
		get created() { return new Date(1000); }
		remove() { return disk.delete(key(this._path)); }
		toString() { return this.absoluteURI; }
	}

	class FileItem extends Item {
		open(mode) {
			if (mode === 'w') add(this._path, false).text = '';
			else if (!this.exists) return false;
			this._open = true;

			return true;
		}
		read(n) {
			const text = this._open ? disk.get(key(this._path)).text : '';

			return n === undefined ? text : text.slice(0, n);
		}
		write(text) {
			if (!this._open) return false;
			disk.get(key(this._path)).text += text;

			return true;
		}
		close() { this._open = false; return true; }
		get length() { return this.exists ? disk.get(key(this._path)).text.length : 0; }
		copy(target) {
			if (!this.exists) return false;
			add(new File(target)._path, false).text = disk.get(key(this._path)).text;

			return true;
		}
		// como no ExtendScript: o nome novo vem puro (sem a codificação %20), na mesma pasta, e não passa por cima de um arquivo
		rename(name) {
			if (!this.exists || /[\/]/.test(name)) return false;

			const up = parentOf(this._path);
			const target = (up === null ? '' : up.replace(/\/$/, '')) + '/' + name;

			if (disk.has(key(target))) return false;
			add(target, false).text = disk.get(key(this._path)).text;
			disk.delete(key(this._path));
			this._path = slash(target);

			return true;
		}
		saveDlg() { return host.saveDlg ? new File({ fsName: host.saveDlg }) : null; }
	}

	class FolderItem extends Item {
		create() { add(this._path, true); return true; }
		getFiles() {
			const me = key(this._path);

			return [...disk.values()].filter((d) => parentOf(d.path) && key(parentOf(d.path)) === me)
				.map((d) => new (d.folder ? Folder : File)({ fsName: d.path }));
		}
	}

	// File(…) e Folder(…) também funcionam sem o new, como no ExtendScript
	const callable = (Class) => new Proxy(Class, { apply: (target, self, args) => new target(...args) });
	const File = callable(FileItem);
	const Folder = callable(FolderItem);

	File.decode = Folder.decode = decode;
	File.encode = Folder.encode = encode;

	const nothing = function () { };
	const project = {
		file: null, numItems: 0, selection: [], activeItem: null, renderQueue: { numItems: 0 },
		item() { return null; },
		save(file) {
			project.file = file || project.file;
			host.addFile(project.file.fsName, 'aep');
		}
	};
	const ctx = vm.createContext({
		File, Folder, console,
		TextLayer: nothing, CompItem: nothing, FolderItem: nothing, FootageItem: nothing, LightLayer: nothing, CameraLayer: nothing,
		Shape: nothing, KeyframeEase: nothing, ExternalObject: nothing,
		PREFType: { PREF_Type_MACHINE_INDEPENDENT: 0 },
		$: {
			fileName: (win ? '//srv/VFX/PADEIRO' : '/Volumes/VFX/PADEIRO') + '/extension/host/index.jsx',
			os: win ? 'Windows 10' : 'Macintosh OS 14', global: {}, hiresTimer: 1, sleep: nothing,
			getenv: (name) => (win ? { WINDIR: 'C:\\Windows', LOCALAPPDATA: 'C:\\Users\\ana\\AppData\\Local' }[name] : null) || null
		},
		app: {
			version: '24.0', buildName: '24.0x1', project,
			preferences: { getPrefAsString: () => '', getPrefAsLong: () => 1 },
			settings: { haveSetting: () => false, getSetting: () => '', saveSetting: nothing },
			executeCommand: nothing, findMenuCommandId: () => 0,
			beginUndoGroup: nothing, endUndoGroup: nothing, beginSuppressDialogs: nothing, endSuppressDialogs: nothing
		},
		system: {
			userName: 'ana', machineName: 'maquina',
			callSystem(line) {
				calls.push(line);

				return (sys && sys(line, host)) || '';
			}
		},
		alert: nothing
	});

	Folder.userData = new Folder(userData);
	Folder.temp = new Folder(win ? 'C:/T' : '/tmp');
	Folder.desktop = new Folder('~/Desktop');
	Folder.myDocuments = new Folder('~/Documents');
	host.addFolder(userData);
	vm.runInContext("String.prototype.toSource = function () { return '(new String(' + JSON.stringify(String(this)) + '))'; };", ctx);

	readSource(path.join(HOST, 'index.jsx')).split('\n').forEach((line) => {
		const m = line.match(/^#include\s+"([^"]+)"/);

		if (m) {
			const file = path.resolve(HOST, m[1]);

			vm.runInContext(readSource(file).replace(/^#include.*$/gm, ''), ctx, { filename: file });
		} else if (/^var /.test(line)) {
			vm.runInContext(line, ctx);
		}
	});

	host.project = project;
	host.ctx = ctx;
	host.eval = (code) => vm.runInContext(code, ctx);
	host.run = (method, args) => JSON.parse(ctx.PADX_call(method, JSON.stringify(args || {})));

	return host;
}

const SISTEMAS = ['Mac', 'Win'];

// ---------------------------------------------------------------
console.log('\no registro de uso por webhook (web lib.js)');
// ---------------------------------------------------------------

const REGISTROS = [
	{ template: 'CARTELA "HOJE"', caminho: '\\\\srv\\VFX\\A' },
	{ pasta: 'C:\\PROJETO\\', titulo: 'AÇÃO À LA CARTE' },
	{ texto: 'linha 1\nlinha 2 `date` $HOME %PATH% \' & #' }
];

SISTEMAS.forEach((sistema) => {
	test(sistema + ': o corpo vai inteiro num arquivo, com os limites de tempo', () => {
		REGISTROS.forEach((registro) => {
			let body = null;
			const host = novoHost({ os: sistema, sys(line, h) {
				const m = line.match(/--data-binary @["']([^"']+)["']/);

				body = m ? h.text(m[1]) : null;
			} });

			host.ctx.registro = registro;
			host.eval("sendToWebhookWithCurl(registro, 'https://exemplo.com/webhook')");
			assert.strictEqual(host.calls.length, 1);
			assert.ok(/--connect-timeout 3 --max-time 5 /.test(host.calls[0]), host.calls[0]);
			assert.deepStrictEqual(JSON.parse(body), registro);
			assert.ok(!/AÇÃO|CARTELA|linha/.test(host.calls[0]), 'o corpo foi para a linha de comando');
			assert.ok(!host.files().some((f) => /curl_/.test(f)), 'o arquivo do corpo ficou para trás');
		});
	});
});

// ---------------------------------------------------------------
console.log('\ninstalar fontes no Windows (fonts lib.js)');
// ---------------------------------------------------------------

const FONTES_DO_USUARIO = 'C:/Users/ana/AppData/Local/Microsoft/Windows/Fonts/';

// as strings de aspas simples de uma linha do PowerShell: a aspa reta e as tipográficas abrem e fecham; dobrada, vale uma
function powershellStrings(line) {
	const QUOTE = /['\u2018\u2019\u201A\u201B]/;
	const out = [];

	for (let i = 0; i < line.length; i++) {
		if (!QUOTE.test(line[i])) continue;

		let text = '';

		for (i++; i < line.length; i++) {
			if (QUOTE.test(line[i])) {
				if (!QUOTE.test(line[i + 1] || '')) break;
				i++;
			}
			text += line[i];
		}
		out.push(text);
	}

	return out;
}

// um PowerShell de mentira: cada CopyHere de um arquivo que existe põe a fonte na pasta do usuário
function powershell(sent, refuse) {
	return function (line, host) {
		const m = line.match(/-File "([^"]+)"/);

		if (!m) return '';

		host.text(m[1]).split('\r\n').forEach((l) => {
			if (!/CopyHere/.test(l)) return;

			const from = powershellStrings(l)[0].replace(/\\/g, '/');

			sent.push(from);
			if (host.has(from) && !(refuse && refuse.test(from))) host.addFile(FONTES_DO_USUARIO + from.replace(/.*\//, ''));
		});

		return '';
	};
}

function instalar(files, installed, refuse) {
	const sent = [];
	const host = novoHost({ os: 'Win', sys: powershell(sent, refuse) });

	files.forEach((f) => host.addFile(f));
	(installed || []).forEach((f) => host.addFile(f));

	const res = host.run('fontsInstall', { from: 'files', files });

	assert.ok(res.ok, res.error);

	return { data: res.data, sent, host };
}

test('a aspa tipográfica (e a reta) no caminho não fecha o texto do PowerShell', () => {
	const files = ["//srv/VFX/JOÃO D’ÁVILA/a.ttf", "//srv/VFX/‘X‘ ‚Y‛/b.otf", "//srv/VFX/D'AVILA/c.ttf"];
	const { data, sent } = instalar(files);

	assert.deepStrictEqual(sent, files);
	assert.strictEqual(data.installed, 3);
	assert.deepStrictEqual(data.unconfirmed, []);
});

test('a fonte já instalada (a do usuário ou a do Windows) não vai de novo', () => {
	const { data, sent } = instalar(['//srv/F/a.ttf', '//srv/F/B.OTF', '//srv/F/nova.ttf'], [FONTES_DO_USUARIO + 'A.ttf', 'C:/Windows/Fonts/b.otf']);

	assert.deepStrictEqual(sent, ['//srv/F/nova.ttf']);
	assert.strictEqual(data.already, 2);
	assert.strictEqual(data.installed, 1);
});

test('todas já instaladas: nem chama o PowerShell', () => {
	const { data, host } = instalar(['//srv/F/a.ttf'], [FONTES_DO_USUARIO + 'a.ttf']);

	assert.strictEqual(host.calls.length, 0);
	assert.strictEqual(data.already, 1);
	assert.strictEqual(data.installed, 0);
});

test('a que não apareceu na pasta do sistema não conta como instalada, e o aviso diz', () => {
	const { data, host } = instalar(['//srv/F/a.ttf', '//srv/F/recusada.ttf'], [], /recusada/);

	assert.strictEqual(data.installed, 1);
	assert.deepStrictEqual(data.unconfirmed, ['recusada.ttf']);
	host.ctx.res = Object.assign({ total: 2 }, data);

	const msg = host.eval('installFontsMessage(res)');

	assert.ok(/instaladas: 1\b/.test(msg) && /sem confirmação[^:]*: recusada\.ttf/.test(msg), msg);
});

// ---------------------------------------------------------------
console.log('\nabrir pasta (file system lib.js, finder.jsx)');
// ---------------------------------------------------------------

function comandoDeAbrir(sistema, folder) {
	const host = novoHost({ os: sistema });

	host.addFolder(folder);
	host.ctx.alvo = new host.ctx.Folder({ fsName: folder }).fsName;
	// o texto do caminho: um '%' solto não é um código, e fica
	host.eval('openFolder(alvo)');

	return host.calls[host.calls.length - 1];
}

test('Windows: vírgula, & e % no nome entre aspas; a raiz do drive e a rede', () => {
	assert.strictEqual(comandoDeAbrir('Win', '//srv/VFX/OS BONS, OS MAUS'), 'explorer "\\\\srv\\VFX\\OS BONS, OS MAUS"');
	assert.strictEqual(comandoDeAbrir('Win', '//srv/VFX/A & B #1/100% FLU'), 'explorer "\\\\srv\\VFX\\A & B #1\\100% FLU"');
	assert.strictEqual(comandoDeAbrir('Win', '//srv/VFX'), 'explorer "\\\\srv\\VFX"');
	// "L:\" com a aspa depois da barra: a barra escaparia a aspa que fecha
	assert.strictEqual(comandoDeAbrir('Win', 'L:/'), 'explorer L:\\');
});

test('Windows: o fsName já vem decodificado (um %20 de verdade no nome fica)', () => {
	const host = novoHost({ os: 'Win' });

	host.addFolder('L:/50%20');
	host.eval("resolveMacVolumePath = function () { return { fsName: 'L:/50%20' }; }; openFolder('L:/50%20')");
	assert.strictEqual(host.calls[0], 'explorer "L:\\50%20"');
});

test('Mac: aspas simples, com %, $ e apóstrofo no nome', () => {
	assert.strictEqual(comandoDeAbrir('Mac', "/Volumes/VFX/KE$HA D'AVILA/100% FLU"), "open '/Volumes/VFX/KE$HA D'\\''AVILA/100% FLU'");
});

[['Mac', '/Volumes/VFX/100% FLU'], ['Win', '\\\\srv\\VFX\\100% FLU']].forEach(([sistema, folder]) => {
	test(sistema + ': o conversor abre a pasta com % no nome', () => {
		const host = novoHost({ os: sistema });

		host.addFolder(folder);

		const res = host.run('openConvertedPath', { text: folder });

		assert.ok(res.ok, res.error);
		assert.strictEqual(res.data.exact, true);
		assert.strictEqual(host.run('openConvertedPath', { text: folder + '/NAO EXISTE' }).data.exact, false);
	});
});

// a pasta do último output (a barra, o conversor) e a pasta do template (A FORMA): o fsName já vem decodificado, e um
// '%' no nome (solto, ou seguido de dois dígitos) não pode quebrar nem trocar o nome
[['Mac', '/Volumes/VFX/OUT/100% FLU'], ['Win', '//srv/VFX/OUT/100% FLU'], ['Mac', '/Volumes/VFX/OUT/PROMO%41'], ['Win', '//srv/VFX/OUT/PROMO%41']].forEach(([sistema, folder]) => {
	test(sistema + ': a pasta do último output (' + folder.replace(/.*\//, '') + ') sai como é', () => {
		const host = novoHost({ os: sistema });

		host.addFolder(folder);
		host.eval('getLastOutputFile = function () { return new File({ fsName: ' + JSON.stringify(folder + '/final.mov') + ' }); };');

		const res = host.run('lastOutputFolder', {});

		assert.ok(res.ok, res.error);
		assert.strictEqual(res.data.path, new host.ctx.Folder({ fsName: folder }).fsName);
	});

	test(sistema + ': a pasta do template (' + folder.replace(/.*\//, '') + ') sai como é', () => {
		const host = novoHost({ os: sistema });
		const aep = folder + '/TARJA.aep';

		host.addFile(aep, 'aep');

		const res = host.run('templateInfo', { uri: new host.ctx.File({ fsName: aep }).absoluteURI });

		assert.ok(res.ok, res.error);
		assert.strictEqual(res.data.folder, new host.ctx.Folder({ fsName: folder }).fsName);
	});
});

// ---------------------------------------------------------------
console.log('\nO CONFEITEIRO numa pasta com símbolos (confeiteiro.jsx)');
// ---------------------------------------------------------------

[['Mac', '/Volumes/VFX/T/100% FLU'], ['Win', '//srv/VFX/T/100% FLU'], ['Mac', '/Volumes/VFX/T/C# A&B'], ['Win', '//srv/VFX/T/C# A&B']].forEach(([sistema, folder]) => {
	test(sistema + ': salvar o template em ' + folder + ' grava o .aet e a configuração', () => {
		const host = novoHost({ os: sistema });
		const name = folder.replace(/.*\//, '');

		host.addFolder(folder);
		host.saveDlg = folder + '/' + name + '.aet';
		host.eval('padConfeiteiroComp = function () { return { name: "COMP", comment: "", numLayers: 0 }; }; padConfeiteiroSaveTarget = function () { return new File("~/x"); };');

		const res = host.run('confeiteiroSave', { compId: 1, layers: [], config: { configName: 'TARJA', atracao: { name: 'X' }, outputPath: [], importPath: '~/' } });

		assert.ok(res.ok, res.error);
		assert.ok(host.has(folder + '/' + name + '.aet'), host.files().join('\n'));
		assert.ok(host.has(folder + '/' + name + '_config.json'), host.files().join('\n'));
	});
});

// ---------------------------------------------------------------
console.log('\no volume de rede já montado (acessorista.js)');
// ---------------------------------------------------------------

const MOUNT = [
	'//corp;ana@srv.x/EDIT%20IN on /Volumes/EDIT IN (smbfs, nodev, nosuid)',
	'//corp;ana@srv.x/VFX on /Volumes/VFX-1 (smbfs, nodev, nosuid)',
	'//corp;ana@srv.x/100%25%20FLU on /Volumes/100% FLU (smbfs, nodev, nosuid)'
].join('\n');

test('Mac: o compartilhamento com espaço (ou %) no nome é reconhecido', () => {
	const host = novoHost({ os: 'Mac', sys: (line) => (/mount$/.test(line) ? MOUNT : '') });

	assert.strictEqual(host.eval("psMountedSharePath('srv.x', 'EDIT IN')"), '/Volumes/EDIT IN');
	assert.strictEqual(host.eval("psMountedSharePath('srv.x', '100% FLU')"), '/Volumes/100% FLU');
	assert.strictEqual(host.eval("psMountedSharePath('srv.x', 'vfx')"), '/Volumes/VFX-1');
	assert.strictEqual(host.eval("psMountedSharePath('srv.x', 'IN')"), '');
	// montado à mão: abre, sem o aviso do nome que o padeiro não monta
	assert.strictEqual(host.eval("psMountShare('srv.x', 'EDIT IN')"), '/Volumes/EDIT IN');
});

// ---------------------------------------------------------------
console.log('\no painel (util.js, keys.js, bar.js e as páginas)');
// ---------------------------------------------------------------

const PLATAFORMAS = { Mac: 'MacIntel', Win: 'Win32' };

// uma página: os scripts do painel com o navegador de mentira. location: { pathname, host }
function pagina(sistema, files, extra) {
	const listeners = {};
	const ctx = vm.createContext(Object.assign({
		console, setTimeout, clearTimeout, Promise, URL,
		localStorage: { getItem: () => null, setItem() { }, removeItem() { } },
		document: { write() { }, addEventListener(type, fn) { (listeners[type] = listeners[type] || []).push(fn); }, querySelector: () => null, querySelectorAll: () => [], documentElement: {} },
		location: { search: '', href: '', pathname: '/x/index.html', host: '' },
		navigator: { platform: PLATAFORMAS[sistema], userAgent: sistema }
	}, extra || {}));

	vm.runInContext('var window = this; window.addEventListener = function () { };', ctx);
	// o util.js e o bar.js usam o PAD_BRIDGE: nas páginas o bridge.js vem antes (bar.html), então aqui também
	['bridge.js'].concat(files).forEach((f) => vm.runInContext(readSource(path.join(CLIENT, 'js', f)), ctx, { filename: f }));
	// o bridge.js cria o PAD_NODE de verdade; o do teste (disco de mentira) volta no lugar dele
	if (extra && extra.PAD_NODE) ctx.PAD_NODE = extra.PAD_NODE;

	return ctx;
}

test('a pasta de ícones com #, &, vírgula, % e acento no caminho (Mac, drive e rede)', () => {
	[
		['Mac', '/Volumes/VFX/C%23%20A%26B%2C%20100%25%20A%C3%87%C3%83O/client/bar.html', '', '/Volumes/VFX/C# A&B, 100% AÇÃO/client/icons'],
		['Win', '/L:/C%23%20A%26B/client/bar.html', '', 'L:/C# A&B/client/icons'],
		['Win', '/VFX/A%2CB/client/bar.html', 'srv', '//srv/VFX/A,B/client/icons'],
		// o navegador também aceita estes sem codificar
		['Mac', '/Volumes/VFX/A&B,C/client/bar.html', '', '/Volumes/VFX/A&B,C/client/icons']
	].forEach(([sistema, pathname, host, expected]) => {
		const read = [];
		const ctx = pagina(sistema, ['util.js'], {
			location: { search: '', href: '', pathname, host },
			PAD_NODE: { fs: { readFileSync: () => '[]', promises: { readdir(dir) { read.push(dir); return Promise.resolve([]); } } }, available: () => true, require: () => null }
		});

		try {
			ctx.PAD_UTIL.iconLibrary();
		} catch (err) { }
		assert.strictEqual(read[0], expected);
	});
});

SISTEMAS.forEach((sistema) => {
	test(sistema + ': o atalho do botão principal entra uma vez na dica, com o nome do PAD_KEYS', () => {
		const ctx = pagina(sistema, ['keys.js']);

		['index.html', 'light.html', 'productions.html'].forEach((page) => {
			assert.ok(!/Ctrl\/Cmd/.test(readSource(path.join(CLIENT, page))), page + ' tem o atalho fixo no HTML');
		});

		const title = (readSource(path.join(CLIENT, 'light.html')).match(/<button[^>]*id="lt-go"[^>]*>/)[0].match(/title="([^"]*)"/) || [])[1] || '';
		const button = { title, getClientRects: () => [1], hasAttribute: () => false };

		ctx.PAD_KEYS.primary(button);
		assert.strictEqual(button.title, ctx.PAD_KEYS.modLabel + '+Enter');
	});

	test(sistema + ': o CEP recebe o Enter do teclado principal e o do numérico, com e sem o Ctrl', () => {
		let keys = null;

		pagina(sistema, ['keys.js'], { __adobe_cep__: { registerKeyEventsInterest(json) { keys = JSON.parse(json); } } });

		// kVK_Return (36) e kVK_ANSI_KeypadEnter (76); no Windows os dois são o VK_RETURN (13)
		(sistema === 'Mac' ? [36, 76] : [13]).forEach((code) => {
			const mine = keys.filter((k) => k.keyCode === code);

			assert.ok(mine.some((k) => !k.ctrlKey && !k.metaKey && !k.shiftKey), 'sem o Enter ' + code);
			assert.ok(mine.some((k) => k.ctrlKey), 'sem o Ctrl+Enter ' + code);
			if (sistema === 'Mac') assert.ok(mine.some((k) => k.metaKey), 'sem o Cmd+Enter ' + code);
		});
	});

	test(sistema + ': o caminho das preferências do After no aviso de sem rede', () => {
		const ctx = pagina(sistema, ['util.js']);
		const text = ctx.PAD_UTIL.semRede('PAD_012');

		assert.ok(/^#PAD_012 - sem acesso a rede/.test(text), text);
		assert.strictEqual(/em After Effects > Settings > Scripting/.test(text), sistema === 'Mac', text);
		assert.strictEqual(/em Edit > Preferences > Scripting/.test(text), sistema === 'Win', text);
		assert.ok(!/Edit > Preferences/.test(readSource(path.join(CLIENT, 'js/bar.js'))), 'bar.js tem o caminho fixo');
	});
});

// ---------------------------------------------------------------
console.log('\no CSS no Chromium 88 (o After Effects 2022)');
// ---------------------------------------------------------------

// o que entrou no Chromium depois do 88 e muda o que se vê. o accent-color (93) fica de fora: sem ele, a caixa de marcar
// tem o azul do sistema, e só
const CSS_NOVO = {
	'color-mix()': /color-mix\(/, ':has()': /:has\(/, 'dvh/svh/lvh': /[0-9](d|s|l)v(h|w|min|max)\b/, '@container': /@container/, '@layer': /@layer/,
	'oklch()/lab()': /\b(oklch|oklab|lch|lab|hwb)\(/, 'light-dark()': /light-dark\(/, 'overflow: clip': /[\s;{]overflow(-[xy])?:\s*clip/,
	'translate/rotate/scale soltos': /^\s*(translate|rotate|scale):/m, 'text-wrap': /text-wrap:/, '@media (width >= …)': /@media[^{]*[<>]=?/
};

test('nenhuma folha de estilo depende de recurso mais novo que o Chromium 88', () => {
	const found = [];

	fs.readdirSync(path.join(CLIENT, 'css')).filter((f) => /\.css$/.test(f)).forEach((file) => {
		const css = readSource(path.join(CLIENT, 'css', file)).replace(/\/\*[\s\S]*?\*\//g, '');

		Object.keys(CSS_NOVO).forEach((name) => {
			if (CSS_NOVO[name].test(css)) found.push(file + ': ' + name);
		});

		// scrollbar-gutter (94): cada um com a barra sempre à vista num @supports not, no lugar do espaço guardado
		const gutters = (css.match(/^\s*scrollbar-gutter:/gm) || []).length;
		const fallbacks = (css.split('@supports not (scrollbar-gutter: stable)').slice(1).join('').match(/^    (overflow-y: scroll|padding-right: \d+px);/gm) || []).length;

		if (fallbacks < gutters) found.push(file + ': scrollbar-gutter sem plano B');
	});
	assert.deepStrictEqual(found, []);
});

// ---------------------------------------------------------------
console.log('\nos instaladores de desenvolvimento');
// ---------------------------------------------------------------

// roda o install-mac.sh numa casa de mentira, com o defaults trocado → o que ficou no shared_config.txt
function installMac(files) {
	const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pad-instalador-'));
	const root = path.join(tmp, "PADEIRO D'AVILA");

	fs.mkdirSync(path.join(root, 'extension/scripts'), { recursive: true });
	fs.mkdirSync(path.join(tmp, 'bin'));
	fs.mkdirSync(path.join(tmp, 'home'));
	fs.writeFileSync(path.join(tmp, 'bin/defaults'), '#!/bin/sh\n', { mode: 0o755 });
	fs.copyFileSync(path.join(__dirname, 'install-mac.sh'), path.join(root, 'extension/scripts/install-mac.sh'));
	files.forEach((f) => fs.writeFileSync(path.join(root, f), '{}'));

	try {
		childProcess.execFileSync('bash', [path.join(root, 'extension/scripts/install-mac.sh')], { env: { HOME: path.join(tmp, 'home'), PATH: path.join(tmp, 'bin') + ':' + process.env.PATH }, stdio: 'pipe' });

		const pointer = path.join(tmp, 'home/Library/Application Support/O PADEIRO script/shared_config.txt');

		return fs.existsSync(pointer) ? path.basename(fs.readFileSync(pointer, 'utf8')) : '';
	} finally {
		fs.rmSync(tmp, { recursive: true, force: true });
	}
}

if (process.platform !== 'win32') {
	test('install-mac.sh: aponta o O_PADEIRO_GLOBAL_config.json; o nome antigo, só sem ele', () => {
		assert.strictEqual(installMac(['O_PADEIRO_GLOBAL_config.json', 'O_PADEIRO_config.json']), 'O_PADEIRO_GLOBAL_config.json');
		assert.strictEqual(installMac(['O_PADEIRO_config.json']), 'O_PADEIRO_config.json');
		assert.strictEqual(installMac([]), '');
	});
}

test('install-win.ps1: o nome novo do arquivo e o caminho de rede sem o prefixo do provedor (só lido, não rodado)', () => {
	const ps = readSource(path.join(__dirname, 'install-win.ps1'));

	assert.ok(/\(Resolve-Path [^\n]*\)\.ProviderPath/.test(ps) && !/\(Resolve-Path [^\n]*\)\.Path\b/.test(ps), 'Resolve-Path sem o ProviderPath');
	assert.ok(/O_PADEIRO_GLOBAL_config\.json/.test(ps), 'sem o nome de agora');
});

console.log('\n' + passed + ' ok, ' + failed + ' com falha');
process.exit(failed ? 1 : 0);
