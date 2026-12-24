/* eslint-disable no-undef */
/*

---------------------------------------------------------------
> o projeto aberto: as comps, os arquivos, as expressões e o desfazer
---------------------------------------------------------------

O que as libs antigas e os módulos do host perguntam ao projeto aberto no After: a lista de comps, o arquivo de cada
item (o caminho, se falta, se é uma sequência de imagens e os quadros dela), as expressões das layers, o retrato do
projeto (o que entrou depois), o output do último item da fila de render e os grupos de desfazer (Ctrl+Z) do padeiro.

*/

// Lista de comps do projeto.
function getComps() {
	var compArray = [];

	for (var i = 1; i <= app.project.numItems; i++) {
		var comp = app.project.item(i);

		if (comp instanceof CompItem) compArray.push(comp);
	}

	return compArray;
}

// Os grupos de desfazer (Ctrl+Z) do padeiro: um só por vez. um grupo dentro de outro entra no de fora (o After
// Effects reclama de grupos aninhados ou deixados abertos: "Undo group mismatch, will attempt to fix") e, no fim de
// cada chamada do painel, o que tiver ficado aberto é fechado (PADX_call).
var PAD_UNDO_DEPTH = 0;

function padUndoBegin(name) {
	if (PAD_UNDO_DEPTH++ == 0) app.beginUndoGroup(name);
}

function padUndoEnd() {
	if (PAD_UNDO_DEPTH <= 0) return;
	if (--PAD_UNDO_DEPTH == 0) app.endUndoGroup();
}

function padUndoClose() {
	if (PAD_UNDO_DEPTH > 0) {
		PAD_UNDO_DEPTH = 0;

		try {
			app.endUndoGroup();
		} catch (err) { }
	}
}

function padGroup(name, fn) {
	padUndoBegin(name);

	try {
		return fn();
	} finally {
		padUndoEnd();
	}
}

// Cada propriedade com expressão dentro de 'group' (uma layer: a transformação, os efeitos, as máscaras, o texto…),
// em qualquer profundidade: fn(propriedade, expressão)
function padEachExpressionIn(group, fn) {
	for (var i = 1; i <= group.numProperties; i++) {
		var prop = null;

		try {
			prop = group.property(i);
		} catch (err) { }

		if (!prop) continue;

		if (prop.propertyType != PropertyType.PROPERTY) {
			padEachExpressionIn(prop, fn);
			continue;
		}

		var text = '';

		try {
			if (prop.canSetExpression) text = prop.expression;
		} catch (err) { }

		if (text) fn(prop, text);
	}
}

// Cada propriedade com expressão das layers de 'comp': fn(propriedade, expressão)
function padEachExpression(comp, fn) {
	for (var l = 1; l <= comp.numLayers; l++) padEachExpressionIn(comp.layer(l), fn);
}

// Reescreve as expressões de 'comp' que citam comp("ANTIGO") para o nome novo, pelo mapa { ANTIGO: 'NOVO' }
// (regras/referencias-de-comp.js)
function padRewriteCompRefs(comp, map) {
	padEachExpression(comp, function (prop, text) {
		var out = PAD_REFERENCIAS_DE_COMP.rewrite(text, map);

		if (out === text) return;

		try {
			prop.expression = out;
		} catch (err) { }
	});
}

// Alguma expressão de 'comp' cita, em comp("…"), um dos nomes de 'names'?
function padCitesComps(comp, names) {
	var found = false;

	padEachExpression(comp, function (prop, text) {
		for (var n = 0; n < names.length && !found; n++) {
			if (PAD_REFERENCIAS_DE_COMP.cites(text, names[n])) found = true;
		}
	});

	return found;
}

// A fonte da layer, se for uma comp (a precomp); senão null
function padLayerComp(layer) {
	var source = null;

	try {
		source = layer.source;
	} catch (err) { }

	return source instanceof CompItem ? source : null;
}

var PAD_IMAGE_EXT = /\.(png|jpe?g|tiff?|exr|dpx|tga|bmp|psd|cin|hdr|sgi|webp|gif|heic|ai|eps|pdf|svg|cr2|dng|arw|nef)$/i;

function padItemExt(item) {
	return getFileExt(padDecodedName(item.file));
}

// Sequência de imagens: não é still, com extensão de imagem e um número no fim do nome.
function padIsSequence(item) {
	try {
		return !item.mainSource.isStill && PAD_IMAGE_EXT.test(item.file.name) && /\d+\.[^.]+$/.test(padDecodedName(item.file));
	} catch (err) {
		return false;
	}
}

function padRegExpEscape(text) {
	return String(text).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// Os quadros da sequência na pasta dela: { base, files: [File], first: File }.
// Só o trecho usado (do primeiro quadro, pela duração do item), quando a duração é conhecida.
function padSequenceFrames(item) {
	var name = padDecodedName(item.file);
	var m = /^(.*?)(\d+)(\.[^.]+)$/.exec(name);
	var re = new RegExp('^' + padRegExpEscape(m[1]) + '(\\d+)' + padRegExpEscape(m[3]) + '$', 'i');
	var start = parseInt(m[2], 10);
	var count = 0;

	try {
		count = Math.round(item.duration * item.frameRate);
	} catch (err) { }

	var all = item.file.parent.getFiles();
	var frames = [];
	var at = {}; // { número: onde ele está em frames }
	var exact = function (fm, file) {
		return padDecodedName(file) === m[1] + fm + m[3];
	};

	for (var i = 0; i < all.length; i++) {
		if (!(all[i] instanceof File)) continue;

		var fm = re.exec(padDecodedName(all[i]));

		if (!fm) continue;

		var n = parseInt(fm[1], 10);

		if (n < start || (count > 0 && n >= start + count)) continue;

		// num disco que diferencia maiúsculas, o mesmo número em SEQ_ e em seq_: vale o do nome do item
		if (at.hasOwnProperty(n)) {
			if (exact(fm[1], all[i])) frames[at[n]] = all[i];
			continue;
		}

		at[n] = frames.length;
		frames.push(all[i]);
	}

	// nome da subpasta: o começo do nome, sem separadores no fim (render_0001.png → render)
	var base = m[1].replace(/[\s._\-]+$/, '') || padDecodedName(item.file.parent);

	return { base: PAD_REGRA_DO_RENOMEAR.fileName(base), files: frames, first: item.file };
}

// Troca pela sequência no lugar novo; a nova importação volta com a interpretação padrão: guarda e devolve a do item.
function padReplaceSequence(item, first) {
	var keep = {};
	var props = ['conformFrameRate', 'alphaMode', 'premulColor', 'invertAlpha', 'fieldSeparationType', 'removePulldown', 'loop'];
	var p;

	for (p = 0; p < props.length; p++) {
		try {
			keep[props[p]] = item.mainSource[props[p]];
		} catch (err) { }
	}

	item.replaceWithSequence(first, false);

	for (p = 0; p < props.length; p++) {
		try {
			if (keep[props[p]] !== undefined && item.mainSource[props[p]] != keep[props[p]]) item.mainSource[props[p]] = keep[props[p]];
		} catch (err) { }
	}
}

// O caminho do arquivo do item, também quando ele está faltando (o After Effects 2022+ guarda o caminho
// antigo em missingFootagePath; item.file pode vir vazio). '' sem arquivo (sólido, placeholder).
function padFootagePath(item) {
	try {
		if (item.file) return String(item.file.fsName);
	} catch (err) { }

	try {
		if (item.footageMissing && item.mainSource.missingFootagePath) return String(item.mainSource.missingFootagePath);
	} catch (err) { }

	return '';
}

// O item está faltando e o After não guarda o caminho dele (um placeholder, ou um footage que veio assim de outro
// projeto)? aparece na lista como faltando, sem o 'era…', e a busca procura pelo nome do item.
function padFootageLost(item) {
	try {
		return !!item.footageMissing && !(item.mainSource instanceof SolidSource) && padFootagePath(item) == '';
	} catch (err) {
		return false;
	}
}

function padFootageMissing(item) {
	try {
		if (item.footageMissing) return true;
	} catch (err) { }

	try {
		return !!item.file && !item.file.exists;
	} catch (err) {
		return true;
	}
}

// Como o projeto estava antes de preencher: cada item (o id, o nome, se é pasta e a pasta onde estava), as
// configurações que o preenchimento muda e os metadados. → para o padFillUndo
function padProjectSnapshot() {
	var p = app.project;
	var items = [];
	var ids = {};

	for (var i = 1; i <= p.numItems; i++) {
		var it = p.item(i);
		var parent = it.parentFolder;

		items.push({ id: it.id, name: it.name, folder: it instanceof FolderItem, parent: parent && parent !== p.rootFolder ? parent.id : 0 });
		ids[it.id] = true;
	}

	var xmp = null;

	try {
		xmp = p.xmpPacket;
	} catch (err) { }

	return {
		project: padProjectFilePath(),
		items: items,
		ids: ids,
		settings: { bitsPerChannel: p.bitsPerChannel, expressionEngine: p.expressionEngine, linearBlending: p.linearBlending, timeDisplayType: p.timeDisplayType },
		xmp: xmp
	};
}

// O que diz que o projeto aberto não mudou: a revisão (o After conta cada edição), o número de itens, o primeiro item (dois
// projetos nunca salvos podem ter a mesma revisão) e o arquivo. → uma lista, ou null onde o After não diz a revisão
function padRevisaoDoProjeto() {
	var revision;
	var first = '';

	try {
		revision = app.project.revision;
		if (app.project.numItems) first = app.project.item(1).id + ' ' + app.project.item(1).name;
	} catch (err) { }

	if (typeof revision != 'number' || isNaN(revision)) return null;

	return [revision, app.project.numItems, first, padProjectFilePath()];
}

// O caminho do .aep aberto ('' no projeto ainda não salvo).
function padProjectFilePath() {
	try {
		return app.project.file ? app.project.file.fsName : '';
	} catch (err) {
		return '';
	}
}

// A guarda do projeto: os fluxos em passos (preencher, coletar, migrar) e o Salvar d'O PROJETISTA guardam no começo
// qual é o projeto aberto e conferem em cada passo e no fim: entre um passo e outro o After responde, e o designer pode
// abrir outro. o que diz que é o mesmo: o caminho do .aep (sem a letra do drive nem o sufixo do volume) ou, se ele mudou
// (o primeiro salvar, o Salvar como), um dos itens de antes ainda vivo: a referência ao item de um projeto fechado não
// se lê mais. os ids sozinhos não servem: repetem de um projeto para o outro.
var PAD_GUARDA_ITENS = 40; // quantos itens lembrar (o designer pode apagar alguns no meio)

function padGuardarProjeto() {
	var guarda = { path: padProjectFilePath(), itens: [], vazio: app.project.numItems == 0, raiz: app.project.rootFolder };

	for (var i = 1; i <= app.project.numItems && guarda.itens.length < PAD_GUARDA_ITENS; i++) {
		var item = app.project.item(i);

		guarda.itens.push({ id: item.id, item: item });
	}

	return guarda;
}

function padMesmoProjeto(guarda) {
	var path = padProjectFilePath();
	var mapa = padMapaDeDrives();

	if (!guarda) return true; // o fluxo começou sem guarda (o host de antes): segue como antes
	if (guarda.path && path && PAD_CAMINHOS.chave(guarda.path, mapa) == PAD_CAMINHOS.chave(path, mapa)) return true;
	// sem itens para conferir: o nunca salvo, enquanto não for salvo e a pasta raiz dele ainda se ler
	if (guarda.vazio) return !guarda.path && !path && padRaizViva(guarda.raiz);

	for (var i = 0; i < guarda.itens.length; i++) {
		if (padItemVivo(guarda.itens[i])) return true;
	}

	return false;
}

// a pasta raiz guardada é de um projeto ainda aberto? (a de um projeto fechado não se lê mais, como os itens)
function padRaizViva(raiz) {
	try {
		if (!raiz) return true;
		if (typeof isValid == 'function' && !isValid(raiz)) return false;

		return raiz.numItems >= 0 || raiz.numItems === undefined;
	} catch (err) {
		return false;
	}
}

// o item guardado ainda é um item do projeto aberto?
function padItemVivo(rec) {
	try {
		if (typeof isValid == 'function' && !isValid(rec.item)) return false;

		var now = app.project.itemByID(rec.id);

		return !!now && rec.item.id == rec.id && rec.item.name == now.name;
	} catch (err) {
		return false;
	}
}

// Recusa (#PAD_160) se o projeto aberto não é o da guarda. fluxo: 'coletar'…; saida: o que fazer, depois de "abra o X.aep"
function padConferirProjeto(guarda, fluxo, saida) {
	if (padMesmoProjeto(guarda)) return;

	throw new Error('#PAD_160 - ' + fluxo + ': outro projeto foi aberto no meio, e nada foi mexido nele. ' + padAbraOProjeto(guarda) + ' ' + saida);
}

// Os fluxos em passos que mais de uma janela pode ter ao mesmo tempo (o coletar da barra e o d'O CATADOR, o religar): cada
// um com o seu número, devolvido no começo e pedido em cada passo e no fim. um fluxo não apaga a guarda do outro.
// 'X = X || {}': o host recarregado no meio não perde os que estão andando
var PAD_FLUXOS_MAX = 20; // a janela fechada no meio deixa o dela: ficam os mais novos
var padFluxos = padFluxos || { ultimo: 0, lista: {} };

// Começa um fluxo com o projeto aberto agora. → o número dele
function padFluxoNovo(dados) {
	dados.guarda = padGuardarProjeto();
	padFluxos.ultimo = Math.max(padFluxos.ultimo + 1, new Date().getTime());
	padFluxos.lista[padFluxos.ultimo] = dados;

	var ids = [];

	for (var id in padFluxos.lista) {
		if (padFluxos.lista.hasOwnProperty(id)) ids.push(Number(id));
	}
	ids.sort(function (a, b) {
		return b - a;
	});
	for (var i = PAD_FLUXOS_MAX; i < ids.length; i++) delete padFluxos.lista[ids[i]];

	return padFluxos.ultimo;
}

// O fluxo do número, conferido: com outro projeto aberto, ou sem ele (a janela é de antes de o padeiro ser atualizado, ou o
// fluxo já terminou), recusa (#PAD_160) sem mexer em nada
function padFluxoDe(numero, nome, saida) {
	var fluxo = numero && padFluxos.lista.hasOwnProperty(numero) ? padFluxos.lista[numero] : null;

	if (!fluxo) throw new Error('#PAD_160 - ' + nome + ': não deu para conferir se o projeto aberto é o do começo, e nada foi mexido nele. feche e abra a janela e tente de novo.');

	padConferirProjeto(fluxo.guarda, nome, saida);

	return fluxo;
}

function padFluxoFim(numero) {
	delete padFluxos.lista[numero];
}

function padAbraOProjeto(guarda) {
	return guarda.path ? 'abra o ' + padSlash(guarda.path).replace(/^.*\//, '') : 'volte ao projeto de antes (ele não estava salvo)';
}

// Os itens que entraram no projeto depois do retrato 'snapshot' (padProjectSnapshot) → [item]
function padNewItems(snapshot) {
	var out = [];

	for (var i = 1; i <= app.project.numItems; i++) {
		var item = app.project.item(i);

		if (!snapshot.ids[item.id]) out.push(item);
	}

	return out;
}

// O output do último item da fila de render que tem um (ou null).
function getLastOutputFile() {
	var rq = app.project.renderQueue;

	for (var i = rq.numItems; i >= 1; i--) {
		try {
			var outputFile = rq.item(i).outputModule(1).file;

			if (outputFile != null) return outputFile;
		} catch (err) { }
	}

	return null;
}
