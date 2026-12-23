#!/usr/bin/env node
/*

---------------------------------------------------------------
> O PADEIRO — funções chamadas e não definidas no host
---------------------------------------------------------------

O ExtendScript só acusa uma função que não existe quando a linha roda: no After, no meio da ação ("Function
fontCopyTo is undefined", O CATADOR na 2.0 RC1, depois de uma renomeação em que a definição e as chamadas ficaram
com nomes diferentes). Esta checagem lê a cadeia do host/index.jsx (os arquivos dos #include, na ordem) e acha:

- toda função chamada pelo nome (f(), new F()) que não é definida em lugar nenhum do host carregado (function,
  var, parâmetro ou atribuição) nem é do JavaScript ou do ExtendScript (app, File, Folder, $, system…);
- todo PADX.nome usado (chamado ou passado adiante) sem um PADX.nome = … no host;
- todo call('nome'), callComAvisos('nome') ou poll('nome') dos painéis (client/js/*.js) sem PADX.nome no host. O mock-host.js não conta: ele pode ter
  métodos só de teste;
- toda função global definida mais de uma vez no host (function nome no nível de fora do arquivo, ou var nome =
  function no nível de fora): a última da cadeia dos #include vale para todo mundo, e a outra fica sem efeito sem
  erro nenhum. Se as duas forem diferentes, quem chama a primeira roda a segunda.
- a ordem dos #include (as dependências numa direção só: as regras, as libs, os módulos e o api.jsx por último): toda
  função ou variável global do nível de fora usada num arquivo que vem ANTES do arquivo que a define. No After a
  cadeia é um texto só e a chamada funciona, mas a lib que chama um módulo de cima (ou um módulo que chama um de
  depois) é a dependência que a quebra do api.jsx e do coletar.jsx tirou;
- todo PADX.nome usado fora do arquivo que o define: um módulo chama a função pad… do outro, nunca o método do painel.

As exceções conhecidas (FUNCOES_REPETIDAS_CONHECIDAS, abaixo) aparecem na saída, mas não falham; cada uma entra
com o motivo aqui. Hoje não há nenhuma.

Os nomes dentro de strings (as expressões do After, comp("NOME")) não contam: a leitura é pela árvore do código
(o pacote typescript), não por texto. O que é definido em qualquer lugar do host conta como definido (sem escopo):
a checagem acha o nome que não existe, não o que está fora de alcance.

uso: node extension/scripts/check-funcoes-do-host.js   (sai com 1 se achar algum)

*/

const fs = require('fs');
const path = require('path');
const { ROOT, loadTypescript, readSource, readText, hostFiles } = require('./read-source');

const ts = loadTypescript('check-funcoes-do-host');

const K = ts.SyntaxKind;

// os nomes do JavaScript (ES3) e do ExtendScript / After que o host usa sem definir
const GLOBAIS = [
	// JavaScript
	'Array', 'Boolean', 'Date', 'Error', 'EvalError', 'Function', 'Math', 'Number', 'Object', 'RangeError',
	'ReferenceError', 'RegExp', 'String', 'SyntaxError', 'TypeError', 'URIError', 'JSON', 'eval', 'isFinite',
	'isNaN', 'parseFloat', 'parseInt', 'decodeURI', 'decodeURIComponent', 'encodeURI', 'encodeURIComponent',
	'escape', 'unescape', 'undefined', 'NaN', 'Infinity',
	// ExtendScript
	'$', 'app', 'system', 'File', 'Folder', 'alert', 'confirm', 'prompt', 'Window', 'ScriptUI', 'ExternalObject',
	'Socket', 'XML', 'XMLList', 'Namespace', 'QName', 'UnitValue', 'Reflection', 'localize', 'isValid', 'writeLn',
	'BridgeTalk', 'CSXSEvent',
	// a lib do XMP (new ExternalObject('lib:AdobeXMPScript'))
	'XMPMeta', 'XMPConst', 'XMPUtils', 'XMPFile',
	// After Effects
	'Shape', 'KeyframeEase', 'MarkerValue', 'TextDocument', 'ImportOptions', 'RenderQueueItem', 'OutputModule',
	'CompItem', 'FolderItem', 'FootageItem', 'AVItem', 'Item', 'Layer', 'AVLayer', 'TextLayer', 'ShapeLayer',
	'LightLayer', 'CameraLayer', 'Property', 'PropertyGroup', 'PropertyBase', 'MaskPropertyGroup',
	'SolidSource', 'FileSource', 'PlaceholderSource', 'FontObject'
];


function relative(file) {
	return path.relative(path.join(ROOT, '..'), file);
}


// PADX.nome ou PADX['nome'] → 'nome' (ou null)
function padxMember(node) {
	if (node.kind === K.PropertyAccessExpression && node.expression.kind === K.Identifier && node.expression.text === 'PADX') return node.name.text;
	if (node.kind === K.ElementAccessExpression && node.expression.kind === K.Identifier && node.expression.text === 'PADX' && node.argumentExpression.kind === K.StringLiteral) return node.argumentExpression.text;

	return null;
}

function isAssignmentTarget(node) {
	const p = node.parent;

	return p && p.kind === K.BinaryExpression && p.left === node && p.operatorToken.kind === K.EqualsToken;
}

// o identificador é o nome de alguma coisa usada (não o nome de uma propriedade, de uma chave ou de uma declaração)?
function isReference(node) {
	const p = node.parent;

	if (!p) return false;
	if (p.kind === K.PropertyAccessExpression && p.name === node) return false;
	if ((p.kind === K.PropertyAssignment || p.kind === K.FunctionDeclaration || p.kind === K.FunctionExpression || p.kind === K.VariableDeclaration || p.kind === K.Parameter || p.kind === K.LabeledStatement || p.kind === K.BreakStatement || p.kind === K.ContinueStatement) && p.name === node) return false;
	if ((p.kind === K.LabeledStatement || p.kind === K.BreakStatement || p.kind === K.ContinueStatement) && p.label === node) return false;

	return true;
}

// os nomes declarados dentro de uma função (os parâmetros, os var e as funções de dentro), sem descer nas funções de dentro
function localNames(fn) {
	if (fn._locais) return fn._locais;

	const names = Object.create(null);

	fn.parameters.forEach(function (prm) {
		if (prm.name.kind === K.Identifier) names[prm.name.text] = true;
	});
	if (fn.kind === K.FunctionExpression && fn.name) names[fn.name.text] = true;

	(function walk(node) {
		if (node !== fn.body && (node.kind === K.FunctionDeclaration || node.kind === K.FunctionExpression)) {
			if (node.kind === K.FunctionDeclaration && node.name) names[node.name.text] = true;
			return;
		}
		if (node.kind === K.VariableDeclaration && node.name.kind === K.Identifier) names[node.name.text] = true;
		if (node.kind === K.CatchClause && node.variableDeclaration) names[node.variableDeclaration.name.text] = true;
		ts.forEachChild(node, walk);
	})(fn.body || fn);

	fn._locais = names;

	return names;
}

// o nome é declarado numa função em volta do nó (e não é o de fora do arquivo)?
function isLocal(node, name) {
	for (let p = node.parent; p; p = p.parent) {
		if ((p.kind === K.FunctionDeclaration || p.kind === K.FunctionExpression) && localNames(p)[name]) return true;
	}

	return false;
}

// ---------------------------------------------------------------
// o host: o que é definido e o que é usado
// ---------------------------------------------------------------

const defined = {};
const padxDefined = {};
const usedFns = []; // { name, where }
const usedPadx = []; // { name, where }
const globalFns = {}; // nome → [where]

// as funções repetidas conhecidas (veja o começo): não falham
const FUNCOES_REPETIDAS_CONHECIDAS = [];
// a ordem dos #include e o PADX.* de outro arquivo: as exceções (veja o começo). Hoje não há nenhuma.
const FORA_DE_ORDEM_CONHECIDAS = [];
const files = hostFiles();

GLOBAIS.forEach(function (n) { defined[n] = true; });

// a ordem: em que arquivo da cadeia cada nome do nível de fora é definido, e cada uso dele fora das funções que o declaram
const definedIn = Object.create(null); // nome → índice do arquivo
const padxIn = Object.create(null); // nome → índice do arquivo
const globalUses = []; // { name, file, where }
const padxUses = []; // { name, file, where }

files.forEach(function (file, fileIndex) {
	const src = ts.createSourceFile(file, readSource(file), ts.ScriptTarget.ES5, true, ts.ScriptKind.JS);

	function where(node) {
		return relative(file) + ':' + (src.getLineAndCharacterOfPosition(node.getStart()).line + 1);
	}

	// function nome() {} e var nome = function () {} no nível de fora do arquivo
	src.statements.forEach(function (st) {
		if (st.kind === K.FunctionDeclaration && st.name && !(st.name.text in definedIn)) definedIn[st.name.text] = fileIndex;
		if (st.kind === K.VariableStatement) {
			st.declarationList.declarations.forEach(function (d) {
				if (d.name.kind === K.Identifier && !(d.name.text in definedIn)) definedIn[d.name.text] = fileIndex;
			});
		}
		if (st.kind === K.ExpressionStatement && st.expression.kind === K.BinaryExpression && padxMember(st.expression.left) && !(padxMember(st.expression.left) in padxIn)) padxIn[padxMember(st.expression.left)] = fileIndex;
		if (st.kind === K.FunctionDeclaration && st.name) (globalFns[st.name.text] = globalFns[st.name.text] || []).push(where(st));
		if (st.kind === K.VariableStatement) {
			st.declarationList.declarations.forEach(function (d) {
				if (d.name.kind === K.Identifier && d.initializer && d.initializer.kind === K.FunctionExpression) (globalFns[d.name.text] = globalFns[d.name.text] || []).push(where(d));
			});
		}
	});

	(function walk(node) {
		switch (node.kind) {
			case K.FunctionDeclaration:
			case K.FunctionExpression:
			case K.VariableDeclaration:
			case K.Parameter:
				if (node.name && node.name.kind === K.Identifier) defined[node.name.text] = true;
				break;
			case K.BinaryExpression:
				if (node.operatorToken.kind === K.EqualsToken) {
					// implícita: nome = …   $.global.nome = …   PADX.nome = …
					const left = node.left;

					if (left.kind === K.Identifier) defined[left.text] = true;
					if (left.kind === K.PropertyAccessExpression && left.expression.getText(src) === '$.global') defined[left.name.text] = true;
					if (padxMember(left)) padxDefined[padxMember(left)] = true;
				}
				break;
			case K.CallExpression:
			case K.NewExpression:
				if (node.expression.kind === K.Identifier) usedFns.push({ name: node.expression.text, where: where(node) });
				break;
			case K.PropertyAccessExpression:
			case K.ElementAccessExpression:
				if (padxMember(node) && !isAssignmentTarget(node)) {
					usedPadx.push({ name: padxMember(node), where: where(node) });
					padxUses.push({ name: padxMember(node), file: fileIndex, where: where(node) });
				}
				break;
			case K.Identifier:
				if (isReference(node) && !isLocal(node, node.text)) globalUses.push({ name: node.text, file: fileIndex, where: where(node) });
				break;
		}
		ts.forEachChild(node, walk);
	})(src);
});

const problems = [];

usedFns.forEach(function (u) {
	if (!defined.hasOwnProperty(u.name)) problems.push(u.where + '  ' + u.name + '() chamada e não definida no host');
});

usedPadx.forEach(function (u) {
	if (!padxDefined.hasOwnProperty(u.name)) problems.push(u.where + '  PADX.' + u.name + ' usado e não definido no host');
});

// a ordem dos #include: o que é usado num arquivo antes do arquivo que define; o PADX.* de outro arquivo
const foraDeOrdemConhecidas = [];

function foraDeOrdem(line, name) {
	if (FORA_DE_ORDEM_CONHECIDAS.indexOf(name) >= 0) foraDeOrdemConhecidas.push(line);
	else problems.push(line);
}

const vistos = {};

globalUses.forEach(function (u) {
	const def = definedIn[u.name];

	if (def === undefined || def <= u.file || vistos[u.where + u.name]) return;
	vistos[u.where + u.name] = true;
	foraDeOrdem(u.where + '  ' + u.name + ' vem de ' + relative(files[def]) + ', que entra depois na ordem dos #include (index.jsx)', u.name);
});

padxUses.forEach(function (u) {
	const def = padxIn[u.name];

	if (def === undefined || def === u.file) return;
	foraDeOrdem(u.where + '  PADX.' + u.name + ' é de ' + relative(files[def]) + ': chame a função pad… de lá, não o método do painel', 'PADX.' + u.name);
});

const repetidasConhecidas = [];

Object.keys(globalFns).forEach(function (name) {
	const where = globalFns[name];

	if (where.length < 2) return;

	const line = where[where.length - 1] + '  ' + name + '() definida ' + where.length + ' vezes no host (' + where.join(', ') + '): só a última vale';

	if (FUNCOES_REPETIDAS_CONHECIDAS.indexOf(name) >= 0) repetidasConhecidas.push(line);
	else problems.push(line);
});

// ---------------------------------------------------------------
// os painéis: call('nome') sem PADX.nome no host
// ---------------------------------------------------------------

const CLIENT = path.join(ROOT, 'client', 'js');
const CALLS = ['call', 'callComAvisos', 'poll'];
let panelCalls = 0;

fs.readdirSync(CLIENT).filter((n) => /\.js$/.test(n) && n !== 'mock-host.js').forEach(function (n) {
	const file = path.join(CLIENT, n);
	const src = ts.createSourceFile(file, readText(file), ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);

	(function walk(node) {
		if (node.kind === K.CallExpression && node.arguments.length && node.arguments[0].kind === K.StringLiteral) {
			const e = node.expression;
			const isCall = (e.kind === K.Identifier && CALLS.indexOf(e.text) >= 0) || (e.kind === K.PropertyAccessExpression && CALLS.indexOf(e.name.text) >= 0 && e.expression.getText(src) === 'PAD_BRIDGE');

			if (isCall) {
				const name = node.arguments[0].text;

				panelCalls++;
				if (!padxDefined.hasOwnProperty(name)) {
					problems.push(relative(file) + ':' + (src.getLineAndCharacterOfPosition(node.getStart()).line + 1) + "  call('" + name + "') do painel sem PADX." + name + ' no host');
				}
			}
		}
		ts.forEachChild(node, walk);
	})(src);
});

if (repetidasConhecidas.length || foraDeOrdemConhecidas.length) {
	console.log('exceções conhecidas (não falham; o motivo está no começo do script):\n');
	repetidasConhecidas.concat(foraDeOrdemConhecidas).forEach((p) => console.log('  ' + p));
	console.log('');
}

if (problems.length) {
	console.log('nomes chamados e não definidos (no After, "Function … is undefined" na hora em que a linha roda), funções globais definidas duas vezes, nomes usados antes do arquivo que os define ou PADX.* de outro arquivo:\n');
	problems.forEach((p) => console.log('  ' + p));
	process.exit(1);
}

console.log('toda função e todo PADX.* chamados existem no host, sem função global repetida, na ordem dos #include (' + files.length + ' arquivos, ' + usedFns.length + ' chamadas, ' + usedPadx.length + ' usos de PADX, ' + panelCalls + " call('…') dos painéis).");
