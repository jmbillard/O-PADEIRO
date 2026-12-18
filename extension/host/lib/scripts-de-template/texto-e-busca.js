/* eslint-disable no-undef */
/* eslint-disable no-unused-vars */
/*

---------------------------------------------------------------
> scripts de template: texto (string lib.js e PROT lib.js)
---------------------------------------------------------------

Funções globais do padeiro antigo que os _script.js dos templates chamam pelo nome: não renomear nem apagar. O
porquê e a lista de tudo o que um script pode chamar: docs/scripts-de-template.md.

*/

// string to camel case...
String.prototype.toCamelCase = function () {
	return this.toLowerCase()
		.replace(/\s(.)/g, function ($1) {
			return $1.toUpperCase();
		})
		.replace(/\s/g, '')
		.replace(/^(.)/, function ($1) {
			return $1.toLowerCase();
		});
};

// date shortener...
String.prototype.toShortDate = function () {
	return this.replaceSpecialCharacters()
		.replace(/SEGUNDA/, 'SEG')
		.replace(/TERCA/, 'TER')
		.replace(/QUARTA/, 'QUA')
		.replace(/QUINTA/, 'QUI')
		.replace(/SEXTA/, 'SEX')
		.replace(/SABADO/, 'SAB')
		.replace(/DOMINGO/, 'DOM')
		.replace(/DE /, '')
		.replace(/JANEIRO/, 'JAN')
		.replace(/FEVEREIRO/, 'FEV')
		.replace(/MARCO/, 'MAR')
		.replace(/ABRIL/, 'ABR')
		.replace(/MAIO/, 'MAI')
		.replace(/JUNHO/, 'JUN')
		.replace(/JULHO/, 'JUL')
		.replace(/AGOSTO/, 'AGO')
		.replace(/SETEMBRO/, 'SET')
		.replace(/OUTUBRO/, 'OUT')
		.replace(/NOVEMBRO/, 'NOV')
		.replace(/DEZEMBRO/, 'DEZ');
};

// Formata um objeto JavaScript para uma string de texto legível.
function formatObjTxt(obj) {
	return JSON.stringify(obj, null, '\t') // Converte o objeto em JSON com indentação por tabulação
		.replace(/(\{[\r\n]|[\r\n]\})/g, '') // Remove chaves com quebras de linha ao redor
		.replace(/\t"/g, '\t') // Remove aspas duplas após tabulações
		.replace(/\//g, ' / ') // Adiciona espaços em torno de barras (/)
		.replace(/":/g, ' →') // Substitui dois-pontos (:) e aspas duplas por seta (→)
		.replace(/"/g, "'") // Substitui aspas duplas (") por aspas simples (')
		.replace(/,/g, ''); // Remove vírgulas (,)
}

// Formata um objeto JavaScript para uma string JSON válida e legível.
function formatObjStr(obj) {
	return JSON.stringify(obj, null, '\t') // Converte o objeto em JSON com indentação por tabulação
		.replace(/\\\\/g, '\\') // Corrige barras duplas (\\)
		.replace(/\t"/g, '\t') // Remove aspas duplas após tabulações
		.replace(/": "/g, ': ') // Remove espaços extras em torno de dois-pontos (:)
		.replace(/",[\n\r]/g, ',\n') // Adiciona quebras de linha após vírgulas (,)
		.replace(/"[\n\r]/g, '\n'); // Remove aspas duplas e adiciona quebras de linha
}

// Incrementa o número no final de um nome, se houver. Caso contrário, adiciona ' 2'.
function nameInc(aName) {
	var name = aName.replace(/\s*[0-9]+$/, ''); // Extrai a parte do nome sem o número
	var num = aName.match(/\s*[0-9]+$/); // Extrai o número no final (com espaços opcionais)

	// Se não houver número, define numStr como '2', caso contrário, incrementa o número existente
	var numStr = num == null ? 2 : parseInt(num) + 1;

	return name + ' ' + numStr.toString(); // Retorna o nome com o número incrementado
}

// Converte uma string para o formato Title Case (primeira letra de cada palavra em maiúscula).
function titleCase(str) {
	// Converte para minúsculas e divide em palavras
	str = str.toLowerCase().split(' ');

	// Itera pelas palavras e coloca a primeira letra de cada palavra em maiúscula
	for (var i = 0; i < str.length; i++) {
		str[i] = str[i].charAt(0).toUpperCase() + str[i].slice(1);
	}

	// Junta as palavras novamente
	str = str.join(' ');

	// Divide em linhas (se houver quebras de linha)
	str = str.split(/\n|\r/);

	// Itera pelas linhas e coloca a primeira letra de cada linha em maiúscula
	for (var t = 0; t < str.length; t++) {
		str[t] = str[t].charAt(0).toUpperCase() + str[t].slice(1);
	}

	return str.join('\n'); // Retorna a string formatada com quebras de linha
}

// format short date and time → SHORT DATE TIME
function formatShortDateAndTime(str) {
	return str
		.toString()
		.trim()
		.toUpperCase()
		.toShortDate()
		.split(/\s+—\s+|[\n\r]+|\s+\|\s+/)
		.join(' ');
}

/*

---------------------------------------------------------------
> dados da árvore e busca nos textos (treeView lib.js, sem a árvore do ScriptUI)
---------------------------------------------------------------

*/

// Lê a pasta uma única vez e monta a árvore em memória: { type, text, children | file }.
// Mesma limpeza do treeview (sem pastas vazias) e mesma otimização (pasta com uma única subpasta
// vira 'PASTA / SUBPASTA'), para que a busca possa filtrar sem acessar a rede de novo.
function buildTreeData(folder, fileTypes) {
	var root = { type: 'node', text: folder.displayName, children: readTreeData(folder.getFiles(), fileTypes) };

	for (var i = 0; i < root.children.length; i++) {
		optimizeTreeData(root.children[i]);
	}

	return root;
}

function readTreeData(array, fileTypes) {
	var children = [];

	for (var n = 0; n < array.length; n++) {
		var nodeName = array[n].displayName;

		if (array[n] instanceof Folder) {
			var subChildren = readTreeData(array[n].getFiles(), fileTypes);

			// pastas sem templates não entram na árvore
			if (subChildren.length > 0) children.push({ type: 'node', text: nodeName, children: subChildren });
		} else {
			try {
				if (fileTypes.indexOf(getFileExt(nodeName)) >= 0) children.push({ type: 'item', text: nodeName, file: array[n] });
			} catch (err) { }
		}
	}

	return children;
}

function optimizeTreeData(node) {
	if (node.type != 'node') return;

	while (node.children.length == 1 && node.children[0].type == 'node') {
		node.text += ' / ' + node.children[0].text;
		node.children = node.children[0].children;
	}

	for (var i = 0; i < node.children.length; i++) {
		optimizeTreeData(node.children[i]);
	}
}

// Texto normalizado para comparação (maiúsculas, sem acentos).
function treeSearchText(str) {
	return String(str).trim().toUpperCase().replaceSpecialCharacters();
}

// Retorna uma cópia de 'node' só com o que casa com 'query' (já normalizada por treeSearchText).
// Pasta que casa entra inteira; pasta que não casa entra só com os descendentes que casam.
function filterTreeData(node, query) {
	var children = [];

	for (var i = 0; i < node.children.length; i++) {
		var child = node.children[i];

		if (treeSearchText(child.text).indexOf(query) >= 0) {
			children.push(child);
		} else if (child.type == 'node') {
			var filtered = filterTreeData(child, query);

			if (filtered.children.length > 0) children.push(filtered);
		}
	}

	return { type: 'node', text: node.text, children: children };
}

function textLayerEntry(comp, txtLayer, label, textDoc, refTime) {
	var text = String(textDoc.text).trim();

	if (textDoc.allCaps) text = text.toUpperCase(); // o texto aparece em caixa alta na comp

	return { comp: comp, layer: txtLayer, label: label, text: text, enabled: txtLayer.enabled, refTime: refTime };
}

// Normaliza o texto conforme as opções da busca.
function normalizeSearchText(str, matchCase, matchAccent) {
	if (!matchCase) str = str.toLowerCase();
	if (!matchAccent) str = str.replaceSpecialCharacters();

	return str;
}

// Filtra o índice. obj: { sKey, vis, matchCase, matchAccent, invert }
// A busca é literal: caracteres como '(', '.', '?' são procurados como texto.
function filterTextLayerIndex(index, obj) {
	var sKey = normalizeSearchText(obj.sKey, obj.matchCase, obj.matchAccent);
	var results = [];

	for (var i = 0; i < index.length; i++) {
		var entry = index[i];

		if (obj.vis && !entry.enabled) continue; // apenas layers visíveis

		var found = normalizeSearchText(entry.text, obj.matchCase, obj.matchAccent).indexOf(sKey) >= 0;

		if (found != !!obj.invert) results.push(entry);
	}

	return results;
}
