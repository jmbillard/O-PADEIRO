#!/usr/bin/env node
/*

---------------------------------------------------------------
> O PADEIRO — ternário encadeado no host (ExtendScript)
---------------------------------------------------------------

O ExtendScript agrupa 'a ? b : c ? d : e' como '(a ? b : c) ? d : e' (o JavaScript de verdade faz 'a ? b : (c ? d
: e)'). No navegador o código passa; no After, cai no ramo errado sem erro nenhum (foi assim que a barra dizia
"ainda sem atração" num projeto já criado). Este script acha todo ternário com outro dentro sem parênteses nos
arquivos que rodam no After (host/, as regras compartilhadas de regras/, o instalador e os .jsx de scripts/).

De passagem, acha também:
- a sintaxe que o ExtendScript (ES3) não lê (let, const, arrow function, template string…): o arquivo inteiro deixa
  de carregar, com um erro pouco claro;
- em host/ e regras/, as palavras reservadas do ES3, também as que ele só guardou para o futuro (final, int, char,
  class, enum, native, goto…), como nome de variável, função, parâmetro, catch, propriedade com ponto (a.final) ou chave
  sem aspas ({ final: 1 }). O navegador e o typescript aceitam a maioria; no After, "Illegal use of reserved word" e o
  host inteiro não carrega (um 'var final' no barra.jsx: PAD_067, sem dizer a causa). Com aspas (a['final'], { 'final': 1 })
  pode. A que o typescript também recusa (var class) sai como erro de sintaxe, assim como uma chave a mais;
- em host/ e regras/, as funções do ES5 em diante que o ExtendScript não tem (forEach, map, filter, Object.keys,
  Object.create, Array.isArray, Date.now, JSON…): no navegador funcionam, no After dão "… is not a function" só na
  hora em que a linha roda. A que o host define antes (o polyfill: String.prototype.trim no PROT lib.js, o JSON do
  JSON lib.js, o Array.prototype.indexOf do PROT lib.js) vale. O lastIndexOf e o normalize não contam: a string do
  ES3 tem o lastIndexOf, e normalize é também o nome de um método da regra do renomear (o normalize da string, nas
  regras, vem sempre testado antes: 's.normalize ? s.normalize(…) : s').

As exceções conhecidas (EXCECOES, abaixo) aparecem na saída, mas não falham. Cada uma tem o motivo:
- JSON lib.js, linhas 105 e 136 (o json2): 'partial.length === 0 ? … : gap ? … : …'. Achado quando a checagem
  passou a ler o UTF-16 (antes o arquivo nunca era conferido). No After, um array ou objeto vazio vira "[\n\n]" ou
  "{\n\n}" em vez de "[]" e "{}": JSON válido, só com espaço. Fica até alguém consertar o arquivo no host (esta
  checagem não muda o host).

uso: node extension/scripts/check-ternary.js   (sai com 1 se achar algum)

*/

const fs = require('fs');
const path = require('path');
const { ROOT, loadTypescript, readText, readSource, hostFiles } = require('./read-source');

const ts = loadTypescript('check-ternary');

function files(dir) {
	return fs.readdirSync(dir, { withFileTypes: true }).reduce(function (list, e) {
		const p = path.join(dir, e.name);

		if (e.isDirectory()) return list.concat(files(p));

		return /\.(jsx|js)$/.test(e.name) ? list.concat(p) : list;
	}, []);
}

const targets = files(path.join(ROOT, 'host'))
	.concat(files(path.join(ROOT, 'regras')))
	.concat(fs.readdirSync(path.join(ROOT, 'scripts')).filter((n) => /\.jsx$/.test(n)).map((n) => path.join(ROOT, 'scripts', n)))
	.concat(fs.readdirSync(path.join(ROOT, '..')).filter((n) => /\.jsx$/.test(n)).map((n) => path.join(ROOT, '..', n)));
const found = [];
const es3 = [];
const es5 = [];
const reservadas = [];
const conhecidos = [];

// as exceções conhecidas (veja o começo): o arquivo e o começo da linha do ternário
const EXCECOES = [{ arquivo: 'extension/host/lib/JSON lib.js', trecho: 'partial.length === 0' }];

function excecao(linha) {
	return EXCECOES.some(function (e) {
		return linha.indexOf(e.arquivo + ':') === 0 && linha.indexOf(e.trecho) > 0;
	});
}

// as funções do ES5 em diante que o ExtendScript não tem: os métodos (chamados em qualquer objeto: a leitura não sabe
// o tipo) e as funções dos objetos do JavaScript (Object.keys…)
const METODOS_ES5 = ['forEach', 'map', 'filter', 'reduce', 'reduceRight', 'some', 'every', 'find', 'findIndex', 'includes', 'fill', 'flat', 'flatMap', 'trim', 'trimLeft', 'trimRight', 'trimStart', 'trimEnd', 'startsWith', 'endsWith', 'padStart', 'padEnd', 'repeat', 'codePointAt', 'bind', 'toISOString'];
const ESTATICAS_ES5 = {
	Object: ['keys', 'create', 'defineProperty', 'defineProperties', 'getPrototypeOf', 'setPrototypeOf', 'getOwnPropertyNames', 'getOwnPropertyDescriptor', 'freeze', 'seal', 'isFrozen', 'isSealed', 'isExtensible', 'preventExtensions', 'assign', 'entries', 'values', 'is'],
	Array: ['isArray', 'from', 'of'],
	Date: ['now'],
	Number: ['isNaN', 'isInteger', 'isFinite', 'isSafeInteger', 'parseFloat', 'parseInt', 'EPSILON'],
	String: ['fromCodePoint', 'raw'],
	Math: ['trunc', 'sign', 'log2', 'log10', 'hypot', 'cbrt']
};
// os objetos do JavaScript que o ExtendScript não tem (o JSON só com o JSON lib.js)
const GLOBAIS_ES5 = ['JSON', 'Promise', 'Map', 'Set', 'WeakMap', 'WeakSet', 'Symbol', 'Proxy', 'Reflect'];

// os polyfills: o que a cadeia do host/index.jsx define (X.prototype.nome = …, Array.isArray = …, JSON = …, var JSON)
const polyfill = { metodos: {}, estaticas: {}, globais: {} };

hostFiles().forEach(function (file) {
	const src = ts.createSourceFile(file, readText(file), ts.ScriptTarget.ES5, true, ts.ScriptKind.JS);

	(function walk(node) {
		if (node.kind === ts.SyntaxKind.BinaryExpression && node.operatorToken.kind === ts.SyntaxKind.EqualsToken) {
			const left = node.left;

			if (left.kind === ts.SyntaxKind.Identifier) polyfill.globais[left.text] = true;
			if (left.kind === ts.SyntaxKind.PropertyAccessExpression && left.expression.kind === ts.SyntaxKind.PropertyAccessExpression && left.expression.name.text === 'prototype') polyfill.metodos[left.name.text] = true;
			if (left.kind === ts.SyntaxKind.PropertyAccessExpression && left.expression.kind === ts.SyntaxKind.Identifier) polyfill.estaticas[left.expression.text + '.' + left.name.text] = true;
		}
		if (node.kind === ts.SyntaxKind.VariableDeclaration && node.name.kind === ts.SyntaxKind.Identifier) polyfill.globais[node.name.text] = true;
		ts.forEachChild(node, walk);
	})(src);
});

function rodaNoHost(file) {
	const rel = path.relative(ROOT, file).split(path.sep)[0];

	return rel === 'host' || rel === 'regras';
}

// a função do ES5 em diante usada neste nó ('' quando não é)
function funcaoEs5(node) {
	const K = ts.SyntaxKind;

	if (node.kind === K.CallExpression && node.expression.kind === K.PropertyAccessExpression) {
		const nome = node.expression.name.text;

		if (METODOS_ES5.indexOf(nome) >= 0 && !polyfill.metodos[nome]) return '.' + nome + '(…)';
	}
	if (node.kind === K.PropertyAccessExpression && node.expression.kind === K.Identifier) {
		const dono = node.expression.text;
		const nome = node.name.text;

		if (ESTATICAS_ES5[dono] && ESTATICAS_ES5[dono].indexOf(nome) >= 0 && !polyfill.estaticas[dono + '.' + nome]) return dono + '.' + nome;
	}
	if (node.kind === K.Identifier && GLOBAIS_ES5.indexOf(node.text) >= 0 && !polyfill.globais[node.text]) {
		const p = node.parent;

		// o nome de uma propriedade (a.Map, { Set: … }) não é o objeto do JavaScript
		if (p && p.kind === K.PropertyAccessExpression && p.name === node) return '';
		if (p && (p.kind === K.PropertyAssignment || p.kind === K.MethodDeclaration) && p.name === node) return '';

		return node.text;
	}

	return '';
}

// as palavras reservadas do ES3 (ECMA-262, 3ª edição, 7.5): as da linguagem, as guardadas para o futuro e os literais
const RESERVADAS = ('break case catch continue default delete do else finally for function if in instanceof new return switch this throw try typeof var void while with '
	+ 'abstract boolean byte char class const debugger double enum export extends final float goto implements import int interface long native package private protected public short static super synchronized throws transient volatile '
	+ 'null true false').split(' ');

// as palavras reservadas usadas como nome num código sem as linhas de #include → [{ linha, texto }]
function palavrasReservadas(codigo) {
	const src = ts.createSourceFile('codigo.js', codigo, ts.ScriptTarget.ES5, true, ts.ScriptKind.JS);
	const out = src.parseDiagnostics.map(function (d) {
		return { linha: src.getLineAndCharacterOfPosition(d.start).line + 1, texto: 'erro de sintaxe: ' + ts.flattenDiagnosticMessageText(d.messageText, ' ') };
	});

	// todo nome é um Identifier: a variável, a função, o parâmetro, o catch, a propriedade com ponto e a chave sem aspas
	(function walk(node) {
		if (node.kind === ts.SyntaxKind.Identifier && RESERVADAS.indexOf(node.text) >= 0) {
			out.push({ linha: src.getLineAndCharacterOfPosition(node.getStart()).line + 1, texto: node.text });
		}
		ts.forEachChild(node, walk);
	})(src);

	return out;
}

// a prova, a cada vez que a checagem roda: o que ela tem de acusar e o que tem de deixar passar
const PROVAS = {
	acusa: ['var final = null;', 'function native() {}', 'function f(int) {}', 'try { f(); } catch (char) {}', 'a.final = 1;', 'a = { final: 1 };', 'var class = 1;', 'var enum = 1;', 'goto = 1;', 'a.default();', 'f(); };'],
	passa: ["a['final'] = { 'final': 1 };", 'var finalComum = 1; // final', "var s = 'int char'; var r = /final/;", 'switch (a) { default: delete a.b; }', 'if (this.a === null) throw true;']
};

PROVAS.acusa.forEach(function (codigo) {
	if (!palavrasReservadas(codigo).length) reservadas.push('a prova falhou: devia acusar  ' + codigo);
});
PROVAS.passa.forEach(function (codigo) {
	if (palavrasReservadas(codigo).length) reservadas.push('a prova falhou: não devia acusar  ' + codigo);
});

targets.filter(rodaNoHost).forEach(function (file) {
	palavrasReservadas(readSource(file)).forEach(function (r) {
		reservadas.push(path.relative(path.join(ROOT, '..'), file) + ':' + r.linha + '  ' + r.texto);
	});
});

targets.forEach(function (file) {
	const text = readText(file);
	const src = ts.createSourceFile(file, text, ts.ScriptTarget.ES5, true, ts.ScriptKind.JS);

	(function walk(node) {
		if (node.kind === ts.SyntaxKind.ConditionalExpression) {
			[node.condition, node.whenTrue, node.whenFalse].forEach(function (part) {
				if (part.kind === ts.SyntaxKind.ConditionalExpression) {
					const at = src.getLineAndCharacterOfPosition(node.getStart());

					const linha = path.relative(path.join(ROOT, '..'), file) + ':' + (at.line + 1) + '  ' + text.split('\n')[at.line].trim().slice(0, 110);

					(excecao(linha) ? conhecidos : found).push(linha);
				}
			});
		}
		// de passagem: sintaxe que o ExtendScript (ES3) não lê. o arquivo inteiro deixa de carregar, com um erro pouco claro
		const K = ts.SyntaxKind;
		const flags = node.kind === K.VariableDeclarationList ? node.flags & (ts.NodeFlags.Let | ts.NodeFlags.Const) : 0;
		const modern = flags ? 'let / const'
			: node.kind === K.ArrowFunction ? 'arrow function'
			: node.kind === K.TemplateExpression || node.kind === K.NoSubstitutionTemplateLiteral ? 'template string'
			: node.kind === K.ForOfStatement ? 'for…of'
			: node.kind === K.SpreadElement || node.kind === K.SpreadAssignment ? 'spread (...)'
			: node.kind === K.ShorthandPropertyAssignment ? 'propriedade abreviada ({ a })'
			: node.kind === K.Parameter && node.initializer ? 'parâmetro com valor padrão'
			: node.kind === K.ClassDeclaration ? 'class'
			: node.kind === K.ObjectBindingPattern || node.kind === K.ArrayBindingPattern ? 'desestruturação'
			: '';

		if (modern) {
			const pos = src.getLineAndCharacterOfPosition(node.getStart());

			es3.push(path.relative(path.join(ROOT, '..'), file) + ':' + (pos.line + 1) + '  ' + modern);
		}
		if (rodaNoHost(file)) {
			const api = funcaoEs5(node);

			if (api) {
				const at = src.getLineAndCharacterOfPosition(node.getStart());

				es5.push(path.relative(path.join(ROOT, '..'), file) + ':' + (at.line + 1) + '  ' + api);
			}
		}
		ts.forEachChild(node, walk);
	})(src);
});

if (conhecidos.length) {
	console.log('exceções conhecidas (não falham; o motivo está no começo do script):\n');
	conhecidos.forEach((f) => console.log('  ' + f));
	console.log('');
}

if (found.length) {
	console.log('ternário encadeado sem parênteses (o ExtendScript agrupa errado): use if / else ou parênteses\n');
	found.forEach((f) => console.log('  ' + f));
}

if (es3.length) {
	console.log((found.length ? '\n' : '') + 'sintaxe que o ExtendScript (ES3) não lê:\n');
	es3.forEach((f) => console.log('  ' + f));
}

if (es5.length) {
	console.log((found.length || es3.length ? '\n' : '') + 'funções do ES5 em diante que o ExtendScript não tem (use um laço for, o indexOf do PROT lib.js…, ou defina o polyfill no host):\n');
	es5.forEach((f) => console.log('  ' + f));
}

if (reservadas.length) {
	console.log((found.length || es3.length || es5.length ? '\n' : '') + 'palavra reservada do ES3 usada como nome, ou erro de sintaxe (o host inteiro não carrega no After: use outro nome, ou aspas na propriedade):\n');
	reservadas.forEach((f) => console.log('  ' + f));
}

if (found.length || es3.length || es5.length || reservadas.length) process.exit(1);

console.log('nenhum ternário encadeado, sintaxe fora do ES3, palavra reservada como nome ou função do ES5 sem polyfill no host e nas regras (' + targets.length + ' arquivos).');
