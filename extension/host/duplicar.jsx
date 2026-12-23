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
// revisao e intacto: a do projeto no fim da última versão, e se ela só andou por causa do lote (padDuplicarRevisao).
// visto: o que o último pedido de confirmação leu, { revisao, chave, mudadas }.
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

		lote.revisao = padDuplicarRevisao();
	}

	return { count: created.length, names: created, ids: ids, errors: errors };
};

// O lote desta chamada: o de antes, se o id é o mesmo (o projeto aberto tem de ser o dele: #PAD_160), ou um novo, no
// lugar do anterior. sem id (a chamada não tem lote): null
function padDuplicarLote(id, restam) {
	if (!id) return null;

	if (!PADX_duplicarLote || PADX_duplicarLote.id != id) PADX_duplicarLote = { id: String(id), aberto: false, guarda: padGuardarProjeto(), origem: null, itens: [], revisao: '', intacto: true };

	PADX_duplicarLote.aberto = Number(restam) > 0;
	padConferirProjeto(PADX_duplicarLote.guarda, 'a forminha', 'e duplique as que faltam.');

	// alguém mexeu no projeto entre uma versão e outra?
	if (PADX_duplicarLote.itens.length && PADX_duplicarLote.revisao !== padDuplicarRevisao()) PADX_duplicarLote.intacto = false;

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

// O retrato de uma comp, para saber se alguém mexeu nela depois de criada: [a comp, layer 1, layer 2…], um texto cada. é raso
// de propósito, para ser rápido: o parâmetro de um efeito, por exemplo, não entra (a lista do que conta fica em
// docs/templates.md). o que o After não deixa ler (cada tipo de layer tem o que não tem) vale '?': igual nas duas vezes, não
// é mudança; legível antes e ilegível depois, é
function padDuplicarRetrato(comp) {
	var out = [];
	var layers = Number(padDuplicarLer(comp, 'numLayers')) || 0;

	for (var i = 0; i <= layers; i++) out.push(padDuplicarParte(comp, i));

	return out;
}

var PAD_DUPLICAR_COMP = ['name', 'duration', 'width', 'height', 'frameRate', 'numLayers'];
var PAD_DUPLICAR_LAYER = ['enabled', 'inPoint', 'outPoint', 'startTime', 'blendingMode', 'trackMatteType'];
var PAD_DUPLICAR_TRANSFORM = ['ADBE Anchor Point', 'ADBE Scale', 'ADBE Rotate Z', 'ADBE Opacity'];
var PAD_DUPLICAR_TRANSFORM_3D = ['ADBE Orientation', 'ADBE Rotate X', 'ADBE Rotate Y'];
var PAD_DUPLICAR_TEXTO = ['text', 'font', 'fontSize', 'applyFill', 'fillColor', 'applyStroke', 'strokeColor', 'strokeWidth', 'justification', 'tracking', 'leading'];
var PAD_DUPLICAR_CHAVES = 20; // as primeiras chaves de cada propriedade (e a última)

// a parte n do retrato: 0 é a comp, as outras são os layers
function padDuplicarParte(comp, n) {
	var out = [];

	if (n == 0) {
		padDuplicarLerTodos(comp, PAD_DUPLICAR_COMP, out);

		return out.join('|');
	}

	try {
		padDuplicarParteDoLayer(comp.layer(n), out);
	} catch (err) {
		out.push('?');
	}

	return out.join('|');
}

function padDuplicarLer(alvo, campo) {
	try {
		return String(alvo[campo]);
	} catch (err) {
		return '?';
	}
}

function padDuplicarLerTodos(alvo, campos, out) {
	for (var i = 0; i < campos.length; i++) out.push(padDuplicarLer(alvo, campos[i]));
}

// o layer ou o item que 'alvo' cita (a fonte, o pai): o id ou o número dele; 0 sem nenhum
function padDuplicarCitado(alvo, campo, chave) {
	try {
		return alvo[campo] ? alvo[campo][chave] : 0;
	} catch (err) {
		return '?';
	}
}

function padDuplicarGrupo(alvo, nome) {
	try {
		return alvo.property(nome);
	} catch (err) {
		return null;
	}
}

function padDuplicarParteDoLayer(layer, out) {
	// sem nome próprio, o layer mostra o da fonte: renomear a fonte no projeto não é mexer na versão
	out.push(padDuplicarLer(layer, 'isNameFromSource') == 'true' ? '' : padDuplicarLer(layer, 'name'));
	out.push(padDuplicarCitado(layer, 'source', 'id'), padDuplicarCitado(layer, 'parent', 'index'), padDuplicarCitado(layer, 'trackMatteLayer', 'index'));
	padDuplicarLerTodos(layer, PAD_DUPLICAR_LAYER, out);

	var mascaras = padDuplicarGrupo(layer, 'ADBE Mask Parade');
	var efeitos = padDuplicarGrupo(layer, 'ADBE Effect Parade');
	var quantos = efeitos ? Number(padDuplicarLer(efeitos, 'numProperties')) || 0 : 0;

	out.push(mascaras ? padDuplicarLer(mascaras, 'numProperties') : 0, quantos);
	for (var i = 1; i <= quantos; i++) padDuplicarLerTodos(padDuplicarGrupo(efeitos, i), ['name', 'enabled'], out);

	var transform = padDuplicarGrupo(layer, 'ADBE Transform Group');

	if (transform) padDuplicarParteDoTransform(transform, padDuplicarLer(layer, 'threeDLayer') == 'true', out);
	if (layer instanceof TextLayer) padDuplicarParteDaProp(padDuplicarGrupo(padDuplicarGrupo(layer, 'ADBE Text Properties'), 'ADBE Text Document'), out);
}

function padDuplicarParteDoTransform(transform, em3D, out) {
	var posicao = padDuplicarGrupo(transform, 'ADBE Position');
	var i;

	// com as dimensões separadas, quem vale é o X, o Y e o Z
	if (posicao && padDuplicarLer(posicao, 'dimensionsSeparated') == 'true') {
		for (i = 0; i < 3; i++) padDuplicarParteDaProp(padDuplicarGrupo(transform, 'ADBE Position_' + i), out);
	} else {
		padDuplicarParteDaProp(posicao, out);
	}

	for (i = 0; i < PAD_DUPLICAR_TRANSFORM.length; i++) padDuplicarParteDaProp(padDuplicarGrupo(transform, PAD_DUPLICAR_TRANSFORM[i]), out);
	for (i = 0; em3D && i < PAD_DUPLICAR_TRANSFORM_3D.length; i++) padDuplicarParteDaProp(padDuplicarGrupo(transform, PAD_DUPLICAR_TRANSFORM_3D[i]), out);
}

// uma propriedade: a expressão e o valor sem ela (o que ela calcula muda com o tempo da comp) ou, animada, as chaves
function padDuplicarParteDaProp(prop, out) {
	if (!prop) return out.push('-');

	var chaves = Number(padDuplicarLer(prop, 'numKeys')) || 0;

	// o After reescreve comp("BG"), footage("BG") e layer("BG") quando o BG muda de nome no projeto: o nome citado não conta
	out.push(padDuplicarLer(prop, 'expression').replace(/\b(comp|footage|layer)\s*\(\s*("[^"\n]*"|'[^'\n]*')/g, '$1('), chaves);

	if (!chaves) {
		try {
			padDuplicarParteDoValor(prop.valueAtTime(0, true), out);
		} catch (err) {
			out.push('?');
		}

		return out.length;
	}

	for (var k = 1; k <= chaves; k++) {
		if (k > PAD_DUPLICAR_CHAVES) k = chaves; // pula para a última

		try {
			out.push(prop.keyTime(k));
			padDuplicarParteDoValor(prop.keyValue(k), out);
		} catch (err) {
			out.push('?');
		}
	}

	return out.length;
}

function padDuplicarParteDoValor(valor, out) {
	if (valor && valor.text !== undefined) padDuplicarLerTodos(valor, PAD_DUPLICAR_TEXTO, out);
	else out.push(String(valor));
}

// O número da revisão do projeto (cada ação no After o aumenta), ou '' se este After não diz
function padDuplicarRevisao() {
	var revisao = padDuplicarLer(app.project, 'revision');

	return /^\d+$/.test(revisao) ? revisao : '';
}

// As versões que mudaram depois de criadas: { quantas, chave } (chave: muda se mudarem de novo). de cada uma, lê até a
// primeira diferença. sem a revisão do projeto na chave, a que mudou é lida inteira: é o que diz se mudou de novo
function padDuplicarMudadas(itens, revisao) {
	var quantas = 0;
	var chave = [];

	for (var i = 0; i < itens.length; i++) {
		var comp = padItemByID(itens[i].id); // a do projeto aberto, não a referência guardada
		var antes = itens[i].retrato;
		var agora = null;

		for (var n = 0; n < antes.length && agora == null; n++) {
			var parte = padDuplicarParte(comp, n);

			if (parte !== antes[n]) agora = parte;
		}

		if (agora == null) continue;
		if (revisao == '') agora = padDuplicarRetrato(comp).join('\n');

		var soma = 5381;

		for (var c = 0; c < agora.length; c++) soma = (soma * 33 + agora.charCodeAt(c)) % 2147483647;

		quantas++;
		chave.push(itens[i].id + '~' + soma + '@' + revisao);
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
	var revisao = padDuplicarRevisao();
	var visto = lote.visto;

	// o segundo clique, com o projeto na mesma revisão da pergunta: nada mudou, e vale o que o primeiro leu
	var valeOVisto = revisao != '' && visto && visto.revisao == revisao && a.confirmado && a.confirmado == visto.chave;
	// o projeto na revisão do fim do lote, com todas as versões lá: ninguém mexeu em nada (o Ctrl+Z, para voltar dali, teria
	// tirado uma delas)
	var intacto = revisao != '' && lote.intacto && lote.revisao === revisao && vivos.length == lote.itens.length;
	var mudadas = { quantas: 0, chave: '' };

	if (valeOVisto) mudadas = visto.mudadas;
	else if (!intacto) mudadas = padDuplicarMudadas(vivos, revisao);

	aviso.mudaram = mudadas.quantas;
	if (mudadas.quantas) aviso.chave += ' ' + mudadas.chave;

	lote.visto = { revisao: revisao, chave: aviso.chave, mudadas: mudadas };
	if ((aviso.versoes || aviso.mudaram) && aviso.chave != a.confirmado) return { desfeitas: 0, total: total, falhas: [], aviso: aviso };

	lote.visto = null;
	lote.intacto = false;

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
