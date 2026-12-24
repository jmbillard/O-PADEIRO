#!/usr/bin/env node
/*

---------------------------------------------------------------
> O PADEIRO — o teste do preenchimento (fillBegin → fillStep → fillFinish)
---------------------------------------------------------------

Carrega a cadeia do host/index.jsx num contexto à parte (vm), com um modelo mínimo do projeto do After na memória
(app.project, CompItem, FolderItem, FootageItem, as layers, as propriedades com expressão, duplicate, replaceSource,
remove, importFile, que traz os itens do template numa pasta com o nome do .aep), e preenche templates pelo caminho de
verdade (PADX.fillBegin, PADX.fillStep, PADX.fillFinish), como o painel faz.

Os cenários:
  - as precomps de nome repetido (dois templates com "BG"; o mesmo template duas vezes): a precomp nova ganha _2 e as
    expressões do template novo que citam comp("BG") passam a citar a dela;
  - a precomp que lê a comp principal pelo nome: cada versão ganha a sua, lendo a própria versão;
  - a comp principal procurada só entre os itens desta importação (uma comp TEMPLATE antiga de mesmo nome fica);
  - a organização só dos itens desta rodada: as pastas e os itens do designer ficam como estavam.
  - o voltar e desfazer: sai só o que o preenchimento criou (a mídia importada na espera fica), e com outro projeto
    aberto ele recusa sem mexer em nada;
  - outro projeto aberto no meio (entre as versões, no fim, na fila de render ou no script): recusa (#PAD_160) sem mexer
    nele; o Salvar como e o primeiro salvar passam; o que o designer põe no projeto entre os passos continua dele;
  - um erro no meio de uma versão tira também as precomps dela; o mesmo .aep revertido no meio é dito (#PAD_167), e o
    voltar e desfazer não confunde os itens que ganharam os mesmos ids;
  - o template sem a comp TEMPLATE: o que a importação trouxe sai e as configurações do projeto voltam;
  - o _script.js que abre um grupo de desfazer e não fecha: fechado no fim; o alert dele vira aviso só na chamada;
  - a fila de render sem o template "Best Settings" (After em outro idioma): o item entra, com um aviso;
  - importar o template (duplo clique) organiza só o que entrou;
  - as configurações do projeto (8 bits, linear blending, engine) só num projeto novo.
  - o duplicar (A FORMINHA) e o desfazer do lote: sai só o que o lote criou (com item apagado, mexido ou em uso, a
    fila de render, outro projeto aberto, o projeto reaberto e o host recarregado).
  - fora do preenchimento: a atração do template, lida do _config.json para a lista de templates (#65).

O modelo é o mínimo que o preenchimento usa: não é o After. Roda em Node, sem dependências, sem navegador e sem
After: não é teste no After de verdade.

uso: node extension/scripts/test-preenchimento.js   (sai com 1 se algum caso falhar)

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
		console.log('✗ ' + name + '\n    ' + String(err && err.stack ? err.stack.split('\n').slice(0, 3).join('\n') : err).split('\n').join('\n    '));
	}
}

function eq(got, want, msg) {
	const a = JSON.stringify(got);
	const b = JSON.stringify(want);

	if (a !== b) throw new Error((msg ? msg + ': ' : '') + 'veio ' + a + ', esperado ' + b);
}

function ok(cond, msg) {
	if (!cond) throw new Error(msg);
}

// lê um arquivo do host como o ExtendScript: UTF-8 ou UTF-16 (o JSON lib.js), sem o BOM
function readSource(file) {
	const buf = fs.readFileSync(file);
	const text = buf[0] === 0xff && buf[1] === 0xfe ? buf.toString('utf16le') : buf.toString('utf8');

	return text.replace(/^﻿/, '');
}

// ---------------------------------------------------------------
// o disco de mentira (o .aep e o _config.json dos templates)
// ---------------------------------------------------------------

const disk = { files: {}, folders: { '/': true } };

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
Object.defineProperty(File.prototype, 'exists', { get() { return disk.files.hasOwnProperty(this.fsName); } });
Object.defineProperty(File.prototype, 'parent', { get() { return new Folder(this.path); } });
Object.defineProperty(File.prototype, 'modified', { get() { return this.exists ? new Date(1000) : null; } }); // sem o arquivo, nulo (como no After)
File.prototype.open = function (mode) { if (mode == 'w') disk.files[this.fsName] = ''; return true; };
File.prototype.read = function () { return disk.files[this.fsName] || ''; };
File.prototype.write = function (t) { disk.files[this.fsName] = (disk.files[this.fsName] || '') + t; return true; };
File.prototype.close = function () { return true; };
File.prototype.remove = function () { delete disk.files[this.fsName]; return true; };
// como no ExtendScript: o File renomeado passa a apontar para o nome novo (na mesma pasta)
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
Folder.prototype.getFiles = function () {
	return Object.keys(disk.files).filter((f) => f.replace(/\/[^\/]*$/, '') === this.fsName).map(function (f) { return new File(f); });
};

// ---------------------------------------------------------------
// o projeto do After de mentira
// ---------------------------------------------------------------

const PropertyType = { PROPERTY: 6212, INDEXED_GROUP: 6213, NAMED_GROUP: 6214 };

let nextId = 1;
let project = null;

// uma propriedade (com expressão, quando dá)
function Prop(matchName, value, canSetExpression) {
	this.name = matchName;
	this.matchName = matchName;
	this.propertyType = PropertyType.PROPERTY;
	this.canSetExpression = canSetExpression !== false;
	this.expression = '';
	this.numKeys = 0;
	this.value = value === undefined ? 0 : value;
}
Prop.prototype.setValue = function (v) { this.value = v; };
Prop.prototype.clone = function () {
	const copia = JSON.parse(JSON.stringify(this.value));
	// o documento de texto guarda o protótipo (o toString dele é o texto, como no After)
	const p = new Prop(this.matchName, this.value instanceof TextDoc ? Object.assign(new TextDoc(), copia) : copia, this.canSetExpression);

	p.expression = this.expression;

	return p;
};

// um grupo de propriedades (transformação, efeitos, máscaras, texto); a layer também é um
function Group(matchName, type) {
	this.name = matchName;
	this.matchName = matchName;
	this.propertyType = type || PropertyType.NAMED_GROUP;
	this.children = [];
}
Object.defineProperty(Group.prototype, 'numProperties', { get() { return this.children.length; } });
Group.prototype.property = function (x) {
	if (typeof x === 'number') return this.children[x - 1] || null;

	for (const c of this.children) if (c.name === x || c.matchName === x) return c;

	return null;
};
// o grupo (ou a propriedade) no caminho 'A/B/C', criado se faltar (o último pedaço é a propriedade)
Group.prototype.at = function (route) {
	const parts = route.split('/');
	let g = this;

	for (let i = 0; i < parts.length - 1; i++) {
		let next = g.property(parts[i]);

		if (!next) {
			next = new Group(parts[i], /Parade$/.test(parts[i]) ? PropertyType.INDEXED_GROUP : PropertyType.NAMED_GROUP);
			g.children.push(next);
		}
		g = next;
	}

	const last = parts[parts.length - 1];
	let p = g.property(last);

	if (!p) {
		p = new Prop(last);
		g.children.push(p);
	}

	return p;
};
Group.prototype.cloneInto = function (g) {
	for (const c of this.children) {
		if (c instanceof Prop) {
			g.children.push(c.clone());
		} else {
			const sub = new Group(c.matchName, c.propertyType);

			c.cloneInto(sub);
			g.children.push(sub);
		}
	}

	return g;
};

function AVLayer(name, source) {
	Group.call(this, 'layer');
	this.name = name;
	this.source = source || null;
	this.enabled = true;
	// toda layer tem transformação (com expressão ou não) e o marcador, que não aceita expressão
	this.at('ADBE Transform Group/ADBE Opacity').value = 100;
	this.children.push(new Prop('ADBE Marker', null, false));
}
AVLayer.prototype = Object.create(Group.prototype);
AVLayer.prototype.constructor = AVLayer;
AVLayer.prototype.replaceSource = function (src, fixExpressions) {
	this.source = src;
	this.fixedExpressions = fixExpressions;
};

// o TextDocument do After: o texto, e o toString dele devolve o texto
function TextDoc(text) {
	this.text = text || '';
}
TextDoc.prototype.toString = function () { return this.text; };

function TextLayer(name, text) {
	AVLayer.call(this, name, null);
	this.at('ADBE Text Properties/ADBE Text Document').value = new TextDoc(text);
}
TextLayer.prototype = Object.create(AVLayer.prototype);
TextLayer.prototype.constructor = TextLayer;

function LightLayer() {}
function CameraLayer() {}

function Item(name) {
	this.id = nextId++;
	this.name = name;
	this.comment = '';
	this._parent = null;
	project._items.push(this);
}
Object.defineProperty(Item.prototype, 'parentFolder', {
	get() { return this._parent || project.rootFolder; },
	set(f) { this._parent = f === project.rootFolder ? null : f; }
});
Item.prototype.remove = function () {
	const i = project._items.indexOf(this);

	if (i >= 0) project._items.splice(i, 1);
	this.removed = true;
};

function FolderItem(name, isRoot) {
	if (isRoot) {
		this.id = 0;
		this.name = 'Root';
		return;
	}
	Item.call(this, name);
}
FolderItem.prototype = Object.create(Item.prototype);
FolderItem.prototype.constructor = FolderItem;
FolderItem.prototype.children = function () {
	const me = this;

	return project._items.filter(function (it) { return it.parentFolder === me; });
};
Object.defineProperty(FolderItem.prototype, 'numItems', { get() { return this.children().length; } });
FolderItem.prototype.item = function (i) { return this.children()[i - 1]; };
FolderItem.prototype.remove = function () {
	this.children().forEach(function (c) { c.remove(); }); // o After apaga a pasta com o que tem dentro
	Item.prototype.remove.call(this);
};

function CompItem(name) {
	Item.call(this, name);
	this._layers = [];
	this.time = 0;
}
CompItem.prototype = Object.create(Item.prototype);
CompItem.prototype.constructor = CompItem;
Object.defineProperty(CompItem.prototype, 'numLayers', { get() { return this._layers.length; } });
CompItem.prototype.layer = function (x) {
	if (typeof x === 'number') return this._layers[x - 1];

	return this._layers.find(function (l) { return l.name === x; });
};
CompItem.prototype.addLayer = function (layer) {
	this._layers.push(layer);
	layer.containingComp = this;

	return layer;
};
// a comp duplicada: o nome com " 2" (como o After), a mesma pasta e a mesma etiqueta, as layers com as mesmas fontes
CompItem.prototype.duplicate = function () {
	const c = new CompItem(this.name + ' 2');

	c.comment = this.comment;
	c.parentFolder = this.parentFolder;

	for (const l of this._layers) {
		const copy = l instanceof TextLayer ? Object.create(TextLayer.prototype) : Object.create(AVLayer.prototype);

		Group.call(copy, 'layer');
		copy.name = l.name;
		copy.source = l.source;
		copy.enabled = l.enabled;
		l.cloneInto(copy);
		c.addLayer(copy);
	}

	return c;
};
// a comp apagada sai também das comps que a usavam (o After tira as layers dela)
CompItem.prototype.remove = function () {
	const me = this;

	Item.prototype.remove.call(this);
	project._items.forEach(function (it) {
		if (it instanceof CompItem) it._layers = it._layers.filter(function (l) { return l.source !== me; });
	});
};
Object.defineProperty(CompItem.prototype, 'usedIn', {
	get() {
		const me = this;

		return project._items.filter(function (it) {
			return it instanceof CompItem && it._layers.some(function (l) { return l.source === me; });
		});
	}
});
CompItem.prototype.openInViewer = function () {};

function FileSource() {}
function SolidSource() {}

function FootageItem(name, still) {
	Item.call(this, name);
	this.footageMissing = false;
	this.mainSource = new FileSource();
	this.mainSource.isStill = !!still;
	this.hasVideo = !still;
	this.file = { displayName: name };
}
FootageItem.prototype = Object.create(Item.prototype);
FootageItem.prototype.constructor = FootageItem;

function ImportOptions(file) {
	this.file = file;
}

// o que cada .aep traz (montado na importação): { caminho: function () { cria os itens } }
const TEMPLATES = {};

function newProject() {
	project = {
		_items: [],
		revision: 1, // cada grupo do desfazer que fecha é uma edição
		rootFolder: new FolderItem(null, true),
		get numItems() { return this._items.length; },
		item(i) { return this._items[i - 1]; },
		itemByID(id) { return this._items.find(function (it) { return it.id === id; }) || null; },
		items: {
			addFolder(name) { return new FolderItem(name); },
			addComp(name) { return new CompItem(name); }
		},
		// o .aep entra numa pasta com o nome do arquivo, na raiz, com as pastas dele dentro
		importFile(opts) {
			const folder = new FolderItem(opts.file.name);
			const made = TEMPLATES[opts.file.fsName]();

			made.forEach(function (it) {
				if (it.parentFolder === project.rootFolder) it.parentFolder = folder;
			});

			return folder;
		},
		renderQueue: {
			numItems: 0,
			items: { add() { return { outputModule() { return { templates: ['H.264 - Match Render Settings - 15 Mbps'] }; }, remove() {} }; } }
		},
		setDefaultImportFolder() {},
		selection: [],
		activeItem: null,
		xmpPacket: '',
		file: null,
		bitsPerChannel: 8, expressionEngine: 'javascript-1.0', linearBlending: true, timeDisplayType: 0
	};
	ctx.app.project = project;

	return project;
}

// ---------------------------------------------------------------
// a cadeia do host
// ---------------------------------------------------------------

const alertDoAfter = function () {}; // o alert do After, o de todos os scripts

const ctx = vm.createContext({
	File, Folder, TextLayer, AVLayer, CompItem, FolderItem, FootageItem, LightLayer, CameraLayer, FileSource, SolidSource,
	ImportOptions, PropertyType,
	TimeDisplayType: { TIMECODE: 0 },
	Shape: function () {}, KeyframeEase: function () {}, ExternalObject: function () {},
	PREFType: { PREF_Type_MACHINE_INDEPENDENT: 0 },
	$: { fileName: HOST + '/index.jsx', os: 'Macintosh OS 14', global: {}, hiresTimer: 1500000, sleep: function () {} },
	app: {
		version: '24.0', buildName: '24.0x1',
		project: null,
		preferences: { getPrefAsString: function () { return ''; }, getPrefAsLong: function () { return 0; } },
		executeCommand: function () {},
		findMenuCommandId: function (name) { return 'id:' + name; },
		beginUndoGroup: function () {}, endUndoGroup: function () { if (project) project.revision++; },
		beginSuppressDialogs: function () {}, endSuppressDialogs: function () {}
	},
	system: { userName: 'x', machineName: 'mac', callSystem: function () { return ''; } },
	alert: alertDoAfter,
	console
});
ctx.$.global = ctx; // como no After, o $.global é o próprio contexto (o alert, o templateData do _script.js)
// o _script.js do template, do disco de mentira
ctx.$.evalFile = function (file) { vm.runInContext(disk.files[file.fsName], ctx, { filename: file.fsName }); };
ctx.Folder.userData = new Folder('/userdata');
ctx.Folder.temp = new Folder('/tmp');
ctx.Folder.desktop = new Folder('/desk');
ctx.Folder.myDocuments = new Folder('/docs');
newProject();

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

// a produção escolhida (o preenchimento anota a do template)
ctx.padProducaoEscolhida = function () { return { name: 'PRODUCAO' }; };

// ---------------------------------------------------------------
// os templates
// ---------------------------------------------------------------

const PASTA = '/rede/templates';

// um template na rede: o .aep, o _config.json e o que a importação traz
function template(name, config, build) {
	const aep = PASTA + '/' + name + '/' + name + '.aep';

	disk.files[aep] = '';
	disk.files[PASTA + '/' + name + '/' + name + '_config.json'] = JSON.stringify(Object.assign({
		configName: name,
		compName: name,
		prefix: 'RDP',
		separator: '',
		textCase: 'upperCase',
		refTime: 0,
		inputLayers: [{ layerIndex: 1, method: 'textContent' }],
		importPath: '/import',
		outputPath: ['/saida']
	}, config || {}));
	TEMPLATES[aep] = build;

	return aep;
}

function comp(name, comment, layers, folder) {
	const c = new CompItem(name);

	c.comment = comment || '';
	if (folder) c.parentFolder = folder;
	(layers || []).forEach(function (l) { c.addLayer(l); });

	return c;
}

// uma layer com expressões: { 'caminho da propriedade': 'expressão' }
function layer(name, source, exprs, text) {
	const l = text != null ? new TextLayer(name, text) : new AVLayer(name, source);

	Object.keys(exprs || {}).forEach(function (route) { l.at(route).expression = exprs[route]; });

	return l;
}

const OPACIDADE = 'ADBE Transform Group/ADBE Opacity';
const POSICAO = 'ADBE Transform Group/ADBE Position';
const EFEITO = 'ADBE Effect Parade/Brilho/ADBE Slider Control-0001';
const MASCARA = 'ADBE Mask Parade/Mascara 1/ADBE Mask Shape';
const TEXTO = 'ADBE Text Properties/ADBE Text Document';

// RODAPE: a principal lê a precomp "BG" (na transformação, no efeito, na máscara e no texto) e a "BG FUNDO"
const RODAPE = template('RODAPE', {}, function () {
	const pastaComps = new FolderItem('COMPS');
	const bg = comp('BG', '', [layer('COR', null, { [EFEITO]: 'comp("BG").layer("COR").transform.opacity' })], pastaComps);
	const bgFundo = comp('BG FUNDO', '', [layer('LISO')], pastaComps);
	const foto = new FootageItem('foto_rodape.png', true);
	const principal = comp('RODAPE', 'TEMPLATE', [
		layer('TITULO', null, { [TEXTO]: 'value' }, 'EXEMPLO'),
		layer('FUNDO', bg, { [OPACIDADE]: "comp('BG').layer('COR').transform.opacity", [POSICAO]: 'comp( "BG FUNDO" ).width' }),
		layer('MASCARADO', bgFundo, { [MASCARA]: 'comp("BG").layer(1).mask(1).maskPath' }),
		layer('LEGENDA', null, { [TEXTO]: 'comp("BG").name + " / BG"' }, 'x'),
		layer('FOTO', foto)
	], pastaComps);

	return [pastaComps, bg, bgFundo, foto, principal];
});

// CARTELA: a principal tem a precomp MEIO, que tem a TXT (lê o título da principal pelo nome) e a LOGO (não lê)
const CARTELA = template('CARTELA', {}, function () {
	const txt = comp('TXT', '', [layer('ESPELHO', null, { [TEXTO]: 'comp("CARTELA").layer("TITULO").text.sourceText' }, '')]);
	const logo = comp('LOGO', '', [layer('MARCA', null, { [OPACIDADE]: 'thisComp.layer(1).transform.opacity' })]);
	const meio = comp('MEIO', '', [layer('TEXTO', txt), layer('MARCA', logo)]);
	const principal = comp('CARTELA', 'TEMPLATE', [
		layer('TITULO', null, {}, 'EXEMPLO'),
		layer('MEIO', meio),
		layer('ECO', null, { [OPACIDADE]: 'comp("CARTELA").layer("TITULO").transform.opacity' })
	]);

	return [txt, logo, meio, principal];
});

// preenche como o painel: o começo, um passo por versão e o fim → { versions: [CompItem], begin, finish }
function preencher(aep, text) {
	const begin = ctx.PADX.fillBegin({ uri: aep, text: text, quiet: true });
	const versions = [];

	for (let i = 0; i < begin.total; i++) {
		const step = ctx.PADX.fillStep({ index: i });

		versions.push(ctx.PADX_run.newComps[ctx.PADX_run.newComps.length - 1]);
		ok(versions[i].name === step.name, 'o passo devolveu outro nome');
	}

	const finish = ctx.PADX.fillFinish();

	return { versions: versions, begin: begin, finish: finish };
}

function comps(name) {
	return project._items.filter(function (it) { return it instanceof CompItem && it.name === name; });
}

function one(name) {
	const list = comps(name);

	ok(list.length === 1, 'esperada 1 comp "' + name + '", há ' + list.length);

	return list[0];
}

function expr(c, layerName, route) {
	return c.layer(layerName).at(route).expression;
}

// todas as expressões de todas as comps do projeto
function allExpressions() {
	const out = [];

	function walk(g, where) {
		for (const c of g.children) {
			if (c instanceof Prop) {
				if (c.expression) out.push({ where: where, expression: c.expression });
			} else {
				walk(c, where);
			}
		}
	}

	project._items.forEach(function (it) {
		if (it instanceof CompItem) it._layers.forEach(function (l) { walk(l, it.name + ' > ' + l.name); });
	});

	return out;
}

function pathOf(item) {
	const parts = [];

	for (let f = item.parentFolder; f !== project.rootFolder; f = f.parentFolder) parts.unshift(f.name);

	return '/' + parts.join('/');
}

// ---------------------------------------------------------------
// os cenários
// ---------------------------------------------------------------

test('a cadeia do host/index.jsx carrega sem erro', function () {
	if (loadErrors.length) throw new Error(loadErrors.join('\n'));
});

test('dois templates com "BG": a "BG" nova ganha _2 e as expressões do template novo citam a dela', function () {
	newProject();

	// a "BG" de outro template, já no projeto, com a própria expressão
	const antiga = comp('BG', 'OUTRO', [layer('COR ANTIGA', null, { [OPACIDADE]: 'comp("BG").layer(1).transform.opacity' })]);
	const r = preencher(RODAPE, 'ANA');
	const v = r.versions[0];

	eq(antiga.name, 'BG', 'a antiga continua BG');
	eq(expr(antiga, 'COR ANTIGA', OPACIDADE), 'comp("BG").layer(1).transform.opacity', 'a expressão da antiga');

	const nova = one('BG_2');

	ok(v.layer('FUNDO').source === nova, 'a layer FUNDO da versão usa a BG nova');
	eq(expr(v, 'FUNDO', OPACIDADE), "comp('BG_2').layer('COR').transform.opacity", 'transformação');
	eq(expr(v, 'MASCARADO', MASCARA), 'comp("BG_2").layer(1).mask(1).maskPath', 'máscara');
	eq(expr(v, 'LEGENDA', TEXTO), 'comp("BG_2").name + " / BG"', 'texto (o "BG" fora de comp() fica)');
	eq(expr(nova, 'COR', EFEITO), 'comp("BG_2").layer("COR").transform.opacity', 'efeito, na própria precomp');
	eq(expr(v, 'FUNDO', POSICAO), 'comp( "BG FUNDO" ).width', 'a BG FUNDO não tinha nome repetido: fica');
	one('BG FUNDO');
});

test('o mesmo template duas vezes: cada rodada lê a sua "BG"', function () {
	newProject();

	const r1 = preencher(RODAPE, 'ANA');
	const r2 = preencher(RODAPE, 'BIA');
	const bg1 = one('BG');
	const bg2 = one('BG_2');

	ok(r1.versions[0].layer('FUNDO').source === bg1, 'a 1ª rodada usa a BG');
	ok(r2.versions[0].layer('FUNDO').source === bg2, 'a 2ª rodada usa a BG_2');
	eq(expr(r1.versions[0], 'FUNDO', OPACIDADE), "comp('BG').layer('COR').transform.opacity", '1ª rodada');
	eq(expr(r2.versions[0], 'FUNDO', OPACIDADE), "comp('BG_2').layer('COR').transform.opacity", '2ª rodada');
	eq(expr(bg1, 'COR', EFEITO), 'comp("BG").layer("COR").transform.opacity', 'a BG da 1ª');
	eq(expr(bg2, 'COR', EFEITO), 'comp("BG_2").layer("COR").transform.opacity', 'a BG da 2ª');
	ok(r1.versions[0].name !== r2.versions[0].name, 'as versões com nomes diferentes');
});

test('a precomp que lê a principal: 3 versões, cada uma com a sua precomp lendo a própria versão', function () {
	newProject();

	const r = preencher(CARTELA, 'ANA\n\nBIA\n\nCAIO');
	const logo = one('LOGO');
	const meios = [];
	const txts = [];

	eq(r.versions.length, 3, 'versões');

	r.versions.forEach(function (v) {
		const meio = v.layer('MEIO').source;
		const txt = meio.layer('TEXTO').source;

		ok(meio && !meio.removed && meio.name !== 'MEIO', 'a MEIO da versão ' + v.name + ' é a dela (' + (meio && meio.name) + ')');
		ok(txt && !txt.removed && txt.name !== 'TXT', 'a TXT da versão ' + v.name + ' é a dela');
		eq(expr(txt, 'ESPELHO', TEXTO), 'comp("' + v.name + '").layer("TITULO").text.sourceText', 'a TXT de ' + v.name);
		eq(expr(v, 'ECO', OPACIDADE), 'comp("' + v.name + '").layer("TITULO").transform.opacity', 'a própria versão');
		ok(meio.layer('MARCA').source === logo, 'a LOGO (sem expressão da principal) é a mesma em todas');
		meios.push(meio);
		txts.push(txt);
	});

	ok(new Set(meios).size === 3 && new Set(txts).size === 3, 'uma MEIO e uma TXT por versão');

	// a principal saiu: nenhuma expressão cita CARTELA, e as precomps de antes (sem uso) saíram com ela
	const quebradas = allExpressions().filter(function (e) { return /comp\("CARTELA"\)/.test(e.expression); });

	eq(quebradas, [], 'expressões citando a principal apagada');
	eq(comps('CARTELA').length, 0, 'a principal saiu');
	eq(comps('MEIO').length + comps('TXT').length, 0, 'as precomps de antes, sem uso, saíram');
});

// quantas propriedades fn visita (no After, cada uma é uma consulta, com tudo parado)
function visitas(fn) {
	const property = Group.prototype.property;
	let n = 0;

	Group.prototype.property = function (x) { n++; return property.call(this, x); };
	try {
		fn();
	} finally {
		Group.prototype.property = property;
	}

	return n;
}

test('as propriedades: a versão de uma principal que não cita ninguém não é lida, e o fim lê cada uma no máximo uma vez', function () {
	// GRANDE: a principal com 200 propriedades, sem expressão, e três precomps que leem a principal
	const GRANDE = template('GRANDE', {}, function () {
		const pres = ['P1', 'P2', 'P3'].map(function (n) { return comp(n, '', [layer('ECO', null, { [TEXTO]: 'comp("GRANDE").layer(1).text.sourceText' }, '')]); });
		const layers = [layer('TITULO', null, {}, 'EXEMPLO')];

		for (let i = 0; i < 200; i++) layers[0].at('ADBE Material Options Group/P' + i);

		return pres.concat([comp('GRANDE', 'TEMPLATE', layers.concat(pres.map(function (p) { return layer(p.name, p); })))]);
	});

	newProject();

	const total = ctx.PADX.fillBegin({ uri: GRANDE, text: 'A\n\nB\n\nC\n\nD', quiet: true }).total;
	const passos = visitas(function () { for (let i = 0; i < total; i++) ctx.PADX.fillStep({ index: i }); });
	const fim = visitas(function () { ctx.PADX.fillFinish(); });

	ok(total === 4 && passos < 200 && fim < 200, 'passos ' + passos + ', fim ' + fim);
	eq(project._items.filter(function (it) { return /^P\d$/.test(it.name); }).length, 0, 'as precomps de antes ficaram');
	project._items.filter(function (it) { return it instanceof CompItem && /^P\d \(/.test(it.name); }).forEach(function (p) {
		const versao = /\((.*)\)$/.exec(p.name)[1];

		eq(p.layer(1).at(TEXTO).expression, 'comp("' + versao + '").layer(1).text.sourceText', p.name);
	});

	// a principal que se cita (CARTELA): as versões são lidas, e no fim cada propriedade uma vez
	newProject();
	const n = ctx.PADX.fillBegin({ uri: CARTELA, text: 'A\n\nB\n\nC', quiet: true }).total;

	for (let i = 0; i < n; i++) ctx.PADX.fillStep({ index: i });

	const todas = visitas(function () { project._items.forEach(function (it) { if (it instanceof CompItem) ctx.padEachExpression(it, function () {}); }); });

	ok(visitas(function () { ctx.PADX.fillFinish(); }) <= todas, 'o fim leu mais de uma vez');
});

test('a precomp que uma versão passou a citar no meio do preenchimento não sai no fim', function () {
	newProject();

	const n = ctx.PADX.fillBegin({ uri: CARTELA, text: 'A\n\nB', quiet: true }).total;

	ctx.PADX.fillStep({ index: 0 });
	ctx.PADX_run.newComps[0].layer(1).at(POSICAO).expression = 'comp("TXT").width';
	for (let i = 1; i < n; i++) ctx.PADX.fillStep({ index: i });
	ctx.PADX.fillFinish();
	eq(project._items.filter(function (it) { return it.name === 'TXT' || it.name === 'MEIO'; }).map(function (it) { return it.name; }), ['TXT']);
});

// uma principal sem expressão, com a precomp TXT, que a lê; e a principal que cita só a precomp
const SOLTA = template('SOLTA', {}, function () {
	const txt = comp('TXT', '', [layer('ECO', null, { [TEXTO]: 'comp("SOLTA").layer(1).text.sourceText' }, '')]);

	return [txt, comp('SOLTA', 'TEMPLATE', [layer('TITULO', null, {}, 'EXEMPLO'), layer('TXT', txt)])];
});
const LARGURA = template('LARGURA', {}, function () {
	const txt = comp('TXT', '', [layer('ECO', null, { [TEXTO]: 'comp("LARGURA").layer(1).text.sourceText' }, '')]);

	return [txt, comp('LARGURA', 'TEMPLATE', [layer('TITULO', null, { [POSICAO]: 'comp("TXT").width' }, 'EXEMPLO'), layer('TXT', txt)])];
});

// o designer mexe no projeto entre dois passos: uma edição (a revisão do After sobe)
function edita(l, texto) {
	l.at(POSICAO).expression = texto;
	project.revision++;
}

test('a expressão que o designer escreve no meio do preenchimento vale: na versão, no fim; na principal, nas versões seguintes', function () {
	const comps = function (n) { return project._items.filter(function (it) { return it instanceof CompItem && it.name === n; }).length; };

	newProject();
	ctx.PADX.fillBegin({ uri: SOLTA, text: 'A\n\nB', quiet: true });
	ctx.PADX.fillStep({ index: 0 });
	edita(ctx.PADX_run.newComps[0].layer(1), 'comp("TXT").width');
	ctx.PADX.fillStep({ index: 1 });
	ctx.PADX.fillFinish();
	eq(comps('TXT'), 1, 'a precomp citada pela versão');

	newProject();
	ctx.PADX.fillBegin({ uri: SOLTA, text: 'A\n\nB', quiet: true });
	ctx.PADX.fillStep({ index: 0 });
	ctx.PADX.fillStep({ index: 1 });
	edita(ctx.PADX_run.newComps[1].layer(1), 'comp("TXT").width');
	ctx.PADX.fillFinish();
	eq(comps('TXT'), 1, 'depois do último passo');

	newProject();
	ctx.PADX.fillBegin({ uri: SOLTA, text: 'A\n\nB', quiet: true });
	ctx.PADX.fillStep({ index: 0 });
	edita(ctx.PADX_run.templateComp.layer(1), 'comp("SOLTA").width');
	ctx.PADX.fillStep({ index: 1 });

	const b = ctx.PADX_run.newComps[1];

	eq(b.layer(1).at(POSICAO).expression, 'comp("' + b.name + '").width', 'a principal editada');
	ctx.PADX.fillFinish();
});

test('a principal que cita só uma precomp, e não a si mesma: cada versão cita a precomp dela', function () {
	newProject();

	const r = preencher(LARGURA, 'A\n\nB');

	r.versions.forEach(function (v) {
		eq(v.layer(1).at(POSICAO).expression, 'comp("' + v.layer(2).source.name + '").width', v.name);
		ok(v.layer(2).source.name !== 'TXT', 'a precomp é a da versão');
	});
});

test('uma comp TEMPLATE antiga de mesmo nome: o preenchimento usa a desta importação e não apaga a antiga', function () {
	newProject();

	const antiga = comp('RODAPE', 'TEMPLATE', [layer('ANTIGO', null, {}, 'VELHO')]);
	const r = preencher(RODAPE, 'ANA');
	const v = r.versions[0];

	ok(!antiga.removed && project._items.indexOf(antiga) >= 0, 'a antiga foi apagada');
	eq(antiga.name, 'RODAPE', 'a antiga continua com o nome');
	eq(antiga.layer(1).at(TEXTO).value.text, 'VELHO', 'a antiga não foi preenchida');
	ok(v.layer('FUNDO'), 'a versão veio da comp nova (tem a layer FUNDO)');
	eq(v.layer('TITULO').at(TEXTO).value.text, 'ANA', 'a versão preenchida');
	eq(comps('RODAPE').length, 1, 'só a antiga com o nome (a nova saiu no fim)');
});

test('as pastas do designer ficam intactas: só os itens desta rodada vão para as pastas configuradas', function () {
	newProject();

	const minhas = new FolderItem('MINHAS COISAS');
	const vazia = new FolderItem('VAZIA');
	const sub = new FolderItem('SUB');

	sub.parentFolder = minhas;

	const minhaComp = comp('MINHA COMP', '', [], sub);
	const minhaFoto = new FootageItem('minha_foto.png', true);

	minhaFoto.parentFolder = minhas;

	const solta = comp('SOLTA', 'EXPORTAR');
	const comps01 = new FolderItem('01 COMPS');
	const jaExistia = comp('JA EXISTIA', '', [], comps01);
	const antes = project._items.map(function (it) { return it.id + ' ' + pathOf(it) + ' ' + it.name; });

	const r = preencher(RODAPE, 'ANA');
	const depois = antes.filter(function (line) {
		const id = Number(line.split(' ')[0]);
		const it = project.itemByID(id);

		return !it || it.id + ' ' + pathOf(it) + ' ' + it.name !== line;
	});

	eq(depois, [], 'itens do designer que mudaram de pasta, de nome ou sumiram');
	ok(vazia.numItems === 0 && project._items.indexOf(vazia) >= 0, 'a pasta VAZIA do designer ficou');
	ok(solta.parentFolder === project.rootFolder && jaExistia.parentFolder === comps01 && minhaComp.parentFolder === sub, 'os itens do designer no lugar');

	eq(pathOf(r.versions[0]), '/01 COMPS', 'a versão na pasta de render');
	ok(r.versions[0].parentFolder === comps01, 'a 01 COMPS que já existia, reaproveitada');
	eq(pathOf(one('BG')), '/02 PRECOMPS', 'a precomp nova');
	eq(pathOf(project._items.find(function (it) { return it.name === 'foto_rodape.png'; })), '/03 ARQUIVOS/IMAGENS', 'a imagem nova');
	eq(project._items.filter(function (it) { return it instanceof FolderItem && /\.aep$/.test(it.name); }).length, 0, 'a pasta do .aep saiu');
	eq(project._items.filter(function (it) { return it instanceof FolderItem && it.name === 'COMPS'; }).length, 0, 'a pasta de dentro do .aep saiu');

	const vaziasNovas = project._items.filter(function (it) { return it instanceof FolderItem && it !== vazia && it.numItems === 0; });

	eq(vaziasNovas.map(function (f) { return f.name; }), [], 'pastas vazias criadas pelo preenchimento');
});

// ---------------------------------------------------------------
// voltar e desfazer, template sem comp, script do template, fila de render
// ---------------------------------------------------------------

// uma chamada do painel pelo caminho de verdade (PADX_call: os avisos em notes) → { ok, data, error, notes }
function call(method, args) {
	return JSON.parse(ctx.PADX_call(method, JSON.stringify(args || {})));
}

function names() {
	return project._items.map(function (it) { return it.name; }).sort();
}

// o _script.js de um template (na rede): roda no runEnd, depois da fila de render
const COM_SCRIPT = template('COM SCRIPT', {}, function () {
	return [comp('COM SCRIPT', 'TEMPLATE', [layer('TITULO', null, {}, 'EXEMPLO')])];
});

// outro projeto aberto no lugar do que estava, com os mesmos ids (no After eles se repetem de um projeto para o outro)
function outroProjeto(file) {
	const ids = project._items.map(function (it) { return it.id; });

	newProject();
	project.file = file ? new File(file) : null;
	ids.forEach(function (id, i) { comp('DO B ' + i, '').id = id; });

	return { project: project };
}

test('outro projeto aberto no meio do preenchimento: o passo, o fim, a fila e o script recusam (#PAD_160) sem mexer nele', function () {
	const volta = function (file) {
		newProject();
		project.file = file ? new File(file) : null;
		ok(call('fillBegin', { uri: COM_SCRIPT, text: 'ANA\n\nBIA', quiet: true }).ok, 'o começo');
		ok(call('fillStep', { index: 0 }).ok, 'a primeira versão');
	};
	const recusa = function (method, args) {
		const antes = names();
		const pastas = project._items.map(pathOf);
		const res = call(method, args);

		ok(!res.ok && /^#PAD_160/.test(res.error), method + ' devia recusar: ' + JSON.stringify(res));
		eq([names(), project._items.map(pathOf)], [antes, pastas], method + ': o B não mudou');

		return res.error;
	};

	disk.files[PASTA + '/COM SCRIPT/COM SCRIPT_script.js'] = 'app.project._items[0].name = "MEXEU";';

	try {
		volta('/projetos/A.aep');
		outroProjeto('/projetos/B.aep');
		ok(/abra o A\.aep/.test(recusa('fillStep', { index: 1 })), 'a mensagem diz qual abrir');
		recusa('fillFinish');
		ctx.PADX_run.outputs = ['/saida'];
		recusa('queueStep', { index: 0 });
		recusa('runEnd');

		// nunca salvo, trocado por outro nunca salvo
		volta('');
		outroProjeto('');
		recusa('fillStep', { index: 1 });
		recusa('fillFinish');
	} finally {
		delete disk.files[PASTA + '/COM SCRIPT/COM SCRIPT_script.js'];
		ctx.PADX_run = null;
	}
});

test('salvar no meio (o primeiro salvar e o Salvar como): o preenchimento segue, e o voltar e desfazer também', function () {
	newProject();
	comp('MINHA COMP', '');

	const antes = names();

	ok(call('fillBegin', { uri: RODAPE, text: 'ANA\n\nBIA', quiet: true }).ok, 'o começo');
	project.file = new File('/projetos/A.aep');
	ok(call('fillStep', { index: 0 }).ok, 'depois do primeiro salvar');
	project.file = new File('/projetos/A 2.aep');
	ok(call('fillStep', { index: 1 }).ok, 'depois do Salvar como');
	ok(call('fillFinish').ok, 'o fim');
	project.file = new File('/projetos/A 3.aep');

	const res = call('fillUndo');

	ok(res.ok, 'o desfazer: ' + res.error);
	eq(names(), antes, 'o projeto depois do desfazer');
});

test('o que o designer põe no projeto entre um passo e outro continua onde ele pôs, no fim e no voltar e desfazer', function () {
	newProject();
	ok(call('fillBegin', { uri: RODAPE, text: 'ANA\n\nBIA', quiet: true }).ok, 'o começo');
	call('fillStep', { index: 0 });

	const minha = comp('FEITA NO MEIO', '');
	const vazia = new FolderItem('PASTA NOVA');

	call('fillStep', { index: 1 });
	ok(call('fillFinish').ok, 'o fim');
	eq(pathOf(minha), '/', 'a comp do designer');
	ok(!vazia.removed, 'a pasta do designer saiu');
	ok(call('fillUndo').ok, 'o desfazer');
	eq(names(), ['FEITA NO MEIO', 'PASTA NOVA'], 'o que ficou');
});

test('o erro no começo do preenchimento devolve as configurações do projeto novo', function () {
	newProject();
	project.bitsPerChannel = 16;
	project.linearBlending = false;
	project.expressionEngine = 'extendscript';

	const SEM = template('SEM NADA', {}, function () { return [comp('OUTRA', 'TEMPLATE', [])]; });

	ok(/^#PAD_145/.test(call('fillBegin', { uri: SEM, text: 'ANA', quiet: true }).error), 'o erro');
	eq([project.bitsPerChannel, project.linearBlending, project.expressionEngine], [16, false, 'extendscript'], 'as configurações');
	eq(names(), [], 'os itens');
});

test('voltar e desfazer: sai só o que o preenchimento criou; a mídia importada na espera da fila fica', function () {
	newProject();
	project.file = new File('/projetos/A.aep');

	const minhas = new FolderItem('MINHAS COISAS');
	const minha = comp('MINHA COMP', '', [], minhas);
	const antes = names();

	preencher(RODAPE, 'ANA\n\nBIA');

	// na espera (a tela da fila de render), a pessoa importa uma mídia, solta na raiz e dentro de uma pasta dela
	const midia = new FootageItem('trilha.wav');
	const outra = new FootageItem('foto_da_pessoa.png', true);

	outra.parentFolder = minhas;

	const res = call('fillUndo');

	ok(res.ok, 'desfazer: ' + res.error);
	eq(names(), antes.concat(['foto_da_pessoa.png', 'trilha.wav']).sort(), 'o projeto depois do desfazer');
	ok(project._items.indexOf(midia) >= 0 && midia.parentFolder === project.rootFolder, 'a mídia da raiz ficou no lugar');
	ok(outra.parentFolder === minhas && minha.parentFolder === minhas, 'as da pasta da pessoa ficaram');
	eq(ctx.PADX_run, null, 'o preenchimento acabou');
});

test('voltar e desfazer com outro projeto salvo aberto: recusa (#PAD_140) e não tira nada', function () {
	newProject();
	project.file = new File('/projetos/A.aep');
	preencher(RODAPE, 'ANA');

	const { project: outro } = outroProjeto('/projetos/B.aep'); // a pessoa abriu outro .aep na espera
	const antes = names();
	const res = call('fillUndo');

	ok(!res.ok && /^#PAD_140/.test(res.error), 'devia recusar: ' + JSON.stringify(res));
	ok(project === outro, 'o projeto aberto trocou');
	eq(names(), antes, 'o projeto aberto não mudou');
	ok(ctx.PADX_run, 'o preenchimento continua (dá para voltar ao projeto e desfazer)');
	ctx.PADX_run = null;
});

test('voltar e desfazer com outro projeto não salvo aberto: recusa e não tira nada', function () {
	newProject();
	preencher(RODAPE, 'ANA');

	newProject(); // Arquivo > Novo projeto na espera
	comp('DO OUTRO PROJETO', '');
	new FolderItem('PASTA DO OUTRO');

	const antes = names();
	const res = call('fillUndo');

	ok(!res.ok && /^#PAD_140/.test(res.error), 'devia recusar: ' + JSON.stringify(res));
	eq(names(), antes, 'o outro projeto não mudou');
	ctx.PADX_run = null;
});

test('um erro no meio de uma versão (o replaceSource): as precomps dela saem com ela, e o desfazer não deixa nada', function () {
	newProject();
	comp('MINHA', '');

	const antes = project._items.map(function (i) { return i.name; });
	const replaceSource = AVLayer.prototype.replaceSource;

	ctx.PADX.fillBegin({ uri: CARTELA, text: 'ANA\n\nBIA', quiet: true });
	ctx.PADX.fillStep({ index: 0 });

	const umaVersao = project._items.length;
	let erro = '';

	AVLayer.prototype.replaceSource = function () { throw new Error('o After recusou'); };

	try {
		ctx.PADX.fillStep({ index: 1 });
	} catch (err) {
		erro = err.message;
	} finally {
		AVLayer.prototype.replaceSource = replaceSource;
	}

	eq(erro, 'o After recusou', 'o erro');
	eq(project._items.length, umaVersao, 'o que sobrou da versão');
	ctx.PADX.fillFinish();
	ctx.PADX.fillUndo();
	eq(project._items.map(function (i) { return i.name; }), antes, 'depois do desfazer');
});

test('o mesmo .aep revertido no meio: o passo e o fim dizem (#PAD_167), e o desfazer não tira os itens que ganharam os mesmos ids', function () {
	const abrir = function () {
		newProject();
		project.file = new File('/p/A.aep');
		comp('MINHA', '');
	};
	const recusa = function (method, args, code) {
		const res = JSON.parse(ctx.PADX_call(method, JSON.stringify(args || {})));

		ok(!res.ok && res.error.indexOf('#' + code) === 0, method + ': ' + JSON.stringify(res));
	};

	abrir();
	ctx.PADX.fillBegin({ uri: CARTELA, text: 'ANA\n\nBIA', quiet: true });
	ctx.PADX.fillStep({ index: 0 });
	abrir();
	recusa('fillStep', { index: 1 }, 'PAD_167');
	recusa('fillFinish', {}, 'PAD_167');

	abrir();
	preencher(CARTELA, 'ANA');

	const criados = ctx.PADX_run.created;

	abrir();
	Object.keys(criados).forEach(function (id) {
		if (criados[id] === 'comp') comp('TRABALHO ' + id, '').id = Number(id);
	});

	const antes = project._items.length;

	ok(antes > 2, 'nenhuma comp com o mesmo id');
	recusa('fillUndo', {}, 'PAD_140');
	eq(project._items.length, antes, 'os itens do designer');
});

test('voltar e desfazer: o item do designer com o id de um que o preenchimento criou e já saiu não é tirado', function () {
	newProject();
	comp('MINHA', '');
	preencher(CARTELA, 'ANA\n\nBIA');

	// uma comp do preenchimento apagada, e o id dela numa comp do designer (o After reaproveita os ids ao reabrir)
	const saiu = project._items.filter(function (i) { return i instanceof CompItem && ctx.PADX_run.created[i.id]; })[0];
	const id = saiu.id;

	saiu.remove();

	const trabalho = comp('TRABALHO', '');

	trabalho.id = id;

	const res = call('fillUndo');

	ok(res.ok, 'desfazer: ' + res.error);
	ok(project._items.indexOf(trabalho) >= 0, 'a comp do designer saiu: ' + names());
	eq(names(), ['MINHA', 'TRABALHO'], 'o que ficou');
});

test('o template sem a comp TEMPLATE: o erro (#PAD_145) e o que a importação trouxe sai do projeto', function () {
	newProject();

	const SEM = template('SEM PRINCIPAL', {}, function () {
		const pasta = new FolderItem('COMPS');

		return [pasta, comp('OUTRA', 'TEMPLATE', [], pasta), new FootageItem('fundo.png', true)];
	});

	comp('MINHA COMP', '');

	const antes = names();
	const res = call('fillBegin', { uri: SEM, text: 'ANA', quiet: true });

	ok(!res.ok && /^#PAD_145/.test(res.error), 'erro: ' + JSON.stringify(res));
	eq(names(), antes, 'o projeto depois do erro');
});

function rodarScript(code) {
	const undo = { open: 0, begins: 0 };
	const begin = ctx.app.beginUndoGroup;
	const end = ctx.app.endUndoGroup;

	ctx.app.beginUndoGroup = function () { undo.open++; undo.begins++; };
	ctx.app.endUndoGroup = function () { undo.open--; };
	disk.files[PASTA + '/COM SCRIPT/COM SCRIPT_script.js'] = code;

	try {
		newProject();
		preencher(COM_SCRIPT, 'ANA');
		undo.res = call('runEnd', {});
		undo.restored = ctx.app.beginUndoGroup !== begin && ctx.app.endUndoGroup !== end;
	} finally {
		ctx.app.beginUndoGroup = begin;
		ctx.app.endUndoGroup = end;
		delete disk.files[PASTA + '/COM SCRIPT/COM SCRIPT_script.js'];
	}

	return undo;
}

test('o _script.js que abre grupos de desfazer e não fecha: fechados no fim do runEnd', function () {
	const undo = rodarScript('app.beginUndoGroup("a"); app.beginUndoGroup("b"); app.endUndoGroup(); app.beginUndoGroup("c");');

	ok(undo.res.ok, 'runEnd: ' + undo.res.error);
	eq(undo.open, 0, 'grupos abertos depois do script');
	ok(undo.restored, 'o beginUndoGroup e o endUndoGroup do app voltaram a ser os de antes');
});

test('o _script.js que abre um grupo e quebra no meio: o erro (#PAD_021) e o grupo fechado', function () {
	const undo = rodarScript('app.beginUndoGroup("a"); naoExiste();');

	ok(!undo.res.ok && /^#PAD_021/.test(undo.res.error), 'erro: ' + JSON.stringify(undo.res));
	eq(undo.open, 0, 'grupos abertos depois do script');
});

test('o alert do _script.js vira aviso ao painel só durante a chamada; fora dela, o alert volta a ser o de antes', function () {
	ok(vm.runInContext('alert', ctx) === alertDoAfter, 'carregar o padeiro trocou o alert de todos os scripts do After');

	const undo = rodarScript('alert("o script do template avisou");');

	ok(undo.res.ok, 'runEnd: ' + undo.res.error);
	eq(undo.res.notes, ['o script do template avisou'], 'os avisos da chamada');
	ok(vm.runInContext('alert', ctx) === alertDoAfter, 'depois da chamada, o alert volta a ser o do After');
});

test('a fila de render sem o template "Best Settings" (After em outro idioma): o item entra e o painel recebe um aviso, uma vez', function () {
	newProject();
	disk.folders['/saida'] = true;

	const added = [];

	project.renderQueue.items.add = function (c) {
		const item = {
			comp: c,
			applyTemplate() { throw new Error('Can\'t apply template "Best Settings": not found'); },
			outputModule() { return { templates: [], applyTemplate() {}, file: null }; },
			outputModules: { add() {} },
			remove() {}
		};

		added.push(item);

		return item;
	};

	const r = preencher(RODAPE, 'ANA\n\nBIA');
	const begin = call('queueBegin', { outputTemplate: 'H.264' });
	const s1 = call('queueStep', { index: 0 });
	const s2 = call('queueStep', { index: 1 });

	ok(begin.ok && s1.ok && s2.ok, 'a fila: ' + [begin.error, s1.error, s2.error].join(' | '));
	eq(added.filter(function (i) { return r.versions.indexOf(i.comp) >= 0; }).length, 2, 'as duas versões na fila');
	ok((s1.notes || []).length === 1 && /^#PAD_141/.test(s1.notes[0]), 'o aviso no 1º item: ' + JSON.stringify(s1.notes));
	ok(!s2.notes, 'sem repetir o aviso no 2º: ' + JSON.stringify(s2.notes));
	ctx.PADX_run = null;
});

test('importar o template (duplo clique): só o que entrou vai para as pastas; as do designer ficam intactas', function () {
	newProject();

	const minhas = new FolderItem('MINHAS COISAS');
	const minha = comp('MINHA COMP', '', [], minhas);
	const solta = comp('SOLTA', 'EXPORTAR');
	const vazia = new FolderItem('VAZIA');
	const res = call('importTemplate', { uri: RODAPE, quiet: true });

	ok(res.ok, 'importar: ' + res.error);
	ok(minha.parentFolder === minhas && solta.parentFolder === project.rootFolder, 'os itens do designer no lugar');
	ok(project._items.indexOf(vazia) >= 0 && project._items.indexOf(minhas) >= 0, 'as pastas do designer ficaram');
	eq(pathOf(one('BG')), '/02 PRECOMPS', 'a precomp do template');
	eq(project._items.filter(function (it) { return it instanceof FolderItem && /\.aep$/.test(it.name); }).length, 0, 'a pasta do .aep saiu');
});

test('as configurações do projeto (8 bits, linear blending, engine): só no projeto novo; num projeto com coisa, nada muda', function () {
	newProject();
	project.bitsPerChannel = 16;
	project.linearBlending = false;
	project.expressionEngine = 'extendscript';
	comp('MINHA COMP', '');
	preencher(RODAPE, 'ANA');
	eq([project.bitsPerChannel, project.linearBlending, project.expressionEngine], [16, false, 'extendscript'], 'o projeto com coisa');
	ctx.PADX_run = null;

	newProject();
	project.bitsPerChannel = 16;
	project.linearBlending = false;
	project.expressionEngine = 'extendscript';
	preencher(RODAPE, 'ANA');
	eq([project.bitsPerChannel, project.linearBlending, project.expressionEngine], [8, true, 'javascript-1.0'], 'o projeto novo');

	ok(call('fillUndo').ok, 'desfazer');
	eq([project.bitsPerChannel, project.linearBlending, project.expressionEngine], [16, false, 'extendscript'], 'o desfazer devolve as de antes');
});

// ---------------------------------------------------------------
// os blocos e os campos do input
// ---------------------------------------------------------------

test('o layer vazio no meio da versão, pelo separador do template (docs/templates.md): fica escondido, e a versão é uma só', function () {
	const mudam = [1, 2, 3].map(function (i) { return { layerIndex: i, method: 'textContent' }; });

	[['|', 'ANA||SP'], ['|', 'ANA| |SP'], ['---', 'ANA\n---\n---\nSP']].forEach(function (c, i) {
		const aep = template('VAZIO' + i, { separator: c[0], inputLayers: mudam }, function () {
			return [comp('VAZIO' + i, 'TEMPLATE', [layer('NOME', null, {}, 'x'), layer('CARGO', null, {}, 'y'), layer('LUGAR', null, {}, 'z')])];
		});

		newProject();

		const r = preencher(aep, c[1]);
		const v = r.versions[0];

		eq([r.versions.length, v.layer(1).at(TEXTO).value.text, v.layer(2).enabled, v.layer(3).at(TEXTO).value.text], [1, 'ANA', false, 'SP'], JSON.stringify(c));
	});
	ctx.PADX_run = null;
});

test('linhas vazias no começo e no fim do input não viram versão; as do meio separam (também a que só tem espaço ou tab)', function () {
	[['ANA\n\n', 'ANA'], ['\n\nANA', 'ANA'], ['\n\n \n\nANA\n\nBIA\n\n  \n\n', 'ANA | BIA'], ['ANA\n\n\n\nBIA\n', 'ANA | BIA'], ['ANA\n\n \n\nBIA', 'ANA | BIA'], ['ANA\n \nBIA\n\t\nCARLA', 'ANA | BIA | CARLA']].forEach(function (c) {
		newProject();

		const r = preencher(RODAPE, c[0]);

		eq(r.versions.map(function (v) { return v.name.replace('RDP - ', ''); }).join(' | '), c[1], JSON.stringify(c[0]));
		eq(r.begin.total, r.versions.length, 'o total');
	});
	ctx.PADX_run = null;

	newProject();
	ok(/^#PAD_046/.test(call('fillBegin', { uri: RODAPE, text: '\n\n \n\n', quiet: true }).error || ''), 'só linhas vazias: vazio');
});

test('o separador de campos é texto literal (|, ., +, (, ---, com espaço), sem diferenciar a caixa; o \\n segue por linha', function () {
	[['|', 'ANA|ATRIZ'], ['.', 'ANA.ATRIZ'], ['+', 'ANA+ATRIZ'], ['(', 'ANA(ATRIZ'], ['[x]', 'ANA[X]ATRIZ'], ['---', 'ANA---ATRIZ'], ['---', 'ANA\n---\nATRIZ'], [' e ', 'ANA E ATRIZ'], ['\n', 'ANA\nATRIZ'], ['\\n', 'ANA\nATRIZ']].forEach(function (c, i) {
		const aep = template('SEP' + i, { separator: c[0], inputLayers: [{ layerIndex: 1, method: 'textContent' }, { layerIndex: 2, method: 'textContent' }] }, function () {
			return [comp('SEP' + i, 'TEMPLATE', [layer('NOME', null, {}, 'x'), layer('CARGO', null, {}, 'y')])];
		});

		newProject();

		const v = preencher(aep, c[1]).versions[0];

		eq([v.layer(1).at(TEXTO).value.text, v.layer(2).at(TEXTO).value.text, v.name], ['ANA', 'ATRIZ', 'RDP - ANA ATRIZ'], JSON.stringify(c));
	});
	ctx.PADX_run = null;
});

// ---------------------------------------------------------------
// a fila de render: um arquivo por output
// ---------------------------------------------------------------

test('dois outputs fora do ar (ou o modo local): um só render no output local; o _script.js ainda recebe as duas pastas', function () {
	const aep = template('DOIS OUTPUTS', { outputPath: ['/fora/a', '/fora/b', '/saida', '/saida'] }, function () {
		return [comp('DOIS OUTPUTS', 'TEMPLATE', [layer('TITULO', null, {}, 'x')])];
	});

	disk.folders['/saida'] = true;
	newProject();

	const mods = [];

	project.renderQueue.items.add = function () {
		const mine = [{ templates: [], applyTemplate() {} }];

		mods.push(mine);

		return { applyTemplate() {}, remove() {}, outputModule(n) { return mine[n - 1]; }, outputModules: { add() { mine.push({ applyTemplate() {} }); } } };
	};
	preencher(aep, 'ANA');
	mods.length = 0;

	const begin = call('queueBegin', { outputTemplate: 'H.264' });

	ok(begin.ok, begin.error);

	const files = [];

	ok(call('queueStep', { index: 0 }).ok, 'o passo');
	mods[0].forEach(function (m) { files.push(m.file.fsName); });
	eq(files.length, 2, 'outputs da comp: ' + files.join(', '));
	ok(new Set(files).size === 2 && files.indexOf('/saida/[compName].[fileextension]') >= 0, 'um arquivo por output: ' + files.join(', '));
	eq(ctx.templateData.outputPath.length, 4, 'as pastas do _script.js');
	eq(begin.data.outputs.length, 2, 'as pastas que o painel mostra');
	ctx.PADX_run = null;
});

test('dois outputs com o mesmo caminho em servidores (ou discos) diferentes: os dois ficam', function () {
	[['//srvA/PROMO/out', '//srvB/PROMO/out'], ['/Volumes/SSD-1/out', '/Volumes/SSD-2/out']].forEach(function (dois) {
		const antes = [ctx.padMountedPath, ctx.padReachOutputFolder, ctx.padPath];

		ctx.padMountedPath = ctx.padPath = function (p) { return p; };
		ctx.padReachOutputFolder = function () { return true; };
		ctx.PADX_run = { templateData: { outputPath: dois.concat(dois[0]) }, newComps: [], newOutputs: [] };

		try {
			const r = call('queueBegin', { outputTemplate: 'H.264' });

			ok(r.ok, r.error);
			eq(ctx.PADX_run.outputs, dois);
		} finally {
			ctx.padMountedPath = antes[0];
			ctx.padReachOutputFolder = antes[1];
			ctx.padPath = antes[2];
			ctx.PADX_run = null;
		}
	});
});

// fora do preenchimento, no mesmo disco de mentira: a lista de templates lê a atração do config (#65)
test('a config do template fora do lugar (quem salvava caiu no meio da troca): o template preenche com a de antes', function () {
	const config = RODAPE.replace(/\.ae[pt]$/, '_config.json');
	const troca = config.replace('.json', '.troca-1700000000000-1.json');

	disk.files[troca] = disk.files[config];
	delete disk.files[config];

	try {
		newProject();
		eq(preencher(RODAPE, 'ANA').versions.length, 1);
	} finally {
		disk.files[config] = disk.files[troca];
		delete disk.files[troca];
	}
});

test('a atração do template vem do _config.json; sem config ou sem atração, vazia', function () {
	disk.files['/lista/COM.aep'] = '';
	disk.files['/lista/COM_config.json'] = JSON.stringify({ atracao: { name: 'Tela Quente' } });
	disk.files['/lista/SEM ATRACAO.aep'] = '';
	disk.files['/lista/SEM ATRACAO_config.json'] = JSON.stringify({ configName: 'X' });
	disk.files['/lista/QUEBRADO.aep'] = '';
	disk.files['/lista/QUEBRADO_config.json'] = '{ atracao';
	disk.files['/lista/SEM CONFIG.aep'] = '';

	eq(ctx.padTemplateAtracao(new File('/lista/COM.aep')), 'Tela Quente', 'com a atração');
	eq(ctx.padTemplateAtracao(new File('/lista/SEM ATRACAO.aep')), '', 'config sem atração');
	eq(ctx.padTemplateAtracao(new File('/lista/QUEBRADO.aep')), '', 'config quebrado');
	eq(ctx.padTemplateAtracao(new File('/lista/SEM CONFIG.aep')), '', 'sem config');
});

// duplicar (PADX.duplicar): a comp aberta, os layers de texto escolhidos e um bloco por versão
function duplicavel(nome, textos, outrasComps) {
	newProject();
	(outrasComps || []).forEach(function (n) { comp(n, ''); });

	const c = comp(nome, 'EDIT', textos.map(function (t, i) { return layer('TXT' + (i + 1), null, {}, t); }));

	c.selectedLayers = vm.runInContext('[]', ctx);
	c._layers.forEach(function (l, i) { l.index = i + 1; c.selectedLayers.push(l); });
	project.activeItem = c;

	return c;
}

// como o painel chama: os argumentos em JSON, pelo PADX_call (os arrays nascem no contexto do host)
function chamar(method, args) {
	const res = JSON.parse(ctx.PADX_call(method, JSON.stringify(args)));

	if (!res.ok) throw new Error(res.error);

	return res.data;
}

function textoDe(c, i) {
	return c.layer(i).property('ADBE Text Properties').property('ADBE Text Document').value.text;
}

test('duplicar: cada versão escreve os layers, esconde o que ficou sem texto e troca o trecho do nome', function () {
	const c = duplicavel('RDP - ANA MARIA', ['ANA MARIA', 'APRESENTADORA']);
	const res = chamar('duplicar', { id: c.id, layers: [1, 2], versions: [['JOAO GOMES', 'DIRETOR'], ['PEDRO', '']], names: [] });
	const feitas = res.ids.map(function (id) { return project.itemByID(id); });

	eq(res.names.join(' | '), 'RDP - JOAO GOMES | RDP - PEDRO', 'os nomes');
	eq(textoDe(feitas[0], 1) + ' / ' + textoDe(feitas[0], 2), 'JOAO GOMES / DIRETOR', 'os textos da primeira');
	eq(feitas[1].layer(2).enabled, false, 'o layer sem texto fica escondido');
	eq(res.errors.length, 0, 'sem erros');
});

test('duplicar: o nome repetido ganha o primeiro _N livre, como no preencher, e o plano diz o mesmo nome', function () {
	const c = duplicavel('RDP - ANA', ['ANA'], ['RDP - JOAO', 'RDP - JOAO_2']);
	const plano = chamar('duplicarPlan', { versions: [['JOAO'], ['JOAO']] });
	const res = chamar('duplicar', { id: c.id, layers: [1], versions: [['JOAO'], ['JOAO']], names: [] });

	eq(res.names.join(' | '), 'RDP - JOAO_3 | RDP - JOAO_4', 'os nomes');
	eq(plano.names.map(function (n) { return n.name + (n.taken ? ' (já existia)' : ''); }).join(' | '), 'RDP - JOAO_3 (já existia) | RDP - JOAO_4 (já existia)', 'o plano');
});

test('duplicar: três chamadas seguidas (uma versão por vez, como a janela faz) dão três nomes', function () {
	const c = duplicavel('RDP - ANA', ['ANA']);
	const nomes = [1, 2, 3].map(function () { return chamar('duplicar', { id: c.id, layers: [1], versions: [['JOAO']], names: [] }).names[0]; });

	eq(nomes, ['RDP - JOAO', 'RDP - JOAO_2', 'RDP - JOAO_3']);
});

test('duplicar com o layer de nome: o nome repetido também ganha _2, _3 (dois renders não vão para o mesmo arquivo)', function () {
	const c = duplicavel('CARTELA', ['X', 'NOME FIXO']);

	c.layer(2).name = 'script_template_name';
	c.selectedLayers.pop();

	const nomes = [1, 2, 3].map(function () { return chamar('duplicar', { id: c.id, layers: [1], versions: [['JOAO']], names: [] }).names[0]; });

	eq(nomes, ['NOME FIXO', 'NOME FIXO_2', 'NOME FIXO_3']);
});

test('duplicar: o nome digitado vale como está e o texto de várias linhas entra com a quebra do After', function () {
	const c = duplicavel('CARTELA', ['X']);
	const res = chamar('duplicar', { id: c.id, layers: [1], versions: [['LINHA 1\nLINHA 2']], names: ['MEU NOME'] });

	eq(res.names[0], 'MEU NOME', 'o nome digitado');
	eq(textoDe(project.itemByID(res.ids[0]), 1), 'LINHA 1\rLINHA 2', 'a quebra do After (\\r)');
});

// o lote d'A FORMINHA: uma chamada por versão, com o mesmo lote; duplicarDesfazer tira só as comps dele
function loteDe(nomes, arquivo, outras) {
	const c = duplicavel('RDP - ANA', ['ANA'], outras);

	project.file = arquivo ? new File(arquivo) : null;
	ctx.PADX_duplicarLote = null;

	const ids = nomes.map(function (n, i) {
		return chamar('duplicar', { id: c.id, layers: [1], versions: [[n]], names: [], lote: 'L1', restam: nomes.length - 1 - i }).ids[0];
	});

	return { comp: c, ids: ids };
}

const nomesDasComps = function () { return project._items.map(function (it) { return it.name; }); };

// conta os grupos de desfazer abertos durante fn
function gruposDe(fn) {
	const antes = ctx.app.beginUndoGroup;
	const grupos = [];

	ctx.app.beginUndoGroup = function (n) { grupos.push(n); };
	try {
		fn();
	} finally {
		ctx.app.beginUndoGroup = antes;
	}

	return grupos;
}

test('desfazer o lote: sai só o que ele criou, num passo de desfazer; o segundo pedido não acha nada', function () {
	loteDe(['JOAO', 'MARIA', 'TONI'], '/projetos/A.aep', ['RDP - JOAO', 'ABERTURA']);

	comp('DO DESIGNER', ''); // criada depois do lote

	let res;
	const grupos = gruposDe(function () { res = chamar('duplicarDesfazer', { lote: 'L1' }); });

	eq(res.desfeitas, 3, 'as desfeitas');
	eq(grupos.length, 1, 'um passo só: ' + grupos.join(' | '));
	eq(nomesDasComps(), ['RDP - JOAO', 'ABERTURA', 'RDP - ANA', 'DO DESIGNER'], 'o que fica');
	eq(chamar('duplicarDesfazer', { lote: 'L1' }).desfeitas, 0, 'de novo');
	eq(nomesDasComps().length, 4, 'e nada mais sai');
});

test('desfazer o lote: num pedido só, a renomeada, a mexida, a em uso e a da fila saem; a apagada não conta; a homônima fica', function () {
	const l = loteDe(['JOAO', 'MARIA', 'TONI', 'BIA', 'LIA'], '');
	const feita = function (i) { return project.itemByID(l.ids[i]); };

	feita(0).name = 'APROVADA';
	feita(1).remove();
	comp('RDP - MARIA', ''); // outra com o nome da apagada
	feita(2).addLayer(layer('arte', null));

	const abertura = comp('ABERTURA', '', [layer('a', feita(3)), layer('b', l.comp)]);

	project.renderQueue = { numItems: 1, item: function () { return { comp: feita(4) }; } };
	eq(chamar('duplicarDesfazer', { lote: 'L1' }), { desfeitas: 4, falhas: [] });
	eq(nomesDasComps(), ['RDP - ANA', 'RDP - MARIA', 'ABERTURA'], 'o que fica');
	eq(abertura.numLayers, 1, 'a layer da que saiu sai junto (o After faz)');
});

test('desfazer o lote: a versão que o After não reconhece mais (voltou como outra) é dita pelo nome, e segue no lote', function () {
	const l = loteDe(['JOAO', 'MARIA', 'TONI'], '/projetos/A.aep');

	project.itemByID(l.ids[1]).remove();
	comp('RDP - MARIA', '').id = l.ids[1]; // o Ctrl+Z trouxe outro objeto com o mesmo id
	ctx.isValid = function (item) { return project._items.indexOf(item) >= 0; };

	try {
		const r = chamar('duplicarDesfazer', { lote: 'L1' });

		eq([r.desfeitas, r.falhas.length, r.falhas[0].id, r.falhas[0].name], [2, 1, l.ids[1], 'RDP - MARIA']);

		const de_novo = JSON.parse(ctx.PADX_call('duplicarDesfazer', JSON.stringify({ lote: 'L1' })));

		ok(!de_novo.ok && /^#PAD_175/.test(de_novo.error), 'de novo: ' + JSON.stringify(de_novo));
	} finally {
		delete ctx.isValid;
	}
});

test('desfazer o lote num projeto nunca salvo: com a original e tudo o que havia antes apagados, ainda é o mesmo projeto', function () {
	const l = loteDe(['JOAO', 'MARIA'], '');

	l.comp.remove();
	eq(chamar('duplicarDesfazer', { lote: 'L1' }).desfeitas, 2);
	eq(project.numItems, 0);
});

test('desfazer o lote depois de o host ser recarregado: o lote continua valendo', function () {
	loteDe(['JOAO', 'MARIA'], '/projetos/A.aep');
	vm.runInContext(readSource(path.join(HOST, 'duplicar.jsx')), ctx, { filename: 'duplicar.jsx' });
	eq(chamar('duplicarDesfazer', { lote: 'L1' }).desfeitas, 2);
});

test('desfazer o lote: todas já apagadas (o Cmd+Z do After): nenhuma sai, sem erro', function () {
	const l = loteDe(['JOAO', 'MARIA'], '/projetos/A.aep');

	l.ids.forEach(function (id) { project.itemByID(id).remove(); });
	eq(chamar('duplicarDesfazer', { lote: 'L1' }).desfeitas, 0);
	eq(nomesDasComps(), ['RDP - ANA']);
});

test('desfazer o lote com outro projeto aberto: recusa (#PAD_160) sem mexer nele, e segue valendo no de antes', function () {
	['/projetos/A.aep', ''].forEach(function (arquivo) {
		const l = loteDe(['JOAO', 'MARIA'], arquivo);
		const a = project;
		const b = newProject();

		b.file = arquivo ? new File('/projetos/B.aep') : null;
		l.ids.concat([l.comp.id]).forEach(function (id) { comp('DO B', '').id = id; }); // os ids repetem de um projeto para o outro

		const r = JSON.parse(ctx.PADX_call('duplicarDesfazer', JSON.stringify({ lote: 'L1' })));

		ok(!r.ok && /^#PAD_160/.test(r.error), 'devia recusar: ' + JSON.stringify(r));
		eq(b.numItems, 3, 'o B não mudou');

		// a versão seguinte do lote também não entra no B
		b.activeItem = b.itemByID(l.comp.id);

		const seguinte = JSON.parse(ctx.PADX_call('duplicar', JSON.stringify({ id: l.comp.id, layers: [1], versions: [['X']], names: [], lote: 'L1' })));

		ok(!seguinte.ok && /^#PAD_160/.test(seguinte.error), 'a versão seguinte devia recusar: ' + JSON.stringify(seguinte));
		eq(b.numItems, 3, 'o B não mudou com a versão seguinte');

		project = a;
		ctx.app.project = a;
		eq(chamar('duplicarDesfazer', { lote: 'L1' }).desfeitas, 2, 'de volta ao A');
	});
});

test('desfazer o lote com o projeto reaberto (as comps são outras, com os mesmos ids): recusa (#PAD_175) e nada sai', function () {
	const l = loteDe(['JOAO', 'MARIA'], '/projetos/A.aep');
	const b = newProject();

	b.file = new File('/projetos/A.aep');
	l.ids.forEach(function (id) { comp('RDP - JOAO', '').id = id; });
	ctx.isValid = function (item) { return project._items.indexOf(item) >= 0; }; // o item de um projeto fechado

	const r = JSON.parse(ctx.PADX_call('duplicarDesfazer', JSON.stringify({ lote: 'L1' })));

	delete ctx.isValid;
	ok(!r.ok && /^#PAD_175/.test(r.error), 'devia recusar: ' + JSON.stringify(r));
	eq(b.numItems, 2, 'nada saiu');
});

test('desfazer o lote: outro lote, ou nenhum, recusa (#PAD_175); o Salvar como no meio passa', function () {
	const l = loteDe(['JOAO'], '');

	const r = JSON.parse(ctx.PADX_call('duplicarDesfazer', JSON.stringify({ lote: 'L0' })));

	ok(!r.ok && /^#PAD_175/.test(r.error), 'devia recusar: ' + JSON.stringify(r));
	eq(project.numItems, 2, 'nada saiu');
	project.file = new File('/projetos/SALVO.aep');
	project.itemByID(l.ids[0]).remove = function () { throw new Error('em uso'); };

	const falha = JSON.parse(ctx.PADX_call('duplicarDesfazer', JSON.stringify({ lote: 'L1' })));

	ok(!falha.ok && /^#PAD_175.*RDP - JOAO/.test(falha.error), 'a que não saiu é dita: ' + JSON.stringify(falha));
	delete project.itemByID(l.ids[0]).remove;
	eq(chamar('duplicarDesfazer', { lote: 'L1' }).desfeitas, 1, 'e dá para tentar de novo');
});

test('desfazer o lote: com uma das versões aberta, a comp original volta para a tela', function () {
	const l = loteDe(['JOAO'], '');
	let aberta = 0;

	l.comp.openInViewer = function () { aberta++; };
	project.activeItem = project.itemByID(l.ids[0]);
	chamar('duplicarDesfazer', { lote: 'L1' });
	eq(aberta, 1);
});

test('duplicar: a versão que quebra no meio não deixa a comp pela metade no projeto', function () {
	const c = duplicavel('RDP - ANA', ['ANA']);
	const antes = ctx.overwriteCompName;

	ctx.overwriteCompName = function () { throw new Error('quebrou'); };

	try {
		const r = JSON.parse(ctx.PADX_call('duplicar', JSON.stringify({ id: c.id, layers: [1], versions: [['JOAO']], names: [], lote: 'L2' })));

		ok(!r.ok && /quebrou/.test(r.error), JSON.stringify(r));
		eq(nomesDasComps(), ['RDP - ANA']);
	} finally {
		ctx.overwriteCompName = antes;
	}
});

test('duplicar: a comp pela metade que o After não deixa tirar é dita pelo nome, e o Desfazer a tira sem contar', function () {
	const c = duplicavel('RDP - ANA', ['ANA']);
	const nome = ctx.overwriteCompName;
	const tirar = CompItem.prototype.remove;
	const uma = function (t, restam) { return JSON.parse(ctx.PADX_call('duplicar', JSON.stringify({ id: c.id, layers: [1], versions: [[t]], names: [], lote: 'L3', restam: restam }))); };

	uma('JOAO', 1);
	ctx.overwriteCompName = function () { throw new Error('quebrou'); };
	CompItem.prototype.remove = function () { throw new Error('presa'); };

	try {
		const r = uma('MARIA', 0);

		ok(!r.ok && /quebrou \(a comp RDP - ANA 2 ficou pela metade no projeto\)/.test(r.error), JSON.stringify(r));
	} finally {
		ctx.overwriteCompName = nome;
		CompItem.prototype.remove = tirar;
	}

	const d = chamar('duplicarDesfazer', { lote: 'L3' });

	eq(d, { desfeitas: 1, falhas: [] });
	eq(nomesDasComps(), ['RDP - ANA']);
});

test('duplicar: criada a comp, a guarda do projeto que não deu para ler não vira erro', function () {
	const c = duplicavel('RDP - ANA', ['ANA']);
	const antes = ctx.padGuardarProjeto;
	const uma = function (t, restam) { return JSON.parse(ctx.PADX_call('duplicar', JSON.stringify({ id: c.id, layers: [1], versions: [[t]], names: [], lote: 'L4', restam: restam }))); };

	uma('JOAO', 1);
	ctx.padGuardarProjeto = function () { throw new Error('guarda'); };

	try {
		const r = uma('MARIA', 0);

		ok(r.ok && r.data.count === 1, JSON.stringify(r));
	} finally {
		ctx.padGuardarProjeto = antes;
	}

	eq(chamar('duplicarDesfazer', { lote: 'L4' }).desfeitas, 2);
});

test('o host não é recarregado no meio do lote; com a última versão, já pode', function () {
	const carregador = readSource(path.join(HOST, 'loader.jsx'));

	vm.runInContext(carregador, ctx, { filename: 'loader.jsx' });
	vm.runInContext('PADX_hostLoaded()', ctx);

	const c = duplicavel('RDP - ANA', ['ANA']);
	const estado = function (restam) {
		chamar('duplicar', { id: c.id, layers: [1], versions: [['JOAO']], names: [], lote: 'L9', restam: restam });

		return vm.runInContext('PADX_hostState("/x", "node|outra")', ctx);
	};

	ctx.PADX_run = null;
	eq([estado(1), estado(0)], ['ocupado', 'load']);
});

// fora do preenchimento: o religar único (padReligar) do migrar, d'O ARQUIVISTA e d'O CATADOR
test('religar: o item mapeado troca de arquivo, a sequência entra pelo primeiro quadro e o recusado volta nas falhas', function () {
	newProject();
	disk.files['/novo/foto.png'] = '';
	disk.files['/novo/seq/quadro_0001.png'] = '';
	disk.files['/novo/video.mov'] = '';

	const foto = new FootageItem('foto.png', true);
	const seq = new FootageItem('quadro_0001.png', false);
	const video = new FootageItem('video.mov', false);
	const fica = new FootageItem('fica.png', true);
	const feito = [];

	foto.file = new File('/velho/foto.png');
	seq.file = new File('/velho/seq/quadro_0001.png');
	video.file = new File('/velho/video.mov');
	fica.file = new File('/velho/fica.png');
	foto.replace = function (f) { feito.push('foto ' + f.fsName); };
	seq.replaceWithSequence = function (f) { feito.push('seq ' + f.fsName); };
	video.replace = function () { throw new Error('o After recusou'); };
	fica.replace = function () { feito.push('fica'); };

	const novos = { 'foto.png': '/novo/foto.png', 'quadro_0001.png': '/novo/seq/quadro_0001.png', 'video.mov': '/novo/video.mov' };

	ctx.padReligarTeste = function (item) { return novos[item.name] ? new File(novos[item.name]) : null; };

	const res = vm.runInContext('padReligar(padReligarTeste)', ctx);

	eq(res.religados, 2, 'religados');
	eq(res.falhas.join(','), 'video.mov', 'a falha');
	eq(feito.join(' | '), 'foto /novo/foto.png | seq /novo/seq/quadro_0001.png', 'o que trocou');
});

// o registro de uso em CSV: as linhas que esperavam no arquivo antigo (log_pendente.json) entram junto e o antigo sai
test('registro de uso: as linhas pendentes do nome antigo são gravadas; sem a pasta, ficam no arquivo novo', function () {
	const antes = {};

	['padLerSecao', 'padLocalMode', 'padProductionFolder'].forEach(function (nome) { antes[nome] = ctx[nome]; });
	ctx.padLerSecao = function (nome) { return nome == 'registroDeUso' ? { mode: 'csv', webhook: '' } : true; };
	ctx.padLocalMode = function () { return false; };
	ctx.padProductionFolder = function () { return new Folder('/T'); };

	const prefs = vm.runInContext('scriptPreferencesPath', ctx);
	const antigo = prefs + '/log_pendente.json';
	const novo = prefs + '/registro-de-uso-pendente.json';

	try {
		disk.folders['/T'] = true;
		disk.files[antigo] = JSON.stringify([{ folder: '/T', line: '"velha"' }]);
		vm.runInContext('padWriteRegistroDeUso({ data: "nova" })', ctx);

		const linhas = disk.files['/T/O_PADEIRO_log.csv'].split('\n');

		eq(linhas[1] + ' ' + linhas[2], '"velha" "nova";"";"";"";"";"";""', 'as linhas do CSV');
		eq([antigo in disk.files, novo in disk.files].join(), 'false,false', 'os arquivos de pendentes');

		delete disk.folders['/T'];
		disk.files[antigo] = JSON.stringify([{ folder: '/T', line: '"velha"' }]);
		vm.runInContext('padWriteRegistroDeUso({ data: "outra" })', ctx);

		eq(JSON.parse(disk.files[novo]).length, 2, 'as pendentes no arquivo novo');
		eq(antigo in disk.files, false, 'o antigo saiu');
	} finally {
		Object.keys(antes).forEach(function (nome) { ctx[nome] = antes[nome]; });
		delete disk.files[novo];
		delete disk.files['/T/O_PADEIRO_log.csv'];
	}
});

// as pendentes que não se leem não se perdem: o arquivo fica de lado, com aviso; a lista que é objeto não lança
test('registro de uso: o arquivo de pendentes ilegível (ou que não é lista) fica de lado, e a linha nova é gravada', function () {
	const antes = {};

	['padLerSecao', 'padLocalMode', 'padProductionFolder', 'padAviso'].forEach(function (nome) { antes[nome] = ctx[nome]; });
	ctx.padLerSecao = function (nome) { return nome == 'registroDeUso' ? { mode: 'csv', webhook: '' } : true; };
	ctx.padLocalMode = function () { return false; };
	ctx.padProductionFolder = function () { return new Folder('/T'); };

	const avisos = [];

	ctx.padAviso = function (t) { avisos.push(t); };

	const prefs = vm.runInContext('scriptPreferencesPath', ctx);
	const novo = prefs + '/registro-de-uso-pendente.json';
	const deLado = function () {
		return Object.keys(disk.files).filter(function (f) { return /registro-de-uso-pendente-ilegivel-\d+\.json$/.test(f); });
	};

	try {
		disk.folders['/T'] = true;
		['{ quebrado', JSON.stringify({ folder: '/T', line: '"objeto"' })].forEach(function (conteudo, n) {
			disk.files[novo] = conteudo;
			vm.runInContext('padWriteRegistroDeUso({ data: "nova' + n + '" })', ctx);

			const guardados = deLado();

			eq(guardados.length, 1, 'o arquivo de lado (' + n + ')');
			eq(disk.files[guardados[0]], conteudo, 'o conteúdo de lado, intacto (' + n + ')');
			eq(/"nova/.test(disk.files['/T/O_PADEIRO_log.csv']), true, 'a linha nova no CSV (' + n + ')');
			eq(/^#PAD_153 - registro de uso/.test(avisos[avisos.length - 1]), true, 'o aviso (' + n + ')');
			delete disk.files[guardados[0]];
			delete disk.files['/T/O_PADEIRO_log.csv'];
		});
	} finally {
		Object.keys(antes).forEach(function (nome) { ctx[nome] = antes[nome]; });
		delete disk.files[novo];
		delete disk.folders['/T'];
	}
});

console.log('');

if (failed) {
	console.log(failed + ' de ' + (failed + passed) + ' casos falharam no preenchimento.');
	process.exit(1);
}

console.log('preenchimento: ' + passed + ' casos passaram.');
