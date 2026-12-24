/* eslint-disable no-undef */
/*

---------------------------------------------------------------
> preencher: as versões de um template a partir do input
---------------------------------------------------------------

Em passos (begin / step / finish), para o painel mostrar o progresso e o status de cada versão: importa o template,
cria e preenche uma comp por versão, organiza o projeto e grava o registro de uso. Voltar e desfazer devolve o
projeto a como estava antes de preencher (pelo retrato, padProjectSnapshot). O fim roda o _script.js do template
(runEnd).

*/

// Estado da execução em andamento (entre as chamadas dos passos). 'X = X || null': o host recarregado no meio (o código
// mudou na rede e outra janela abriu) não perde o preenchimento em andamento
var PADX_run = PADX_run || null;

// o _script.js do template (do padeiro antigo) lê o preenchimento por quatro variáveis globais: elas apontam para o
// estado do PADX_run (as listas são as mesmas, e crescem a cada passo)
function padExposeRunToTemplateScript(run) {
	$.global.templateData = run.templateData;
	$.global.inputTextArray = run.inputTextArray;
	$.global.newCompsArray = run.newComps;
	$.global.newOutputsArray = run.newOutputs;
}

// Os presets de render de um item da fila (os templates de output module do After), sem os _HIDDEN (os internos do
// After): a mesma lista no fillBegin e no renderPresets (regras/preset-de-render.js).
function padRenderTemplates(rqItem) {
	var all = rqItem.outputModule(1).templates;
	var list = [];

	for (var t = 0; t < all.length; t++) list.push(String(all[t]));

	return PAD_PRESET_DE_RENDER.withoutHidden(list);
}

// Os presets de render deste After, antes de preencher (o seletor do rodapé do painel de templates) e na configuração
// (os presets d'O FORNO). A lista só existe num item da fila: com a fila de render com algum item, lê dele, sem mexer
// em nada; vazia, uma comp de passagem entra na fila, a lista é lida e as duas saem (no mesmo grupo de desfazer).
// → { renderTemplates: [nome], preferredTemplate: o H.264 de 15 Mbps, final, preview: os dois d'O FORNO }
PADX.renderPresets = function () {
	var rq = app.project.renderQueue;
	var list = [];

	if (rq.numItems > 0) {
		list = padRenderTemplates(rq.item(1));
	} else {
		padGroup('O PADEIRO: ler os presets de render', function () {
			var temp = app.project.items.addComp('_padeiro', 16, 16, 1, 1, 1);

			try {
				var rqItem = rq.items.add(temp);

				try {
					list = padRenderTemplates(rqItem);
				} finally {
					rqItem.remove();
				}
			} finally {
				temp.remove();
			}
		});
	}

	var presets = padLerSecao('presetsDeRender');

	return { renderTemplates: list, preferredTemplate: PAD_PRESET_DE_RENDER.preferredH264(list), 'final': presets['final'], preview: presets.preview };
};

// Passo 1: importa o template, prepara os itens a criar e lista os templates de render.
// a: { uri, text, quiet }
PADX.fillBegin = function (a) {
	var projectFile = new File(a.uri);
	var files = padTemplateFiles(projectFile);

	if (!projectFile.exists) throw new Error('#PAD_018 - arquivo do template não encontrado');
	files.config = padArquivoOuTroca(files.config); // quem salvava pode ter caído no meio da troca
	if (!files.config.exists) throw new Error('#PAD_017 - esse template não tem arquivo de configuração');

	var templateData = padReadTemplateConfig(files.config);
	// a letra e o acento num caractere só (E + ´ → É): com o acento separado (NFD), o After desenha o acento na fonte
	// padrão quando a do template não o tem. o painel já manda junto; aqui vale para o que vem de outros lugares
	var text = PAD_REGRA_DO_RENOMEAR.composeAccents(String(a.text));

	// os tokens das pastas de output ({ano}, {mes}…): trocados aqui, valem para a fila, o abrir pasta e o _script.js
	if (templateData.outputPath instanceof Array) {
		for (var op = 0; op < templateData.outputPath.length; op++) templateData.outputPath[op] = padFillDateTokens(templateData.outputPath[op], templateData.atracao && templateData.atracao.name);
	}

	// um bloco por versão (as linhas vazias das pontas não contam): a mesma conta do botão do painel
	var inputTextArray = PAD_CONFIG_DO_TEMPLATE.blocos(PAD_CONFIG_DO_TEMPLATE.aplicarCaixa(text, templateData.textCase));

	if (!inputTextArray.length) throw new Error('#PAD_046 - o texto de input está vazio');

	var snapshot = padProjectSnapshot(); // para o "voltar e desfazer" da fila de render (PADX.fillUndo)

	var out = padFillTudoOuNada(snapshot, function () {
		// as configurações do projeto da PROMO, só num projeto novo (vazio): num projeto que já tem coisa (em 16 ou
		// 32 bits, com outra engine de expressão), nada muda
		if (snapshot.items.length == 0) {
			app.project.bitsPerChannel = 8;
			app.project.expressionEngine = 'javascript-1.0';
			app.project.linearBlending = true;
			app.project.timeDisplayType = TimeDisplayType.TIMECODE;
		}

		// Importação do arquivo de projeto
		padImportProject(projectFile, a.quiet);

		// os itens que esta importação trouxe (os que não estavam no projeto antes)
		var imported = padNewItems(snapshot);

		// Busca a comp principal só entre eles: uma comp TEMPLATE de mesmo nome que já estava no projeto (de outra
		// rodada, de outro template) não é a deste template
		var templateComp = null;

		for (var i = 0; i < imported.length; i++) {
			var comp = imported[i];

			if (!(comp instanceof CompItem)) continue;
			if (!comp.comment.match(/^TEMPLATE/)) continue;
			if (comp.name != templateData.compName) continue;

			templateComp = comp;
			break;
		}

		if (!templateComp) throw new Error('#PAD_145 - comp "' + templateData.compName + '" (etiqueta TEMPLATE) não encontrada no template');

		// as comps do template com o nome de uma comp que já estava no projeto ganham _2, _3… (e as expressões do
		// template que as citam em comp("…") passam a citar o nome novo): senão leriam a comp antiga
		// no prefixo 'ignore' o template não é preenchido (fica para o script dele) e a comp principal fica com o nome:
		// o script a procura pelo compName
		var ignore = !!String(templateData.prefix || '').match(/ignore/i);

		padRenameRepeatedComps(imported, ignore ? templateComp : null);

		// a lista dos presets de render (sem os _HIDDEN): só existe num item da fila
		var renderList = [];
		var rqItem = app.project.renderQueue.items.add(templateComp);

		try {
			renderList = padRenderTemplates(rqItem);
		} finally {
			rqItem.remove();
		}

		var suffixArray = templateData.inputFx != null ? templateData.inputFx.options : [''];
		var jobs = [];

		if (ignore) {
			jobs.push({ n: 0, f: 0, label: templateComp.name });
		} else {
			for (var n = 0; n < inputTextArray.length; n++) {
				for (var f = 0; f < suffixArray.length; f++) {
					jobs.push({ n: n, f: f, label: inputTextArray[n].split(/[\n\r]+/).join(' / ') + (suffixArray[f] ? ' · ' + suffixArray[f] : '') });
				}
			}
		}

		PADX_run = {
			production: padProducaoEscolhida().name, // a produção do template (só dá para preencher os da produção escolhida)
			projectFile: projectFile,
			files: files,
			templateData: templateData,
			templateComp: templateComp,
			inputTextArray: inputTextArray,
			suffixArray: suffixArray,
			ignore: ignore,
			jobs: jobs,
			newComps: [],
			newOutputs: [],
			renderTemplates: renderList,
			snapshot: snapshot,
			// as precomps que leem a comp principal pelo nome (ou que têm uma dessas dentro): cada versão ganha as suas
			precompsDaVersao: ignore ? [] : padPrecompsReadingMain(templateComp),
			count: 0
		};
		PADX_run.citam = ignore ? null : padQuemCita(templateComp, PADX_run.precompsDaVersao);

		padExposeRunToTemplateScript(PADX_run);
		padNoteCreatedItems(PADX_run);

		return { total: jobs.length, jobs: jobs, templateName: projectFile.displayName };
	});

	PADX_run.revisao = app.project.revision;

	return out;
};

// O fillBegin num grupo de desfazer: se der erro no meio, o que a importação trouxe sai e as configurações voltam
function padFillTudoOuNada(snapshot, fn) {
	return padGroup('O PADEIRO: importar template', function () {
		try {
			return fn();
		} catch (err) {
			padRemoveItems(padNewItems(snapshot));
			padRestoreProjectSettings(snapshot.settings);
			throw err;
		}
	});
}

// As configurações do projeto que o preenchimento muda, como no retrato (padProjectSnapshot)
function padRestoreProjectSettings(settings) {
	try {
		app.project.bitsPerChannel = settings.bitsPerChannel;
		app.project.expressionEngine = settings.expressionEngine;
		app.project.linearBlending = settings.linearBlending;
		app.project.timeDisplayType = settings.timeDisplayType;
	} catch (err) { }
}

// Antes de cada passo: com outro projeto aberto, recusa (#PAD_160) sem mexer nele. o que entrou no projeto desde o passo
// de antes é do designer (importou ou criou no meio): fica de fora do preenchimento, da organização e do desfazer
function padFillConferir(run) {
	padConferirProjeto(run.guarda, 'preencher', 'e preencha de novo (n\'A FORMA, Desfazer tira antes o que já foi criado nele).');

	// o mesmo .aep, revertido ou reaberto do disco: o que o preenchimento criou não está mais nele
	if (!padFillTemItens(run)) throw new Error('#PAD_167 - preencher: o projeto foi revertido ou reaberto no meio, e o que já tinha sido preenchido não está mais nele. preencha de novo.');

	var news = padNewItems(run.snapshot);

	for (var i = 0; run.created && i < news.length; i++) {
		if (!run.created[news[i].id]) run.snapshot.ids[news[i].id] = true;
	}

	// o designer editou o projeto desde o passo de antes: uma expressão nova pode citar as comps, e todas são lidas
	if (typeof app.project.revision != 'number' || run.revisao !== app.project.revision) run.citam = null;
}

// Algum item que o preenchimento criou ainda está no projeto? pela referência viva, não só pelo id: os ids se repetem
// quando o .aep é revertido. (o run de antes desta conferência não guardou as referências: vale)
function padFillTemItens(run) {
	if (!run.vivos) return true;

	for (var id in run.vivos) {
		if (run.vivos.hasOwnProperty(id) && padItemVivo(run.vivos[id])) return true;
	}

	return false;
}

// Tira do projeto os itens da lista: primeiro os que não são pasta, depois as pastas (o After apaga a pasta com o que
// tem dentro; um item que já saiu com a pasta é pulado)
function padRemoveItems(items) {
	var i;

	for (i = items.length - 1; i >= 0; i--) {
		if (items[i] instanceof FolderItem) continue;

		try {
			items[i].remove();
		} catch (err) { }
	}

	for (i = items.length - 1; i >= 0; i--) {
		if (!(items[i] instanceof FolderItem)) continue;

		try {
			items[i].remove();
		} catch (err) { }
	}
}

// As comps importadas com o nome de uma comp que já estava no projeto ganham _2, _3… (padUniqueName), e as
// expressões de todas as comps importadas que citam esse nome passam a citar o novo. Assim comp("BG") de um template
// lê a "BG" dele, não a de outro template ou de outra rodada (o After lê a primeira comp do projeto com o nome).
// → { ANTIGO: 'NOVO' }
function padRenameRepeatedComps(imported, keep) {
	var mine = {};
	var before = {};
	var map = {};
	var renamed = false;
	var i;

	for (i = 0; i < imported.length; i++) mine[imported[i].id] = true;

	for (i = 1; i <= app.project.numItems; i++) {
		var old = app.project.item(i);

		if (old instanceof CompItem && !mine[old.id]) before[String(old.name).toUpperCase()] = true; // como o padUniqueName, sem a caixa
	}

	var taken = padFillTaken([]);

	for (i = 0; i < imported.length; i++) {
		var comp = imported[i];

		if (!(comp instanceof CompItem) || !before.hasOwnProperty(String(comp.name).toUpperCase())) continue;
		if (keep && comp.id == keep.id) continue;

		var name = comp.name;

		comp.name = padUniqueName(name, taken);
		if (!map.hasOwnProperty(name)) map[name] = comp.name;
		renamed = true;
	}

	if (renamed) {
		for (i = 0; i < imported.length; i++) {
			if (imported[i] instanceof CompItem) padRewriteCompRefs(imported[i], map);
		}
	}

	return map;
}

// As precomps da comp principal (a árvore inteira de precomps dentro dela) que precisam de uma por versão: as que
// leem a principal pelo nome em comp("…"), as que leem uma dessas pelo nome e as que têm uma dessas dentro. As outras
// continuam compartilhadas pelas versões. → [CompItem]
function padPrecompsReadingMain(main) {
	var tree = [];
	var seen = {};
	var queue = [main];

	seen[main.id] = true;

	while (queue.length) {
		var comp = queue.shift();

		for (var l = 1; l <= comp.numLayers; l++) {
			var pre = padLayerComp(comp.layer(l));

			if (!pre || seen[pre.id]) continue;

			seen[pre.id] = true;
			tree.push(pre);
			queue.push(pre);
		}
	}

	var needs = {};
	var names = [main.name];
	var out = [];
	var changed = true;

	while (changed) {
		changed = false;

		for (var t = 0; t < tree.length; t++) {
			var p = tree[t];

			if (needs[p.id]) continue;

			var inside = false;

			for (var k = 1; k <= p.numLayers && !inside; k++) {
				var src = padLayerComp(p.layer(k));

				if (src && needs[src.id]) inside = true;
			}

			if (inside || padCitesComps(p, names)) {
				needs[p.id] = true;
				names.push(p.name);
				out.push(p);
				changed = true;
			}
		}
	}

	return out;
}

// A versão ganha as suas precomps (as de 'precomps', padPrecompsReadingMain): cada uma duplicada com o nome
// "PRECOMP (VERSÃO)", as layers da versão e das precomps dela passam a usar as novas (replaceSource) e as expressões
// que citam a principal ou essas precomps passam a citar a versão e as dela. made: a lista que recebe cada precomp assim
// que ela nasce (com um erro no meio, quem chamou tira as que já existem). citam: { id: a comp cita a principal ou uma das
// precomps? } (padQuemCita): a cópia de uma que não cita não tem o que reescrever, e entra na lista como a de origem
function padSplitPrecomps(versao, main, precomps, made, citam) {
	var map = {};
	var byId = {};
	var i;

	map[main.name] = versao.name;

	if (precomps.length) {
		var taken = padFillTaken([]);

		for (i = 0; i < precomps.length; i++) {
			var pre = precomps[i];
			var dup = pre.duplicate();

			made.push(dup);
			dup.name = padUniqueName(pre.name + ' (' + versao.name + ')', taken);
			map[pre.name] = dup.name;
			byId[pre.id] = dup;
		}
	}

	var comps = [versao].concat(made);
	var origins = [main].concat(precomps);

	for (i = 0; i < comps.length; i++) {
		for (var l = 1; l <= comps[i].numLayers; l++) {
			var layer = comps[i].layer(l);
			var src = padLayerComp(layer);

			if (src && byId[src.id]) layer.replaceSource(byId[src.id], false); // as expressões, aqui embaixo
		}

		if (citam) citam[comps[i].id] = citam[origins[i].id];
		if (!citam || citam[comps[i].id]) padRewriteCompRefs(comps[i], map);
	}
}

// As comps do template que citam, em comp("…"), a principal ou uma das precomps da versão: lidas uma vez, no começo (cada
// versão é uma cópia delas, e ler as propriedades de cada cópia para o After). → { id: true | false }
function padQuemCita(main, precomps) {
	var comps = [main].concat(precomps);
	var names = [];
	var citam = {};
	var i;

	for (i = 0; i < comps.length; i++) names.push(comps[i].name);
	for (i = 0; i < comps.length; i++) citam[comps[i].id] = padCitesComps(comps[i], names);

	return citam;
}

// No fim do preenchimento: as precomps de antes (as que cada versão ganhou as suas) saem quando ninguém mais as usa
// (nenhuma layer e nenhuma expressão das comps que entraram na rodada). Elas leem a comp principal, que saiu. as expressões
// são lidas uma vez só, e não as das versões que não citam nenhuma (citam: padSplitPrecomps)
function padRemoveUnusedPrecomps(precomps, snapshot, citam) {
	var gone = {};
	var changed = true;
	var read = null; // [{ id, texts }]

	while (changed) {
		changed = false;

		for (var i = 0; i < precomps.length; i++) {
			var pre = precomps[i];

			if (gone[pre.id]) continue;
			if (pre.usedIn.length > 0) continue;

			if (!read) read = padExpressoesDasComps(padNewItems(snapshot), citam);

			var cited = false;

			for (var n = 0; n < read.length && !cited; n++) {
				if (gone[read[n].id] || read[n].id == pre.id) continue;
				for (var t = 0; t < read[n].texts.length && !cited; t++) cited = PAD_REFERENCIAS_DE_COMP.cites(read[n].texts[t], pre.name);
			}

			if (cited) continue;

			gone[pre.id] = true;
			pre.remove();
			changed = true;
		}
	}
}

// As expressões das comps da lista, menos as que se sabe que não citam nenhuma. → [{ id, texts }]
function padExpressoesDasComps(items, citam) {
	var out = [];

	for (var i = 0; i < items.length; i++) {
		if (!(items[i] instanceof CompItem) || (citam && citam[items[i].id] === false)) continue;

		var rec = { id: items[i].id, texts: [] };

		padEachExpression(items[i], function (prop, text) {
			rec.texts.push(text);
		});
		out.push(rec);
	}

	return out;
}

// os nomes de comp que o projeto já tem, em maiúsculas (menos os ids de 'skip': a versão em criação e a comp do
// template, que sai no fim) → { NOME: true }
function padFillTaken(skip) {
	var taken = {};

	for (var i = 1; i <= app.project.numItems; i++) {
		var item = app.project.item(i);

		if (!(item instanceof CompItem)) continue;

		var skipIt = false;

		for (var s = 0; s < skip.length; s++) {
			if (item.id == skip[s]) skipIt = true;
		}

		if (!skipIt) taken[String(item.name).toUpperCase()] = true;
	}

	return taken;
}

// o nome sem repetir: livre, fica como está; tomado, ganha _2, _3… (o primeiro livre). Anota o nome em 'taken'.
// (sem nada do After: o teste em Node carrega só esta função)
function padUniqueName(name, taken) {
	var out = String(name);

	if (taken[out.toUpperCase()]) {
		var n = 2;

		while (taken[(out + '_' + n).toUpperCase()]) n++;

		out = out + '_' + n;
	}

	taken[out.toUpperCase()] = true;

	return out;
}

// O texto de um layer de texto: com keyframes no texto, todos eles (cada um com o seu estilo), senão a versão volta ao
// texto de antes no keyframe seguinte.
function padEscreverTexto(layer, text) {
	var prop = layer.property('ADBE Text Properties').property('ADBE Text Document');

	if (prop.numKeys > 0) {
		for (var k = 1; k <= prop.numKeys; k++) {
			var keyDoc = prop.keyValue(k);

			keyDoc.text = text;
			prop.setValueAtKey(k, keyDoc);
		}

		return;
	}

	var doc = prop.value;

	doc.text = text;
	prop.setValue(doc);
}

// Escreve os campos de uma versão nos layers da comp (o preencher e o duplicar): campos[i] vai para o layer
// layers[i] ({ layerIndex, method: 'textContent' | 'layerName' }). O layer sem campo, ou com o campo vazio, fica
// escondido (nunca com o texto de exemplo). O texto entra como veio (quem chama tira os espaços das pontas). erros: sem
// ele, o erro de um layer interrompe; com ele, o erro entra na lista ({ name, error }) e os outros layers seguem.
function padEscreverVersao(comp, layers, campos, erros) {
	for (var l = 0; l < layers.length; l++) {
		var layer = comp.layer(layers[l].layerIndex);

		if (l >= campos.length || campos[l].trim() == '') {
			layer.enabled = false;
			continue;
		}

		try {
			if (layers[l].method == 'layerName') layer.name = campos[l].trim();
			else if (layer instanceof TextLayer) padEscreverTexto(layer, campos[l]);
		} catch (err) {
			if (!erros) throw err;
			erros.push({ name: layer.name, error: err.message });
		}
	}
}

// Passo 2: cria e preenche uma comp (item 'index' de jobs).
PADX.fillStep = function (a) {
	var run = PADX_run;

	if (!run) throw new Error('#PAD_047 - nenhum preenchimento em andamento');

	padFillConferir(run);

	var job = run.jobs[a.index];
	var templateData = run.templateData;
	var template = null;
	var made = [];

	var out = padGroup('O PADEIRO: preencher template', function () {
		try {
			if (run.ignore) {
				run.newComps.push(run.templateComp);
				run.templateComp.openInViewer();
				run.count++;
				padNoteCreatedItems(run);

				return { name: run.templateComp.name };
			}

			var inputText = run.inputTextArray[job.n];
			var inputLayerList = templateData.inputLayers;
			var infoArray = PAD_CONFIG_DO_TEMPLATE.campos(inputText, templateData.separator); // ex: título e subtítulo --> ['A.X.L', 'O CÃO ROBÔ']

			// Comp duplicada que será editada
			template = run.templateComp.duplicate();

			// Define o valor do efeito
			if (templateData.inputFx != null) {
				template
					.layer(templateData.inputFx.layerIndex)
					.property('ADBE Effect Parade')
					.property(templateData.inputFx.fxName)
					.property(templateData.inputFx.optionIndex)
					.setValue(templateData.inputFx.kind == 'checkbox' ? job.f : job.f + 1); // checkbox: 0 desligado, 1 ligado; menu: 1, 2, 3…
			}

			// o texto de cada layer de texto entra sem os espaços das pontas (o nome da versão sai dele)
			for (var t = 0; t < inputLayerList.length && t < infoArray.length; t++) {
				if (inputLayerList[t].method == 'textContent' && template.layer(inputLayerList[t].layerIndex) instanceof TextLayer) infoArray[t] = infoArray[t].trim();
			}

			// Preenche a informação nos layers editáveis (o layer sem informação, ou com ela vazia, fica escondido)
			padEscreverVersao(template, inputLayerList, infoArray);

			var info = infoArray.join(' ').replace(/[\s\-]+/g, ' ');
			var suffix = run.suffixArray[job.f];

			// Define o nome da versão
			if (!overwriteCompName(template)) {
				// sem prefixo, o nome é só a informação (ex: 'JOAO BOSCO D')
				var prefix = PAD_TEXTO.trim(templateData.prefix || '');

				template.name = ((prefix ? prefix + PAD_RENAME_SEPARATOR : '') + [info, suffix].join(' ')).toUpperCase().replaceSpecialCharacters(); // --> 'RDP - JOAO BOSCO D'
			}

			// nome repetido (com uma comp do projeto ou uma versão dos passos anteriores): ganha _2, _3…
			// a lista sai do projeto a cada passo, então já conta as versões criadas antes nesta fila
			template.name = padUniqueName(template.name, padFillTaken([template.id, run.templateComp.id]));

			// as precomps que leem a principal pelo nome: a versão ganha as suas, lendo a versão
			padSplitPrecomps(template, run.templateComp, run.precompsDaVersao || [], made, run.citam);

			template.openInViewer(); // Abre a composição preenchida
			template.time = templateData.refTime; // move a agulha da timeline para o tempo de referência
			template.comment = PAD_ORGANIZE.autoComment; // etiqueta de render (configuração > organizar)

			run.newComps.push(template);
			run.count++;
			padNoteCreatedItems(run);

			return { name: template.name };
		} catch (err) {
			// não deixa uma comp pela metade no projeto
			padRemoveItems(template ? [template].concat(made) : made);

			throw err;
		}
	});

	run.revisao = app.project.revision; // com o grupo do desfazer já fechado: a deste passo

	return out;
};

// Passo 3: remove o template original, organiza o projeto, grava o registro de uso e os metadados.
PADX.fillFinish = function () {
	var run = PADX_run;

	if (!run) throw new Error('#PAD_047 - nenhum preenchimento em andamento');

	padFillConferir(run);

	var warnings = [];

	padGroup('O PADEIRO: organizar projeto', function () {
		// Remove o template original (no 'ignore', ele fica para o script)
		if (!run.ignore) {
			try {
				run.templateComp.remove();
			} catch (err) { }

			// as precomps que cada versão ganhou: as de antes, sem uso, saem com a principal
			try {
				padRemoveUnusedPrecomps(run.precompsDaVersao || [], run.snapshot, run.citam);
			} catch (err) { }
		}

		// Define a pasta de importação padrão do projeto
		try {
			app.project.setDefaultImportFolder(new Folder(padMountedPath(padPath(run.templateData.importPath)))); // no volume montado (VFX-1…)
		} catch (err) { }

		// Organização: só os itens desta rodada (as pastas e os itens que já estavam ficam como estavam)
		padOrganizeNewItems(run.snapshot);
		padNoteCreatedItems(run);

		// os dados do padeiro: o template (as fontes saem da pasta dele), a produção e o que faltar
		try {
			padRegisterTemplateUse({ name: run.templateData.configName || padDecodedName(run.projectFile.parent), path: File.decode(run.projectFile.path), producao: run.production || '', output: (run.templateData.outputPath || [])[0] });
		} catch (err) {
			warnings.push('metadados: ' + err.message);
		}
	});

	// O registro de uso, como a configuração da equipe define — falha silenciosa: não pode atrapalhar o trabalho
	try {
		var dt = new Date();
		var pad2 = function (n) {
			return n < 10 ? '0' + n : String(n);
		};

		// os dados do projeto (O PROJETISTA) vão junto: o template e a produção não ficam mais no arquivo, só aqui
		var meta = {};

		try {
			meta = padMetaRead();
		} catch (err) { }

		padWriteRegistroDeUso({
			producao: run.production || '',
			template: run.templateData.configName,
			quantidade: run.count,
			user: system.userName,
			work_station: system.machineName.replaceSpecialCharacters(),
			data: [dt.getFullYear(), pad2(dt.getMonth() + 1), pad2(dt.getDate())].join('-') + ' ' + pad2(dt.getHours()) + ':' + pad2(dt.getMinutes()),
			caminho: run.projectFile.fsName,
			// só no webhook (o CSV continua com as colunas de PAD_REGISTRO_DE_USO_COLUMNS)
			// a atração do template (escolhida da lista de atrações do cadastro): a mesma da tabela atracoes
			atracao: (run.templateData.atracao && run.templateData.atracao.name) || meta.atracao || '',
			quadro: meta.quadro || '',
			o_que_e: meta.oQueE || '',
			pasta: meta.pasta || '',
			output: meta.output || (run.templateData.outputPath || [])[0] || '',
			versao_padeiro: PADX_VERSION
		});
	} catch (err) { }

	return {
		count: run.count,
		renderTemplates: run.renderTemplates,
		preferredTemplate: PAD_PRESET_DE_RENDER.preferredH264(run.renderTemplates), // padrão sem preset lembrado (regras/preset-de-render.js)
		outputPath: padDisplayPaths(run.templateData.outputPath),
		warnings: warnings
	};
};

// Anota em run.created os itens que entraram no projeto desde o retrato, com o tipo de cada um: chamado no fim de
// cada passo do preenchimento, antes de devolver ao painel. o que a pessoa importar depois (na espera da fila de
// render) não entra, e o fillUndo tira só o que está aqui.
function padNoteCreatedItems(run) {
	var news = padNewItems(run.snapshot);

	if (!run.created) {
		run.created = {};
		run.vivos = {}; // { id: { id, item } }, para o padItemVivo
	}

	for (var i = 0; i < news.length; i++) {
		if (run.created[news[i].id]) continue;

		run.created[news[i].id] = padItemKind(news[i]);
		if (run.vivos) run.vivos[news[i].id] = { id: news[i].id, item: news[i] };
	}

	run.guarda = padGuardarProjeto(); // com os itens de agora (e o caminho, se o projeto foi salvo)
}

function padItemKind(item) {
	if (item instanceof FolderItem) return 'folder';
	if (item instanceof CompItem) return 'comp';

	return 'footage';
}

// O projeto aberto é o mesmo do preenchimento? tem de ser o da guarda e, dos itens que o preenchimento criou, os
// que ainda existem têm de ser do mesmo tipo, com pelo menos um ainda lá pela referência (o que separa dois projetos
// não salvos, ou o mesmo .aep revertido, cujos ids podem coincidir).
function padSameProjectAsRun(run) {
	if (!padMesmoProjeto(run.guarda) || !padFillTemItens(run)) return false;

	var found = 0;

	for (var id in run.created) {
		if (!run.created.hasOwnProperty(id)) continue;

		var item = padItemByID(Number(id));

		if (!item) continue;
		if (padItemKind(item) != run.created[id]) return false;
		found++;
	}

	return found > 0;
}

// o item é um dos que o preenchimento criou?
function padFillCriou(run, item) {
	return !!run.created[item.id] && (!run.vivos || padItemVivo(run.vivos[item.id]));
}

function padItemByID(id) {
	try {
		return app.project.itemByID(id);
	} catch (err) {
		return null;
	}
}

// Voltar e desfazer (na fila de render, antes de criá-la): o projeto volta a como estava antes de preencher. as
// pastas que existiam voltam (o organizar desfaz e refaz as pastas; as que sumiram são criadas de novo, com o mesmo
// nome), cada item volta para a pasta onde estava, e sai só o que o preenchimento criou (o template importado, as
// comps criadas, as pastas novas): o que a pessoa importou na espera fica. as configurações do projeto e os
// metadados também voltam. com outro projeto aberto, recusa. → { removed }
PADX.fillUndo = function () {
	var run = PADX_run;

	if (!run || !run.snapshot) throw new Error('#PAD_047 - nenhum preenchimento em andamento');
	if (run.outputs) throw new Error('#PAD_049 - a fila de render já foi criada: use o ' + (appOs == 'Mac' ? 'Cmd+Z' : 'Ctrl+Z') + ' do After Effects');
	if (!padSameProjectAsRun(run)) throw new Error('#PAD_140 - o projeto aberto não é o do preenchimento: abra o projeto preenchido para desfazer, ou use o ' + (appOs == 'Mac' ? 'Cmd+Z' : 'Ctrl+Z') + ' do After Effects nele');

	var snap = run.snapshot;
	var p = app.project;
	var removed = 0;

	padGroup('O PADEIRO: desfazer preenchimento', function () {
		var byOld = {};
		var keep = {};
		var s;

		// 1. as pastas que existiam (as que sumiram, de novo) e os outros itens
		for (s = 0; s < snap.items.length; s++) {
			var rec = snap.items[s];
			var item = padItemByID(rec.id);

			if (!item && rec.folder) item = p.items.addFolder(rec.name);
			if (item) byOld[rec.id] = item;
		}

		for (var k in byOld) if (byOld.hasOwnProperty(k)) keep[byOld[k].id] = true;

		// 2. cada um na pasta onde estava
		for (s = 0; s < snap.items.length; s++) {
			var it = byOld[snap.items[s].id];
			var parent = snap.items[s].parent ? byOld[snap.items[s].parent] : p.rootFolder;

			if (!it || !parent || it.parentFolder === parent) continue;

			try {
				it.parentFolder = parent;
			} catch (err) { }
		}

		// 3. sai o que o preenchimento criou: primeiro os itens, depois as pastas novas (já vazias)
		for (var i = p.numItems; i >= 1; i--) {
			var a = p.item(i);

			if (padFillCriou(run, a) && !keep[a.id] && !(a instanceof FolderItem)) {
				a.remove();
				removed++;
			}
		}

		var again = true;

		while (again) {
			again = false;

			for (var f = p.numItems; f >= 1; f--) {
				var folder = p.item(f);

				if (folder instanceof FolderItem && padFillCriou(run, folder) && !keep[folder.id] && folder.numItems === 0) {
					folder.remove();
					removed++;
					again = true;
				}
			}
		}

		// 4. as configurações do projeto e os metadados
		padRestoreProjectSettings(snap.settings);

		try {
			if (snap.xmp != null) p.xmpPacket = snap.xmp;
		} catch (err) { }
	});

	PADX_run = null;

	return { removed: removed };
};

// A janela que preenche avisa que continua aberta: outra janela não recarrega o host no meio (loader.jsx)
// a: { janela } a mesma do fillBegin
PADX.fillSignal = function () {
	return {};
};

// Executa o script do template ('_script.js'), se houver, e encerra a execução.
PADX.runEnd = function (a) {
	var run = PADX_run;
	var result = { script: null };

	PADX_run = null;

	if (!run || a.skipScript || !run.files.script.exists) return result;

	padConferirProjeto(run.guarda, 'preencher', 'e preencha de novo: o script do template (' + run.files.script.displayName + ') não rodou.');

	result.script = run.files.script.displayName;

	try {
		padEvalTemplateScript(run.files.script);
	} catch (err) {
		throw new Error('#PAD_021 - script do template (' + result.script + '): ' + err.message); // diz qual script falhou
	}

	return result;
};

// Roda o _script.js do template contando os grupos de desfazer que ele abre e fecha (app.beginUndoGroup e
// app.endUndoGroup trocados durante o script): o que ficar aberto, por esquecimento ou por um erro no meio, é fechado
// no fim. se o After não deixar trocar os métodos do app, o script roda como antes, sem a contagem.
function padEvalTemplateScript(file) {
	var begin = app.beginUndoGroup;
	var end = app.endUndoGroup;
	var open = 0;
	var counting = false;

	try {
		app.beginUndoGroup = function (name) {
			open++;
			return begin.call(app, name);
		};
		app.endUndoGroup = function () {
			if (open > 0) open--;
			return end.call(app);
		};
		counting = app.beginUndoGroup !== begin && app.endUndoGroup !== end;
	} catch (err) { }

	try {
		$.evalFile(file);
	} finally {
		try {
			app.beginUndoGroup = begin;
			app.endUndoGroup = end;
		} catch (err) { }

		while (counting && open > 0) {
			open--;

			try {
				end.call(app);
			} catch (err) { }
		}
	}
}
