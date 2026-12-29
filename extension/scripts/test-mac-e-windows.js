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
  pasta do sistema (nunca conta como instalada); nos dois sistemas, a de mesmo nome que é outra fonte;
- abrir pasta: vírgula, '&' e '%' no nome, a raiz de um drive e o caminho de rede; e o conversor com '%' no nome;
- O PROJETISTA (plano, criar, salvar, listar) e a pasta de fontes do projeto numa pasta 'A%20B', com e sem a 'A B' ao lado;
- O CONFEITEIRO numa pasta com '%', '&' e '#', também por cima de um template que já existe; e a pergunta quando o X.aet
  e o X.aep dividem a configuração e o preview;
- o volume de rede já montado: o nome com espaço, acento ou ' on ', e o servidor pelo nome curto, completo ou IP;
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
// rawName: o File.name sem a codificação (não se sabe se é assim em todo After)
function novoHost({ os: system, sys, rawName }) {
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
		get name() { return rawName ? this.displayName : encode(this.displayName); }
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
		get modified() { return this.exists ? new Date(1000) : null; }
		get created() { return new Date(1000); }
		remove() { return disk.delete(key(this._path)); }
		toString() { return this.absoluteURI; }
	}

	class FileItem extends Item {
		open(mode) {
			if (mode === 'w') add(this._path, false).text = '';
			else if (!this.exists) return false;
			this._open = true;
			this._at = 0;

			return true;
		}
		read(n) {
			const text = this._open ? disk.get(key(this._path)).text.slice(this._at, n === undefined ? undefined : this._at + n) : '';

			this._at += text.length;

			return text;
		}
		seek(at) { this._at = at; return true; }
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
		// leva o que está dentro junto
		rename(name) {
			const from = key(this._path);
			const target = parentOf(this._path).replace(/\/$/, '') + '/' + name;

			if (!this.exists || disk.has(key(target))) return false;
			[...disk.values()].filter((d) => key(d.path) === from || key(d.path).indexOf(from + '/') === 0).forEach((d) => {
				disk.delete(key(d.path));
				d.path = target + d.path.slice(this._path.length);
				disk.set(key(d.path), d);
			});
			this._path = target;

			return true;
		}
		// mask: com o * e o ?, sobre o nome como está no disco
		getFiles(mask) {
			const me = key(this._path);
			const shape = typeof mask === 'string' ? new RegExp('^' + mask.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.') + '$', 'i') : /^/;

			return [...disk.values()].filter((d) => parentOf(d.path) && key(parentOf(d.path)) === me && shape.test(d.path.replace(/.*\//, '')))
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

// um PowerShell de mentira: cada CopyHere de um arquivo que existe põe a fonte na pasta do usuário. com outra de mesmo nome
// lá, guarda ao lado com um número (Bold_0.ttf) ou, com swap, troca
function powershell(sent, refuse, swap) {
	return function (line, host) {
		const m = line.match(/-File "([^"]+)"/);

		if (!m) return '';

		host.text(m[1]).split('\r\n').forEach((l) => {
			if (!/CopyHere/.test(l)) return;

			const from = powershellStrings(l)[0].replace(/\\/g, '/');

			sent.push(from);
			if (!host.has(from) || (refuse && refuse.test(from))) return;

			const to = FONTES_DO_USUARIO + from.replace(/.*\//, '');

			host.addFile(host.has(to) && !swap ? to.replace(/(\.[^.]*)$/, '_0$1') : to, host.text(from));
		});

		return '';
	};
}

// um .ttf de mentira: só a tabela 'name', com o nome PostScript (nameID 6) do Mac e do Windows; version muda o tamanho
function ttf(postScript, version) {
	const u16 = (n) => String.fromCharCode(n >> 8 & 255, n & 255);
	const u32 = (n) => u16(n >>> 16) + u16(n);
	const wide = postScript.replace(/./g, '\0$&');
	const record = (platform, id, length, at) => u16(platform) + u16(platform === 3 ? 1 : 0) + u16(0) + u16(id) + u16(length) + u16(at);
	const name = u16(0) + u16(3) + u16(6 + 36) + record(1, 4, 5, 0) + record(1, 6, postScript.length, 5) + record(3, 6, wide.length, 5 + postScript.length) + 'cheio' + postScript + wide;

	return '\0\x01\0\0' + u16(2) + '\0'.repeat(6) + 'head' + u32(0) + u32(44) + u32(2) + 'name' + u32(0) + u32(46) + u32(name.length) + 'hh' + name + 'v'.repeat(version || 0);
}

// as fontes que faltam no projeto aberto (nomes PostScript)
function faltam(host, names) {
	host.project.usedFonts = names.map((n) => ({ font: { postScriptName: n, isSubstitute: true } })).concat({ font: { postScriptName: 'Presente', isSubstitute: false } });
}

// files e installed: caminhos, ou [caminho, conteúdo]; missing: as que faltam no projeto
function instalar(files, installed, refuse, swap, missing) {
	const sent = [];
	const host = novoHost({ os: 'Win', sys: powershell(sent, refuse, swap) });

	faltam(host, missing || []);
	files.concat(installed || []).forEach((f) => host.addFile(...[].concat(f)));
	relogio(host); // a espera pela fonte recusada não para o teste

	const res = host.run('fontsInstall', { from: 'files', files: files.map((f) => [].concat(f)[0]) });

	assert.ok(res.ok, res.error);

	return { data: res.data, notes: res.notes || [], sent, host };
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

test('o nome da fonte com aspa no Write-Host e o BOM no script: o PowerShell lê os acentos', () => {
	let script = '';
	const host = novoHost({ os: 'Win', sys(line, h) {
		const m = line.match(/-File "([^"]+)"/);

		if (m) script = h.text(m[1]);
	} });

	host.addFile("//srv/F/D’ÁVILA'S.ttf");
	host.run('fontsInstall', { from: 'files', files: ["//srv/F/D’ÁVILA'S.ttf"] });
	assert.strictEqual(script[0], '\uFEFF', 'sem o BOM');

	const line = script.split('\r\n').filter((l) => /instalando/.test(l))[0];

	assert.deepStrictEqual(powershellStrings(line), ["> instalando D’ÁVILA'S.ttf..."]);
});

test('a fonte com %20 de verdade no nome é achada depois de instalada', () => {
	const { data } = instalar(['//srv/F/fonte%20negrito.ttf', '//srv/F/100% A.ttf', '//srv/F/x%41.ttf']);

	assert.deepStrictEqual([data.installed, data.unconfirmed], [3, []]);
	assert.strictEqual(instalar(['//srv/F/fonte%20negrito.ttf'], [FONTES_DO_USUARIO + 'fonte%20negrito.ttf']).data.already, 1);
});

test('Windows: o Bold.ttf de outra família que falta no projeto vai, e o de antes fica', () => {
	const { data, sent, notes, host } = instalar([['//srv/F/Bold.ttf', ttf('Nova-Bold')]], [[FONTES_DO_USUARIO + 'Bold.ttf', 'outra']], null, false, ['Nova-Bold']);

	assert.strictEqual(sent.length, 1);
	assert.deepStrictEqual([data.installed, data.already, data.unconfirmed], [1, 0, []]);
	assert.strictEqual(host.text(FONTES_DO_USUARIO + 'Bold.ttf'), 'outra');
	assert.ok(!notes.some((n) => /trocou/.test(n)), notes.join('\n'));

	// de novo: já está, com o número no nome
	const again = host.run('fontsInstall', { from: 'files', files: ['//srv/F/Bold.ttf'] }).data;

	assert.deepStrictEqual([again.installed, again.already, sent.length], [0, 1, 1]);
});

SISTEMAS.forEach((sistema) => {
	const pasta = sistema === 'Mac' ? '/Users/ana/Library/Fonts/' : FONTES_DO_USUARIO;
	// a: [caminho, conteúdo] do que se pede e do que o sistema já tem; ninguém falta no projeto
	const pedir = (files, installed) => {
		const host = novoHost({ os: sistema, sys: powershell([]) });

		faltam(host, []);
		files.concat(installed).forEach((f) => host.addFile(...f));
		relogio(host);

		return { host, res: host.run('fontsInstall', { from: 'files', files: files.map((f) => f[0]) }) };
	};

	test(sistema + ': dois Bold.ttf de famílias diferentes na mesma leva vão os dois; outra versão da mesma fonte, não', () => {
		const { host, res } = pedir([['/f/A/Bold.ttf', ttf('Aa-Bold')], ['/f/B/Bold.ttf', ttf('Bb-Bold', 9)], ['/f/C/Bold.ttf', ttf('Aa-Bold', 5)]], []);

		assert.deepStrictEqual([res.data.installed, res.data.already, res.data.others], [2, 0, ['Bold.ttf']]);
		assert.deepStrictEqual(host.files().filter((f) => f.indexOf(pasta) === 0).map(host.text).sort(), [ttf('Aa-Bold'), ttf('Bb-Bold', 9)].sort());
	});

	test(sistema + ': a de mesmo nome e outro tamanho que a do sistema não conta como já instalada, e o aviso diz', () => {
		[ttf('Nova-Bold'), 'lixo'.repeat(400), ttf('Nova-Bold').slice(0, 60)].forEach((text) => {
			const { host, res } = pedir([['/f/A/Bold.ttf', text]], [[pasta + 'Bold.ttf', 'a do sistema']]);

			assert.deepStrictEqual([res.data.installed, res.data.already, res.data.others], [0, 0, ['Bold.ttf']]);
			assert.ok(res.notes.some((n) => /não instaladas, há outra diferente.*Bold\.ttf/.test(n)), JSON.stringify(res.notes));
			assert.strictEqual(host.text(pasta + 'Bold.ttf'), 'a do sistema');
		});
	});
});

test('Windows: o Bold.ttf do projeto que o Windows recusou continua no aviso da segunda vez', () => {
	const host = novoHost({ os: 'Win', sys: powershell([], /Bold/) });

	host.addFile('//srv/F/Bold.ttf', ttf('Nova-Bold'));
	host.addFile(FONTES_DO_USUARIO + 'Bold.ttf', 'outra');
	faltam(host, ['Nova-Bold']);
	relogio(host);
	// sozinha, de novo, e junto de uma que vai
	host.addFile('//srv/F/Nova.ttf', ttf('Nova-Regular'));
	[['Bold.ttf'], ['Bold.ttf'], ['Bold.ttf', 'Nova.ttf']].forEach((names) => {
		host.ctx.pedidas = names;
		host.eval("var lista = []; for (var i = 0; i < pedidas.length; i++) lista.push(new File('//srv/F/' + pedidas[i])); var ultimo = installFontFiles(lista);");
		assert.match(host.eval('installFontsMessage(ultimo)'), /sem confirmação do Windows: Bold\.ttf/, names.join());
	});
});

test('Windows: se o sistema trocar a de mesmo nome, um aviso diz; se recusar, fica sem confirmação', () => {
	const files = [['//srv/F/Bold.ttf', ttf('Nova-Bold')]];
	const before = [[FONTES_DO_USUARIO + 'Bold.ttf', 'outra']];
	const swapped = instalar(files, before, null, true, ['Nova-Bold']);

	assert.strictEqual(swapped.data.installed, 1);
	assert.ok(swapped.notes.some((n) => /trocou.*: Bold\.ttf/.test(n)), swapped.notes.join('\n'));

	const refused = instalar(files, before, /Bold/, false, ['Nova-Bold']);

	assert.deepStrictEqual(refused.data.unconfirmed, ['Bold.ttf']);

	// nas aberturas seguintes não vai de novo, e continua sem confirmação
	for (let i = 0; i < 3; i++) assert.deepStrictEqual(refused.host.run('fontsInstall', { from: 'files', files: ['//srv/F/Bold.ttf'] }).data.unconfirmed, ['Bold.ttf']);
	assert.strictEqual(refused.sent.length, 1);
});

test('Windows: dois Bold.ttf que faltam não ficam se trocando', () => {
	const files = ['//srv/A/Bold.ttf', '//srv/B/Bold.ttf'];
	const { sent, host } = instalar([[files[0], ttf('Uma-Bold')], [files[1], ttf('Outra-Bold', 9)]], [], null, true, ['Uma-Bold', 'Outra-Bold']);

	for (let i = 0; i < 5; i++) host.run('fontsInstall', { from: 'files', files });
	assert.ok(sent.length <= 4, sent.join('\n'));
});

SISTEMAS.forEach((sistema) => {
	test(sistema + ': a de mesmo nome que não falta no projeto (outra versão) não é instalada', () => {
		const sent = [];
		const host = novoHost({ os: sistema, sys: sistema === 'Win' ? powershell(sent) : null });
		const FONTES = sistema === 'Win' ? FONTES_DO_USUARIO : '/Users/ana/Library/Fonts/';

		faltam(host, ['Falta-Regular']);
		host.addFile('//srv/F/Globo.otf', ttf('Globo-Bold'));
		host.addFile(FONTES + 'Globo.otf', ttf('Globo-Bold', 50));

		for (let i = 0; i < 3; i++) {
			const { installed, already, unconfirmed } = host.run('fontsInstall', { from: 'files', files: ['//srv/F/Globo.otf'] }).data;

			assert.deepStrictEqual([installed, already, unconfirmed], [0, 0, []]);
		}
		assert.strictEqual(sent.length, 0);
		assert.deepStrictEqual(host.files().filter((f) => f.indexOf(FONTES) === 0), [FONTES + 'Globo.otf']);
	});

	test(sistema + ': a mesma fonte em dois templates vai uma vez; recusada, não sai também como já instalada', () => {
		const files = ['//srv/A/B.ttf', '//srv/B/B.ttf'];
		const run = (refuse) => {
			const sent = [];
			const host = novoHost({ os: sistema, sys: sistema === 'Win' ? powershell(sent, refuse) : null });

			files.forEach((f) => host.addFile(f));
			relogio(host);
			if (refuse) host.eval('File.prototype.copy = function () { return false; };');

			return { data: host.run('fontsInstall', { from: 'files', files }).data, sent };
		};
		const good = run();
		const bad = run(/B/);

		assert.deepStrictEqual([good.data.installed, good.data.already], [1, 1]);
		assert.deepStrictEqual([bad.data.installed, bad.data.already, bad.data.unconfirmed.concat(bad.data.errors)], [0, 0, ['B.ttf']]);
		if (sistema === 'Win') assert.deepStrictEqual([good.sent.length, bad.sent.length], [1, 1]);
	});

	test(sistema + ': as fontes de um template numa pasta com %20 de verdade', () => {
		const root = sistema === 'Win' ? '//srv/VFX/T/A%20B' : '/Volumes/VFX/T/A%20B';
		const host = novoHost({ os: sistema, sys: sistema === 'Win' ? powershell([]) : null });

		host.addFile(root + '/FONTS/f.ttf');
		host.addFile(root + '/T.aet');
		host.ctx.uri = new host.ctx.File({ fsName: root + '/T.aet' }).absoluteURI;
		assert.strictEqual(host.eval('padTemplateFontsFolder(uri).exists'), true);

		host.ctx.raiz = root;
		host.eval('padRequireNetwork = function () { }; padMetaRead = function () { return {}; }; padTemplatesList = function () { return [{ path: raiz }]; };');

		const { notes } = host.run('fontsInstall', { from: 'project' });

		assert.ok(notes.indexOf('fontes instaladas: 1') >= 0, notes.join('\n'));
	});
});

test('Mac: o Bold.ttf de outra família entra ao lado (Bold_2.ttf), sem tocar no de antes; o igual não vai de novo', () => {
	const host = novoHost({ os: 'Mac' });
	const FONTES = '/Users/ana/Library/Fonts/';
	const run = () => host.run('fontsInstall', { from: 'files', files: ['/Volumes/F/Bold.ttf', '/Volumes/F/nova%20.ttf'] }).data;

	faltam(host, ['Nova-Bold']);
	host.addFile('/Volumes/F/Bold.ttf', ttf('Nova-Bold'));
	host.addFile('/Volumes/F/nova%20.ttf', 'nova');
	host.addFile(FONTES + 'Bold.ttf', 'outra');

	const first = run();

	assert.deepStrictEqual([first.installed, first.already, first.errors], [2, 0, []]);
	assert.strictEqual(host.text(FONTES + 'Bold.ttf'), 'outra');
	assert.strictEqual(host.text(FONTES + 'Bold_2.ttf'), ttf('Nova-Bold'));
	assert.ok(host.has(FONTES + 'nova%20.ttf'));
	assert.deepStrictEqual([run().installed, run().already], [0, 2]);

	// a de antes saiu: a Bold_2 continua valendo
	new host.ctx.File(FONTES + 'Bold.ttf').remove();
	assert.deepStrictEqual([run().installed, run().already], [0, 2]);
});

console.log('\ncopiar as fontes e criar a pasta na rede (fonts lib.js, disco.js)');

// create: 'atrasa' (diz que criou e a pasta só aparece depois) ou 'mente' (diz que criou e não criou)
['ok', 'atrasa', 'mente'].forEach((create) => {
	['/Volumes/VFX/P', '/Volumes/VFX/A%20B'].forEach((root) => {
		test('Mac: as fontes copiadas para ' + root + '/FONTS, quando criar a pasta ' + create, () => {
			const host = novoHost({ os: 'Mac', sys(line, h) {
				const m = line.match(/mkdir -p '([^']+)'/);

				if (m && create === 'mente') h.addFolder(m[1]);
			} });

			host.addFolder(root);
			host.addFile('/f/A%20.ttf');
			host.ctx.fonte = '/f/A%2520.ttf';
			host.ctx.nasce = () => { if (create === 'atrasa') host.addFolder(root + '/FONTS'); };
			host.eval('getProjectFonts = function () { return [{ name: "A", location: fonte }]; }; $.sleep = nasce; var PADX_alerts = [];' +
				'var copyBefore = File.prototype.copy; File.prototype.copy = function (to) { return new File(to).parent.exists && copyBefore.call(this, to); };' +
				(create === 'ok' ? '' : 'Folder.prototype.create = function () { return true; };'));
			host.ctx.destino = root + '/FONTS';

			assert.strictEqual(host.eval('fontCopyTo(destino)'), root + '/FONTS');
			assert.deepStrictEqual(host.files().filter((f) => /FONTS/.test(f)), [root + '/FONTS/A%20.ttf']);
			assert.strictEqual(host.ctx.PADX_alerts.length, 0);
		});
	});
});

// os nomes que já quebraram: criar, esperar, o mkdir (plano B) e a pasta levada pronta (plano C)
['A & B', 'PROMO #1', '100% FLU', 'AÇÃO', 'A%20B'].forEach((name) => SISTEMAS.forEach((sistema) => {
	test(sistema + ': o padEnsureFolder cria "' + name + '" dentro de "' + name + '", sem outra ao lado, também pelos planos B e C', () => (/%20/.test(name) ? [false] : [false, true]).forEach((rawName) => {
		const top = sistema === 'Mac' ? '/Volumes/VFX/P' : '//srv/VFX/P';
		const folder = top + '/' + name + '/SUB/' + name;

		['create', 'espera', 'mkdir', 'stage'].forEach((plan) => {
			const host = novoHost({ os: sistema, rawName, sys(line, h) {
				const paths = (line.match(sistema === 'Mac' ? /'[^']*'/g : /"[^"]*"/g) || []).map((p) => p.slice(1, -1));

				if (plan === 'mkdir' && /mkdir/.test(line)) h.addFolder(paths[0]);
				if (plan === 'stage' && /mv -n|c move/.test(line)) { assert.ok(h.has(paths[0]), line); h.addFolder(paths[1]); }
			} });

			host.addFolder(top + '/' + name); // com o %20, é a que existe que diz a leitura
			host.ctx.pasta = folder;
			relogio(host);
			// na rede, o create recusa; na pasta temporária, cria
			if (plan === 'espera') {
				host.ctx.nasce = () => host.addFolder(folder);
				host.eval('Folder.prototype.create = function () { return true; }; $.sleep = nasce;');
			} else if (plan !== 'create') host.eval('var createBefore = Folder.prototype.create; Folder.prototype.create = function () { return /VFX/.test(this.fsName) ? false : createBefore.call(this); };');

			assert.strictEqual(host.eval('padEnsureFolder(pasta).exists'), true, plan);
			if (plan === 'espera') assert.strictEqual(host.calls.length, 0, 'não esperou: ' + host.calls.join());
			assert.deepStrictEqual([...host.disk.values()].map((d) => d.path).filter((p) => p.indexOf(top + '/') === 0).sort((a, b) => a.length - b.length),
				[top + '/' + name, top + '/' + name + '/SUB', folder], plan);
		});
	}));
}));

// o relógio do host na mão: o sleep é que anda. → { slept } (ms parados)
function relogio(host) {
	const clock = { slept: 0 };

	host.ctx.agora = 0;
	host.ctx.$.sleep = (ms) => { clock.slept += ms; host.ctx.agora += ms; };
	host.eval('var DateBefore = Date; Date = function (at) { return new DateBefore(arguments.length ? at : agora); };');

	return clock;
}

test('10 templates sem nenhuma confirmação: uma espera só, de 2 s, e um aviso com 3 nomes', () => {
	const host = novoHost({ os: 'Win' });
	const list = [];

	for (let i = 0; i < 10; i++) {
		host.addFile('//srv/VFX/T' + i + '/FONTS/f' + i + '.ttf');
		list.push({ path: '//srv/VFX/T' + i });
	}
	host.addFolder('//srv/VFX/SEM/FONTS'); // uma pasta sem fontes não impede as outras
	list.unshift({ path: '//srv/VFX/SEM' });
	host.ctx.lista = JSON.stringify(list);
	host.eval('padRequireNetwork = function () { }; padMetaRead = function () { return {}; }; padTemplatesList = function () { return JSON.parse(lista); };');

	const clock = relogio(host);
	const res = host.run('fontsInstall', { from: 'project' });

	assert.ok(res.ok, res.error);
	assert.ok(clock.slept >= 1750 && clock.slept <= 2000, 'parado ' + clock.slept + ' ms');
	assert.strictEqual(host.calls.filter((c) => /powershell/.test(c)).length, 1);

	const notes = res.notes.filter((n) => /^fontes instaladas/.test(n));

	assert.deepStrictEqual(notes, ['fontes instaladas: 0 · enviadas, sem confirmação do Windows: f0.ttf, f1.ttf, f2.ttf e mais 7 (confira na pasta Fontes)']);
});

// ---------------------------------------------------------------
console.log('\ncoletar e salvar: os nomes e a rede que recusa (coletar.jsx, project.jsx, disco.js)');
// ---------------------------------------------------------------

// um projeto com uma sequência de 3 quadros importada; → o host pronto para o coletar
function comSequencia(sistema, name, rawName) {
	const host = novoHost({ os: sistema, rawName });
	const first = '/f/' + name + '/' + name + '_0001.png';
	const { FootageItem, File: HostFile } = host.ctx;

	['1', '2', '3'].forEach((n) => host.addFile(first.replace('0001', '000' + n), 'quadro ' + n));

	const file = new HostFile({ fsName: first });
	const item = Object.assign(Object.create(FootageItem.prototype), {
		id: 1, name, file, duration: 3, frameRate: 1, hasVideo: true, mainSource: { isStill: false, file },
		replaceWithSequence(f) { this.file = f; }, replace(f) { this.file = f; }
	});

	host.project.numItems = 1;
	host.project.item = host.project.itemByID = () => item;
	host.eval("padMetaRead = function () { return {}; }; padEditorsNote = function () { return false; }; getProjectFonts = function () { return []; }; padXmpGet = function () { return ''; };");
	host.item = item;

	return host;
}

function coletar(host, base) {
	const begin = host.run('coletarBegin', { path: base });

	if (!begin.ok) return { begin };

	const { coleta } = begin.data;
	let step;

	for (let ids = begin.data.ids, n = 0; ids.length && n < 50; ids = step.data.resta, n++) {
		step = host.run('coletarStep', { coleta, ids });
		assert.ok(step.ok, step.error);
	}

	return { begin, step, end: host.run('coletarEnd', Object.assign({ coleta }, step.data)) };
}

const PASTA_DO_TRABALHO = { Mac: '/Volumes/VFX/PROMO/ATR', Win: '//srv/VFX/PROMO/ATR' };

['FOGO & FUMAÇA', 'TAKE #2', '100% FLU'].forEach((name) => SISTEMAS.forEach((sistema) => {
	test(sistema + ': o coletar copia a sequência "' + name + '" inteira e religa nela', () => [false, true].forEach((rawName) => {
		const host = comSequencia(sistema, name, rawName);
		const base = PASTA_DO_TRABALHO[sistema];

		host.addFolder(base);

		const { step } = coletar(host, base);
		const copied = host.files().filter((f) => f.indexOf(base) === 0 && /\.png$/.test(f)).sort();

		assert.deepStrictEqual([step.data.sequences, step.data.skipped], [1, []]);
		assert.deepStrictEqual(copied.map((f) => f.replace(/.*\//, '')), ['1', '2', '3'].map((n) => name + '_000' + n + '.png'));
		assert.strictEqual(copied[0].split('/').slice(-2)[0], name);
		assert.strictEqual(host.item.file.fsName.replace(/\\/g, '/'), copied[0]);
	}));
}));

SISTEMAS.forEach((sistema) => test(sistema + ': o coletar com o caminho já codificado usa a pasta que existe, sem uma vazia ao lado', () => {
	const host = comSequencia(sistema, 'TAKE', false);
	const top = PASTA_DO_TRABALHO[sistema].replace(/\/ATR$/, '');

	host.addFolder(top + '/MEU PROJETO');
	assert.deepStrictEqual(coletar(host, top + '/MEU%20PROJETO').step.data.skipped, []);
	assert.deepStrictEqual(new host.ctx.Folder(top).getFiles().map((f) => f.fsName.replace(/\\/g, '/')), [top + '/MEU PROJETO']);
}));

SISTEMAS.forEach((sistema) => test(sistema + ': o coletar com uma pasta "A%20B" de verdade não divide a coleta entre ela e a "A B"', () => {
	const host = comSequencia(sistema, 'TAKE', false);
	const top = PASTA_DO_TRABALHO[sistema].replace(/\/ATR$/, '');

	host.addFolder(top + '/A%20B');

	const root = coletar(host, top + '/A%20B').begin.data.target;
	const used = host.files().filter((f) => f.indexOf(top + '/') === 0).map((f) => f.split(top + '/')[1].split('/')[0]);

	assert.deepStrictEqual([...new Set(used)], ['A%20B']); // a que existe
	assert.strictEqual(root.replace(/\\/g, '/'), top + '/A%20B');
}));

SISTEMAS.forEach((sistema) => test(sistema + ': a rede que recusa criar pastas para o coletar e o salvar por 10 s, não por minutos', () => {
	const base = PASTA_DO_TRABALHO[sistema];
	// a cópia só entra numa pasta que existe
	const recusa = 'var copyBefore = File.prototype.copy; File.prototype.copy = function (to) { return new File(to).parent.exists && copyBefore.call(this, to); }; ' +
		'var createBefore = Folder.prototype.create; Folder.prototype.create = function () { return /VFX/.test(this.fsName) ? false : createBefore.call(this); };';
	const host = comSequencia(sistema, 'TAKE', false);

	host.addFolder(base);
	host.eval(recusa + 'padMetaWrite = function () { };');

	const clock = relogio(host);
	const { begin, step } = coletar(host, base);

	assert.ok(!begin.ok || step.data.skipped.length, 'copiou para uma pasta que não existe');
	assert.ok(clock.slept > 0 && clock.slept <= 12000, 'coletar parado ' + clock.slept + ' ms');

	// outra operação tenta de novo do começo; a pasta que entretanto se pode criar é criada
	const before = clock.slept;
	const create = host.run('projectSave', { root: base + '/NOVA', atracao: 'X', what: 'Y' });

	assert.match(create.error || '', /#PAD_091/);
	assert.ok(clock.slept - before >= 9000 && clock.slept - before <= 12000, 'salvar parado ' + (clock.slept - before) + ' ms');
	host.eval('Folder.prototype.create = createBefore;');
	host.ctx.pasta = base + '/DEPOIS';
	assert.strictEqual(host.eval('padEnsureFolder(pasta).exists'), true);
}));

// ---------------------------------------------------------------
console.log('\na recusa lembrada: até onde ela vale (disco.js, render.jsx, api.jsx)');
// ---------------------------------------------------------------

const REDE = { Mac: ['/Volumes/VFX/PROMO', '/Volumes/DOIS/PROMO', '/Users/ana/LOCAL'], Win: ['//srv/VFX/PROMO', '//srv2/DOIS/PROMO', 'D:/LOCAL'] };

// a rede de mentira, com o relógio na mão: cria(caminho, ms) diz se o create funciona, mkdir(caminho, ms) se o do sistema
// funciona; lag: quanto a pasta criada demora a aparecer. host.criadas: os create pedidos na rede; host.anda(ms)
function rede(sistema, { cria, mkdir, lag }) {
	const host = novoHost({ os: sistema, sys(line, h) {
		const m = line.match(sistema === 'Mac' ? /mkdir -p '([^']+)'/ : /mkdir "([^"]+)"/);
		const path = m && m[1].replace(/\\/g, '/');

		if (path && mkdir && mkdir(path, host.ctx.agora)) h.addFolder(path);
	} });
	const waiting = [];

	host.clock = relogio(host);
	host.anda = (ms) => {
		host.ctx.agora += ms;
		waiting.filter((w) => w.at <= host.ctx.agora).forEach((w) => host.addFolder(w.path));
	};
	host.ctx.$.sleep = (ms) => { host.clock.slept += ms; host.anda(ms); };
	host.ctx.criar = (fsName) => {
		const path = fsName.replace(/\\/g, '/');

		if (!/VFX|DOIS|LOCAL/.test(path) || host.has(path)) { host.addFolder(path); return true; }
		if (!host.has(path.replace(/\/[^\/]*$/, '')) || !cria(path, host.ctx.agora)) return false;
		if (lag) waiting.push({ path, at: host.ctx.agora + lag });
		else host.addFolder(path);

		return true;
	};
	host.eval('Folder.prototype.create = function () { return criar(this.fsName); }; padMetaRead = function () { return { output: gravado }; }; padMountedPath = function (p) { return p; }; padFillDateTokens = function (t) { return t; };' +
		'getTemplateNameLayer = function () { return null; }; getPromoRename = function () { return { name: "C" }; }; padConferirProjeto = function () { }; app.project.activeItem = new CompItem();');

	const module = { templates: ['H.264'], applyTemplate() { }, set file(f) { } };

	host.project.renderQueue = { numItems: 0, items: { add: () => ({ outputModule: () => module, applyTemplate() { } }) } };
	host.render = (output) => {
		host.ctx.gravado = output;

		const res = host.run('renderQueue', {});

		assert.ok(res.ok, res.error);

		return res.data.folder.replace(/\\/g, '/');
	};
	host.existe = (path) => { host.ctx.pasta = path; return host.eval('padEnsureFolder(pasta).exists'); };

	return host;
}

SISTEMAS.forEach((sistema) => {
	const [vfx, dois, local] = REDE[sistema];

	test(sistema + ': o render recusado tenta de novo com a paciência de sempre (a rede voltou com atraso, ou só o mkdir cria)', () => {
		[{ cria: (p, t) => t > 11000, lag: 700 }, { cria: () => false, mkdir: (p, t) => t > 11000 }].forEach((net) => {
			const host = rede(sistema, net);

			host.addFolder(vfx);
			assert.notStrictEqual(host.render(vfx + '/OUT/X'), vfx + '/OUT/X');
			host.anda(3000);
			assert.strictEqual(host.render(vfx + '/OUT/X'), vfx + '/OUT/X');
		});
	});

	test(sistema + ': o output recusado não leva o vizinho para o output local, no render e n\'A FORMA', () => {
		const net = { cria: (p) => !/RUIM/.test(p), lag: 700 };
		let host = rede(sistema, net);

		host.addFolder(vfx);
		assert.notStrictEqual(host.render(vfx + '/RUIM/X'), vfx + '/RUIM/X');
		assert.strictEqual(host.render(vfx + '/BOA/X'), vfx + '/BOA/X');

		host = rede(sistema, net);
		host.addFolder(vfx);
		host.ctx.saidas = [vfx + '/RUIM/X', vfx + '/BOA/X'];
		host.eval('PADX_run = { newComps: [{ name: "C" }], newOutputs: [], guarda: null, templateData: { outputPath: saidas } };');

		const begin = host.run('queueBegin', { outputTemplate: 'H.264' });

		assert.ok(begin.ok, begin.error);
		assert.strictEqual(host.eval('PADX_run.outputs[1]').replace(/\\/g, '/'), vfx + '/BOA/X');
	});

	test(sistema + ': com o servidor inteiro fora, a recusa não vale para outro servidor nem para o disco do computador', () => {
		const host = rede(sistema, { cria: (p) => !/VFX/.test(p), lag: 700 });

		// nada do servidor existe, nem o compartilhamento
		if (sistema === 'Mac') host.addFolder('/Volumes');
		host.addFolder(dois);
		host.addFolder(local);
		assert.strictEqual(host.existe(vfx + '/A'), false);

		const before = host.clock.slept;

		assert.strictEqual(host.existe(vfx + '/B'), false);
		assert.strictEqual(host.clock.slept, before, 'o mesmo servidor não espera de novo');
		assert.strictEqual(host.existe(dois + '/A'), true);
		assert.strictEqual(host.existe(local + '/A'), true);
	});

	test(sistema + ': a recusa vale 15 s desde a primeira, sem se renovar a cada pasta', () => {
		const host = rede(sistema, { cria: () => false, mkdir: (p, t) => t > 20000 });

		host.addFolder(vfx);
		assert.strictEqual(host.existe(vfx + '/A'), false); // aos 10 s
		host.anda(8000);
		assert.strictEqual(host.existe(vfx + '/B'), false); // aos 18 s: ainda lembrada
		host.anda(8000);
		assert.strictEqual(host.existe(vfx + '/C'), true); // aos 26 s: só o mkdir cria
	});

	test(sistema + ': a recusa é da operação: outra não a herda, e a consulta no meio dos passos não a apaga', () => {
		const host = rede(sistema, { cria: () => false });

		host.addFolder(vfx);
		host.ctx.base = vfx;
		host.eval("PADX.testeBegin = PADX.testeStep = PADX.outraStep = function (a) { return padEnsureFolder(base + '/' + a.name).exists; }; PADX.consulta = function () { return true; };");

		const slept = (method, name) => {
			const before = host.clock.slept;

			assert.ok(host.run(method, { name }).ok);

			return host.clock.slept - before;
		};

		assert.ok(slept('testeBegin', 'A') >= 9000);
		assert.strictEqual(slept('testeStep', 'B'), 0);
		assert.strictEqual(slept('consulta'), 0);
		assert.strictEqual(slept('testeStep', 'C'), 0);
		assert.ok(slept('testeBegin', 'D') >= 9000, 'a mesma, começada de novo, herdou a recusa');
		assert.ok(slept('outraStep', 'E') >= 9000, 'outra operação herdou a recusa');
	});
});

['10%AB', '20%DESCONTO', 'x%20y', '100% FLU'].forEach((name) => SISTEMAS.forEach((sistema) => {
	test(sistema + ': o coletar copia "' + name + '", o arquivo e a sequência', () => [true, false].forEach((still) => {
		const host = comSequencia(sistema, name, false);
		const base = PASTA_DO_TRABALHO[sistema];

		host.addFolder(base);
		if (still) host.item.mainSource.isStill = true;

		const { step } = coletar(host, base);

		assert.deepStrictEqual([step.data.files, step.data.sequences, step.data.skipped], [still ? 1 : 0, still ? 0 : 1, []]);
		host.ctx.original = '/f/' + name + '/' + name + '_0001.png';
		assert.strictEqual(host.eval('padFileDate({ fsName: original })'), 1000, 'a data do original');
		assert.ok(host.item.file.exists && host.item.file.fsName.replace(/\\/g, '/').indexOf(base) === 0, host.item.file.fsName);
	}));
}));

test('sem a pasta de fontes do projeto: a resposta tem todos os campos', () => {
	const host = novoHost({ os: 'Win' });

	host.eval("padProjectFontsFolder = function () { return ''; }");
	assert.deepStrictEqual(host.run('fontsInstall', { from: 'projectFolder' }).data, { installed: 0, already: 0, errors: [], others: [], unconfirmed: [], none: true });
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
	['L:/50%20', 'L:/x%41', '//srv/VFX/A%20B/100% FLU'].forEach((folder) => {
		assert.strictEqual(comandoDeAbrir('Win', folder), 'explorer "' + folder.replace(/\//g, '\\') + '"');
	});
	assert.strictEqual(comandoDeAbrir('Mac', '/Volumes/VFX/A%20B'), "open '/Volumes/VFX/A%20B'");
});

[['Mac', '/Volumes/VFX/A%20B'], ['Win', '\\\\srv\\VFX\\A%20B']].forEach(([sistema, folder]) => {
	test(sistema + ': o PADX.openFolder (as janelas) abre a pasta com um %20 de verdade', () => {
		const host = novoHost({ os: sistema });

		host.addFolder(folder);

		const res = host.run('openFolder', { path: folder });

		assert.ok(res.ok, res.error);
		assert.ok(host.calls[host.calls.length - 1].indexOf(folder) > 0, host.calls.join('\n'));
	});
});

test('Mac: aspas simples, com %, $ e apóstrofo no nome', () => {
	assert.strictEqual(comandoDeAbrir('Mac', "/Volumes/VFX/KE$HA D'AVILA/100% FLU"), "open '/Volumes/VFX/KE$HA D'\\''AVILA/100% FLU'");
});

[['Mac', '/Volumes/VFX/100% FLU'], ['Win', '\\\\srv\\VFX\\100% FLU'], ['Mac', '/Volumes/VFX/A%20B'], ['Win', '\\\\srv\\VFX\\A%20B']].forEach(([sistema, folder]) => {
	test(sistema + ': o conversor abre ' + folder, () => {
		const host = novoHost({ os: sistema });

		host.addFolder(folder);

		const res = host.run('openConvertedPath', { text: folder });

		assert.ok(res.ok, res.error);
		assert.strictEqual(res.data.exact, true);
		assert.strictEqual(host.run('openConvertedPath', { text: folder + '/NAO EXISTE' }).data.exact, false);
	});
});

// o endereço colado já codificado: ao pé da letra e, se não existe, decodificado
[
	['Mac', 'smb://srv/VFX/MEU%20PROJETO/A%C3%87%C3%83O', '/Volumes/VFX/MEU PROJETO/AÇÃO'],
	['Mac', '/Volumes/VFX/MEU%20PROJETO', '/Volumes/VFX/MEU PROJETO'],
	['Win', '\\\\srv\\VFX\\MEU%20PROJETO', '\\\\srv\\VFX\\MEU PROJETO']
].forEach(([sistema, text, folder]) => {
	test(sistema + ': ' + text + ' abre a pasta decodificada; se existe a de nome igual ao texto, abre essa', () => {
		const run = (method, args, literal) => {
			const host = novoHost({ os: sistema, sys: (line) => (/mount$/.test(line) ? '//ana@srv/VFX on /Volumes/VFX (smbfs)' : '') });

			host.addFolder(folder);
			if (literal) host.addFolder(literal);

			const res = host.run(method, args);

			assert.ok(res.ok, res.error);

			return { data: res.data, opened: host.calls[host.calls.length - 1] };
		};
		const inside = run('openConvertedPath', { text: text + (sistema === 'Win' ? '\\' : '/') + 'NAO EXISTE' });

		assert.strictEqual(run('openConvertedPath', { text }).data.path, folder);
		assert.strictEqual(run('openConvertedPath', { text }).data.exact, true);
		assert.deepStrictEqual([inside.data.path, inside.data.exact], [folder, false]);
		if (/^smb/.test(text)) return;

		assert.ok(run('openFolder', { path: text }).opened.indexOf(folder) > 0);
		assert.ok(run('openFolder', { path: text }, text).opened.indexOf(text) > 0);
		assert.strictEqual(run('openConvertedPath', { text }, text).data.path, text);
	});
});

[['Mac', '/Volumes/VFX/OUT/A%20B'], ['Win', '\\\\srv\\VFX\\OUT\\A%20B']].forEach(([sistema, folder]) => {
	test(sistema + ': abrir os outputs em ' + folder, () => {
		const host = novoHost({ os: sistema });

		host.addFolder(folder);
		assert.deepStrictEqual(host.run('openOutputs', { paths: [folder] }).data, { opened: 1, missing: [] });
		assert.ok(host.calls[host.calls.length - 1].indexOf(folder) > 0, host.calls.join('\n'));
	});
});

// [o que está gravado, a pasta que existe, onde sai]: o nome com %41 de verdade, e o caminho gravado já codificado
[
	['/Volumes/VFX/ARTE/OUT%41', '/Volumes/VFX/ARTE/OUT%41', '/Volumes/VFX/ARTE/OUT%41'],
	['/Volumes/VFX/ARTE%41/OUT', '/Volumes/VFX/ARTE%41', '/Volumes/VFX/ARTE%41/OUT'],
	['/Volumes/VFX/MEU%20PROJETO/OUT', '/Volumes/VFX/MEU PROJETO', '/Volumes/VFX/MEU PROJETO/OUT'],
	['/Volumes/VFX/ARTE/OUT%20NOVO', '/Volumes/VFX/ARTE', '/Volumes/VFX/ARTE/OUT NOVO']
].forEach(([saved, existing, out]) => test('o output gravado ' + saved + ' com ' + existing + ' no disco sai em ' + out + ', sem outra ao lado, e é esse o mostrado', () => {
	const host = novoHost({ os: 'Mac' });
	const files = [];
	const module = { templates: ['H.264'], applyTemplate() { }, set file(f) { files.push(f); } };

	host.addFolder(existing);
	host.ctx.gravado = saved;
	host.project.renderQueue = { numItems: 0, items: { add: () => ({ outputModule: () => module, applyTemplate() { } }) } };
	host.eval('padMetaRead = function () { return { output: gravado }; }; getTemplateNameLayer = function () { return null; }; getPromoRename = function () { return { name: "C" }; }; app.project.activeItem = new CompItem();');

	const res = host.run('renderQueue', {});

	assert.ok(res.ok, res.error);
	assert.strictEqual(res.data.local, false, res.data.warnings.join('\n'));
	assert.strictEqual(files[0].fsName, out + '/C.[fileextension]');
	assert.strictEqual(res.data.folder, out);
	assert.deepStrictEqual([...host.disk.values()].map((d) => d.path).filter((p) => /VFX\/(ARTE|MEU).*OUT/.test(p)), [out]);

	// a fila dos templates (A FORMA)
	host.ctx.modulo = module;
	host.eval('padFillDateTokens = function (t) { return t; }; PADX_run = { newComps: [{ name: "C" }], newOutputs: [], guarda: null, templateData: { outputPath: [gravado] } }; padConferirProjeto = function () { };' +
		'app.project.renderQueue.items.add = function () { return { applyTemplate: function () { }, outputModule: function () { return modulo; } }; };');

	const begin = host.run('queueBegin', { outputTemplate: 'H.264' });

	assert.ok(begin.ok, begin.error);
	assert.ok(host.run('queueStep', { index: 0 }).ok);
	assert.strictEqual(files[files.length - 1].fsName, out + '/[compName].[fileextension]');
	assert.deepStrictEqual([...host.disk.values()].map((d) => d.path).filter((p) => /VFX\/(ARTE|MEU).*OUT/.test(p)), [out]);
}));

test('o template com %20 de verdade no nome do arquivo acha a configuração e o preview', () => {
	const host = novoHost({ os: 'Mac' });
	const base = '/Volumes/VFX/T/A%20B/T%41';

	host.addFile(base + '.aet');
	host.addFile(base + '_config.json', '{"configName":"TARJA"}');
	host.addFile(base + '_preview.mp4');

	const { data } = host.run('templateInfo', { uri: new host.ctx.File({ fsName: base + '.aet' }).absoluteURI });

	assert.deepStrictEqual([data.hasConfig, data.config.configName, data.video, data.preview], [true, 'TARJA', base + '_preview.mp4', null]);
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
console.log('\nO PROJETISTA e as fontes do projeto com %XX de verdade no nome (project.jsx, fontes.jsx)');
// ---------------------------------------------------------------

// os dados do padeiro num objeto, no lugar do XMP do projeto
function comDados(host, dados) {
	host.eval('var DADOS = ' + JSON.stringify(dados || {}) + '; padMetaRead = function () { return DADOS; };' +
		'padMetaWrite = function (d) { for (var k in d) if (d[k] != null) DADOS[k] = d[k]; };');
}

const pastas = (host) => [...host.disk.values()].filter((d) => d.folder).map((d) => d.path);

SISTEMAS.forEach((sistema) => [true, false].forEach((irma) => test(sistema + ': projeto novo, salvar e listar na pasta "A%20B"' + (irma ? ', com a "A B" ao lado' : ''), () => {
	const host = novoHost({ os: sistema });
	const top = (sistema === 'Win' ? '//srv/VFX' : '/Volumes/VFX') + '/PROG';
	const root = top + '/A%20B';
	const native = (p) => new host.ctx.Folder({ fsName: p }).fsName;
	const novo = { atracao: 'FESTA', quadro: '', what: 'CHAMADA', path: root, output: top + '/OUT%41/NOVA', outputCreate: true };
	const run = (method, args) => {
		const res = host.run(method, args);

		assert.ok(res.ok, method + ': ' + res.error);

		return res.data;
	};

	host.addFolder(root);
	host.addFolder(top + '/OUT%41');
	if (irma) host.addFolder(top + '/A B/01_PROJETOS');
	comDados(host);

	const antes = pastas(host).filter((p) => p.indexOf(top + '/A B') === 0);
	const plan = run('projectPlan', novo);

	assert.deepStrictEqual([plan.root, plan.rootName, plan.rootExists], [native(root), 'A%20B', true]);

	const made = run('projectCreate', novo);

	assert.strictEqual(made.file, native(root + '/01_PROJETOS/FESTA CHAMADA.aep'));
	assert.ok(host.has(root + '/01_PROJETOS/FESTA CHAMADA.aep'), host.files().join('\n'));
	assert.ok(host.has(top + '/OUT%41/NOVA'), pastas(host).join('\n'));
	assert.deepStrictEqual([host.eval('DADOS.pasta'), host.eval('DADOS.output')], [native(root), native(top + '/OUT%41/NOVA')]);

	assert.deepStrictEqual(run('projectPlan', novo).existing.map((x) => x.name), ['FESTA CHAMADA']);
	assert.strictEqual(run('projectPlan', { ...novo, list: false }).projectsFs, native(root + '/01_PROJETOS'));
	assert.deepStrictEqual(run('projectFolders', { path: root, plain: true }).folders.map((f) => f.path).filter((p) => /PROJETOS/.test(p)), [native(root + '/01_PROJETOS')]);
	assert.deepStrictEqual(run('projectAepsExistem', { paths: [root + '/01_PROJETOS/FESTA CHAMADA.aep'] }).existem, [true]);
	assert.strictEqual(run('pastaMaisProxima', { path: root + '/NAO/EXISTE' }).path, native(root));

	run('projectSave', { atracao: 'FESTA', quadro: '', what: 'VINHETA', root: root, output: '' });
	assert.ok(host.has(root + '/01_PROJETOS/FESTA VINHETA.aep'), host.files().join('\n'));

	run('projectOpenFolder');
	assert.ok(host.calls[host.calls.length - 1].indexOf(native(root)) > 0, host.calls[host.calls.length - 1]);

	// as fontes do projeto: a pasta dele, não a "A B"
	host.addFile(root + '/02_ARQUIVOS/FONTS/x.ttf', ttf('X'));
	host.eval('app.project.usedFonts = []; app.fonts = {};');
	assert.strictEqual(run('fontsProject').projectFonts, native(root + '/02_ARQUIVOS/FONTS'));
	assert.strictEqual(host.eval('padProjectFontsFolder(true)'), native(root + '/02_ARQUIVOS/FONTS'));

	assert.deepStrictEqual(pastas(host).filter((p) => p.indexOf(top + '/A B') === 0 || /OUTA/.test(p)), antes);
})));

test('Mac: o caminho do projeto já codificado, sem a pasta de nome igual, continua a decodificada', () => {
	const host = novoHost({ os: 'Mac' });

	host.addFolder('/Volumes/VFX/MEU PROJETO');
	comDados(host);

	const res = host.run('projectCreate', { atracao: 'FESTA', what: 'X', path: '/Volumes/VFX/MEU%20PROJETO' });

	assert.ok(res.ok, res.error);
	assert.ok(host.has('/Volumes/VFX/MEU PROJETO/01_PROJETOS/FESTA X.aep'), host.files().join('\n'));
});

SISTEMAS.forEach((sistema) => test(sistema + ': o nome que o Windows não aceita: #PAD_193 antes de criar qualquer pasta; a que já existe abre', () => {
	const top = (sistema === 'Win' ? '//srv/VFX' : '/Volumes/VFX') + '/PROG';
	const host = novoHost({ os: sistema });
	const antes = () => [...host.disk.keys()].filter((p) => p.indexOf('prog') > 0).length;
	const recusa = (method, args, texto) => {
		const n = antes();
		const res = host.run(method, { atracao: 'FESTA', what: 'X', ...args });

		assert.ok(!res.ok && res.error.indexOf('#PAD_193') === 0 && res.error.indexOf(texto) > 0, method + ': ' + JSON.stringify(res));
		assert.strictEqual(antes(), n, method + ' mexeu no disco');
	};

	host.addFolder(top + '/PRN');
	host.addFile(top + '/PRN/01_PROJETOS/VELHO.aep');
	comDados(host);

	['CON', 'NUL', 'com1', 'S.O.S.', 'O QUE?'].forEach((nome) => {
		['projectPlan', 'projectCreate', 'projectSave'].forEach((method) => recusa(method, { path: top + '/' + nome + '/2026', root: top + '/' + nome + '/2026' }, '"' + nome + '"'));
	});
	recusa('projectCreate', { path: top + '/BOA', output: top + '/OUT/AUX', outputCreate: true }, '"AUX"');
	recusa('projectCreate', { path: top + '/BOA', what: 'A'.repeat(260) }, 'o limite é 255');

	// a pasta que já existe com um nome desses: o plano, a lista e o criar seguem
	const plan = host.run('projectPlan', { atracao: 'FESTA', what: 'X', path: top + '/PRN' });

	assert.deepStrictEqual([plan.ok, plan.data && plan.data.existing.map((x) => x.name)], [true, ['VELHO']], plan.error);

	const made = host.run('projectCreate', { atracao: 'FESTA', what: 'X', path: top + '/PRN' });

	assert.ok(made.ok, made.error);

	// o .aep aberto que já tem um nome desses salva onde está
	host.project.file = new host.ctx.File({ fsName: top + '/PRN/01_PROJETOS/NUL.aep' });
	assert.ok(host.run('projectSave', { atracao: 'NUL', what: '', root: top + '/PRN' }).ok);
}));

test('Windows: o .aep novo com o caminho maior que 259 caracteres: #PAD_193 antes de criar; no Mac, cria', () => {
	const cria = (sistema, n) => {
		const top = sistema === 'Win' ? '//srv/VFX/P' : '/Volumes/VFX/P';
		const host = novoHost({ os: sistema });
		const what = 'A'.repeat(n - (top + '/01_PROJETOS/F .aep').length);

		host.addFolder(top);
		comDados(host);

		const res = host.run('projectCreate', { atracao: 'F', what, path: top });

		if (!res.ok) assert.deepStrictEqual(pastas(host).filter((p) => p.indexOf(top + '/') === 0), []);

		return res.ok ? 'ok' : res.error;
	};

	assert.strictEqual(cria('Win', 259), 'ok');
	assert.ok(/^#PAD_193 .*com 260 caracteres/.test(cria('Win', 260)), cria('Win', 260));
	assert.strictEqual(cria('Mac', 262), 'ok');
});

SISTEMAS.forEach((sistema) => test(sistema + ': EM MASSA: o nome reservado (e o caminho longo, no Windows) fica com o motivo; os outros mudam', () => {
	const top = (sistema === 'Win' ? '//srv/VFX' : '/Volumes/VFX') + '/ARTE';
	const host = novoHost({ os: sistema });
	const longo = 'L'.repeat(260 - top.length - 5);

	['a', 'b', 'c'].forEach((n) => host.addFile(top + '/' + n + '.png'));
	host.addFolder(top + '/d');

	const item = (name, to, kind) => ({ id: name, dir: '', name, ext: kind ? '' : 'png', kind: kind || 'file', to });
	const res = host.run('filesRename', { path: top, items: [item('a', 'NUL'), item('b', longo), item('c', 'FINAL.'), item('d', 'FIM.', 'folder')] });

	assert.ok(res.ok, res.error);
	assert.deepStrictEqual(res.data.errors.map((e) => e.name), sistema === 'Win' ? ['a.png', 'b.png', 'd'] : ['a.png', 'd']);
	assert.ok(/reserva/.test(res.data.errors[0].error), res.data.errors[0].error);
	if (sistema === 'Win') assert.ok(/260 caracteres/.test(res.data.errors[1].error), res.data.errors[1].error);
	assert.ok(host.has(top + '/a.png') && host.has(top + '/FINAL..png') && host.has(top + '/d'), host.files().join('\n'));
}));

test('Windows: EM MASSA: a sequência com um quadro que não cabe fica inteira, com o motivo', () => {
	const top = '//srv/VFX/ARTE';
	const host = novoHost({ os: 'Win' });
	const seq = (to) => host.run('filesRename', { path: top, items: [{ id: 's', dir: '', name: 'S', ext: 'png', kind: 'seq', sep: '_', pad: 3, to }] }).data;
	const cabe = 'L'.repeat(259 - (top + '/_001.png').length);

	['001', '002'].forEach((n) => host.addFile(top + '/S_' + n + '.png'));

	const res = seq(cabe + 'L');

	assert.deepStrictEqual([res.count, res.errors.length], [0, 1]);
	assert.ok(/260 caracteres/.test(res.errors[0].error) && host.has(top + '/S_001.png') && host.has(top + '/S_002.png'), res.errors[0].error);
	assert.strictEqual(seq(cabe).count, 1);
});

SISTEMAS.forEach((sistema) => test(sistema + ': EM MASSA: o item volta ao nome que já tinha (S.O.S., CON, AUX.png), também duas renomeações depois e com a pasta de cima renomeada', () => {
	const base = (sistema === 'Win' ? '//srv/VFX' : '/Volumes/VFX') + '/ARTE';
	const host = novoHost({ os: sistema });
	let vez = 0;
	const troca = (dir, name, to, ext) => {
		const res = host.run('filesRename', { path: base, vez: String(++vez), items: [{ id: 1, dir, name, ext: ext || '', kind: ext ? 'file' : 'folder', to }] });

		assert.ok(res.ok, res.error);

		return res.data.errors.map((e) => e.error).join();
	};

	host.addFolder(base + '/D/S.O.S.');
	host.addFolder(base + '/D/OUTRA');
	host.addFile(base + '/D/AUX.png');
	assert.strictEqual(troca('D', 'S.O.S.', 'A'), '');
	assert.strictEqual(troca('D', 'AUX', 'X', 'png'), '');
	assert.strictEqual(troca('D', 'A', 'B'), '');
	assert.strictEqual(troca('', 'D', 'E'), '');
	assert.ok(/ponto/.test(troca('E', 'OUTRA', 'S.O.S.')), 'a que nunca teve o nome');
	assert.strictEqual(troca('E', 'B', 'S.O.S.'), '');
	assert.strictEqual(troca('E', 'X', 'AUX', 'png'), '');
	assert.ok(host.has(base + '/E/S.O.S.') && host.has(base + '/E/AUX.png'), host.files().join('\n'));

	// o After reiniciado: vale o registro da última renomeação
	assert.strictEqual(troca('E', 'S.O.S.', 'C'), '');
	host.eval('padFilesFeitas = [];');
	assert.strictEqual(troca('E', 'C', 'S.O.S.'), '');

	// o nome que o desfazer tirou (dado pela versão de antes, sem a regra): também era dele
	host.eval('var RECUSA = PAD_NOME_DE_PASTA.recusa; PAD_NOME_DE_PASTA.recusa = function () { return ""; };');
	assert.strictEqual(troca('E', 'OUTRA', 'FIM.'), '');
	host.eval('PAD_NOME_DE_PASTA.recusa = RECUSA; padFilesFeitas = [];');
	assert.ok(host.run('filesUndo').ok);
	assert.strictEqual(troca('E', 'OUTRA', 'FIM.'), '');
}));

test('Mac: com a rede fora, a pasta que pode existir não recebe "não pode ser criada"; e o criar não pergunta pelo .aep antes de a pasta dele existir', () => {
	const fora = novoHost({ os: 'Mac' });
	const plan = fora.run('projectPlan', { atracao: 'F', what: 'X', path: '/Volumes/VFX/PROG/S.O.S./2026' });

	assert.ok(plan.ok && !plan.data.rootExists, plan.error);

	const root = '/Volumes/VFX/PROG/FESTA';

	['projectCreate', 'projectSave'].forEach((method) => {
		const host = novoHost({ os: 'Mac' });
		const perguntas = [];

		host.addFolder(root);
		comDados(host);

		const proto = Object.getPrototypeOf(Object.getPrototypeOf(new host.ctx.File('/a')));
		const exists = Object.getOwnPropertyDescriptor(proto, 'exists').get;

		Object.defineProperty(proto, 'exists', { configurable: true, get() {
			if (/\/01_PROJETOS\//.test(this.fsName) && !host.has(root + '/01_PROJETOS')) perguntas.push(this.fsName);

			return exists.call(this);
		} });

		const res = host.run(method, { atracao: 'FESTA', what: 'X', path: root, root });

		assert.ok(res.ok, method + ': ' + res.error);
		assert.deepStrictEqual(perguntas, [], method);
	});
});

SISTEMAS.forEach((sistema) => test(sistema + ': o … 2 (mode: increment) na pasta "A%20B" fica nela, não na "A B" ao lado', () => {
	const top = (sistema === 'Win' ? '//srv/VFX' : '/Volumes/VFX') + '/PROG';
	const host = novoHost({ os: sistema });
	const novo = { atracao: 'FESTA', what: 'X', path: top + '/A%20B', mode: 'increment' };

	host.addFolder(top + '/A%20B');
	host.addFolder(top + '/A B/01_PROJETOS');
	comDados(host);

	const nomes = [1, 2, 3].map(() => {
		const res = host.run('projectCreate', novo);

		assert.ok(res.ok, res.error);

		return res.data.file.replace(/\\/g, '/').replace(top, '');
	});

	assert.deepStrictEqual(nomes, ['', ' 2', ' 3'].map((n) => '/A%20B/01_PROJETOS/FESTA X' + n + '.aep'));
}));

test('O TIPÓGRAFO: copiar as fontes para uma pasta com % ou %20 no nome', () => {
	['/Volumes/VFX/100% FLU', '/Volumes/VFX/A%20B'].forEach((folder) => {
		const host = novoHost({ os: 'Mac' });

		host.addFolder(folder);
		host.addFile('/x.ttf', ttf('X'));
		host.eval("getProjectFonts = function () { return [{ name: 'X', location: '/x.ttf' }]; }; app.project.numItems = 1;");

		const res = host.run('copyFonts', { path: folder });

		assert.ok(res.ok, res.error);
		assert.strictEqual(res.data.path, folder + '/FONTS');
		assert.ok(host.has(folder + '/FONTS/X.ttf') || host.has(folder + '/FONTS/x.ttf'), host.files().join('\n'));
	});
});

// ---------------------------------------------------------------
console.log('\nO CONFEITEIRO numa pasta com símbolos (confeiteiro.jsx)');
// ---------------------------------------------------------------

[['Mac', '/Volumes/VFX/T/100% FLU'], ['Win', '//srv/VFX/T/100% FLU'], ['Mac', '/Volumes/VFX/T/C# A&B'], ['Win', '//srv/VFX/T/C# A&B'], ['Mac', '/Volumes/VFX/T/A%20B'], ['Win', '//srv/VFX/T/A%20B']].forEach(([sistema, folder]) => {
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

		// de novo, por cima do que já existe: a configuração nova no lugar, sem sobra da troca (padArquivoDaTroca)
		const again = host.run('confeiteiroSave', { compId: 1, layers: [], config: { configName: 'OUTRA', atracao: { name: 'X' }, outputPath: [], importPath: '~/' } });

		assert.ok(again.ok, again.error);
		assert.strictEqual(JSON.parse(host.text(folder + '/' + name + '_config.json').replace(/^\uFEFF/, '')).configName, 'OUTRA');
		assert.deepStrictEqual(host.files().filter((f) => f.indexOf(folder + '/') === 0).sort(), [folder + '/' + name + '.aet', folder + '/' + name + '_config.json']);
	});
});

[['Mac', '/Volumes/VFX/T/NORMAL'], ['Win', '//srv/VFX/T/NORMAL']].forEach(([sistema, folder]) => {
	test(sistema + ': a gravação da configuração que cai no meio deixa a de antes', () => {
		const host = novoHost({ os: sistema });
		const save = (configName) => host.run('confeiteiroSave', { compId: 1, layers: [], config: { configName, atracao: { name: 'X' }, outputPath: [], importPath: '~/' } });

		host.addFolder(folder);
		host.saveDlg = folder + '/NORMAL.aet';
		host.eval('padConfeiteiroComp = function () { return { name: "COMP", comment: "", numLayers: 0 }; }; padConfeiteiroSaveTarget = function () { return new File("~/x"); };');
		assert.ok(save('ANTES').ok);
		host.eval('var writeBefore = File.prototype.write; File.prototype.write = function (t) { return writeBefore.call(this, /DEPOIS/.test(t) ? t.slice(0, 20) : t); };');

		assert.ok(/#PAD_045/.test(save('DEPOIS').error));
		assert.strictEqual(JSON.parse(host.text(folder + '/NORMAL_config.json').replace(/^\uFEFF/, '')).configName, 'ANTES');
	});
});

// a caixa de salvar pergunta "substituir?" pelo nome que ela devolve; o padeiro põe a extensão depois
[['Mac', '/Volumes/VFX/T'], ['Win', '//srv/VFX/T']].forEach(([sistema, folder]) => {
	const casos = [
		['X', 'X.aet', false, 'sem a extensão'],
		['X.aet.aet', 'X.aet', false, 'com a extensão repetida'],
		['X', '', true, 'sem a extensão, com o nome livre'],
		['X.aet', 'X.aet', true, 'com o nome que a caixa já perguntou'],
		['X.AET', 'X.aet', true, 'com a extensão em maiúsculas (o mesmo arquivo)']
	];

	casos.forEach(([devolve, existe, salva, quando]) => test(sistema + ': a caixa de salvar o template devolve ' + devolve + ' (' + quando + '): ' + (salva ? 'salva' : 'não grava por cima do ' + existe), () => {
		const host = novoHost({ os: sistema });

		host.addFolder(folder);
		if (existe) host.addFile(folder + '/' + existe, 'de antes');
		host.saveDlg = folder + '/' + devolve;
		host.eval('var COMP = { name: "COMP", comment: "MINHA", numLayers: 0 }; padConfeiteiroComp = function () { return COMP; }; padConfeiteiroSaveTarget = function () { return new File("~/x"); };');

		const save = () => host.run('confeiteiroSave', { compId: 1, layers: [], config: { configName: 'T', atracao: { name: 'X' }, outputPath: [], importPath: '~/' } });
		const res = save();

		if (!salva) {
			assert.ok(!res.ok && /^#PAD_092/.test(res.error) && res.error.indexOf(existe) > 0, JSON.stringify(res));
			assert.strictEqual(host.text(folder + '/' + existe), 'de antes');
			assert.ok(!host.has(folder + '/X_config.json'), 'gravou a configuração');
			assert.strictEqual(host.eval('COMP.comment'), 'MINHA');

			return;
		}
		assert.ok(res.ok && res.data.saved, JSON.stringify(res));
		// o template que já é o projeto aberto: salvar de novo não perde nada de ninguém
		assert.ok(save().ok, 'salvar de novo o mesmo template');
	}));
});

// o X.aet e o X.aep da mesma pasta dividem o X_config.json e o X_preview.png: salvar um pergunta antes de trocar o do outro
[['Mac', '/Volumes/VFX/T/A%20B'], ['Win', '//srv/VFX/T/A%20B']].forEach(([sistema, folder]) => {
	// files: { nome: conteúdo }; devolve: o nome que sai da janela de salvar; aberto: o projeto aberto
	function cena(files, devolve, aberto, semCaptura) {
		const host = novoHost({ os: sistema });
		const dentro = () => Object.fromEntries(host.files().filter((f) => f.indexOf(folder + '/') === 0).map((f) => [f.slice(folder.length + 1), host.text(f)]));

		host.addFolder(folder);
		if (!semCaptura) host.addFile('/tmp/novo.png', 'PREVIEW NOVO');
		Object.keys(files).forEach((f) => host.addFile(folder + '/' + f, files[f]));
		if (aberto) host.project.file = new host.ctx.File({ fsName: folder + '/' + aberto });
		host.saveDlg = folder + '/' + devolve;
		host.eval('var JANELAS = 0; var COMP = { name: "COMP", numLayers: 0, trocas: 0, _c: "MINHA" }; Object.defineProperty(COMP, "comment", { get: function () { return this._c; }, set: function (v) { this._c = v; this.trocas++; } });' +
			'padConfeiteiroComp = function () { return COMP; }; padConfeiteiroSaveTarget = function () { JANELAS++; return new File("~/x"); }; PADX_confeiteiroPreview = "/tmp/novo.png";');

		return {
			host, dentro,
			janelas: () => host.eval('JANELAS'),
			intacto(antes) {
				assert.deepStrictEqual(dentro(), antes || files, 'mudou no disco');
				assert.strictEqual(host.eval('COMP.trocas'), 0, 'mexeu na comp');
				assert.strictEqual(host.project.file ? host.project.file.displayName : '', aberto || '', 'mudou o projeto aberto');
			},
			save(confirmado) {
				const res = host.run('confeiteiroSave', { compId: 1, layers: [], confirmado, config: { configName: 'NOVA', atracao: { name: 'X' }, outputPath: [], importPath: '~/' } });

				assert.ok(res.ok, res.error);

				return res.data;
			}
		};
	}

	const DE_ANTES = { 'X_config.json': 'CONFIG DE ANTES', 'X_preview.png': 'PREVIEW DE ANTES' };
	const nfd = (t) => t.normalize('NFD');

	[
		['o X.aet com o X.aep na pasta', { 'X.aep': 'p', ...DE_ANTES }, 'X.aet', 'X.aep'],
		['o X.aep com o X.aet na pasta', { 'X.aet': 'p', ...DE_ANTES }, 'X.aep', 'X.aet'],
		['em outra caixa de letra', { 'x.AEP': 'p', 'x_CONFIG.json': 'c', 'x_preview.png': 'p' }, 'X.aet', 'x.AEP'],
		['com o acento separado no disco', { [nfd('AÇÃO.aep')]: 'p', [nfd('AÇÃO_config.json')]: 'c', [nfd('AÇÃO_preview.png')]: 'p' }, 'AÇÃO.aet', nfd('AÇÃO.aep')],
		['com o nome corrigido depois da janela', { 'X.aep': 'p', ...DE_ANTES }, 'X', 'X.aep'],
		['com o %20 no nome', { 'X%20Y.aep': 'p', 'X%20Y_config.json': 'c', 'X%20Y_preview.png': 'p' }, 'X%20Y.aet', 'X%20Y.aep'],
		['com o X.aep aberto', { 'X.aep': 'p', ...DE_ANTES }, 'X.aet', 'X.aep', 'X.aep'],
		['por cima do próprio projeto aberto, com o X.aep ao lado', { 'X.aet': 'p', 'X.aep': 'p', ...DE_ANTES }, 'X.aet', 'X.aep', 'X.aet'],
		['os dois na pasta', { 'X.aep': 'p', 'X.aet': 'p', ...DE_ANTES }, 'X.aet', 'X.aep'],
		['a configuração e o preview sem o template', DE_ANTES, 'X.aet', '']
	].forEach(([quando, files, devolve, outro, aberto]) => test(sistema + ': salvar o template, ' + quando + ': pergunta antes, e só o segundo clique troca', () => {
		const c = cena(files, devolve, aberto);
		const res = c.save();

		assert.strictEqual(res.saved, false, 'trocou sem perguntar');
		assert.strictEqual(res.pergunta.template, outro);
		assert.deepStrictEqual(res.pergunta.troca, ['configuracao', 'preview']);
		c.intacto();

		const pronto = c.save({ path: res.pergunta.path, chave: res.pergunta.chave });

		assert.ok(pronto.saved, JSON.stringify(pronto));
		assert.strictEqual(c.janelas(), 1, 'abriu a janela de salvar outra vez');
		assert.strictEqual(JSON.parse(c.host.text(pronto.base + '_config.json').replace(/^\uFEFF/, '')).configName, 'NOVA');
		assert.strictEqual(c.host.text(pronto.base + '_preview.png'), 'PREVIEW NOVO');
		assert.strictEqual(c.host.eval('COMP.comment'), 'TEMPLATE');
	}));

	[
		['o próprio projeto aberto', { 'X.aet': 'p', ...DE_ANTES }, 'X.aet', 'X.aet'],
		['o próprio projeto aberto, com o script dele', { 'X.aet': 'p', 'X_script.js': 's', ...DE_ANTES }, 'X.aet', 'X.aet'],
		['o que a janela do sistema já perguntou', { 'X.aet': 'p', ...DE_ANTES }, 'X.aet'],
		['um nome que só começa igual', { 'X 2.aep': 'p', 'X 2_config.json': 'c' }, 'X.aet']
	].forEach(([quando, files, devolve, aberto]) => test(sistema + ': salvar o template, ' + quando + ': não pergunta', () => {
		assert.ok(cena(files, devolve, aberto).save().saved);
	}));

	test(sistema + ': salvar o template sem um preview capturado: a pergunta não fala do preview, que não muda', () => {
		const c = cena({ 'X.aep': 'p', ...DE_ANTES }, 'X.aet', '', true);
		const { pergunta } = c.save();

		assert.deepStrictEqual(pergunta.troca, ['configuracao']);
		assert.deepStrictEqual(pergunta.herda, ['preview']);
		c.host.addFile('/tmp/novo.png', 'PREVIEW NOVO'); // capturou no meio: o preview entra na troca
		assert.deepStrictEqual(c.save(pergunta).pergunta.troca, ['configuracao', 'preview']);
		c.intacto();
	});

	test(sistema + ': a pasta que mudou entre a pergunta e o segundo clique: pergunta de novo', () => {
		const files = { 'X.aep': 'p', ...DE_ANTES };
		const c = cena(files, 'X.aet');
		const { pergunta } = c.save();

		c.host.addFile(folder + '/X.aet', 'DE OUTRA PESSOA');
		const outra = c.save(pergunta);

		assert.ok(outra.pergunta && outra.pergunta.chave !== pergunta.chave, JSON.stringify(outra));
		assert.strictEqual(c.janelas(), 2, 'não passou pela janela do sistema, que pergunta do X.aet');
		c.intacto({ ...files, 'X.aet': 'DE OUTRA PESSOA' });
		c.host.saveDlg = null; // cancelou na segunda
		c.host.addFile(folder + '/X_preview.mp4', 'v');
		c.host.disk.delete([...c.host.disk.keys()].find((k) => /x\.aep$/.test(k)));
		assert.deepStrictEqual(c.save(outra.pergunta), { saved: false });
	});

	// o que o salvar faz de verdade com cada arquivo do outro: [quando, arquivos, template, troca, herda, passaAUsar, sem captura]
	[
		['só o script do outro', { 'X.aep': 'p', 'X_script.js': 's' }, 'X.aep', '', 'script', 'configuracao preview'],
		['o script que sobrou', { 'X_SCRIPT.js': 's' }, '', '', 'script', ''],
		['por cima do X.aet de outra pessoa, que tem um script', { 'X.aet': 'p', 'X_script.js': 's', ...DE_ANTES }, 'X.aet', 'configuracao preview', 'script', ''],
		['o outro sem nada', { 'X.aep': 'p' }, 'X.aep', '', '', 'configuracao preview'],
		['o outro sem nada, sem um preview capturado', { 'X.aep': 'p' }, 'X.aep', '', '', 'configuracao', true],
		['o mp4 do outro', { 'X.aep': 'p', 'X_preview.mp4': 'v', ...DE_ANTES }, 'X.aep', 'configuracao preview', 'video', ''],
		['o webm do outro', { 'X.aep': 'p', 'X_config.json': 'c', 'X_preview.webm': 'v' }, 'X.aep', 'configuracao', 'video', 'preview'],
		['sem um preview capturado, com o do outro', { 'X.aep': 'p', ...DE_ANTES }, 'X.aep', 'configuracao', 'preview', '', true],
		['tudo do outro', { 'X.aep': 'p', 'X_preview.webm': 'v', 'X_preview.mp4': 'v', 'X_script.js': 's', ...DE_ANTES }, 'X.aep', 'configuracao preview', 'video script', '']
	].forEach(([quando, files, template, troca, herda, passa, semCaptura]) => test(sistema + ': salvar o template, ' + quando + ': a pergunta diz o que troca e o que fica', () => {
		const c = cena(files, 'X.aet', '', semCaptura);
		const { pergunta } = c.save();

		assert.ok(pergunta, 'salvou sem perguntar');
		assert.deepStrictEqual([pergunta.template, pergunta.troca.join(' '), pergunta.herda.join(' '), pergunta.passaAUsar.join(' ')], [template, troca, herda, passa]);
		c.intacto();
		assert.ok(c.save(pergunta).saved);

		// a verdade do disco: o que foi dito que fica está igual; o que foi dito que troca, não
		const depois = c.dentro();

		Object.keys(files).filter((f) => /_/.test(f)).forEach((f) => {
			const troca1 = /_config/.test(f) ? troca.includes('configuracao') : /\.png$/.test(f) && troca.includes('preview');

			assert.strictEqual(depois[f] !== files[f], troca1, f + (troca1 ? ' não foi trocado' : ' mudou'));
		});
	}));

	test(sistema + ': o script que aparece entre a pergunta e o segundo clique: pergunta de novo, com ele', () => {
		const files = { 'X.aep': 'p', ...DE_ANTES };
		const c = cena(files, 'X.aet');
		const { pergunta } = c.save();

		c.host.addFile(folder + '/X_script.js', 's');
		assert.deepStrictEqual(c.save(pergunta).pergunta.herda, ['script']);
		c.intacto({ ...files, 'X_script.js': 's' });
	});

	test(sistema + ': outro projeto aberto entre a pergunta e o segundo clique: pergunta de novo, sem salvar esse no nome do outro', () => {
		const c = cena({ 'X.aep': 'p', ...DE_ANTES }, 'X.aet', 'MEU.aep');
		const { pergunta } = c.save();

		c.host.project.file = new c.host.ctx.File({ fsName: folder + '/OUTRO.aep' });

		const outra = c.save(pergunta);

		assert.ok(!outra.saved && outra.pergunta, JSON.stringify(outra));
		assert.strictEqual(c.janelas(), 2);
		assert.ok(!c.host.has(folder + '/X.aet'), 'salvou o outro projeto');
		assert.ok(c.save(outra.pergunta).saved, 'a pergunta nova não vale');
		assert.ok(!c.save({ path: outra.pergunta.path, chave: 'inventada' }).saved || c.janelas() === 3, 'uma chave inventada salvou direto');
	});

	test(sistema + ': o After que não salva o template: #PAD_091, a etiqueta da comp volta, e a configuração do outro fica', () => {
		const c = cena({ 'X.aep': 'p', ...DE_ANTES }, 'X.aet');
		const { pergunta } = c.save();

		c.host.project.save = () => { throw new Error('acesso negado'); };

		const res = c.host.run('confeiteiroSave', { compId: 1, layers: [], confirmado: pergunta, config: { configName: 'NOVA', atracao: { name: 'X' }, outputPath: [], importPath: '~/' } });

		assert.ok(!res.ok && /^#PAD_091 .*acesso negado/.test(res.error), JSON.stringify(res));
		assert.strictEqual(c.host.eval('COMP.comment'), 'MINHA');
		assert.deepStrictEqual(c.dentro(), { 'X.aep': 'p', ...DE_ANTES });
	});
});

test('os previews do template (png e mp4) em A%20B ficam na pasta dele', () => {
	const host = novoHost({ os: 'Mac' });
	const base = '/Volumes/VFX/T/A%20B/A%20B';
	const outputs = [];

	host.addFolder('/Volumes/VFX/T/A%20B');
	host.addFile('/tmp/p.png', 'png');
	host.saveDlg = base + '.aet';
	host.eval('padConfeiteiroComp = function () { return { name: "COMP", comment: "", numLayers: 0 }; }; padConfeiteiroSaveTarget = function () { return new File("~/x"); }; PADX_confeiteiroPreview = "/tmp/p.png";');
	assert.ok(host.run('confeiteiroSave', { compId: 1, layers: [], config: { configName: 'T', atracao: { name: 'X' }, outputPath: [], importPath: '~/' } }).ok);
	assert.strictEqual(host.text(base + '_preview.png'), 'png');

	const module = { templates: ['H.264'], applyTemplate() { }, set file(f) { outputs.push(f.fsName); }, get file() { return new host.ctx.File({ fsName: outputs[0] }); } };

	host.project.renderQueue = { numItems: 0, rendering: false, render() { }, items: { add: () => ({ applyTemplate() { }, setSetting() { }, remove() { }, outputModule: () => module }) } };
	host.run('confeiteiroRenderPreview', { compId: 1, base });
	assert.strictEqual(outputs[0], base + '_preview.mp4');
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

// lines: as linhas do mount; mapa: o mapa de drives; porPasta: o servidor pela pasta
function montado(lines, server, share, mapa, porPasta, fn) {
	const host = novoHost({ os: 'Mac', sys: (line) => (/mount$/.test(line) ? lines.join('\n') : '') });

	Object.assign(host.ctx, { servidor: server, volume: share, oMapa: JSON.stringify(Object.assign({ drives: [], shares: [], defaultServer: '' }, mapa)), aLista: JSON.stringify(porPasta || []) });
	host.eval('padMapaDeDrives = function () { return JSON.parse(oMapa); }; var lerAntes = padLerSecao; padLerSecao = function (s) { return s == "servidorPorPasta" ? JSON.parse(aLista) : lerAntes(s); }; var PADX_alerts = [];');

	return { path: host.eval((fn || 'psMountedSharePath') + '(servidor, volume)'), notes: host.ctx.PADX_alerts, calls: host.calls };
}

const linha = (server, share, volume) => '//corp;ana@' + server + '/' + share + ' on /Volumes/' + volume + ' (smbfs, nodev, nosuid)';

test('Mac: o servidor tem de ser o mesmo (o nome inteiro, o curto do completo), não um pedaço', () => {
	const vfx = (server) => [linha(server, 'VFX', 'VFX')];

	assert.strictEqual(montado(vfx('srv2'), 'srv', 'VFX').path, '');
	assert.strictEqual(montado(vfx('srv'), 'srv2', 'VFX').path, '');
	assert.strictEqual(montado(vfx('srv'), 'corp', 'VFX').path, '', 'o domínio do login não é o servidor');
	assert.strictEqual(montado(vfx('SRV'), 'srv', 'vfx').path, '/Volumes/VFX');
	assert.strictEqual(montado(vfx('srv'), 'srv.exemplo.com', 'VFX').path, '/Volumes/VFX');
	assert.strictEqual(montado(vfx('srv.exemplo.com'), 'srv', 'VFX').path, '/Volumes/VFX');
	assert.strictEqual(montado(vfx('srv.a.com'), 'srv.b.com', 'VFX').path, '');
	assert.strictEqual(montado([linha('srv2', 'VFX', 'VFX'), linha('srv', 'VFX', 'VFX-1')], 'srv', 'VFX').path, '/Volumes/VFX-1');
	assert.strictEqual(montado(vfx('srv:445'), 'srv', 'VFX').path, '/Volumes/VFX', 'a porta não conta');
	assert.strictEqual(montado(vfx('srv._smb._tcp.local'), 'srv', 'VFX').path, '/Volumes/VFX');
	[null, ''].forEach((server) => assert.strictEqual(montado([linha('._smb._tcp.local', 'VFX', 'VFX')], server, 'VFX').path, ''));
});

test('Mac: o nome exato do servidor ganha do curto; com dois completos do mesmo curto, nenhum', () => {
	const dois = [linha('srv.a.com', 'VFX', 'VFX'), linha('srv.b.com', 'VFX', 'VFX-1')];

	assert.strictEqual(montado([linha('srv', 'VFX', 'VFX'), linha('srv.b.com', 'VFX', 'VFX-1')], 'srv.b.com', 'VFX').path, '/Volumes/VFX-1');
	assert.strictEqual(montado([linha('srv.b.com', 'VFX', 'VFX'), linha('srv', 'VFX', 'VFX-1')], 'srv', 'VFX').path, '/Volumes/VFX-1');
	assert.strictEqual(montado(dois, 'srv', 'VFX').path, '');
	assert.strictEqual(montado(dois, 'srv.b.com', 'VFX').path, '/Volumes/VFX-1');
	// só um montado, mas a configuração conhece outro completo com o mesmo curto
	assert.strictEqual(montado([linha('srv', 'VFX', 'VFX')], 'srv.b.com', 'VFX', { defaultServer: 'srv.a.com' }).path, '');
	assert.strictEqual(montado([linha('srv.a.com', 'VFX', 'VFX')], 'srv', 'VFX', { shares: [{ share: 'PROMO', server: 'srv.b.com' }] }).path, '');
	// uma pasta de dentro, montada à parte, não é o compartilhamento de mesmo nome
	assert.strictEqual(montado([linha('srv', 'VFX/imagem', 'imagem')], 'srv', 'imagem').path, '');
});

test('Mac: o IP vale pelo nome quando o mapa dá os dois ao mesmo compartilhamento', () => {
	const lines = [linha('srv', 'VFX', 'VFX')];
	const mapa = { drives: [{ letter: 'L', path: '//192.0.2.1/VFX/ARTE' }], shares: [{ share: 'VFX', server: 'srv.exemplo.com' }] };

	assert.strictEqual(montado(lines, '192.0.2.1', 'VFX', mapa).path, '/Volumes/VFX');
	assert.strictEqual(montado([linha('192.0.2.1', 'VFX', 'VFX')], 'srv', 'VFX', mapa).path, '/Volumes/VFX');
	assert.strictEqual(montado(lines, '192.0.2.1', 'VFX').path, '', 'sem o mapa não dá para saber');
	assert.strictEqual(montado(lines, '192.0.2.11', 'VFX', mapa).path, '');
	// o volume sem servidor no mapa: o servidor padrão
	assert.strictEqual(montado(lines, '192.0.2.1', 'VFX', { drives: mapa.drives, shares: [{ share: 'VFX', server: '' }], defaultServer: 'srv' }).path, '/Volumes/VFX');
	assert.strictEqual(montado([linha('srv', 'PROMO', 'PROMO')], '192.0.2.1', 'PROMO', { drives: mapa.drives, shares: [{ share: 'PROMO', server: 'srv' }] }).path, '');
	// pelo mapa, dois montados serviriam: na dúvida, nenhum
	assert.strictEqual(montado([linha('srv', 'VFX', 'VFX'), linha('srv.exemplo.com', 'VFX', 'VFX-1')], '192.0.2.1', 'VFX', mapa).path, '');
	// o compartilhamento em comum não é o pedido; duas letras com o mesmo nome em servidores diferentes
	assert.strictEqual(montado([linha('srv', 'PROMO', 'PROMO')], '192.0.2.1', 'PROMO', mapa).path, '');
	assert.strictEqual(montado(lines, '192.0.2.1', 'VFX', { drives: mapa.drives.concat({ letter: 'M', path: '//srv/VFX/B' }) }).path, '');
	assert.strictEqual(montado(lines, '192.0.2.1', 'VFX', { drives: mapa.drives.concat({ letter: 'M', path: '//192.0.2.9/VFX/B' }), shares: mapa.shares }).path, '');
	// o servidor pela pasta: o mesmo compartilhamento em dois servidores, que não se juntam
	assert.strictEqual(montado(lines, '192.0.2.1', 'VFX', mapa, [{ pasta: 'ACERVO', servidor: '192.0.2.1' }]).path, '');
});

test('Mac: os servidores já montados também contam como conhecidos; o volume de outro compartilhamento, não', () => {
	// o srv é o srv.a.com ou o srv.b.com? os dois só aparecem no mount
	assert.strictEqual(montado([linha('srv', 'VFX', 'VFX'), linha('srv.a.com', 'VFX', 'VFX-1')], 'srv.b.com', 'VFX').path, '');
	// o servidor do PROMO no mapa não responde pelo VFX
	const drives = [{ letter: 'L', path: '//192.0.2.1/VFX/ARTE' }];

	assert.strictEqual(montado([linha('srv', 'VFX', 'VFX')], '192.0.2.1', 'VFX', { drives, shares: [{ share: 'PROMO', server: 'srv' }] }).path, '');
	assert.strictEqual(montado([linha('srv', 'VFX', 'VFX')], '192.0.2.1', 'VFX', { drives, shares: [{ share: 'PROMO', server: 'srv2' }, { share: 'VFX', server: 'srv' }] }).path, '/Volumes/VFX');
});

test('Mac: a pasta com %20 de verdade é achada no volume certo (resolveMacVolumePath, psResolveOnMac)', () => {
	const host = novoHost({ os: 'Mac' });
	const resolve = (path) => { host.ctx.caminho = path; return host.eval('resolveMacVolumePath(caminho)'); };

	['/Volumes/VFX/A%20B/X', '/Volumes/VFX-1/A B/X', '/Volumes/VFX-2/C%41/SO', '/Volumes/VFX/CA'].forEach(host.addFolder);
	assert.strictEqual(resolve('/Volumes/VFX/A%20B/X'), '/Volumes/VFX/A%20B/X');
	assert.strictEqual(resolve('/Volumes/VFX-1/A%20B/X'), '/Volumes/VFX-1/A%20B/X');
	assert.strictEqual(resolve('/Volumes/VFX/C%41/SO'), '/Volumes/VFX-2/C%41/SO');
	assert.strictEqual(resolve('/Volumes/VFX/C%41/SO/NOVA'), '/Volumes/VFX-2/C%41/SO/NOVA');

	// montado agora pelo acessorista, com outro nome de volume
	host.addFolder('/Volumes/OUTRO/D%41');
	host.eval("psServidorDoCaminho = function () { return { server: 'srv', share: 'ACERVO', rest: '/D%41' }; }; psMountShare = function () { return '/Volumes/OUTRO'; };");
	assert.strictEqual(host.eval("psResolveOnMac('/Volumes/ACERVO/D%41')"), '/Volumes/OUTRO/D%41');
});

['A%20B', 'A & B'].forEach((name) => test('Mac: em "' + name + '", o preview segue a última versão da pasta e as fontes são as coletadas', () => {
	const host = novoHost({ os: 'Mac' });
	const root = '/Volumes/VFX/P/' + name;

	host.addFile(root + '/PREVIEWS/C_prev_v007.mp4');
	host.ctx.previews = root + '/PREVIEWS';
	assert.strictEqual(Number(host.eval("padRenderNextVersion(previews, 'C')")), 8);

	host.addFile(root + '/FONTS/F.ttf');
	host.ctx.raiz = root;
	host.eval("padMetaRead = function () { return { pasta: raiz }; }; padMountedPath = padPath = function (p) { return p; }; padColetarFolderPath = function () { return 'FONTS'; }; padTemplatesList = function () { return []; };");
	host.eval("padRequireNetwork = function () { }; app.project.file = null;");

	const res = host.run('fontsInstall', { from: 'project' });

	assert.ok(res.ok, res.error);
	assert.ok(host.has('/Users/ana/Library/Fonts/F.ttf'));
}));

test('Mac: o nome do volume com " on ", parênteses, \\040, %25 e o acento separado', () => {
	assert.strictEqual(montado([linha('srv', 'EDIT%20ON%20AIR', 'EDIT ON AIR')], 'srv', 'EDIT ON AIR').path, '/Volumes/EDIT ON AIR');
	assert.strictEqual(montado([linha('srv', 'EDIT\\040IN', 'EDIT\\040IN')], 'srv', 'EDIT IN').path, '/Volumes/EDIT IN');
	assert.strictEqual(montado([linha('srv', 'A%20(smbfs', 'A (smbfs')], 'srv', 'A (smbfs').path, '/Volumes/A (smbfs');
	assert.strictEqual(montado([linha('srv', 'A%2520B', 'A%20B')], 'srv', 'A%20B').path, '/Volumes/A%20B');

	// o %C3%87 só vira Ç na decodificação: a caixa tem de ser igualada depois dela
	const line = [linha('srv', 'PROMO%C3%87%C3%83O', 'PROMOÇÃO')];

	['PROMOÇÃO', 'promoção', 'PROMOÇÃO'.normalize('NFD')].forEach((share) => assert.strictEqual(montado(line, 'srv', share).path, '/Volumes/PROMOÇÃO'));
});

test('Mac: sem o servidor nada serve; o nome que não se monta dá o #PAD_142 e não vai ao shell', () => {
	[null, undefined, ''].forEach((server) => assert.deepStrictEqual([montado([linha('srv', 'VFX', 'VFX')], server, 'VFX', null, null, 'psMountShare')].map((r) => [r.path, r.notes.length, r.calls.length]), [['', 0, 0]]));

	const res = montado([], 'srv', 'x" & do shell script "calc', null, null, 'psMountShare');

	assert.strictEqual(res.path, '');
	assert.ok(/#PAD_142/.test(res.notes.join('\n')), res.notes.join('\n'));
	assert.ok(res.calls.every((c) => /mount$/.test(c)), res.calls.join('\n'));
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

SISTEMAS.forEach((sistema) => {
	test(sistema + ': a janela diz 3 nomes sem confirmação e quantos mais', () => {
		const { semConfirmacao } = pagina(sistema, ['util.js']).PAD_UTIL;

		assert.strictEqual(semConfirmacao(['a', 'b', 'c']), 'enviadas, sem confirmação do Windows: a, b, c (confira na pasta Fontes)');
		assert.strictEqual(semConfirmacao(['a', 'b', 'c', 'd', 'e']), 'enviadas, sem confirmação do Windows: a, b, c e mais 2 (confira na pasta Fontes)');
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

test('os planos B do Chromium 88 em cada regra: as cores da tinta, a prévia d\'O CONFEITEIRO, o card e a seta da lista', () => {
	const css = (file) => readSource(path.join(CLIENT, 'css', file)).replace(/\/\*[\s\S]*?\*\//g, '');
	const rule = (text, selector) => (text.split(new RegExp('(?:^|\\n)' + selector.replace(/[.:]/g, '\\$&') + ' \\{'))[1] || '').split('}')[0];
	const promeiro = css('promeiro.css');

	// --tinta-rgb é a --tinta em números, em cada tema
	const hex = [...promeiro.matchAll(/--tinta: #([0-9a-f]{6});\s*--tinta-rgb: ([\d ]+);/g)];

	assert.strictEqual(hex.length, (promeiro.match(/--tinta:/g) || []).length);
	hex.forEach((m) => assert.strictEqual(m[2], m[1].match(/../g).map((h) => parseInt(h, 16)).join(' ')));

	// o botão no Chromium 88 não estica só com o inset, e nasce com o flex-start
	assert.ok(/width: 100%;/.test(rule(css('confeiteiro.css'), '.preview-capture')) && /height: 100%;/.test(rule(css('confeiteiro.css'), '.preview-capture')), '.preview-capture');
	assert.ok(/align-items: stretch;/.test(rule(promeiro, '.prod-card')), '.prod-card');

	// a classe que o dropdown.js põe (o resto, no navegador: test-fontes-e-foco.js)
	assert.ok(/rotate/.test(rule(css('componentes.css'), '.select.is-enhanced.is-open::after')), 'a seta da lista aberta');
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

// ---------------------------------------------------------------
console.log('\ngravar trocando de lugar numa pasta com símbolos no nome (disco.js)');
// ---------------------------------------------------------------

// o disco que falha: falha(operação, o nome do arquivo, o nome novo) → false, a operação falha; 'mente', a escrita diz que
// deu certo e corta o texto; 'caiu', o After fechou: nada mais acontece
function disco(host, falha) {
	const File = host.ctx.File.prototype;
	const real = { open: File.open, write: File.write, rename: File.rename, remove: File.remove };
	let caiu = false;
	const vai = (op, file, to) => {
		const r = caiu ? 'caiu' : falha(op, file.displayName, to);

		if (r === 'caiu') {
			caiu = true;
			throw new Error('o After fechou');
		}

		return r;
	};

	File.open = function (mode) { return mode === 'w' && vai('open', this) === false ? false : real.open.call(this, mode); };
	File.write = function (text) {
		const r = vai('write', this);

		return r === false ? false : real.write.call(this, r === 'mente' ? text.slice(0, 4) : text);
	};
	File.rename = function (name) { return vai('rename', this, name) === false ? false : real.rename.call(this, name); };
	File.remove = function () { return vai('remove', this) === false ? false : real.remove.call(this); };

	return () => Object.assign(File, real);
}

const FALHAS = {
	'a pasta não deixa criar': (op, name) => !(op === 'open' && /\.novo-/.test(name)),
	'a escrita falha': (op) => op !== 'write',
	'a escrita mente': (op) => (op === 'write' ? 'mente' : true),
	'o arquivo não sai do lugar': (op, name, to) => !(op === 'rename' && /\.troca-/.test(to)),
	'o novo não entra, e o de antes volta': (op, name) => !(op === 'rename' && /\.novo-/.test(name)),
	'o novo não entra, e o de antes não volta': (op, name, to) => !(op === 'rename' && !/\.troca-/.test(to)),
	'o After fecha entre as duas trocas': (op, name) => (op === 'rename' && /\.novo-/.test(name) ? 'caiu' : true)
};

['A%20B', 'x%41', '100%25', '100% FLU', 'A & B', 'TAKE #1'].forEach((name) => SISTEMAS.forEach((sistema) => ['File', 'texto'].forEach((jeito) => {
	test(sistema + ': gravar em "' + name + '" (' + jeito + '), com cada falha: o de antes fica, e nenhuma outra pasta nasce', () => {
		const top = sistema === 'Win' ? '//srv/VFX/T' : '/Volumes/VFX/T';
		const file = top + '/' + name + '/' + name + '_config.json';

		Object.keys(FALHAS).forEach((qual) => {
			const host = novoHost({ os: sistema });

			host.addFile(file, '"ANTES"');
			host.eval('var alvo = ' + JSON.stringify(file) + ';');
			if (jeito === 'File') host.ctx.alvo = new host.ctx.File({ fsName: file });

			const antes = [...host.disk.values()].map((d) => d.path).sort();
			const grava = (text) => host.eval('(function () { try { return padGravarTrocando(alvo, ' + JSON.stringify(text) + ').fsName; } catch (err) { return err; } })()');
			const ler = () => host.eval('readFileContent(padArquivoOuTroca(new File(padLiteralPath(' + JSON.stringify(file) + '))))');
			const conserta = disco(host, FALHAS[qual]);
			const res = grava('"NOVO"');

			conserta();
			assert.ok(res && res.message, qual + ': não lançou');
			assert.strictEqual(ler(), '"ANTES"', qual);
			if (!/não volta|After/.test(qual)) assert.deepStrictEqual([...host.disk.values()].map((d) => d.path).sort(), antes, qual);

			// a próxima gravação conserta o que a queda deixou
			const fsName = new host.ctx.File({ fsName: file }).fsName;

			assert.strictEqual(grava('"DEPOIS"'), fsName, qual);
			assert.strictEqual(ler(), '"DEPOIS"', qual);
			assert.deepStrictEqual([...host.disk.values()].map((d) => d.path).sort(), antes, qual + ': no fim');
		});
	});
})));

test('o caminho em texto que era uma URI (só a pasta decodificada existe): grava nela, com o nome decodificado', () => {
	const host = novoHost({ os: 'Mac' });

	host.addFolder('/Volumes/VFX/MEU PROJETO');
	host.eval("padGravarTrocando('/Volumes/VFX/MEU%20PROJETO/a%20b.json', '1')");
	assert.ok(host.has('/Volumes/VFX/MEU PROJETO/a b.json'));
	assert.ok(!host.has('/Volumes/VFX/MEU%20PROJETO'));
});

test('no nome comum, o caminho em texto não custa nenhuma ida a mais ao disco', () => {
	const idas = (alvo) => {
		const host = novoHost({ os: 'Mac' });
		let n = 0;

		host.addFile('/Volumes/VFX/T/A & B/a.json', '1');
		[host.ctx.File.prototype, host.ctx.Folder.prototype].forEach((proto) => {
			for (let p = proto; p && p !== Object.prototype; p = Object.getPrototypeOf(p)) {
				const d = Object.getOwnPropertyDescriptor(p, 'exists');

				if (!d || d.get.contada) continue;

				const get = function () { n++; return d.get.call(this); };

				get.contada = true;
				Object.defineProperty(p, 'exists', { configurable: true, get });
			}
		});
		host.eval(alvo);

		return n;
	};
	const p = "'/Volumes/VFX/T/A & B/a.json'";

	assert.strictEqual(idas('padFileFromText(' + p + ')'), 0);
	assert.ok(idas('padGravarTrocando(new File(' + p + "), '2')") > 0);
	assert.strictEqual(idas('padGravarTrocando(' + p + ", '2')"), idas('padGravarTrocando(new File(' + p + "), '2')"));
});

SISTEMAS.forEach((sistema) => test(sistema + ': a configuração da equipe numa pasta "A%20B" de verdade: abre e salva nela, com o .bak.json', () => {
	const host = novoHost({ os: sistema });
	const folder = (sistema === 'Win' ? '//srv/VFX' : '/Volumes/VFX') + '/A%20B';
	const file = folder + '/O_PADEIRO_GLOBAL_config.json';

	host.addFile(file, '{"PRODUCTIONS":[{"name":"UM","templatesPath":"//srv/VFX/UM"}]}');
	host.addFile(new host.ctx.File(host.eval('scriptPreferencesPath') + '/shared_config.txt').fsName, new host.ctx.File({ fsName: file }).fsName);

	const open = host.run('configuracaoDaEquipe');

	assert.ok(open.ok && open.data.productions.length === 1, JSON.stringify(open).slice(0, 300));

	const save = host.run('saveConfiguracaoDaEquipe', { productions: [{ name: 'DOIS', templatesPath: '//srv/VFX/DOIS' }], stamp: open.data.stamp });

	assert.ok(save.ok, save.error);
	assert.strictEqual(JSON.parse(host.text(file)).PRODUCTIONS[0].name, 'DOIS');
	assert.strictEqual(JSON.parse(host.text(file.replace('.json', '.bak.json'))).PRODUCTIONS[0].name, 'UM');

	// o salvar do editor (por seção), com a data de agora, e o exportar para a mesma pasta
	const secoes = host.run('saveConfiguracaoDaEquipe', { secoes: { links: [{ name: 'L', url: 'https://l.exemplo.com', icon: '' }] }, base: host.run('configuracaoDaEquipe').data });

	assert.ok(secoes.ok, secoes.error);
	assert.deepStrictEqual([secoes.data.gravadas, secoes.data.stamp > 1], [['links'], true]);
	assert.strictEqual(JSON.parse(host.text(file)).LINKS[0].name, 'L');

	const copia = host.run('exportarConfiguracaoDaEquipe', { path: folder + '/copia.json' });

	assert.ok(copia.ok, copia.error);
	assert.strictEqual(JSON.parse(host.text(folder + '/copia.json')).LINKS[0].name, 'L');
	assert.ok(!host.has(folder.replace('%20', ' ')), 'a pasta "A B" nasceu');
}));

test('Mac: a troca de um arquivo com o acento separado (NFD) é achada pela lista da pasta', () => {
	const host = novoHost({ os: 'Mac' });

	host.addFile('/Volumes/VFX/T/PROMOC\u0327A\u0303O_config.troca-1700000000000-1.json', '1');
	assert.ok(host.eval("padArquivoOuTroca(new File('/Volumes/VFX/T/PROMO\u00c7\u00c3O_config.json')).exists"));
});

test('EM MASSA: o arquivo com o acento separado (NFD), usado no projeto, aparece em uso', () => {
	const host = novoHost({ os: 'Mac' });
	const folder = '/Volumes/VFX/ARTE/PROMOC\u0327A\u0303O';
	const file = folder + '/abertura\u0301 1.png';

	host.addFile(file);
	host.ctx.FootageItem = function () {};
	host.project.item = () => Object.assign(new host.ctx.FootageItem(), { file: new host.ctx.File({ fsName: file.normalize('NFC') }) });
	host.project.numItems = 1;

	const res = host.run('filesList', { path: folder });

	assert.ok(res.ok, res.error);
	assert.deepStrictEqual(res.data.items.map((x) => x.use), [true]);
});

test('EM MASSA: a sequência com o acento separado (NFD), usada no projeto, aparece em uso', () => {
	const host = novoHost({ os: 'Mac' });
	const folder = '/Volumes/VFX/ARTE/PROMOC\u0327A\u0303O';
	const frames = ['0001', '0002', '0003', '0004'].map((n) => folder + '/abertura\u0301_' + n + '.png');

	frames.forEach((f) => host.addFile(f));
	host.ctx.FootageItem = function () {};
	host.project.item = () => Object.assign(new host.ctx.FootageItem(), { file: new host.ctx.File({ fsName: frames[0].normalize('NFC') }) });
	host.project.numItems = 1;

	const res = host.run('filesList', { path: folder });

	assert.ok(res.ok, res.error);
	assert.deepStrictEqual(res.data.items.map((x) => [x.kind, x.use]), [['seq', true]]);
});

SISTEMAS.forEach((sistema) => ['A%20B', 'A%2520B'].forEach((name) => test(sistema + ': EM MASSA na pasta "' + name + '" de verdade: lista, renomeia, religa e desfaz nela, sem tocar na do lado', () => {
	const host = novoHost({ os: sistema });
	const top = (sistema === 'Win' ? '//srv/VFX' : '/Volumes/VFX') + '/M/';
	const folder = top + name;
	const beside = top + decodeURIComponent(name);
	const own = ['x%41.png', 'xA.png', 's_0001.png', 's_0002.png', 's_0003.png', 'd%20d/a%20a.png'];

	[folder, beside].forEach((f) => own.forEach((n) => host.addFile(f + '/' + n, (f === folder ? 'minha ' : 'vizinha ') + n)));

	host.addFile(beside + '/só a vizinha tem.png');

	const before = host.files().filter((f) => f.indexOf(top) === 0).sort();
	const FootageItem = host.ctx.FootageItem = function () {};
	const item = Object.assign(new FootageItem(), { name: 'a', mainSource: { isStill: true }, file: new host.ctx.File({ fsName: folder + '/d%20d/a%20a.png' }), replace(f) { this.file = f; } });

	host.project.item = () => item;
	host.project.numItems = 1;

	const list = host.run('filesList', { path: folder, sub: true });

	assert.ok(list.ok, list.error);
	assert.strictEqual(list.data.items.length, 5, JSON.stringify(list.data.items));

	const to = { 'x%41': 'um%41', xA: 'dois', s: 't%20t', 'a%20a': 'b%20b', 'd%20d': 'D%20D' };
	const res = host.run('filesRename', { path: folder, items: list.data.items.map((x) => Object.assign({}, x, { to: to[x.name] })) });

	assert.ok(res.ok, res.error);
	assert.deepStrictEqual([res.data.errors, res.data.count, res.data.religados], [[], 5, 1]);
	assert.strictEqual(host.text(folder + '/um%41.png'), 'minha x%41.png');
	assert.strictEqual(host.text(folder + '/dois.png'), 'minha xA.png');
	assert.strictEqual(host.text(folder + '/t%20t_0002.png'), 'minha s_0002.png');
	assert.strictEqual(host.text(item.file.fsName), 'minha d%20d/a%20a.png');

	const undo = host.run('filesUndo');

	assert.ok(undo.ok, undo.error);
	assert.deepStrictEqual([undo.data.errors, undo.data.religados], [[], 1]);
	assert.deepStrictEqual(host.files().filter((f) => f.indexOf(top) === 0).sort(), before);
	own.forEach((n) => assert.deepStrictEqual([host.text(folder + '/' + n), host.text(beside + '/' + n)], ['minha ' + n, 'vizinha ' + n]));
})));

SISTEMAS.forEach((sistema) => test(sistema + ': as pastas de output "A%20B" e "A B", as duas de verdade, são dois outputs', () => {
	const host = novoHost({ os: sistema });
	const top = sistema === 'Win' ? '//srv/VFX/OUT/' : '/Volumes/VFX/OUT/';

	host.addFolder(top + 'A%20B');
	host.addFolder(top + 'A B');
	host.ctx.saidas = [top + 'A%20B', top + 'A B'];
	host.eval('padConferirProjeto = function () { }; PADX_run = { newComps: [{ name: "C" }], newOutputs: [], guarda: null, templateData: { outputPath: saidas } };');

	const begin = host.run('queueBegin', { outputTemplate: 'H.264' });

	assert.ok(begin.ok, begin.error);
	assert.strictEqual(host.eval('PADX_run.outputs.length'), 2);
}));

test('install-win.ps1: o nome novo do arquivo e o caminho de rede sem o prefixo do provedor (só lido, não rodado)', () => {
	const ps = readSource(path.join(__dirname, 'install-win.ps1'));

	assert.ok(/\(Resolve-Path [^\n]*\)\.ProviderPath/.test(ps) && !/\(Resolve-Path [^\n]*\)\.Path\b/.test(ps), 'Resolve-Path sem o ProviderPath');
	assert.ok(/O_PADEIRO_GLOBAL_config\.json/.test(ps), 'sem o nome de agora');
});

console.log('\n' + passed + ' ok, ' + failed + ' com falha');
process.exit(failed ? 1 : 0);
