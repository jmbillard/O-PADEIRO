/*

---------------------------------------------------------------
> duplicar a comp aberta (A FORMINHA)
---------------------------------------------------------------

Duplica a comp aberta e preenche os layers de texto selecionados, uma versão por bloco do input (uma linha por
layer, linha vazia separa as versões: o mesmo input do preenchimento completo). o texto de um layer pode ter várias
linhas: com 1 layer, a versão inteira vai para ele; com 2 ou mais, a janela separa as partes pelo separador, se houver um
(regras/config-do-template.js, versoes). Tudo na memória: nenhum template, nenhum arquivo.

O nome de cada versão:
  - o nome digitado na janela vale como está (por cima de tudo, até do layer de nome);
  - a comp com o layer 'script_template_name' (o último, de texto) leva o texto dele, como no preenchimento completo;
  - senão, o nome da comp de hoje com os trechos que são o texto de um layer selecionado trocados pelo texto novo
    (RDP - ANA MARIA → RDP - JOAO GOMES), na regra do renomear (configuração > renomear);
  - sem nenhum trecho assim: o nome da comp + o separador + a primeira linha.

Com menos linhas que layers, o layer sem linha fica escondido; com mais, as que sobram são ignoradas (a janela avisa).

A janela pede uma comp por vez (para mostrar o andamento): cada comp é um passo de desfazer do After. As chamadas de um
mesmo clique em Duplicar levam o mesmo lote: o host anota as comps dele, e o duplicarDesfazer tira todas num passo só.

*/

// O último lote: { id, aberto (faltam versões), guarda (padGuardarProjeto), origem: { id, item }, itens: [{ id, item, name,
// retrato (padDuplicarRetrato, no fim da versão), metade (quebrou no meio e o After não deixou tirar) }] }.
// 'X = X || null': o host recarregado entre o Duplicar e o Desfazer não o perde
var PADX_duplicarLote = PADX_duplicarLote || null;

// a comp aberta (a ativa), ou null
function padDuplicarComp() {
	var item = app.project.activeItem;

	if (item instanceof CompItem) return item;

	return null;
}

// os layers de texto selecionados, na ordem da comp (de cima para baixo), sem o layer de nome
function padDuplicarLayers(comp) {
	var picked = comp.selectedLayers;
	var nameLayer = getTemplateNameLayer(comp);
	var out = [];

	for (var i = 0; i < picked.length; i++) {
		if (!(picked[i] instanceof TextLayer)) continue;
		if (nameLayer && picked[i].index == nameLayer.index) continue;

		out.push(picked[i]);
	}

	out.sort(function (a, b) {
		return a.index - b.index;
	});

	return out;
}

// o texto de um layer numa linha só (as quebras viram espaço)
function padDuplicarText(layer) {
	return PAD_TEXTO.trim(getTextLayerContent(layer).replace(/[\r\n\u0003]+/g, ' ').replace(/\s+/g, ' '));
}

// O nome da comp em partes: [{ text }] fixas e [{ text, layer }] as que são o texto de um layer selecionado (layer:
// a posição dele na seleção). a comparação ignora a caixa e os acentos
function padDuplicarParts(name, texts) {
	var norm = PAD_REGRA_DO_RENOMEAR.normalize(name);
	var found = [];
	var i, j;

	// a comparação é posição a posição: se tirar os acentos mudou o tamanho do nome, não dá para localizar
	if (norm.length != name.length) return [{ text: name }];

	for (i = 0; i < texts.length; i++) {
		var key = PAD_REGRA_DO_RENOMEAR.normalize(texts[i]);

		if (key.length != texts[i].length || key == '') continue;

		var from = 0;

		while (from <= norm.length) {
			var at = norm.indexOf(key, from);

			if (at < 0) break;

			var free = true;

			for (j = 0; j < found.length; j++) {
				if (at < found[j].end && at + key.length > found[j].start) free = false;
			}

			if (free) {
				found.push({ start: at, end: at + key.length, layer: i });
				break;
			}

			from = at + 1;
		}
	}

	if (!found.length) return [{ text: name }];

	found.sort(function (a, b) {
		return a.start - b.start;
	});

	var parts = [];
	var pos = 0;

	for (i = 0; i < found.length; i++) {
		if (found[i].start > pos) parts.push({ text: name.substring(pos, found[i].start) });

		parts.push({ text: name.substring(found[i].start, found[i].end), layer: found[i].layer });
		pos = found[i].end;
	}

	if (pos < name.length) parts.push({ text: name.substring(pos) });

	return parts;
}

// O nome de uma versão, pelas partes do nome da comp e as linhas da versão
function padDuplicarName(parts, compName, lines) {
	var vars = 0;
	var out = '';
	var i;

	for (i = 0; i < parts.length; i++) {
		if (parts[i].layer == null) {
			out += parts[i].text;
			continue;
		}

		vars++;
		// o layer sem texto fica escondido: o trecho dele sai do nome
		if (parts[i].layer < lines.length && lines[parts[i].layer] != '') out += padRenameFormat(lines[parts[i].layer]);
	}

	// o nome não tem o texto de nenhum layer: o nome da comp + a primeira linha
	if (!vars) {
		if (!lines.length) return compName;

		return compName + PAD_RENAME_SEPARATOR + padRenameFormat(lines[0]);
	}

	return out.replace(/\s+/g, ' ').replace(/^[\s\-_]+|[\s\-_]+$/g, '');
}

// as versões do input, conferidas: [[linha, linha], …] (só texto, sem linhas vazias)
function padDuplicarVersions(list) {
	var out = [];

	if (!(list instanceof Array)) return out;

	for (var v = 0; v < list.length; v++) {
		var lines = [];
		var src = list[v] instanceof Array ? list[v] : [];

		var filled = false;

		for (var l = 0; l < src.length; l++) {
			// o texto de um layer pode ter várias linhas: as quebras ficam (no After, \r). um texto vazio fica no lugar
			// dele (o layer é escondido): os seguintes não sobem para o layer de cima
			var text = PAD_TEXTO.trim(String(src[l] == null ? '' : src[l]).replace(/\r\n?/g, '\n'));

			lines.push(text);
			if (text != '') filled = true;
		}

		while (lines.length && lines[lines.length - 1] == '') lines.pop();
		if (filled) out.push(lines);
	}

	return out;
}

// A comp aberta e a seleção.
// → { comp, id, layers: [{ index, name, text }], parts: [{ text, layer }], nameLayer, separator }
// comp: '' sem comp aberta
PADX.duplicarRead = function () {
	var comp = padDuplicarComp();

	if (!comp) return { comp: '', id: 0, layers: [], parts: [], nameLayer: false, separator: PAD_RENAME_SEPARATOR };

	var layers = padDuplicarLayers(comp);
	var list = [];
	var texts = [];

	for (var i = 0; i < layers.length; i++) {
		var text = padDuplicarText(layers[i]);

		list.push({ index: layers[i].index, name: layers[i].name, text: text });
		texts.push(text);
	}

	return {
		comp: comp.name,
		id: comp.id,
		layers: list,
		parts: padDuplicarParts(comp.name, texts),
		nameLayer: !!getTemplateNameLayer(comp),
		separator: PAD_RENAME_SEPARATOR
	};
};

// Os nomes que as versões vão ter. a: { versions } → { names: [{ name, taken }], existing }
// name: '' quando o layer de nome decide (só dá para saber depois de preencher); taken: o nome já existia e
// ganhou o sufixo; existing: os nomes de comp do projeto (maiúsculas), para conferir os digitados na janela
PADX.duplicarPlan = function (a) {
	var comp = padDuplicarComp();
	var versions = padDuplicarVersions(a && a.versions);
	var names = [];
	var existing = [];
	var taken = padFillTaken([]);
	var key;

	for (key in taken) {
		if (taken.hasOwnProperty(key)) existing.push(key);
	}

	if (!comp) return { names: names, existing: existing };

	var layers = padDuplicarLayers(comp);
	var texts = [];
	var i;

	for (i = 0; i < layers.length; i++) texts.push(padDuplicarText(layers[i]));

	var parts = padDuplicarParts(comp.name, texts);
	var byLayer = !!getTemplateNameLayer(comp);

	for (i = 0; i < versions.length; i++) {
		if (byLayer) {
			names.push({ name: '', taken: false });
			continue;
		}

		var name = padDuplicarName(parts, comp.name, versions[i]);
		var was = !!taken[name.toUpperCase()];

		names.push({ name: padUniqueName(name, taken), taken: was });
	}

	return { names: names, existing: existing };
};

// Duplica e preenche. a: { id, layers: [índices], versions, names: [o nome digitado ou ''], lote, restam }
// lote: um texto que identifica o clique em Duplicar; restam: quantas versões do lote ainda vêm depois desta chamada
// → { count, names, ids, errors: [{ name, error }] } (a janela manda uma versão por vez, para mostrar o andamento)
PADX.duplicar = function (a) {
	var lote = padDuplicarLote(a.lote, a.restam);
	var comp = padDuplicarComp();

	if (!comp) throw new Error('#PAD_115 - a forminha: abra a comp que vai ser duplicada.');
	if (a.id && comp.id != a.id) throw new Error('#PAD_116 - a forminha: a comp aberta mudou. leia de novo a seleção.');

	var versions = padDuplicarVersions(a.versions);
	var wanted = a.layers instanceof Array ? a.layers : [];
	var custom = a.names instanceof Array ? a.names : [];
	var texts = [];
	var editaveis = []; // os layers escolhidos, no formato do preencher ({ layerIndex, method })
	var i;

	if (!wanted.length) throw new Error('#PAD_115 - a forminha: selecione os layers de texto que mudam.');
	if (!versions.length) throw new Error('#PAD_115 - a forminha: digite o texto das versões.');

	for (i = 0; i < wanted.length; i++) {
		var src = wanted[i] >= 1 && wanted[i] <= comp.numLayers ? comp.layer(wanted[i]) : null;

		if (!(src instanceof TextLayer)) throw new Error('#PAD_116 - a forminha: os layers da comp mudaram. leia de novo a seleção.');

		texts.push(padDuplicarText(src));
		editaveis.push({ layerIndex: wanted[i], method: 'textContent' });
	}

	var parts = padDuplicarParts(comp.name, texts);
	var taken = padFillTaken([]);
	var created = [];
	var ids = [];
	var errors = [];

	function criar(v) {
		var lines = versions[v];
		var copy = comp.duplicate();
		var linhas = [];

		try {
			// o texto de várias linhas entra com a quebra do After (\r)
			for (var l = 0; l < lines.length; l++) linhas.push(lines[l].replace(/\n/g, '\r'));

			padEscreverVersao(copy, editaveis, linhas, errors);

			// o nome: o digitado na janela (absoluto), o do layer de nome ou o da regra
			var typed = PAD_TEXTO.trim(custom[v]);

			if (typed != '') {
				copy.name = typed;
				taken[typed.toUpperCase()] = true;
			} else {
				// também o do layer de nome, sem repetir: na fila, o nome da comp é o do arquivo
				var named = overwriteCompName(copy);

				copy.name = padUniqueName(named ? copy.name : padDuplicarName(parts, comp.name, lines), taken);
			}
		} catch (err) {
			padDuplicarTirarMetade(copy, lote, err);
		}

		created.push(copy.name);
		ids.push(copy.id);
		if (lote) lote.itens.push({ id: copy.id, item: copy, name: copy.name, retrato: padDuplicarRetrato(copy) });
	}

	padGroup('A FORMINHA: duplicar e preencher', function () {
		for (var v = 0; v < versions.length; v++) criar(v);
	});

	if (lote) {
		lote.origem = { id: comp.id, item: comp };

		// com os itens de agora (e o caminho, se o projeto foi salvo). sem conseguir ler, vale a de antes: a comp já foi criada
		try {
			lote.guarda = padGuardarProjeto();
		} catch (err) { }
	}

	return { count: created.length, names: created, ids: ids, errors: errors };
};

// O lote desta chamada: o de antes, se o id é o mesmo (o projeto aberto tem de ser o dele: #PAD_160), ou um novo, no
// lugar do anterior. sem id (a chamada não tem lote): null
function padDuplicarLote(id, restam) {
	if (!id) return null;

	if (!PADX_duplicarLote || PADX_duplicarLote.id != id) PADX_duplicarLote = { id: String(id), aberto: false, guarda: padGuardarProjeto(), origem: null, itens: [] };

	PADX_duplicarLote.aberto = Number(restam) > 0;
	padConferirProjeto(PADX_duplicarLote.guarda, 'a forminha', 'e duplique as que faltam.');

	return PADX_duplicarLote;
}

// A versão que quebrou no meio não fica no projeto. Se o After não deixar tirar, ela entra no lote (o Desfazer tenta de
// novo) e a mensagem diz o nome dela. sempre lança
function padDuplicarTirarMetade(copy, lote, err) {
	try {
		copy.remove();
	} catch (e) {
		if (lote) lote.itens.push({ id: copy.id, item: copy, name: copy.name, retrato: padDuplicarRetrato(copy), metade: true });

		throw new Error(err.message + ' (a comp ' + copy.name + ' ficou pela metade no projeto)');
	}

	throw err;
}

// O retrato de uma comp num texto só, para saber se alguém mexeu nela depois de criada: o nome, o tamanho, a duração e, em
// cada layer, o nome, a fonte, se está ligada, a entrada e a saída, os efeitos, as máscaras, a transformação (o valor, as
// chaves e a expressão) e o texto. é raso de propósito, para ser rápido: o parâmetro de um efeito, por exemplo, não entra.
// '' = não deu para ler (o Desfazer pergunta)
function padDuplicarRetrato(comp) {
	var out = [];

	try {
		out.push(comp.name, comp.duration, comp.width, comp.height, comp.numLayers);
		for (var i = 1; i <= comp.numLayers; i++) padDuplicarRetratoDoLayer(comp.layer(i), out);
	} catch (err) {
		return '';
	}

	return out.join('\n');
}

var PAD_DUPLICAR_TRANSFORM = ['ADBE Position', 'ADBE Scale', 'ADBE Rotate Z', 'ADBE Opacity'];

function padDuplicarRetratoDoLayer(layer, out) {
	var efeitos = layer.property('ADBE Effect Parade');
	var mascaras = layer.property('ADBE Mask Parade');
	var transform = layer.property('ADBE Transform Group');
	var i;

	out.push(layer.name, layer.source ? layer.source.id : 0, layer.enabled, layer.inPoint, layer.outPoint, layer.startTime);
	out.push(mascaras ? mascaras.numProperties : 0, efeitos ? efeitos.numProperties : 0);
	for (i = 1; efeitos && i <= efeitos.numProperties; i++) out.push(efeitos.property(i).name, efeitos.property(i).enabled);
	for (i = 0; transform && i < PAD_DUPLICAR_TRANSFORM.length; i++) out.push(padDuplicarRetratoDaProp(transform.property(PAD_DUPLICAR_TRANSFORM[i])));

	if (!(layer instanceof TextLayer)) return;

	var prop = layer.property('ADBE Text Properties').property('ADBE Text Document');
	var doc = prop.valueAtTime(0, true); // sem a expressão: o texto que ela calcula muda com o tempo da comp

	out.push(doc.text, prop.numKeys, prop.expression);

	// a fonte e o corpo: o After pode não dizer (a fonte que falta)
	try {
		out.push(doc.font, doc.fontSize);
	} catch (err) { }
}

// a posição com as dimensões separadas, por exemplo, pode não se ler: vale '?' nas duas vezes, e não pergunta à toa
function padDuplicarRetratoDaProp(prop) {
	try {
		return [prop.valueAtTime(0, true), prop.numKeys, prop.expression].join('|');
	} catch (err) {
		return '?';
	}
}

// As versões que mudaram depois de criadas (ou que não deu para ler): { quantas, chave } (chave: muda se mudarem de novo)
function padDuplicarMudadas(itens) {
	var quantas = 0;
	var chave = [];

	for (var i = 0; i < itens.length; i++) {
		var agora = padDuplicarRetrato(padItemByID(itens[i].id)); // a do projeto aberto, não a referência guardada

		if (agora != '' && agora === itens[i].retrato) continue;

		var soma = 5381;

		for (var c = 0; c < agora.length; c++) soma = (soma * 33 + agora.charCodeAt(c)) % 2147483647;

		quantas++;
		chave.push(itens[i].id + '~' + soma);
	}

	return { quantas: quantas, chave: chave.join(' ') };
}

// Onde as comps do lote já estão em uso fora dele: { versoes: quantas, comps: [nome], naFila, chave } (chave: muda quando
// o uso muda; '' sem uso)
function padDuplicarUso(itens) {
	var doLote = {};
	var naFila = {};
	var vistas = {};
	var uso = { versoes: 0, comps: [], naFila: false, chave: '' };
	var chave = [];
	var rq = app.project.renderQueue;
	var i;

	for (i = 0; i < itens.length; i++) doLote[itens[i].id] = true;

	for (i = 1; i <= rq.numItems; i++) {
		try {
			naFila[rq.item(i).comp.id] = true;
		} catch (err) { }
	}

	for (i = 0; i < itens.length; i++) {
		var emComps = itens[i].item.usedIn;
		var usada = false;

		for (var c = 0; c < emComps.length; c++) {
			if (doLote[emComps[c].id]) continue;

			usada = true;
			chave.push(itens[i].id + '>' + emComps[c].id);
			if (!vistas[emComps[c].id]) uso.comps.push(emComps[c].name);
			vistas[emComps[c].id] = true;
		}

		if (naFila[itens[i].id]) {
			usada = true;
			uso.naFila = true;
			chave.push(itens[i].id + '>fila');
		}

		if (usada) uso.versoes++;
	}

	uso.chave = chave.join(' ');

	return uso;
}

// Desfaz o lote: tira do projeto, num passo só de desfazer do After, as comps que ele criou e ainda estão lá (a que foi
// renomeada também: é pelo item, não pelo nome). a: { lote, confirmado }
// → { desfeitas, total, falhas: [{ id, name, error }] } (falhas: as que ficaram no projeto) ou, com alguma já em uso (numa
// comp de fora do lote ou na fila de render) ou mexida depois de criada, { desfeitas: 0, total, falhas: [], aviso } sem
// mexer em nada: a janela pede o segundo clique e manda a aviso.chave em confirmado. aviso: { versoes (em uso), comps, naFila,
// mudaram, chave }. a comp que ficou pela metade sai junto, mas não conta: nunca foi uma versão
PADX.duplicarDesfazer = function (a) {
	var lote = PADX_duplicarLote;
	var undoKey = appOs == 'Mac' ? 'Cmd+Z' : 'Ctrl+Z';

	if (!lote || lote.id != a.lote) throw new Error('#PAD_175 - a forminha: este lote não dá mais para desfazer por aqui. use o ' + undoKey + ' do After, uma versão por vez.');

	padConferirProjeto(lote.guarda, 'a forminha', 'e clique em Desfazer de novo.');

	var vivos = [];
	var estranhos = [];
	var total = 0;
	var i;

	for (i = 0; i < lote.itens.length; i++) {
		if (padItemVivo(lote.itens[i])) vivos.push(lote.itens[i]);
		else if (padItemByID(lote.itens[i].id)) estranhos.push(lote.itens[i]); // o id é de outro item: o projeto foi reaberto
		else continue;

		if (!lote.itens[i].metade) total++;
	}

	if (!vivos.length && estranhos.length) throw new Error('#PAD_175 - a forminha: não dá para reconhecer as versões deste lote (o projeto foi reaberto?). nada foi apagado: tire as versões no painel Project.');

	var aviso = padDuplicarUso(vivos);
	var mudadas = padDuplicarMudadas(vivos);

	aviso.mudaram = mudadas.quantas;
	if (mudadas.quantas) aviso.chave += ' ' + mudadas.chave;

	if ((aviso.versoes || aviso.mudaram) && aviso.chave != a.confirmado) return { desfeitas: 0, total: total, falhas: [], aviso: aviso };

	var aberta = app.project.activeItem;
	var voltar = false;
	var ficam = [];
	var falhas = [];
	var desfeitas = 0;

	for (i = 0; i < vivos.length; i++) {
		if (aberta && aberta.id == vivos[i].id) voltar = true;
	}

	if (vivos.length) {
		padGroup('A FORMINHA: desfazer o lote', function () {
			for (var v = vivos.length - 1; v >= 0; v--) {
				var nome = vivos[v].item.name;

				try {
					vivos[v].item.remove();
					if (!vivos[v].metade) desfeitas++;
				} catch (err) {
					ficam.unshift(vivos[v]);
					falhas.unshift({ id: vivos[v].id, name: nome, error: err.message });
				}
			}
		});
	}

	var nenhumaSaiu = ficam.length == vivos.length;

	// as que o After não reconhece mais (um Ctrl+Z as trouxe de volta como outras) ficam no projeto: são ditas
	for (i = 0; i < estranhos.length; i++) {
		ficam.push(estranhos[i]);
		falhas.push({ id: estranhos[i].id, name: estranhos[i].name, error: 'o After não reconhece mais esta comp. apague no painel Project' });
	}

	lote.itens = ficam;

	// a versão que estava na tela saiu: a comp original volta para o lugar dela
	if (voltar && lote.origem && padItemVivo(lote.origem)) {
		try {
			lote.origem.item.openInViewer();
		} catch (err) { }
	}

	if (falhas.length && nenhumaSaiu) throw new Error('#PAD_175 - a forminha: o After não deixou tirar ' + falhas[0].name + ' (' + falhas[0].error + ').');

	return { desfeitas: desfeitas, total: total, falhas: falhas };
};

// Abre uma das comps criadas no visualizador. a: { id }
PADX.duplicarOpen = function (a) {
	var item = app.project.itemByID(Number(a.id));

	if (!(item instanceof CompItem)) throw new Error('#PAD_116 - a forminha: a comp não está mais no projeto.');

	item.openInViewer();

	return true;
};
