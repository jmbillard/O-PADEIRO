/* eslint-disable no-undef */
/*

---------------------------------------------------------------
> ações da barra (as que não têm tela própria)
---------------------------------------------------------------

Abrir os outputs e a pasta do projeto, o último render (O CONTINUÍSTA), renomear as comps e os outputs, as
etiquetas (O CONTRARREGRA), organizar, importar um .aep de outra versão e O VERSIONADOR.

*/

// Abre as pastas de output do template atual.
PADX.openOutputs = function (a) {
	var paths = a.paths;
	var opened = 0;
	var missing = [];

	for (var o = 0; o < paths.length; o++) {
		// no volume realmente montado (EDIT_IN_PLACE-1 … -5; monta o share se não estiver): o caminho gravado
		// fica sem o sufixo
		var folder = padFolderFromText(padMountedPath(padPath(padFillDateTokens(paths[o], a.atracao))));
		var near = folder.exists ? folder : nearestExistingFolder(folder.fsName);

		// a pasta ainda não existe (o render cria): abre a mais perto que existir, dentro do volume
		if (near && /^\/Volumes\/[^\/]+\/.+|^\\\\[^\\]+\\[^\\]+\\.+|^[A-Za-z]:\\.+/.test(near.fsName)) {
			openFolder(near.fsName);
			opened++;
		} else {
			missing.push(padDisplayPath(folder.fsName));
		}
	}

	return { opened: opened, missing: missing };
};

// A pasta do caminho, mesmo que alguém tenha renomeado uma das pastas no meio (SERVICO → _SERVICO, 03 SAIDA →
// 03_SAIDA): da pasta mais funda que existe para baixo, cada nível que falta é procurado entre as pastas de lá pelo
// nome sem símbolos, espaços e acentos (padFolderKey) e, sem nenhuma, também sem o número da frente (03 SAIDA → SAIDA).
// → Folder, ou null (algum nível não foi achado)
function padResolveRenamed(path) {
	var parts = padSlash(path).replace(/\/+$/, '').split('/');
	var at = parts.length;
	var folder = new Folder(path);

	while (at > 1 && !folder.exists) {
		at--;
		folder = new Folder(parts.slice(0, at).join('/'));
	}
	if (!folder.exists) return null;

	for (var i = at; i < parts.length; i++) {
		var want = padFolderKey(parts[i]);
		var bare = want.replace(/^\d+/, '');
		var list = [];
		var hit = null;
		var loose = null;

		try {
			list = folder.getFiles() || [];
		} catch (err) { }

		for (var j = 0; j < list.length && !hit; j++) {
			if (!(list[j] instanceof Folder)) continue;

			var key = padFolderKey(padDecodedName(list[j]));

			if (key == want) hit = list[j];
			else if (!loose && bare && key.replace(/^\d+/, '') == bare) loose = list[j];
		}

		folder = hit || loose;
		if (!folder) return null;
	}

	return folder;
}

// A pasta do output do último item da fila de render que tem um ('' sem nenhum): o conversor começa nela (o pedido
// 'conversor' da barra)
// (o fsName já vem decodificado: um '%' no nome não passa pelo decodeURI)
PADX.lastOutputFolder = function () {
	var outputFile = null;

	try {
		outputFile = getLastOutputFile();
	} catch (err) { }

	return { path: outputFile == null ? '' : outputFile.parent.fsName };
};

// Abre a pasta do output da fila de render: a do último item; se ela não existe (nem renomeada), a do item de antes,
// e assim por diante. nenhuma achada: a pasta mais próxima que existe da do último item.
PADX.openLastOutput = function () {
	var mapa = padMapaDeDrives();

	padRequireNetwork('PAD_007');

	var rq = app.project.renderQueue;
	var first = '';
	var tried = {};

	for (var i = rq.numItems; i >= 1; i--) {
		var item = rq.item(i);

		for (var m = 1; m <= item.numOutputModules; m++) {
			var file = null;

			try {
				file = item.outputModule(m).file;
			} catch (err) { }
			if (!file) continue;

			// fsName: o caminho do sistema já decodificado ('decodeURI' deixa '#' e '&' como %23 e %26: C# ABERTA &
			// INTER); padPath acha o volume realmente montado (EDIT_IN_PLACE-1 … -5)
			var outputPath = padPath(file.parent.fsName);

			if (!first) first = outputPath;
			if (tried[outputPath]) continue;
			tried[outputPath] = true;

			var folder = padResolveRenamed(outputPath);

			if (folder) {
				openFolder(folder.fsName);

				var notes = [];

				if (PAD_CAMINHOS.chave(folder.fsName, mapa) != PAD_CAMINHOS.chave(outputPath, mapa)) notes.push('a pasta foi renomeada: abri ' + padDisplayPath(folder.fsName));
				if (outputPath != first) notes.push('a pasta do último item não existe mais: abri a de um item anterior da fila');

				return { path: folder.fsName, note: notes.join('\n') };
			}
		}
	}

	if (!first) throw new Error('#PAD_008 - a fila de render está vazia...');

	var near = nearestExistingFolder(first);

	if (near == null) throw new Error('#PAD_009 - a pasta não foi encontrada: ' + padDisplayPath(first));

	openFolder(near.fsName);

	return { path: near.fsName, note: 'nenhuma pasta de output da fila existe: abri a mais próxima de ' + padDisplayPath(first) };
};

// Abre a pasta do projeto aberto (a que tem o .aep): o clique direito em Pastas. projeto nunca salvo: erro, que o
// painel mostra como aviso (o host não abre a caixa do After).
PADX.openProjectFolder = function () {
	var file = app.project.file;

	if (!file) throw new Error('#PAD_128 - o projeto ainda não foi salvo: salve uma vez (Arquivo > Salvar) para abrir a pasta dele.');

	var folder = file.parent;

	if (!folder || !folder.exists) throw new Error('#PAD_009 - pasta não encontrada: ' + (folder ? folder.fsName : ''));

	openFolder(folder.fsName);

	return { path: folder.fsName };
};

// O último lote de renders da fila (o botão Copiar output, O CONTINUÍSTA): o lote escolhido pela regra
// (regras/ultimo-render.js, PAD_ULTIMO_RENDER.lote: os itens DONE, do mais recente para trás, até a primeira pausa de
// mais de 5 minutos entre o fim de um e o começo do próximo, até 60 arquivos; sem o fim de nenhum, o mais embaixo com
// status DONE; sem nenhum pronto, o último com arquivo do render) e um arquivo por output module de cada item (o final e o preview), com o caminho nos dois sistemas (o
// conversor d'O ADAPTADOR: PAD_CAMINHOS.conversor, pelo mapa de drives) e as medidas do arquivo (a comp pelos Render
// Settings e pelo output module: PAD_ULTIMO_RENDER.medidas). O render num disco deste computador
// (regras/caminhos.js: desteComputador) leva só o caminho deste sistema: o outro não chega nele, e o conversor inventaria um. O
// tamanho, a data e se o arquivo existe (na sequência de imagens, os quadros), o painel lê pelo Node (não trava o After).
// O começo e o fim do render de um item: RenderQueueItem.startTime (Date, null antes de renderizar) + elapsedSeconds
// (Integer, null antes de renderizar), os dois só de leitura (After Effects Scripting Guide, RenderQueueItem). Sem eles (ou com
// um Date inválido), a data de modificação do primeiro arquivo do item que existe (File.modified) é o fim, sem o começo; na
// sequência de imagens, a de um quadro (padHoraDaSequencia); sem nada, nenhum dos dois. O render que falhou ou foi interrompido só conta como tempo de fila andando: a data do arquivo dele
// não serve.
// A seleção da fila de render não entra: o ExtendScript não diz quais itens estão selecionados no painel Render Queue
// (RenderQueue e RenderQueueItem não têm selected nem selection; app.project.selection é só o painel Project).
// → { sistema: 'Mac' | 'Win', item: { indice, comp, feito } (o mais recente do lote), itens: [{ indice, comp, feito }]
//     (o lote, na ordem da fila), fora: quantos itens do lote ficaram de fora pelo teto, semHora: quantos prontos ficaram de
//     fora porque não se sabe a hora deles (PAD_ULTIMO_RENDER.semHora),
//     arquivos: [{ nome, caminho, mac, win, segundos, fps, largura, altura, preset, sequencia, item, chave, fim }] }
//   o mesmo arquivo em dois itens (o render substituído): uma linha só, a do mais recente (PAD_ULTIMO_RENDER.unicos)
//   mac / win: '' no do outro sistema quando o render está num disco deste computador; sequencia: true quando o nome
//   tem o marcador dos quadros ([#####]); item: o indice do item do arquivo
// a hora que a fila diz → { comeco, fim } (ms, ou null)
function padHoraDaFila(item) {
	try {
		var inicio = item.startTime;
		var duracao = item.elapsedSeconds;

		if (inicio && duracao != null) {
			var comeco = inicio.getTime();
			var fim = comeco + duracao * 1000;

			if (!isNaN(comeco) && !isNaN(fim)) return { comeco: comeco, fim: fim };
		}
	} catch (err) { }

	return { comeco: null, fim: null };
}

// a da fila ou, sem ela, a do arquivo → { comeco, fim } (ms, ou null)
function padHoraDoRender(item) {
	var hora = padHoraDaFila(item);

	if (hora.fim != null) return hora;

	try {
		for (var k = 1; k <= item.numOutputModules; k++) {
			var f = item.outputModule(k).file;

			if (f && f.exists && f.modified) return { comeco: null, fim: f.modified.getTime() };
		}
	} catch (err) { }

	return { comeco: null, fim: null };
}

// Um arquivo que o render escreveu (o nome com o marcador dos quadros não existe no disco): a data do último quadro. o número
// dele sai da comp (o quadro da linha do tempo, como o After numera, ou a partir de 0 ou de 1), sem listar a pasta. nenhum
// deles lá: a pasta é listada, só os nomes desta sequência, e vale a data mais nova entre o primeiro, o do meio e o último
// (o último pode ser a sobra de um render mais longo). listar trava o After: busca.ms é o que resta para isso no clique, e a
// mesma pasta não é listada duas vezes
// → { fim (ms ou null), duvida: true quando não deu para saber (a lista não coube no tempo, a pasta não está acessível) }
var PAD_LISTAR_QUADROS_MS = 2000;

function padHoraDaSequencia(file, seq, item, busca) {
	var pasta = file.parent;
	var data = function (f) {
		var ms = f && f.exists && f.modified ? f.modified.getTime() : NaN;

		return isNaN(ms) ? null : ms;
	};

	if (!pasta || !pasta.exists) return { fim: null, duvida: true };

	var base = padLiteralPath(pasta.fsName) + '/';
	var fps = item.comp ? item.comp.frameRate : 0;
	var quadros = Math.round(item.timeSpanDuration * fps);
	var ultimos = [Math.round((Number(item.comp ? item.comp.displayStartTime : 0) + item.timeSpanStart) * fps) + quadros - 1, quadros - 1, quadros];

	for (var i = 0; i < ultimos.length; i++) {
		var achada = ultimos[i] >= 0 ? data(new File(base + padLiteralPath(PAD_ULTIMO_RENDER.nomeDoQuadro(seq, ultimos[i])))) : null;

		if (achada != null) return { fim: achada, duvida: false };
	}

	// o acento junto ou separado: * na busca, e a comparação com ele junto
	var acento = PAD_ACENTO_DO_MAC.consertar;
	var filtro = (seq.prefixo + '*' + seq.sufixo).replace(/[^\x20-\x7e]+/g, '*');
	var chave = base + filtro;

	if (!busca.pastas.hasOwnProperty(chave)) {
		if (busca.ms <= 0) return { fim: null, duvida: true };

		var antes = new Date().getTime();

		busca.pastas[chave] = pasta.getFiles(filtro) || [];
		busca.ms -= new Date().getTime() - antes;
	}

	var lista = busca.pastas[chave];
	var limpa = { prefixo: acento(seq.prefixo), digitos: seq.digitos, sufixo: acento(seq.sufixo) };
	var meus = [];

	for (var k = 0; k < lista.length; k++) {
		var nome = lista[k] instanceof File ? acento(padDecodedName(lista[k])) : '';

		if (nome && PAD_ULTIMO_RENDER.quadroDaSequencia(limpa, nome)) meus.push({ nome: nome, file: lista[k] });
	}
	if (!meus.length) return { fim: null, duvida: false };

	meus.sort(function (a, b) {
		if (a.nome == b.nome) return 0;

		return a.nome < b.nome ? -1 : 1;
	});

	var amostra = [meus[meus.length - 1], meus[0], meus[Math.floor(meus.length / 2)]];
	var fim = null;

	for (var m = 0; m < amostra.length; m++) {
		var ms = data(amostra[m].file);

		if (ms != null && (fim == null || ms > fim)) fim = ms;
	}

	return { fim: fim, duvida: fim == null };
}

// o item pronto sem a hora da fila nem a de um arquivo comum: a das sequências dele. → como a padHoraDaSequencia. o arquivo
// que saiu de uma pasta que existe foi apagado: não há dúvida
function padHoraPelosQuadros(item, busca) {
	var duvida = false;

	for (var k = 1; k <= item.numOutputModules; k++) {
		try {
			var f = item.outputModule(k).file;
			var seq = f ? PAD_ULTIMO_RENDER.sequencia(padDecodedName(f)) : null;
			var hora = seq ? padHoraDaSequencia(f, seq, item, busca) : null;

			if (hora && hora.fim != null) return hora;
			if (hora ? hora.duvida : f && (f.exists || !f.parent || !f.parent.exists)) duvida = true;
		} catch (err) {
			duvida = true;
		}
	}

	return { fim: null, duvida: duvida };
}

PADX.ultimoRender = function () {
	var fila = app.project.renderQueue;
	var mapa = padMapaDeDrives();
	var itens = [];
	var i;

	for (i = 1; i <= fila.numItems; i++) {
		var conta = 0;
		var st = '';
		var hora = { comeco: null, fim: null };
		var caminhos = [];

		try {
			var it = fila.item(i);

			for (var k = 1; k <= it.numOutputModules; k++) {
				try {
					var f = it.outputModule(k).file;

					if (f) {
						conta++;
						caminhos.push(PAD_CAMINHOS.chave(f.fsName, mapa));
					}
				} catch (err) { }
			}
			if (it.status == RQItemStatus.DONE) {
				st = 'DONE';
				hora = padHoraDoRender(it);
			} else if (it.status == RQItemStatus.ERR_STOPPED || it.status == RQItemStatus.USER_STOPPED) {
				st = it.status == RQItemStatus.ERR_STOPPED ? 'ERR_STOPPED' : 'USER_STOPPED';
				hora = padHoraDaFila(it);
			}
		} catch (err) { }

		itens.push({ status: st, arquivos: conta, comeco: hora.comeco, fim: hora.fim, caminhos: caminhos });
	}

	// de baixo para cima: o tempo de listar pastas vai primeiro para os mais recentes
	var busca = { ms: PAD_LISTAR_QUADROS_MS, pastas: {} };

	for (i = itens.length - 1; i >= 0; i--) {
		if (itens[i].status != 'DONE' || !itens[i].arquivos || itens[i].fim != null) continue;

		var pelosQuadros = padHoraPelosQuadros(fila.item(i + 1), busca);

		itens[i].fim = pelosQuadros.fim;
		itens[i].semHora = pelosQuadros.duvida;
	}

	var escolha = PAD_ULTIMO_RENDER.lote(itens);

	if (!escolha) throw new Error('#PAD_125 - a fila de render está vazia (ou sem arquivo do render): renderize antes de copiar.');

	var arquivos = [];
	var doLote = [];
	var montados = null; // o que está montado (o mount / net use): lido uma vez, só se precisar

	for (i = 0; i < escolha.indices.length; i++) {
		var indice = escolha.indices[i] + 1;
		var item = fila.item(indice);
		var comp = item.comp;
		var segundos = item.timeSpanDuration;
		var ajustesDoItem = { texto: null, numero: null };

		doLote.push({ indice: indice, comp: comp ? comp.name : '', feito: escolha.feito });

		// os Render Settings do item (a resolução, a taxa): fora do formato esperado, a comp vale (PAD_ULTIMO_RENDER.medidas)
		try {
			ajustesDoItem.texto = item.getSettings(GetSettingsFormat.STRING);
		} catch (err) { }
		try {
			ajustesDoItem.numero = item.getSettings(GetSettingsFormat.NUMBER);
		} catch (err) { }

		for (var m = 1; m <= item.numOutputModules; m++) {
			var om = item.outputModule(m);
			var file = null;

			try {
				file = om.file;
			} catch (err) { }
			if (!file) continue;

			// fsName: o caminho do sistema já decodificado (o '#' e o '&' inteiros); o mostrado, sem o sufixo do volume
			var caminho = file.fsName;
			var semSufixo = padNoVolumeSuffix(caminho);
			var ajustes = null;

			// o output module: o recorte (Crop) e o tamanho final (Resize)
			try {
				ajustes = om.getSettings(GetSettingsFormat.NUMBER);
			} catch (err) { }

			var medida = { largura: 0, altura: 0, fps: 0 };

			try {
				medida = PAD_ULTIMO_RENDER.medidas(comp ? { largura: comp.width, altura: comp.height, fps: comp.frameRate } : {}, ajustesDoItem, ajustes);
			} catch (err) {
				if (comp) medida = { largura: comp.width, altura: comp.height, fps: comp.frameRate };
			}

			var convertido = PAD_CAMINHOS.conversor(semSufixo, mapa);
			var mac = convertido.mac;
			var win = convertido.win;

			// num disco deste computador, o caminho do outro sistema não existe: fica vazio (o texto não leva a linha dele)
			if (montados == null) montados = padMontados();
			if (PAD_CAMINHOS.foraDaRede(caminho, mapa, montados)) {
				if (appOs == 'Win') mac = '';
				else win = '';
			}

			var nome = padDecodedName(file);

			arquivos.push({
				nome: nome,
				caminho: caminho,
				mac: mac,
				win: win,
				segundos: segundos,
				fps: medida.fps,
				largura: medida.largura,
				altura: medida.altura,
				preset: om.name,
				sequencia: !!PAD_ULTIMO_RENDER.sequencia(nome),
				item: indice,
				chave: PAD_CAMINHOS.chave(caminho, mapa),
				fim: itens[indice - 1].fim
			});
		}
	}

	// o render substituído (o mesmo arquivo em dois itens da fila): uma linha só, a do render mais recente
	arquivos = PAD_ULTIMO_RENDER.unicos(arquivos);

	return { sistema: appOs == 'Win' ? 'Win' : 'Mac', item: doLote[doLote.length - 1], itens: doLote, fora: escolha.fora, semHora: PAD_ULTIMO_RENDER.semHora(itens, escolha.indices), arquivos: arquivos };
};

// O que cada item do projeto tem agora (nome ou pasta), pelo id: a barra conta o que mudou depois da ação.
function padItemSnapshot(key) {
	var snap = {};

	for (var i = 1; i <= app.project.numItems; i++) {
		var item = app.project.item(i);

		if (key == 'parent') {
			snap[item.id] = item.parentFolder ? item.parentFolder.id : 0;
		} else {
			snap[item.id] = item.name;
		}
	}

	return snap;
}

// Quantos itens mudaram desde o retrato (os que não existiam ou sumiram não contam).
function padItemChanges(before, key) {
	var after = padItemSnapshot(key);
	var count = 0;

	for (var id in after) {
		if (!after.hasOwnProperty(id) || !before.hasOwnProperty(id)) continue;
		if (after[id] !== before[id]) count++;
	}

	return count;
}

// Os nomes dos outputs da fila de render, na ordem (item da fila / módulo de saída).
function padOutputSnapshot() {
	var names = [];
	var rq = app.project.renderQueue;

	for (var i = 1; i <= rq.numItems; i++) {
		var item = rq.item(i);

		for (var j = 1; j <= item.numOutputModules; j++) {
			var name = '';

			try {
				if (item.outputModule(j).file) name = item.outputModule(j).file.name;
			} catch (err) { }

			names.push(name);
		}
	}

	return names;
}

PADX.renameComps = function () {
	if (app.project.numItems == 0) throw new Error('#PAD_050 - o projeto está vazio.');

	var before = padItemSnapshot('name');

	padGroup('renomear comps', function () {
		renamePromoComps(app.project.selection);
	});

	return { count: padItemChanges(before, 'name') };
};

PADX.renameOutputs = function () {
	var before = padOutputSnapshot();

	padGroup('renomear outputs', function () {
		renameOutputs();
	});

	var after = padOutputSnapshot();
	var count = 0;

	for (var i = 0; i < after.length && i < before.length; i++) {
		if (after[i] !== before[i]) count++;
	}

	return { count: count };
};

/*

---------------------------------------------------------------
> etiquetas (O CONTRARREGRA, clique direito): as etiquetas nos itens
---------------------------------------------------------------

As etiquetas são os comentários do After que o organizar entende: as de render e das editáveis (configuração >
organizar), as dos formatos (os do renomear: a comp vai para uma subpasta com o formato) e as dos arquivos (a etiqueta vira
subpasta). A janela aplica no que está selecionado no painel Project; as pastas ficam de fora.

  tagsInfo        → { selection, groups: [{ id, tags: [{ name, count }] }], folders: { render, edit } }
  tagsSelection   → { selection } (a janela pergunta a cada instante)
  tagsApply       → { text } ('' limpa)                        → { count }
  tagsClearAll    → limpa a etiqueta de todos os itens do projeto → { count }

*/

// O comentário do After como etiqueta: o texto antes de ':' (a subpasta), em maiúsculas.
function padTagOf(comment) {
	return PAD_TEXTO.trim(String(comment).split(':')[0]).toUpperCase();
}

function padTagList(list, out, seen) {
	for (var i = 0; i < list.length; i++) {
		var name = PAD_TEXTO.trim(list[i]).toUpperCase();

		if (name == '' || seen[name]) continue;

		seen[name] = true;
		out.push({ name: name, count: 0 });
	}

	return out;
}

function padOrganizeFolderFor(content) {
	for (var i = 0; i < PAD_ORGANIZE.folders.length; i++) {
		if (PAD_ORGANIZE.folders[i].contents.indexOf(content) >= 0) return PAD_ORGANIZE.folders[i].name;
	}

	return '';
}

PADX.tagsSelection = function () {
	return { selection: app.project.selection.length };
};

PADX.tagsInfo = function () {
	var seen = {};
	var render = [PAD_ORGANIZE.autoComment];
	var formats = [];
	var i;

	// os de render que o automático já contém (EXPORT em EXPORTAR) ficam só no automático
	for (i = 0; i < PAD_ORGANIZE.renderComments.length; i++) {
		if (String(PAD_ORGANIZE.autoComment).indexOf(PAD_ORGANIZE.renderComments[i]) < 0) render.push(PAD_ORGANIZE.renderComments[i]);
	}

	for (i = 0; i < renameRefArray.length; i++) formats.push(renameRefArray[i].etiqueta);

	var groups = [
		{ id: 'render', tags: padTagList(render, [], seen) },
		{ id: 'edit', tags: padTagList(PAD_ORGANIZE.editComments || [], [], seen) },
		{ id: 'formats', tags: padTagList(formats, [], seen) },
		{ id: 'files', tags: padTagList(PAD_ORGANIZE.fileTags || [], [], {}) }
	];

	// quantos itens do projeto já têm cada etiqueta (comps nos três primeiros grupos, arquivos no último)
	for (i = 1; i <= app.project.numItems; i++) {
		var item = app.project.item(i);

		if (item instanceof FolderItem || item.comment == '') continue;

		var tag = padTagOf(item.comment);
		var list = item instanceof CompItem ? groups.slice(0, 3) : [groups[3]];

		for (var g = 0; g < list.length; g++) {
			for (var t = 0; t < list[g].tags.length; t++) {
				if (list[g].tags[t].name == tag) list[g].tags[t].count++;
			}
		}
	}

	return {
		selection: app.project.selection.length,
		groups: groups,
		folders: { render: padOrganizeFolderFor('render'), edit: padOrganizeFolderFor('editaveis') }
	};
};

// A etiqueta em cada item selecionado (sem as pastas). '' limpa.
PADX.tagsApply = function (a) {
	var text = PAD_TEXTO.trim(a && a.text).replace(/\s+/g, ' ').toUpperCase();
	var sel = app.project.selection;
	var count = 0;

	if (!sel.length) throw new Error('#PAD_103 - etiquetas: nada selecionado no painel Project.');

	padGroup(text ? 'etiqueta ' + text : 'limpar etiquetas', function () {
		for (var i = 0; i < sel.length; i++) {
			if (sel[i] instanceof FolderItem) continue;

			sel[i].comment = text;
			count++;
		}
	});

	if (!count) throw new Error('#PAD_103 - etiquetas: só pastas selecionadas (as etiquetas vão nas comps e nos arquivos).');

	return { count: count };
};

PADX.tagsClearAll = function () {
	var count = 0;

	padGroup('limpar todas as etiquetas', function () {
		for (var i = 1; i <= app.project.numItems; i++) {
			var item = app.project.item(i);

			if (item.comment == '') continue;

			item.comment = '';
			count++;
		}
	});

	return { count: count };
};

// Antes de organizar (barra): quantas comps estão selecionadas e quantas já têm etiqueta. Sem nenhuma das
// duas, nada iria para as comps de render: a barra pergunta antes.
PADX.organizeCheck = function () {
	var selected = 0;
	var tagged = 0;
	var comps = 0;
	var sel = app.project.selection;

	for (var s = 0; s < sel.length; s++) {
		if (sel[s] instanceof CompItem) selected++;
	}

	for (var i = 1; i <= app.project.numItems; i++) {
		var item = app.project.item(i);

		if (!(item instanceof CompItem)) continue;

		comps++;
		if (item.comment != '') tagged++;
	}

	return { comps: comps, selected: selected, tagged: tagged };
};

PADX.organizeProject = function () {
	if (app.project.numItems == 0) throw new Error('#PAD_050 - o projeto está vazio.');

	var before = padItemSnapshot('parent');

	try {
		padGroup('organização automática do projeto', function () {
			organizeProject(); // comps selecionadas sem etiqueta recebem a etiqueta automática
		});
	} catch (err) {
		throw new Error('#PAD_036 - ' + err.message);
	}

	return { count: padItemChanges(before, 'parent') };
};

/*

---------------------------------------------------------------
> importar .aep de outra versão (ferramenta importar da barra)
---------------------------------------------------------------

Quem troca a versão no cabeçalho do arquivo é o painel (js/aepversion.js, pelo Node, numa cópia); o host diz
qual versão está rodando e importa ou abre o arquivo.

*/

// A versão do After Effects que está rodando: { major } (25 no AE 2025)
PADX.aeVersion = function () {
	return { major: parseInt(app.version, 10), version: String(app.version) };
};

// Importa um .aep no projeto aberto; a pasta que a importação cria leva o nome do arquivo original.
// a: { path, name } → { name }
PADX.importAep = function (a) {
	var file = new File(a.path);

	if (!file.exists) throw new Error('#PAD_100 - importar: o arquivo não foi encontrado.');

	var folder = app.project.importFile(new ImportOptions(file));

	try {
		if (folder && a.name) folder.name = a.name;
	} catch (err) { }

	return { name: folder ? folder.name : padDecodedName(file) };
};

// O VERSIONADOR (a janela): o projeto aberto e a versão do After que está rodando. → { major, version, path, name,
// folder, saved } (path / folder vazios num projeto nunca salvo)
PADX.versionInfo = function () {
	var file = app.project.file;
	var dirty = false;

	try {
		dirty = !!app.project.dirty;
	} catch (err) { }

	return {
		major: parseInt(app.version, 10),
		version: String(app.version),
		path: file ? file.fsName : '',
		name: file ? padDecodedName(file) : '',
		folder: file ? file.parent.fsName : '',
		dirty: dirty
	};
};

// Salva o projeto aberto no arquivo dele (as cópias em outras versões saem do arquivo salvo). → { path }
PADX.versionSave = function () {
	var file = app.project.file;

	if (!file) throw new Error('#PAD_102 - versionador: o projeto ainda não foi salvo. salve uma vez (Arquivo > Salvar) e tente de novo.');

	app.project.save(file);

	return { path: file.fsName };
};
