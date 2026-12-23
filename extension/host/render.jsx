/*

---------------------------------------------------------------
> render: as comps na fila de render, na pasta certa (O FORNO)
---------------------------------------------------------------

Um botão da barra, sem janela:

  clique          → o render FINAL: na pasta de output do projeto (a que O PROJETISTA grava), com o nome da comp
  clique direito  → um PREVIEW: na pasta de previews das saídas do projeto (03_SAIDA/PREVIEWS), com a versão no nome
                    (COMP_prev_v01, _v02…: um preview nunca substitui o anterior)

As comps: as selecionadas no painel de projeto; sem seleção, a comp aberta. Só põe na fila: não renderiza.

Os presets (os templates de output do After) são de cada um, deste computador (configuração > tipos de projeto > deste
computador): cada pessoa tem a sua lista. Sem preset escolhido, a comp entra na fila com o padrão do After.

Se a pasta não puder ser acessada (rede fora, modo local, projeto sem output ou ainda não salvo), o render vai para
o output local deste computador (configuração > produções > neste computador; vazia: a Área de Trabalho).

  PADX.renderPresets()            → { renderTemplates: [nome], preferredTemplate, final, preview } (preencher.jsx: a lista
                                    do After e os dois escolhidos)
  PADX.renderQueue({ preview })   → { count, folder, local, names, warnings }

*/

// Os dois presets deste computador ({ final, preview }) são a seção presetsDeRender da tabela de seções.

// A pasta dos previews, relativa à raiz do projeto: a pasta PREVIEWS da estrutura (configuração > coletar); sem
// ela, PREVIEWS dentro da pasta das saídas.
function padRenderPreviewPath(settings) {
	var folders = padStructureFolders(settings);

	for (var i = 0; i < folders.length; i++) {
		if (/^\d*PREVIEWS?$/.test(padFolderKey(folders[i].path.replace(/^.*\//, '')))) return folders[i].path;
	}

	return padMigrateDest(settings, 'saidas') + '/PREVIEWS';
}

// A próxima versão do preview da comp na pasta: olha os arquivos que já estão lá e os que já estão na fila.
function padRenderNextVersion(folder, base) {
	var max = 0;
	var prefix = (base + '_prev_v').toLowerCase();
	var names = [];
	var list = [];
	var i;

	try {
		list = new Folder(padLiteralPath(folder)).getFiles() || [];
	} catch (err) { }

	for (i = 0; i < list.length; i++) names.push(padDecodedName(list[i]));

	for (i = 1; i <= app.project.renderQueue.numItems; i++) {
		var item = app.project.renderQueue.item(i);

		for (var m = 1; m <= item.numOutputModules; m++) {
			try {
				if (item.outputModule(m).file) names.push(padDecodedName(item.outputModule(m).file));
			} catch (err) { }
		}
	}

	for (i = 0; i < names.length; i++) {
		var name = names[i].toLowerCase();

		if (name.indexOf(prefix) != 0) continue;

		var n = parseInt(name.substring(prefix.length), 10);

		if (!isNaN(n) && n > max) max = n;
	}

	return max + 1;
}

// PADX.renderPresets (a lista dos presets deste After) fica em preencher.jsx: o painel de templates também usa.

// O output local (configuração > DESTE COMPUTADOR), no formato deste sistema; sem ele, o padrão de quem chama
function padOutputLocal(padrao) {
	return padPath(padLerSecao('outputLocal') || padrao);
}

// A pasta do output existe ou foi criada agora? a que ainda não existe é criada: na rede, só dentro de um volume
// montado de verdade (com a primeira pasta do caminho lá), nunca uma pasta solta em /Volumes, que esconderia o volume
// da próxima vez que ele montar. anywhere: cria em qualquer lugar (o preview, na pasta do projeto)
function padReachOutputFolder(path, anywhere) {
	PAD_PASTA_RECUSADA.above = null; // cada output com todas as tentativas: a recusa de um não manda o vizinho para o output local

	if (!padFolderFromText(path).exists && (anywhere || padShareReachable(path))) {
		try {
			padEnsureFolder(path);
		} catch (err) { }
	}

	return padFolderFromText(path).exists;
}

// a: { preview }
PADX.renderQueue = function (a) {
	var preview = !!(a && a.preview);
	var comps = [];
	var sel = app.project.selection || [];
	var i;

	for (i = 0; i < sel.length; i++) {
		if (sel[i] instanceof CompItem) comps.push(sel[i]);
	}
	if (!comps.length && app.project.activeItem instanceof CompItem) comps.push(app.project.activeItem);
	if (!comps.length) throw new Error('#PAD_113 - render: selecione as comps no painel de projeto (ou abra uma comp).');

	var preset = padLerSecao('presetsDeRender')[preview ? 'preview' : 'final'];
	var warnings = [];
	var folder = '';
	var local = false;

	if (preview) {
		if (app.project.file) {
			var settings = padLerSecao('coletar');

			folder = padColetarRoot(app.project.file, settings) + '/' + padRenderPreviewPath(settings);
		} else warnings.push('o projeto ainda não foi salvo: o preview vai para o output local.');
	} else if (padLocalMode()) {
		warnings.push('modo local: o render vai para o output local.');
	} else {
		var output = padMetaRead().output;

		if (output) folder = padMountedPath(padPath(output));
		else warnings.push('o projeto não tem pasta de output (O PROJETISTA grava): o render vai para o output local.');
	}

	if (folder && !padReachOutputFolder(folder, preview)) {
		warnings.push('#PAD_019 - a pasta não pode ser acessada (vai para o output local): ' + padDisplayPath(folder));
		folder = '';
	}

	if (!folder) {
		local = true;
		folder = padOutputLocal('~/Desktop');
		padEnsureFolder(folder);
	}
	folder = padPathOnDisk(folder);

	var names = [];
	var badPreset = false;
	var auto = !preset; // sem preset escolhido: o H.264 da fila dos templates (o mesmo padrão de A FORMA)
	var used = {};

	padUndoBegin(preview ? 'O PADEIRO: preview na fila de render' : 'O PADEIRO: render final na fila de render');

	try {
		for (i = 0; i < comps.length; i++) {
			var item = app.project.renderQueue.items.add(comps[i]);
			var om = item.outputModule(1);
			// o nome padronizado da saída (a mesma regra do Renomear > outputs da fila): o layer de nome (script_template_name) ou o
			// nome da comp no padrão da promo
			var nameLayer = getTemplateNameLayer(comps[i]);
			var base = PAD_REGRA_DO_RENOMEAR.fileName(nameLayer ? templateNameValue(nameLayer) : getPromoRename(comps[i]).name) || PAD_REGRA_DO_RENOMEAR.fileName(comps[i].name);
			var name = base;

			if (auto && !preset) {
				try {
					preset = PAD_PRESET_DE_RENDER.preferredH264(om.templates);
				} catch (err) { }
			}

			if (preview) {
				var version = padRenderNextVersion(folder, base);

				name = base + '_prev_v' + (version < 10 ? '0' : '') + version;
			} else {
				// duas comps com o mesmo nome na mesma ida: a segunda ganha _2 (um render não apaga o outro)
				for (var n = 2; used[name.toLowerCase()]; n++) name = base + '_' + n;
			}
			used[name.toLowerCase()] = true;

			// sequência de imagens (pelo nome do preset): o número do quadro no nome, como no Renomear > outputs da fila
			var seq = /sequ|seq\b|png|tiff?|tga|exr|dpx|jpe?g|psd/i.test(preset || '');
			var file = new File(padLiteralPath(folder + '/' + name + (seq ? '_[#####]' : '') + '.[fileextension]'));

			om.file = file;

			if (preset) {
				try {
					om.applyTemplate(preset);
				} catch (err) {
					badPreset = true;
				}
				om.file = file; // o template não pode trocar a pasta
			}

			names.push(name);
		}
	} finally {
		padUndoEnd();
	}

	if (badPreset) warnings.push('o preset "' + preset + '" não existe mais no After: escolha outro em configuração > tipos de projeto > deste computador.');

	if (auto) warnings.push(preset ? 'preset: ' + preset + ' (escolha o seu em configuração > tipos de projeto > deste computador)' : 'sem preset escolhido nem H.264 no After: a fila usa o padrão do After.');

	return { count: comps.length, folder: padDisplayPath(folder), local: local, preview: preview, names: names, warnings: warnings, preset: preset };
};

/*

---------------------------------------------------------------
> fila de render
---------------------------------------------------------------

*/

// Verifica as pastas de output. a: { outputTemplate }
PADX.queueBegin = function (a) {
	var run = PADX_run;

	if (!run) throw new Error('#PAD_047 - nenhum preenchimento em andamento');
	if (!a.outputTemplate) throw new Error('#PAD_048 - selecione um preset de render');

	var warnings = [];
	var outputs = [];
	var once = []; // as mesmas pastas, uma vez cada: dois outputs na mesma pasta gravariam o mesmo arquivo
	var seen = {};
	var configured = run.templateData.outputPath;

	var localMode = padLocalMode();
	var localOutput = padOutputLocal(defaultTemplateConfigObj.outputPath[0]);

	for (var o = 0; o < configured.length; o++) {
		// modo local: tudo no output local (sem tocar na rede)
		if (localMode) {
			outputs.push(localOutput);
			continue;
		}

		// no volume realmente montado (VFX, VFX-1 … VFX-5; sem nenhum, monta o share). não deu (rede fora, sem
		// permissão): vai para a pasta deste computador
		var outputPath = padMountedPath(padPath(configured[o]));

		if (!padReachOutputFolder(outputPath, false)) {
			warnings.push('#PAD_019 - output não pode ser acessado (vai para o output local): ' + padDisplayPath(outputPath));
			outputPath = localOutput;
		}

		outputs.push(padPathOnDisk(outputPath));
	}

	for (var u = 0; u < outputs.length; u++) {
		// com o servidor e o volume na conta: \\srvA\PROMO e \\srvB\PROMO são dois lugares
		var key = padChaveDoLugar(new Folder(padLiteralPath(outputs[u])).fsName); // já é o do disco (padPathOnDisk)

		if (seen[key]) continue;

		seen[key] = true;
		once.push(outputs[u]);
	}

	run.outputTemplate = a.outputTemplate;
	run.outputs = once;

	// como no padeiro antigo: o script do template ('_script.js') recebe em templateData.outputPath os
	// caminhos já convertidos para este sistema (e a pasta padrão no lugar das inacessíveis), uma por output configurado, mesmo repetidas
	run.templateData.outputPath = outputs.slice(0);

	return { total: run.newComps.length, outputs: padDisplayPaths(once), warnings: warnings };
};

// Adiciona a comp 'index' à fila de render.
PADX.queueStep = function (a) {
	var run = PADX_run;

	if (!run || !run.outputs) throw new Error('#PAD_049 - fila de render não iniciada');

	padConferirProjeto(run.guarda, 'fila de render', 'e use a fila de render do After nele.');

	return padGroup('O PADEIRO: fila de render', function () {
		// O After Effects confere a última pasta de render que ele lembra ao criar o item e ao aplicar os
		// templates; se ela não existe mais, mostra "The directory originally specified in the selected
		// output module no longer exists", mesmo que a pasta do padeiro exista. O padeiro define a pasta
		// de cada saída, então esses avisos ficam desligados durante a montagem.
		app.beginSuppressDialogs();

		try {
			var comp = run.newComps[a.index];
			var item = app.project.renderQueue.items.add(comp);

			// o 'Best Settings' tem esse nome no After em inglês: em outro idioma (ou apagado), o item fica com as
			// configurações de render padrão do After, e o painel avisa uma vez por fila
			try {
				item.applyTemplate('Best Settings');
			} catch (err) {
				if (!run.warnedRenderSettings) padAviso('#PAD_141 - o template de configurações de render "Best Settings" não existe neste After Effects: a fila usa as configurações padrão.');
				run.warnedRenderSettings = true;
			}

			for (var o = 0; o < run.outputs.length; o++) {
				if (o > 0) item.outputModules.add();

				var outputModule = item.outputModule(o + 1);
				var file = new File(padLiteralPath(run.outputs[o] + '/[compName].[fileextension]'));

				outputModule.file = file;
				outputModule.applyTemplate(run.outputTemplate);
				outputModule.file = file; // o template não pode trocar a pasta
				run.newOutputs.push(outputModule);
			}

			return { name: comp.name, outputs: padDisplayPaths(run.outputs) };
		} finally {
			app.endSuppressDialogs(false);
		}
	});
};
