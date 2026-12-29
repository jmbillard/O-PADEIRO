/* eslint-disable no-undef */
/*

---------------------------------------------------------------
> criador de templates (host)
---------------------------------------------------------------

Mesma lógica de 'o padeiro maker ui.js': a comp principal vem da comp ativa; os layers editáveis, da
seleção na comp. O painel guarda as comps / layers pelo 'id' (que não muda se a ordem dos layers mudar)
e o host resolve o índice na hora de testar e salvar.

*/

var PADX_CONFEITEIRO_METHODS = { textContent: true, layerName: true };

// Caminho do preview (png) capturado mais recentemente.
var PADX_confeiteiroPreview = null;

function padConfeiteiroComp(compId) {
	var comp = app.project.itemByID(compId);

	if (!(comp instanceof CompItem)) throw new Error('#PAD_028 - comp principal não encontrada. abra a comp e capture o preview de novo.');

	return comp;
}

function padLayerById(comp, layerId) {
	for (var l = 1; l <= comp.numLayers; l++) {
		if (comp.layer(l).id == layerId) return comp.layer(l);
	}

	return null;
}

function padLayerInfo(layer) {
	var isText = layer instanceof TextLayer;
	var text = '';

	// texto atual do layer (o painel monta o exemplo de preenchimento com ele)
	if (isText) {
		try {
			text = String(layer.property('ADBE Text Properties').property('ADBE Text Document').value.text);
		} catch (err) { }
	}

	return { id: layer.id, index: layer.index, name: layer.name, isText: isText, text: text };
}

// Estado do After Effects para o painel: comp ativa e layers selecionados nela.
PADX.confeiteiroState = function () {
	var item = app.project.activeItem;

	if (!(item instanceof CompItem)) return { hasComp: false };

	var selected = [];

	for (var i = 0; i < item.selectedLayers.length; i++) {
		selected.push(padLayerInfo(item.selectedLayers[i]));
	}

	return { hasComp: true, compId: item.id, compName: item.name, time: item.time, frameRate: item.frameRate, selected: selected };
};

// Fontes usadas no projeto (a leitura pode demorar em projetos grandes): { name (PostScript), family,
// style, location (arquivo da fonte, para a prévia), source }. source: 'local' (instalada neste
// computador), 'adobe' (Adobe Fonts / Creative Cloud) ou 'missing' (não existe neste computador).
PADX.confeiteiroFonts = function () {
	var fonts = getProjectFonts();

	for (var f = 0; f < fonts.length; f++) {
		var font = fonts[f];
		var adobe = !!font.location && /\/CoreSync\/plugins\/livetype\//i.test(font.location.replace(/\\/g, '/'));

		try {
			var info = app.fonts.getFontsByPostScriptName(font.name); // After Effects 2024 ou mais novo

			if (info.length && info[0].isFromAdobeFonts) adobe = true;
		} catch (err) { }

		font.source = 'local';

		if (!font.location || !new File(font.location).exists) font.source = 'missing';
		if (adobe) font.source = 'adobe';
	}

	return { fonts: fonts };
};

// Confere se dá para criar um template agora (barra principal).
PADX.confeiteiroReady = function () {
	if (!(app.project.activeItem instanceof CompItem)) {
		throw new Error('#PAD_031 - abra a comp principal do template antes de criar um novo template.');
	}

	return { ok: true };
};

// saveFrameToPng grava o arquivo em segundo plano e volta antes de terminar: ler cedo demais dava um
// preview pela metade. Espera (até ~8 s) o PNG estar completo: terminar no bloco IEND e com o tamanho
// parado entre duas leituras.
function padPngComplete(path) {
	var file = new File(path);

	if (!file.exists || file.length < 12) return false;

	try {
		file.encoding = 'BINARY';
		file.open('r');
		file.seek(file.length - 12);

		var tail = file.read(12);

		file.close();

		return tail.indexOf('IEND') >= 0;
	} catch (err) {
		try {
			file.close();
		} catch (e) { }

		return false;
	}
}

function padWaitForPng(path) {
	var lastSize = -1;

	for (var w = 0; w < 80; w++) {
		var file = new File(path);
		var size = file.exists ? file.length : -1;

		if (size > 0 && size === lastSize && padPngComplete(path)) return true;

		lastSize = size;
		$.sleep(100);
	}

	return padPngComplete(path);
}

// Salva o frame atual da comp ativa como preview e define a comp principal / tempo de referência.
PADX.confeiteiroCapture = function () {
	var comp = app.project.activeItem;

	if (!(comp instanceof CompItem)) throw new Error('#PAD_025 - abra a comp principal do template para capturar o preview.');

	var previewName = comp.name.toUpperCase().replaceSpecialCharacters().replace(/\s+/g, '_') + '_preview.png';
	var previewFile = new File(tempPath + '/' + previewName);

	if (previewFile.exists) previewFile.remove();

	comp.saveFrameToPng(comp.time, previewFile);

	PADX_confeiteiroPreview = padWaitForPng(previewFile.fsName) ? previewFile.fsName : null;

	return {
		compId: comp.id,
		compName: comp.name,
		time: comp.time,
		frameRate: comp.frameRate,
		preview: PADX_confeiteiroPreview,
		selected: PADX.confeiteiroState().selected
	};
};

// Layers selecionados na comp principal. a: { compId }
PADX.confeiteiroSelection = function (a) {
	var item = app.project.activeItem;

	if (!(item instanceof CompItem) || item.id != a.compId) {
		throw new Error('#PAD_023 - selecione os layers editáveis na comp principal (' + padConfeiteiroComp(a.compId).name + ').');
	}

	if (item.selectedLayers.length == 0) throw new Error('#PAD_023 - selecione os layers editáveis na comp principal.');

	return PADX.confeiteiroState();
};

// Seleciona / deseleciona um layer na comp (clique no nome do layer). a: { compId, layerId }
PADX.confeiteiroToggleLayer = function (a) {
	var comp = padConfeiteiroComp(a.compId);
	var layer = padLayerById(comp, a.layerId);

	if (!layer) throw new Error('#PAD_063 - o layer não existe mais na comp.');

	layer.selected = !layer.selected;

	return { selected: layer.selected };
};

// Nome e posição atuais dos layers (a ordem pode ter mudado na comp). a: { compId, layerIds }
PADX.confeiteiroLayers = function (a) {
	var comp = padConfeiteiroComp(a.compId);
	var layers = [];

	for (var i = 0; i < a.layerIds.length; i++) {
		var layer = padLayerById(comp, a.layerIds[i]);

		layers.push(layer ? padLayerInfo(layer) : null);
	}

	return { layers: layers };
};

// O efeito de layout selecionado no Effect Controls (o efeito inteiro ou a propriedade): as variações de layout. um
// menu (Dropdown Menu Control: uma comp por opção) ou um checkbox (Checkbox Control: desligado e ligado).
// → { layerId, layerIndex, layerName, fxName, optionIndex, count, kind } (count: o total de opções, 0 se não deu
// para saber; kind: 'menu' ou 'checkbox')
PADX.confeiteiroPickEffect = function (a) {
	var comp = padConfeiteiroComp(a.compId);
	var props = comp.selectedProperties;
	var menu = null;

	for (var i = 0; i < props.length && !menu; i++) menu = padMenuProperty(props[i]);

	if (!menu) throw new Error('#PAD_097 - selecione no Effect Controls da comp principal o efeito do layout (Dropdown Menu Control ou Checkbox Control).');

	var effect = menu.parentProperty;
	var layer = effect.parentProperty.parentProperty;
	var checkbox = padIsCheckbox(menu);

	return { layerId: layer.id, layerIndex: layer.index, layerName: layer.name, fxName: effect.name, optionIndex: menu.propertyIndex, count: checkbox ? 2 : padMenuCount(menu), kind: checkbox ? 'checkbox' : 'menu' };
};

// Um checkbox: o do Checkbox Control (desligado = 0, ligado = 1)
function padIsCheckbox(prop) {
	try {
		return prop.parentProperty.matchName == 'ADBE Checkbox Control';
	} catch (err) {
		return false;
	}
}

// A propriedade do layout: a selecionada (direto dentro de um efeito) ou, num efeito selecionado, a primeira de menu
// (ou de checkbox) dele
function padMenuProperty(prop) {
	var isEffect = function (p) {
		return p && p.parentProperty && p.parentProperty.matchName == 'ADBE Effect Parade';
	};
	var isMenu = function (p) {
		if (!(p instanceof Property) || p.propertyValueType != PropertyValueType.OneD) return false;

		try {
			if (p.isDropdownEffect) return true;
		} catch (err) { }

		return p.parentProperty.matchName == 'ADBE Dropdown Control' || padIsCheckbox(p);
	};

	if (prop instanceof Property) return isEffect(prop.parentProperty) && isMenu(prop) ? prop : null;
	if (!isEffect(prop)) return null;

	for (var i = 1; i <= prop.numProperties; i++) {
		if (isMenu(prop.property(i))) return prop.property(i);
	}

	return null;
}

// Quantas opções o menu tem: o valor máximo dele ou, sem ele, o maior valor que o menu aceita (volta o valor de antes)
function padMenuCount(menu) {
	try {
		if (menu.hasMax && menu.maxValue >= 1 && menu.maxValue <= 100) return Math.round(menu.maxValue);
	} catch (err) { }

	if (menu.numKeys > 0 || menu.expressionEnabled) return 0;

	var before = menu.value;
	var count = 0;

	padUndoBegin('PADEIRO - opções do menu');

	try {
		for (var n = 1; n <= 50; n++) {
			try {
				menu.setValue(n);
				if (Math.round(menu.value) != n) break;
				count = n;
			} catch (err) {
				break;
			}
		}
	} finally {
		try {
			menu.setValue(before);
		} catch (err) { }
		padUndoEnd();
	}

	return count;
}

// Preenche os layers editáveis com o texto de teste, como no preenchimento real. a: { compId, layers: [{id, method}], inputs: [] }
PADX.confeiteiroTest = function (a) {
	var comp = padConfeiteiroComp(a.compId);

	if (a.layers.length == 0) throw new Error('#PAD_026 - adicione pelo menos um layer editável para testar.');

	padGroup('PADEIRO - testar preenchimento', function () {
		for (var i = 0; i < a.layers.length; i++) {
			var layer = padLayerById(comp, a.layers[i].id);

			if (!layer) continue;

			// layers sem informação correspondente ficam desligados, como no preenchimento real
			layer.enabled = i < a.inputs.length;

			if (i >= a.inputs.length) continue;

			if (a.layers[i].method == 'textContent' && layer instanceof TextLayer) {
				layer.property('ADBE Text Properties').property('ADBE Text Document').setValue(PAD_TEXTO.trim(a.inputs[i]));
			}

			if (a.layers[i].method == 'layerName') layer.name = PAD_TEXTO.trim(a.inputs[i]);
		}
	});

	return PADX.confeiteiroCapture(); // o preview acompanha o teste
};

// Marca a comp como template, salva o projeto (janela do After Effects) e grava o config, o preview e as fontes.
// a: { compId, layers: [{id, method}], fx: { layerId, fxName, optionIndex, options } | null, config } — 'config' sem
// 'compName' / 'inputLayers' / 'inputFx'.
// O arquivo proposto para salvar o template: '<PREFIXO> <O QUE É>' (a janela põe o .aet) (a atração já é o nome da pasta e aparece
// na busca), na pasta do projeto aberto (já salvo) ou, sem ela, na pasta de templates da produção escolhida (sem
// acesso: a Área de Trabalho)
function padConfeiteiroSaveTarget(cfg) {
	var name = PAD_TOKENS_DO_CAMINHO.nomeDoAep((cfg.prefix || '') + ' ' + cfg.configName) || 'TEMPLATE';
	var folder = app.project.file ? app.project.file.parent : null;

	if (!folder) {
		try {
			var prod = padProductionFolder(padProducaoEscolhida().name);

			if (prod) prod = new Folder(padResolvedPath(prod.fsName)); // VFX-1 … sem montar
			if (prod && prod.exists) folder = prod;
		} catch (err) { }
	}

	if (!folder) folder = Folder.desktop;

	return new File(folder.fsName + '/' + name); // sem extensão: a janela do sistema já acrescenta a do filtro (com ela, saía '.aet.aet')
}

// no macOS, o filtro da janela é uma função: só pastas e projetos do After Effects
function padConfeiteiroSaveFilter(f) {
	return f instanceof Folder || /\.ae[pt]$/i.test(f.name);
}

// O que salvar neste arquivo faz com o outro template de mesmo nome, sem ninguém ter dito que sim. o X.aet e o X.aep da
// mesma pasta usam os mesmos X_config.json, X_preview.png, .mp4, .webm e X_script.js (padTemplateFiles). null: nada a
// perguntar (sem outro e sem sobras; por cima do próprio projeto aberto, sem o outro ao lado; ou por cima de um que a janela
// do sistema já perguntou, a não ser que ele tenha um script).
// → { path, nome, template, troca, herda, passaAUsar, chave }
//   template: o arquivo que já usa o nome ('' se só sobraram os de ao lado)
//   troca: ['configuracao', 'preview'], os dele que saem
//   herda: ['video' ou 'preview', 'script'], os dele que ficam e passam a valer neste (o salvar não os troca)
//   passaAUsar: ['configuracao', 'preview'], os deste que ele não tinha e passa a ler
//   chave: tudo o que a pergunta viu. o que mudar nela pergunta de novo
function padTrocaDeOutroTemplate(target) {
	var nome = padDecodedName(target).replace(/\.ae[pt]$/i, '');
	var procurados = ['.aep', '.aet', '_config.json', '_preview.png', '_preview.mp4', '_preview.webm', '_script.js'];
	var achados = {}; // o final → o nome como está na pasta
	var items = target.parent.getFiles() || []; // lê a pasta: o nome vale em qualquer caixa e em qualquer grafia do acento
	var vistos = [];

	for (var p = 0; p < procurados.length; p++) {
		for (var i = 0; i < items.length; i++) {
			if (items[i] instanceof File && PAD_CAMINHOS.mesmoNome(padDecodedName(items[i]), nome + procurados[p])) achados[procurados[p]] = padDecodedName(items[i]);
		}

		// a pasta que não deu para ler: pergunta por um
		if (!items.length && new File(padLiteralPath(target.parent.fsName + '/' + nome + procurados[p])).exists) achados[procurados[p]] = nome + procurados[p];
		if (achados[procurados[p]]) vistos.push(procurados[p]);
	}

	var aet = /\.aet$/i.test(padDecodedName(target));
	var outro = achados[aet ? '.aep' : '.aet'] || '';
	var mesmo = achados[aet ? '.aet' : '.aep'] || '';
	var proprio = !!app.project.file && padSamePath(app.project.file.fsName, target.fsName);
	var script = !!achados['_script.js'];
	var capturado = !!PADX_confeiteiroPreview && new File(PADX_confeiteiroPreview).exists; // sem captura, o _preview.png fica
	var troca = [];
	var herda = [];
	var passaAUsar = [];

	if (!vistos.length || (!outro && (proprio || (mesmo && !script)))) return null;

	if (achados['_config.json']) troca.push('configuracao');
	else if (outro) passaAUsar.push('configuracao');

	if (achados['_preview.png'] && capturado) troca.push('preview');
	else if (outro && capturado) passaAUsar.push('preview');

	// o vídeo vence a imagem na janela de templates, e o salvar não mexe nele
	if (achados['_preview.mp4'] || achados['_preview.webm']) herda.push('video');
	else if (achados['_preview.png'] && !capturado) herda.push('preview');
	if (script) herda.push('script');

	return {
		path: target.fsName,
		nome: nome,
		template: outro || mesmo,
		troca: troca,
		herda: herda,
		passaAUsar: passaAUsar,
		chave: [PAD_CAMINHOS.chave(target.fsName, padMapaDeDrives()), vistos.join('+'), capturado, proprio].join('|')
	};
}

var PADX_confeiteiroPergunta = null; // a última pergunta: { chave, guarda } (a guarda do projeto aberto na hora dela)

// O segundo clique vale? a pasta e o projeto aberto são os da pergunta
function padTrocaConfirmada(target, chave) {
	var pergunta = padTrocaDeOutroTemplate(target);
	var antes = PADX_confeiteiroPergunta;

	return !!pergunta && !!antes && pergunta.chave == chave && antes.chave == chave && padMesmoProjeto(antes.guarda);
}

// A janela de salvar do sistema → o File do template, com a extensão uma vez só; null se cancelou
function padConfeiteiroEscolherArquivo(cfg) {
	// a janela do sistema já com o nome (a atração + o que é, como o .aep d'O PROJETISTA) e na pasta certa
	var target = padConfeiteiroSaveTarget(cfg).saveDlg('Salvar o template', appOs == 'Win' ? 'Template do After Effects:*.aet;*.aep' : padConfeiteiroSaveFilter);

	if (!target) return null;

	// a extensão uma vez só (a janela pode repetir: '.aet.aet'); sem nenhuma, .aet
	var askedName = padDecodedName(target);
	var targetName = askedName.replace(/(\.ae[pt])+$/i, '');
	var targetExt = (askedName.match(/\.ae[pt]$/i) || ['.aet'])[0].toLowerCase();

	target = new File(padLiteralPath(target.parent.fsName + '/' + targetName + targetExt));

	// a janela do sistema só perguntou se substitui o nome que devolveu: com outro, o que já existe não é trocado (a
	// não ser que seja o próprio projeto aberto)
	if (askedName.toLowerCase() != (targetName + targetExt).toLowerCase() && target.exists && !(app.project.file && padSamePath(app.project.file.fsName, target.fsName))) {
		throw new Error('#PAD_092 - já existe ' + targetName + targetExt + ' em ' + padDisplayPath(target.parent.fsName) + ', e nada foi salvo. salve de novo com outro nome ou, para substituir, escolha o arquivo na lista da janela de salvar.');
	}

	return target;
}

// a: { compId, layers, fx, config, confirmado }. confirmado: o { path, chave } da pergunta de antes, no segundo clique
// → { saved: true, path, base, folder }, { saved: false } (cancelado) ou { saved: false, pergunta } (padTrocaDeOutroTemplate)
PADX.confeiteiroSave = function (a) {
	var comp = padConfeiteiroComp(a.compId);
	var cfg = a.config;

	if (!cfg || PAD_TEXTO.trim(cfg.configName) == '' || cfg.configName == defaultTemplateConfigObj.configName) {
		throw new Error('#PAD_029 - preencha o que é.');
	}

	// a atração do template (o seletor do criador: a do índice ou uma nova): { name, path, out }
	if (!cfg.atracao || PAD_TEXTO.trim(cfg.atracao.name || '') == '') throw new Error('#PAD_029 - escolha a atração do template.');

	cfg.configName = PAD_TEXTO.trim(cfg.configName);
	cfg.compName = comp.name;
	cfg.inputLayers = [];

	for (var i = 0; i < a.layers.length; i++) {
		var layer = padLayerById(comp, a.layers[i].id);

		if (!layer || !PADX_CONFEITEIRO_METHODS[a.layers[i].method]) continue;

		cfg.inputLayers.push({ layerIndex: layer.index, method: a.layers[i].method });
	}

	// as variações de layout (o efeito de menu): o índice do layer de agora; uma comp por opção, com o sufixo
	if (a.fx && a.fx.options && a.fx.options.length) {
		var fxLayer = padLayerById(comp, a.fx.layerId);

		if (!fxLayer) throw new Error('#PAD_097 - o layer do efeito de layout não existe mais na comp: troque o efeito.');

		cfg.inputFx = { layerIndex: fxLayer.index, fxName: a.fx.fxName, optionIndex: a.fx.optionIndex, options: a.fx.options };

		// checkbox: as opções são desligado (0) e ligado (1); sem 'kind', é um menu (1, 2, 3…), como sempre foi
		if (a.fx.kind == 'checkbox') cfg.inputFx.kind = 'checkbox';
	} else {
		delete cfg.inputFx;
	}

	if (!(cfg.outputPath instanceof Array) || cfg.outputPath.length == 0) cfg.outputPath = defaultTemplateConfigObj.outputPath.slice();
	for (var cp = 0; cp < cfg.outputPath.length; cp++) cfg.outputPath[cp] = PAD_CONFIGURACAO.semEspacosAMais(cfg.outputPath[cp]); // sem espaços a mais
	if (!cfg.importPath) cfg.importPath = defaultTemplateConfigObj.importPath;

	var target = null;
	var pergunta = null;

	// o segundo clique salva no arquivo da pergunta, sem abrir a janela do sistema outra vez. com a pasta diferente, ou
	// outro projeto aberto, nada disso foi perguntado: começa de novo
	if (a.confirmado) {
		target = new File(padLiteralPath(a.confirmado.path));

		if (!padTrocaConfirmada(target, a.confirmado.chave)) target = null;
	}

	if (!target) {
		target = padConfeiteiroEscolherArquivo(cfg);

		if (!target) return { saved: false }; // salvamento cancelado: nada mudou

		pergunta = padTrocaDeOutroTemplate(target);

		if (pergunta) {
			PADX_confeiteiroPergunta = { chave: pergunta.chave, guarda: padGuardarProjeto() };

			return { saved: false, pergunta: pergunta }; // nada mudou, nem no projeto aberto
		}
	}

	var previousComment = comp.comment;

	PADX_confeiteiroPergunta = null; // cada pergunta vale para um salvar

	padUndoBegin('PADEIRO - criar template');

	try {
		comp.comment = 'TEMPLATE';
		app.project.save(target);
	} catch (err) {
		comp.comment = previousComment;
		throw new Error('#PAD_091 - o After não salvou o projeto do template em ' + padDisplayPath(target.parent.fsName) + ' (' + err.message + '). nada mudou: veja se o arquivo está em uso ou a pasta, sem permissão, e salve de novo.');
	} finally {
		padUndoEnd();
	}

	var project = app.project.file;
	var folder = project.parent.fsName; // o fsName já vem decodificado: um '%' na pasta não passa pelo decodeURI
	var base = project.fsName.replace(/\.ae[pt]$/i, '');

	try {
		padGravarJson(padLiteralFile(base + '_config.json'), cfg, '\t'); // o base é um fsName
	} catch (err) {
		throw new Error('#PAD_045 - o template foi salvo, mas não foi possível gravar o arquivo de configuração dele (salve de novo): ' + padSemCodigo(err.message));
	}

	if (PADX_confeiteiroPreview && new File(PADX_confeiteiroPreview).exists) {
		new File(PADX_confeiteiroPreview).copy(new File(padLiteralPath(base + '_preview.png')));
	}

	fontCopyTo(folder + '/FONTS');
	// a pasta abre pelo painel, depois de gerar (ou não) o preview em vídeo

	return { saved: true, path: base + '_config.json', base: base, folder: folder };
};

// Gera o preview em vídeo do template salvo ('<template>_preview.mp4', o que a janela de templates mostra):
// renderiza a comp principal pela fila de render com um preset de render H.264, em meia resolução.
// Os outputs que já estavam na fila ficam de fora durante a renderização e voltam depois.
// a: { compId, base }
PADX.confeiteiroRenderPreview = function (a) {
	var comp = padConfeiteiroComp(a.compId);
	var rq = app.project.renderQueue;
	var target = new File(padLiteralPath(a.base + '_preview.mp4'));

	if (rq.rendering) throw new Error('#PAD_075 - a fila de render já está renderizando: espere terminar e tente de novo.');

	var paused = [];

	for (var i = 1; i <= rq.numItems; i++) {
		try {
			if (rq.item(i).render) {
				rq.item(i).render = false;
				paused.push(rq.item(i));
			}
		} catch (err) { }
	}

	var item = rq.items.add(comp);

	app.beginSuppressDialogs();

	try {
		try {
			item.applyTemplate('Best Settings');
		} catch (err) { }

		try {
			item.setSetting('Resolution', [2, 2]); // meia resolução: o preview é pequeno na janela
		} catch (err) { }

		var om = item.outputModule(1);
		var h264 = PAD_PRESET_DE_RENDER.preferredH264(om.templates);

		if (!h264) throw new Error('#PAD_076 - nenhum preset de render H.264 no After Effects para gerar o preview em .mp4.');

		om.applyTemplate(h264);

		if (target.exists) target.remove();

		om.file = target;
		rq.render();
	} finally {
		try {
			item.remove();
		} catch (err) { }

		for (var p = 0; p < paused.length; p++) {
			try {
				paused[p].render = true;
			} catch (err) { }
		}

		app.endSuppressDialogs(false);
	}

	if (!target.exists) throw new Error('#PAD_077 - o preview em .mp4 não foi gerado.');

	return { path: target.fsName };
};
