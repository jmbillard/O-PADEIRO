/*

---------------------------------------------------------------
> importar um AAF: o leitor do painel (js/aaf.js) e a montagem no host (importar-aaf.jsx)
---------------------------------------------------------------

Tudo no Node, sem navegador:

  - o leitor contra os AAFs de aaf/ (gerados pelo aaf/gerar.py, com nomes inventados): do jeito do Premiere (setores de 512, as
    faixas num slot só, transição, uma faixa de som por canal) e do Avid (setores de 4096, um slot por faixa, a fita no fim da
    cadeia, efeitos, uma sequência dentro da outra); o arquivo que não é AAF, vazio, cortado, embaralhado e em círculo;
  - o host de verdade num After de mentira, no Mac e no Windows: onde a mídia é achada, os tempos, a ordem dos layers, o
    placeholder, a taxa arredondada e a falha no meio.

O clique no importar da barra fica no test-barra.js.

Não é teste no After de verdade: o que ele aceita importar (o .mxf do Avid), o inPoint de um layer mais curto que o clipe e a
troca do placeholder pela mídia só ele confirma.

uso: node extension/scripts/test-importar-aaf.js

*/

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const vm = require('vm');
const zlib = require('zlib');
const { readText } = require('./read-source');

const HOST = path.resolve(__dirname, '..', 'host');
const JS = path.resolve(__dirname, '..', 'client', 'js');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'padeiro-aaf-'));

let passed = 0;
let failed = 0;

async function test(name, fn) {
	try {
		await fn();
		passed++;
		console.log('✓ ' + name);
	} catch (err) {
		failed++;
		console.log('✗ ' + name + '\n    ' + String(err && err.stack ? err.stack : err).split('\n').slice(0, 14).join('\n    '));
	}
}

// ---------------------------------------------------------------
// o leitor
// ---------------------------------------------------------------

function leitor(nodeFs) {
	const window = { PAD_NODE: { fs: nodeFs || fs } };

	vm.runInNewContext(readText(path.join(JS, 'aaf.js')), Object.assign(window, { window, Buffer, RangeError }));

	return window.PAD_AAF;
}

const AAF = leitor();
const conteudo = (nome) => zlib.gunzipSync(fs.readFileSync(path.join(__dirname, 'aaf', nome + '.aaf.gz')));

function gravar(nome, bytes) {
	const p = path.join(TMP, nome);

	fs.writeFileSync(p, bytes);

	return p;
}

const plain = (x) => JSON.parse(JSON.stringify(x));
const ler = (nome) => plain(AAF.read(gravar(nome + '.aaf', conteudo(nome))));
// [nome da mídia, início, duração, entrada na mídia]
const resumo = (aaf, faixa) => faixa.map((c) => [aaf.midias[c.midia].nome, c.inicio, c.duracao, c.entradas[0].quadros]);

function erroDe(fn) {
	try {
		fn();
	} catch (err) {
		return err.message;
	}

	return '';
}

// ---------------------------------------------------------------
// o After de mentira
// ---------------------------------------------------------------

// arquivos: { caminho no formato do sistema (barras normais): { w, h, fps, dur, som, parada, recusa } }
function novoAfter(sistema, arquivos, mapa) {
	const win = sistema === 'Win';
	const chave = (p) => p.replace(/\\/g, '/').toLowerCase();
	const discoFiles = new Map(Object.keys(arquivos).map((p) => [chave(p), p]));
	const pastas = new Set(['/', '/tmp', '/userdata']);
	const perguntas = [];

	Object.keys(arquivos).forEach((p) => {
		const partes = p.split('/');

		for (let n = partes.length - 1; n > 0; n--) pastas.add(chave(partes.slice(0, n).join('/') || '/') + (/^[a-z]:$/i.test(partes.slice(0, n).join('/')) ? '/' : ''));
	});

	const uri = (t) => t.replace(/(%[0-9a-f]{2})+/gi, (x) => { try { return decodeURIComponent(x); } catch (err) { return x; } });
	const classe = (tipo) => {
		function C(p) {
			if (!(this instanceof C)) return new C(p);
			this.p = uri(String(p)).replace(/\\/g, '/');
			if (this.p.length > 3) this.p = this.p.replace(/\/$/, '');
		}

		Object.defineProperties(C.prototype, {
			fsName: { get() { return win ? this.p.replace(/\//g, '\\') : this.p; } },
			name: { get() { return encodeURI(this.p.replace(/.*\//, '')); } },
			parent: { get() {
				const acima = this.p.replace(/\/+[^/]*\/?$/, '') || '/';

				return acima === this.p || this.p === '/' ? null : new Folder(acima.replace(/%/g, '%25')); // a raiz não tem
			} },
			exists: { get() { perguntas.push(this.p); return tipo === 'f' ? discoFiles.has(chave(this.p)) : pastas.has(chave(this.p)); } }
		});
		C.decode = (s) => decodeURIComponent(s);
		C.prototype.open = () => false;
		C.prototype.close = () => true;
		C.prototype.create = () => true;
		C.prototype.getFiles = function () {
			const base = chave(this.p) + '/';

			return [...pastas].filter((d) => d.startsWith(base) && !d.slice(base.length).includes('/') && d !== '/').map((d) => new Folder(d.toUpperCase().replace('/VOLUMES/', '/Volumes/')));
		};

		return C;
	};
	const Folder = classe('d');
	const File = classe('f');

	Folder.userData = new Folder('/userdata');
	Folder.temp = new Folder('/tmp');
	Folder.desktop = new Folder('/desk');
	Folder.myDocuments = new Folder('/docs');

	const projeto = { itens: [], importados: [], falhaNoLayer: 0, layers: 0, naoRemove: false };
	let ids = 0;

	function Item() { }
	Item.prototype.remove = function () {
		if (projeto.naoRemove) throw new Error('não removeu');
		projeto.itens.filter((i) => i.parentFolder === this).forEach((i) => i.remove());
		projeto.itens = projeto.itens.filter((i) => i !== this);
	};

	const classeDeItem = () => { function C(dados) { Object.assign(this, { id: ++ids, parentFolder: null }, dados); projeto.itens.push(this); } C.prototype = Object.create(Item.prototype); return C; };
	const FolderItem = classeDeItem();
	const FootageItem = classeDeItem();
	const CompItem = classeDeItem();

	// o layer como o After faz: o startTime leva o in e o out junto, e o out não passa do fim da mídia
	class Layer {
		constructor(comp, item) {
			Object.assign(this, { comp, source: item, name: item.name, enabled: true, audioEnabled: true, st: 0, i: 0, o: item.parada ? comp.duration : item.duration });
		}
		get hasVideo() { return this.source.hasVideo; }
		get hasAudio() { return this.source.hasAudio; }
		get startTime() { return this.st; }
		set startTime(v) { assert.ok(Number.isFinite(v)); this.i += v - this.st; this.o += v - this.st; this.st = v; }
		get inPoint() { return this.i; }
		set inPoint(v) { this.i = Math.max(v, this.source.parada ? -Infinity : this.st); }
		get outPoint() { return this.o; }
		set outPoint(v) { this.o = this.source.parada ? v : Math.min(v, this.st + this.source.duration); }
	}

	FolderItem.prototype.items = null;
	Object.defineProperty(FolderItem.prototype, 'items', { get() {
		const folder = this;

		return { addComp(name, width, height, pixelAspect, duration, frameRate) {
			assert.ok(width >= 4 && height >= 4 && duration > 0 && duration <= 10800 && frameRate >= 1, 'addComp: ' + [width, height, duration, frameRate]);

			const comp = new CompItem({ name, width, height, pixelAspect, duration, frameRate, parentFolder: folder, lista: [] });

			comp.layers = { add(item) {
				assert.ok(item instanceof FootageItem && projeto.itens.includes(item), 'layer sem item');
				if (++projeto.layers === projeto.falhaNoLayer) throw new Error('o After recusou o layer');

				const layer = new Layer(comp, item);

				comp.lista.unshift(layer);

				return layer;
			} };

			return comp;
		} };
	} });

	const ctx = vm.createContext({
		File, Folder, FolderItem, FootageItem, CompItem, console,
		TextLayer: function () { }, LightLayer: function () { }, CameraLayer: function () { }, Shape: function () { }, KeyframeEase: function () { }, ExternalObject: function () { },
		ImportAsType: { FOOTAGE: 1, PROJECT: 2 },
		ImportOptions: function (file) { this.file = file; this.canImportAs = (como) => (/\.(aep|prproj)$/i.test(file.p) ? como === 2 : como === 1); },
		PREFType: { PREF_Type_MACHINE_INDEPENDENT: 0 },
		$: { fileName: HOST + '/index.jsx', os: win ? 'Windows 10' : 'Macintosh OS 14', global: {}, hiresTimer: 1, sleep() { } },
		app: {
			version: '25.0', buildName: '25.0x1',
			project: {
				file: null, selection: [], rootFolder: {},
				get numItems() { return projeto.itens.length; },
				item: (i) => projeto.itens[i - 1],
				items: { addFolder: (name) => new FolderItem({ name }) },
				importFile(o) {
					const a = arquivos[discoFiles.get(chave(o.file.p))];

					assert.strictEqual(o.importAs, 1);
					if (a.recusa) throw new Error('formato não suportado');
					projeto.importados.push(o.file.p);

					return new FootageItem({ name: o.file.p.replace(/.*\//, ''), file: o.file, width: a.w || 0, height: a.h || 0, hasVideo: !!a.w, hasAudio: !!a.som, frameRate: a.fps || 0, duration: a.parada ? 0 : a.dur, parada: !!a.parada, mainSource: { isStill: !!a.parada } });
				},
				importPlaceholder(name, width, height, frameRate, duration) {
					assert.ok(width >= 4 && height >= 4 && frameRate >= 1 && frameRate <= 99 && duration > 0 && duration <= 10800, 'placeholder: ' + [width, height, frameRate, duration]);

					return new FootageItem({ name, width, height, frameRate, duration, hasVideo: true, hasAudio: false, placeholder: true, mainSource: { isStill: false } });
				}
			},
			preferences: { getPrefAsString: () => '', getPrefAsLong: () => 0 }, settings: { haveSetting: () => false, getSetting: () => '', saveSetting() { } },
			executeCommand() { }, findMenuCommandId: () => 0,
			beginUndoGroup() { projeto.grupo = (projeto.grupo || 0) + 1; }, endUndoGroup() { }, beginSuppressDialogs() { projeto.mudo = (projeto.mudo || 0) + 1; }, endSuppressDialogs() { projeto.mudo--; }
		},
		system: { userName: 'designer', callSystem: () => '' }, alert() { throw new Error('alert'); }
	});

	readText(path.join(HOST, 'index.jsx')).split('\n').forEach((line) => {
		const m = line.match(/^#include\s+"([^"]+)"/);

		if (m) vm.runInContext(readText(path.resolve(HOST, m[1])).replace(/^#include.*$/gm, ''), ctx, { filename: m[1] });
		else if (/^var /.test(line)) vm.runInContext(line, ctx);
	});
	ctx.MAPA = mapa || { drives: [], shares: [], defaultServer: '' };
	vm.runInContext('padApplyConfig = padConfigDaAcao = function () { }; PAD_MAPA_DE_DRIVES = MAPA;', ctx);

	return {
		projeto, perguntas,
		importar(aaf, pathDoAaf) {
			const res = JSON.parse(ctx.PADX_call('importAaf', JSON.stringify({ path: pathDoAaf, name: 'EXEMPLO.aaf', aaf })));

			assert.ok(!projeto.mudo, 'os avisos do After ficaram desligados');
			if (!res.ok) throw new Error(res.error);

			return res.data;
		},
		comps: () => projeto.itens.filter((i) => i instanceof CompItem),
		midias: () => projeto.itens.filter((i) => i instanceof FootageItem)
	};
}

const perto = (a, b, oque) => assert.ok(Math.abs(a - b) < 1e-6, (oque || '') + ' ' + a + ' ≠ ' + b);
// [nome, primeiro quadro, quadro depois do último, segundo da mídia no primeiro quadro]
const layers = (comp) => comp.lista.map((l) => [l.source.name, Math.round(l.inPoint * comp.frameRate * 1000) / 1000, Math.round(l.outPoint * comp.frameRate * 1000) / 1000, Math.round((l.inPoint - l.startTime) * 1e5) / 1e5]);

const N30 = 30000 / 1001;
const N24 = 24000 / 1001;
const N60 = 60000 / 1001;
const VIDEO = { w: 1920, h: 1080, fps: N30, dur: 500, som: true };
const MAPA = { drives: [{ letter: 'L', path: '//servidor.exemplo/VFX/imagem/drive_l' }], shares: [], defaultServer: 'servidor.exemplo' };

(async () => {
	// ----- o leitor -----

	await test('o AAF do Premiere: as faixas num slot só, os cortes, a transição no ponto de corte, o som uma vez e o timecode', () => {
		const a = ler('premiere');
		const c = a.comps[0];

		assert.strictEqual(a.comps.length, 1);
		assert.deepStrictEqual([c.nome, c.taxa, c.largura, c.altura, c.duracao], ['SEQUÊNCIA DE EXEMPLO', [30000, 1001], 1920, 1080, 140]);
		assert.deepStrictEqual(c.timecode, { inicio: 107892, fps: 30, drop: true });
		assert.deepStrictEqual(c.video.map((f) => resumo(a, f)), [
			[['TOMADA #1 & A.mxf', 10, 44, 100], ['TOMADA 2.mov', 54, 56, 24], ['TOMADA #1 & A.mxf', 110, 30, 300]],
			[['SEM CAMINHO', 40, 20, 0]]
		]);
		assert.deepStrictEqual(c.audio.map((f) => resumo(a, f)), [[['TRILHA.wav', 0, 140, 48048]]]); // 30 quadros a 29,97, em amostras
		assert.deepStrictEqual(a.midias.map((m) => m.fontes.map((f) => f.caminhos)), [[['//servidor.exemplo/VFX/PASTA UM/TOMADA #1 & A.mxf']], [['C:/MATERIAL/TOMADA 2.mov']], [[]], [['/Volumes/VFX/SOM/TRILHA.wav']]]);
		assert.deepStrictEqual(a.fora, { efeitos: 0, transicoes: 1, velocidades: 0, titulos: 0, som: 0 });
	});

	await test('o AAF do Avid: a ordem das faixas pelo número, a fita no fim da cadeia, efeito, seletor, sequência dentro da outra e taxas diferentes', () => {
		const a = ler('avid');
		const c = a.comps[0];

		assert.strictEqual(a.comps.length, 1, 'a sequência de dentro não é uma comp');
		assert.deepStrictEqual([c.nome, c.taxa, c.largura, c.altura, c.duracao], ['CENA MONTADA', [24000, 1001], 1280, 720, 100]);
		assert.deepStrictEqual(c.video.map((f) => resumo(a, f)), [
			[['cena1.mxf', 0, 40, 200], ['cena1.mxf', 40, 30, 400], ['cena1.mxf', 70, 10, 20], ['cenação.mxf', 80, 20, 125]],
			[['EMBUTIDA', 24, 30, 5]]
		]);
		assert.deepStrictEqual(c.audio.map((f) => resumo(a, f)), [[['fala.wav', 24, 48, 96096]]]);
		assert.deepStrictEqual(a.midias.map((m) => [m.nome, m.embutida]), [['cena1.mxf', false], ['cenação.mxf', false], ['EMBUTIDA', true], ['fala.wav', false]]);
		assert.deepStrictEqual(a.fora, { efeitos: 1, transicoes: 0, velocidades: 1, titulos: 1, som: 0 });
	});

	await test('o arquivo que não é AAF, o vazio, o que não existe, o em círculo e o que só tem mídia: um erro claro', () => {
		assert.match(erroDe(() => AAF.read(gravar('vazio.aaf', ''))), /^#PAD_196 .*não é um AAF/);
		assert.match(erroDe(() => AAF.read(gravar('texto.aaf', 'x'.repeat(5000)))), /^#PAD_196 .*não é um AAF/);
		assert.match(erroDe(() => AAF.read(path.join(TMP, 'nao-existe.aaf'))), /^#PAD_196 .*não deu para ler.*ENOENT/);
		assert.match(erroDe(() => ler('em-circulo')), /^#PAD_196 .*aponta para ela mesma/);
		assert.match(erroDe(() => ler('so-midia')), /^#PAD_196 .*nenhuma sequência/);
	});

	await test('cortado ou embaralhado em qualquer lugar: lê ou dá o #PAD_196, sem travar e sem deixar o arquivo aberto', () => {
		let abertos = 0;
		const contando = Object.assign({}, fs, { openSync: (...a) => { abertos++; return fs.openSync(...a); }, closeSync: (fd) => { abertos--; return fs.closeSync(fd); } });
		const a = leitor(contando);
		let semente = 7;
		const acaso = (n) => (semente = (semente * 1103515245 + 12345) % 2147483648) % n;

		['premiere', 'avid'].forEach((nome) => {
			const inteiro = conteudo(nome);
			const tenta = (bytes, oque) => {
				const comeco = Date.now();
				const erro = erroDe(() => a.read(gravar('quebrado.aaf', bytes)));

				assert.ok(!erro || /^#PAD_196 - /.test(erro), oque + ': ' + erro);
				assert.ok(Date.now() - comeco < 5000, oque + ': demorou');
				assert.strictEqual(abertos, 0, oque + ': o arquivo ficou aberto');

				return erro;
			};

			for (let i = 1; i < 12; i++) assert.ok(tenta(inteiro.slice(0, Math.floor((inteiro.length * i) / 12)), nome + ' cortado em ' + i + '/12'), 'o cortado passou');
			for (let i = 0; i < 150; i++) {
				const bytes = Buffer.from(inteiro);

				// o cabeçalho e as tabelas, e qualquer lugar
				for (let k = 0; k < 40; k++) bytes[k % 2 ? 8 + acaso(4096) : acaso(bytes.length)] = acaso(256);
				tenta(bytes, nome + ' embaralhado ' + i);
			}
		});
	});

	await test('o caminho do Locator: rede, letra, Mac, o caminho longo do Windows, acento em Latin-1 e o % que não é código', () => {
		const casos = {
			'file://servidor/VFX/a%20b.mov': '//servidor/VFX/a b.mov',
			'file:////servidor/VFX/a.mov': '//servidor/VFX/a.mov',
			'file://?/UNC/servidor/VFX/_C#%20A%20&%20B.mxf': '//servidor/VFX/_C# A & B.mxf',
			'file:////?/UNC/servidor/VFX/a.mxf': '//servidor/VFX/a.mxf',
			'file://%3F/UNC/servidor/VFX/a.mxf': '//servidor/VFX/a.mxf',
			'\\\\?\\UNC\\servidor\\VFX\\a.mxf': '//servidor/VFX/a.mxf',
			'file://?/C:/MATERIAL/a.mov': 'C:/MATERIAL/a.mov',
			'file:///C%3a/MATERIAL/a.mov': 'C:/MATERIAL/a.mov',
			'file:///C|/MATERIAL/a.mov': 'C:/MATERIAL/a.mov',
			'file://localhost/C:/MATERIAL/a.mov': 'C:/MATERIAL/a.mov',
			'C:\\MATERIAL\\100%20.mov': 'C:/MATERIAL/100%20.mov',
			'file:///Volumes/VFX/a%23b.mov': '/Volumes/VFX/a#b.mov',
			'file://localhost/Volumes/VFX/a.mov': '/Volumes/VFX/a.mov',
			'file:///Macintosh%20HD/Users/x/a.mov': '/Users/x/a.mov',
			'file:///Volumes/VFX/cen%C3%A3o%20100%.mov': '/Volumes/VFX/cenão 100%.mov',
			'file:///Volumes/VFX/cen%E3o.mov': '/Volumes/VFX/cenão.mov',
			'http://servidor/a.mov': '',
			'': ''
		};

		Object.keys(casos).forEach((url) => assert.strictEqual(AAF.caminho(url), casos[url], url));
	});

	// ----- o host -----

	await test('no Mac: a pasta do AAF, os layers na ordem das faixas, os tempos em quadros e o som só das faixas de áudio', () => {
		const ae = novoAfter('Mac', {
			'/Volumes/VFX/PASTA UM/TOMADA #1 & A.mxf': VIDEO,
			'/Volumes/VFX/SOM/TRILHA.wav': { som: true, dur: 60 },
			'/Volumes/VFX/EDICAO/TOMADA 2.mov': VIDEO // ao lado do .aaf: o C:/MATERIAL é de outro computador
		}, MAPA);
		const res = ae.importar(ler('premiere'), '/Volumes/VFX/EDICAO/EXEMPLO.aaf');
		const [comp] = ae.comps();

		assert.deepStrictEqual(res, { name: 'EXEMPLO.aaf', comps: 1, clipes: 5, faltam: 1, recusadas: 0, embutidas: 0, cortadas: 0 });
		assert.strictEqual(ae.projeto.importados.length, 3, 'cada arquivo uma vez');
		assert.strictEqual(ae.projeto.grupo, 1, 'um grupo de desfazer');
		assert.ok(ae.projeto.itens.slice(1).every((i) => i.parentFolder === ae.projeto.itens[0]), 'tudo na pasta do AAF');
		assert.deepStrictEqual([comp.name, comp.width, comp.height, comp.frameRate], ['SEQUÊNCIA DE EXEMPLO', 1920, 1080, N30]);
		perto(comp.duration * N30, 140);
		perto(comp.displayStartTime, 107892 / N30);
		assert.strictEqual(comp.dropFrame, true);
		assert.deepStrictEqual(layers(comp), [
			['SEM CAMINHO', 40, 60, 0],
			['TOMADA #1 & A.mxf', 110, 140, 10.01],
			['TOMADA 2.mov', 54, 110, 0.8008],
			['TOMADA #1 & A.mxf', 10, 54, 3.33667],
			['TRILHA.wav', 0, 140, 1.001]
		]);
		assert.ok(comp.lista.slice(1, 4).every((l) => !l.audioEnabled), 'o som do vídeo tocaria em dobro');
		assert.ok(comp.lista[4].audioEnabled);

		const falta = ae.midias().find((m) => m.placeholder);

		assert.deepStrictEqual([falta.name, falta.width, falta.height, falta.frameRate], ['SEM CAMINHO', 1920, 1080, N30]);
	});

	await test('no Windows: a rede, a letra pelo mapa de drives e o caminho do Mac, sem outra regra de caminhos', () => {
		const ae = novoAfter('Win', {
			'//servidor.exemplo/VFX/PASTA UM/TOMADA #1 & A.mxf': VIDEO,
			'//servidor.exemplo/VFX/SOM/TRILHA.wav': { som: true, dur: 60 },
			'C:/MATERIAL/TOMADA 2.mov': VIDEO
		}, MAPA);
		const res = ae.importar(ler('premiere'), 'C:\\Users\\x\\Desktop\\EXEMPLO.aaf');

		assert.deepStrictEqual([res.clipes, res.faltam], [5, 1]);
		assert.deepStrictEqual(ae.projeto.importados.sort(), ['//servidor.exemplo/VFX/PASTA UM/TOMADA #1 & A.mxf', '//servidor.exemplo/VFX/SOM/TRILHA.wav', 'C:/MATERIAL/TOMADA 2.mov']);

		const letra = novoAfter('Mac', { '/Volumes/VFX/imagem/drive_l/A/x.mov': VIDEO }, MAPA);
		const aaf = ler('sessenta');

		aaf.midias[0].fontes[0].caminhos = ['L:/A/x.mov'];
		assert.strictEqual(letra.importar(aaf, '/Users/x/EXEMPLO.aaf').faltam, 0, 'a letra L: no Mac');
	});

	await test('nada achado: um placeholder por mídia, do tamanho e da duração dela, e a pasta que não existe é perguntada uma vez', () => {
		const ae = novoAfter('Mac', {}, MAPA);
		const aaf = ler('avid');

		// cem clipes da mesma pasta, com outro arquivo cada um
		for (let i = 0; i < 100; i++) {
			aaf.midias.push({ nome: 'n' + i + '.mxf', embutida: false, largura: 0, altura: 0, duracao: 0, fontes: [{ caminhos: ['/Volumes/FORA/MXF/n' + i + '.mxf'] }] });
			aaf.comps[0].video[1].push({ nome: 'n' + i, midia: aaf.midias.length - 1, inicio: i, duracao: 1, entradas: [{ quadros: 24 * 3600 * 10, taxa: [24, 1] }] });
		}

		const res = ae.importar(aaf, '/Users/x/EXEMPLO.aaf');

		assert.deepStrictEqual([res.clipes, res.faltam, res.embutidas], [106, 103, 1]);
		assert.ok(ae.perguntas.filter((p) => /FORA/.test(p)).length < 220, 'perguntas demais à rede: ' + ae.perguntas.filter((p) => /FORA/.test(p)).length);

		const cena = ae.midias().find((m) => m.name === 'cena1.mxf');

		assert.deepStrictEqual([cena.width, cena.height, cena.frameRate], [1280, 720, N24]);
		perto(cena.duration, 5000 / N24, 'a duração da mídia');
		// a entrada pelo timecode da fita (10 h) não cabe num placeholder
		assert.ok(ae.midias().find((m) => m.name === 'n5.mxf').duration <= 10800);
		perto(ae.midias().find((m) => m.name === 'cenação.mxf').frameRate, N60);
	});

	await test('a taxa arredondada: 60 no AAF e 59,94 na mídia é 59,94, contando em quadros, e o som do mesmo arquivo fica em sincronia', () => {
		const ae = novoAfter('Mac', { '/Volumes/VFX/ENTREVISTA.mov': { w: 3840, h: 2160, fps: N60, dur: 1000, som: true } }, MAPA);

		ae.importar(ler('sessenta'), '/Users/x/EXEMPLO.aaf');

		const [comp] = ae.comps();

		assert.strictEqual(ae.projeto.importados.length, 1, 'o vídeo e o som são o mesmo arquivo');
		assert.strictEqual(comp.frameRate, N60);
		perto(comp.duration * N60, 600);
		assert.deepStrictEqual(layers(comp), [['ENTREVISTA.mov', 0, 600, 100.1], ['ENTREVISTA.mov', 0, 600, 100.1]]);
		assert.deepStrictEqual(comp.lista.map((l) => [l.enabled, l.audioEnabled]), [[true, false], [false, true]]);

		// a de 60 mesmo, a de 50, e sem mídia: a do AAF
		[60, 50, 0].forEach((fps) => {
			const outro = novoAfter('Mac', fps ? { '/Volumes/VFX/ENTREVISTA.mov': { w: 3840, h: 2160, fps, dur: 1000 } } : {}, MAPA);

			outro.importar(ler('sessenta'), '/Users/x/EXEMPLO.aaf');
			assert.strictEqual(outro.comps()[0].frameRate, 60, 'mídia a ' + fps);
		});

		// 30000/1001 já é exata: a mídia de 30 não muda a comp
		const exata = novoAfter('Mac', { '/Volumes/VFX/PASTA UM/TOMADA #1 & A.mxf': Object.assign({}, VIDEO, { fps: 30 }) }, MAPA);

		exata.importar(ler('premiere'), '/Users/x/EXEMPLO.aaf');
		assert.strictEqual(exata.comps()[0].frameRate, N30);
	});

	await test('sem faixa de áudio no AAF, o som do vídeo fica; a imagem parada começa no começo; o tamanho vem da mídia', () => {
		const ae = novoAfter('Mac', { '/Volumes/VFX/ENTREVISTA.mov': { w: 1080, h: 1920, parada: true, som: true } }, MAPA);
		const aaf = ler('sessenta');

		aaf.comps[0].audio = [];
		aaf.comps[0].largura = aaf.comps[0].altura = 0;
		ae.importar(aaf, '/Users/x/EXEMPLO.aaf');

		const [comp] = ae.comps();

		assert.deepStrictEqual([comp.width, comp.height], [1080, 1920]);
		assert.deepStrictEqual(layers(comp), [['ENTREVISTA.mov', 0, 600, 0]]);
		assert.ok(comp.lista[0].audioEnabled);
	});

	await test('o arquivo que o After não abre vira placeholder; um projeto citado no AAF não é importado; o segundo arquivo da mídia vale', () => {
		const ae = novoAfter('Mac', { '/Volumes/VFX/ENTREVISTA.mov': { recusa: true } }, MAPA);

		assert.deepStrictEqual(ae.importar(ler('sessenta'), '/Users/x/EXEMPLO.aaf'), { name: 'EXEMPLO.aaf', comps: 1, clipes: 2, faltam: 0, recusadas: 1, embutidas: 0, cortadas: 0 });

		const projeto = novoAfter('Mac', { '/Volumes/VFX/a.prproj': VIDEO, '/Volumes/VFX/original.mov': Object.assign({}, VIDEO, { fps: 60 }) }, MAPA);
		const aaf = ler('sessenta');

		aaf.midias[0].fontes = [{ caminhos: ['/Volumes/VFX/a.prproj'] }, { caminhos: ['/Volumes/VFX/original.mov'] }];
		aaf.comps[0].video[0][0].entradas.push({ quadros: 6300, taxa: [60, 1] });
		projeto.importar(aaf, '/Users/x/EXEMPLO.aaf');
		assert.deepStrictEqual(projeto.projeto.importados, ['/Volumes/VFX/original.mov']);
		perto(projeto.comps()[0].lista[0].inPoint - projeto.comps()[0].lista[0].startTime, 105, 'a entrada é a do arquivo achado');
	});

	await test('a falha no meio: nada fica no projeto; se nem isso o After deixa, o erro diz em que pasta ficou', () => {
		const ae = novoAfter('Mac', { '/Volumes/VFX/ENTREVISTA.mov': VIDEO }, MAPA);

		ae.projeto.falhaNoLayer = 2;
		assert.throws(() => ae.importar(ler('sessenta'), '/Users/x/EXEMPLO.aaf'), /#PAD_196 .*recusou o layer.*nada ficou no projeto/);
		assert.strictEqual(ae.projeto.itens.length, 0);

		ae.projeto.falhaNoLayer = ae.projeto.layers + 1;
		ae.projeto.naoRemove = true;
		assert.throws(() => ae.importar(ler('sessenta'), '/Users/x/EXEMPLO.aaf'), /#PAD_196 .*ficou na pasta EXEMPLO\.aaf/);
	});

	await test('a sequência com mais de 3 horas entra até onde o After vai', () => {
		const ae = novoAfter('Mac', {}, MAPA);
		const aaf = ler('sessenta');

		aaf.comps[0].duracao = 60 * 3600 * 4;
		aaf.comps[0].video[0].push(Object.assign({}, aaf.comps[0].video[0][0], { inicio: 60 * 3600 * 3.5 }));

		const res = ae.importar(aaf, '/Users/x/EXEMPLO.aaf');

		assert.deepStrictEqual([res.cortadas, res.clipes, ae.comps()[0].duration], [1, 2, 10800]);
	});

	fs.rmSync(TMP, { recursive: true, force: true });
	console.log('\n' + passed + ' passaram, ' + failed + ' falharam.');
	process.exit(failed ? 1 : 0);
})();
