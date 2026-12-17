#!/usr/bin/env node
/*

---------------------------------------------------------------
> O PADEIRO — os códigos de erro do host e a tabela do README
---------------------------------------------------------------

Todo erro do padeiro tem um código #PAD_xxx, e a tabela "códigos de erro" do README.md diz a causa de cada um: é
por ela que a equipe acha o que fazer. Esta checagem lê o host/ e as regras compartilhadas de regras/ (todos os .js e
.jsx, pela árvore do código: o código num comentário não conta) e acha:

- todo #PAD_xxx usado no host que não está na tabela do README (uma linha "| `#PAD_xxx` … | causa |", ou uma faixa
  "`#PAD_051` a `#PAD_057`");
- todo código com uma mensagem de outro sentido: a mensagem (o texto depois de "#PAD_xxx - ") não tem nenhuma
  palavra em comum com a causa do código na tabela. A comparação é solta: sem acento, sem caixa, só as palavras de
  4 letras ou mais que não são de ligação, e pelas 5 primeiras letras (pasta e pastas, renomear e renomeação
  batem). Um código usado para duas coisas tem ao menos uma das mensagens fora da causa da tabela.

A mensagem montada só com variáveis ('#PAD_036 - ' + err.message) não tem o que comparar: só o código conta.

As exceções conhecidas (EXCECOES, abaixo) aparecem na saída, mas não falham. Os códigos repetidos e a tabela estão
sendo consertados em outra branch; quando o conserto entrar, cada linha que deixar de aparecer sai daqui:
- PAD_104 a PAD_109 (migrar): usados no host e fora da tabela;
- PAD_114: o logo Globo (brand.jsx) usa o código do desfazer do ARQUIVISTA, que é o da tabela;
- PAD_043, PAD_044 (cinco mensagens do editor de config), PAD_053, PAD_072 e PAD_099: a mensagem e a causa da tabela
  dizem a mesma coisa com palavras diferentes ("método desconhecido" e "uma ação que o host não conhece"). Saem
  quando a tabela ou a mensagem mudar.

uso: node extension/scripts/check-codigos-de-erro.js   (sai com 1 se achar algum)

*/

const fs = require('fs');
const path = require('path');
const { ROOT, loadTypescript, readSource } = require('./read-source');

const ts = loadTypescript('check-codigos-de-erro');
const K = ts.SyntaxKind;
const README = path.join(ROOT, '..', 'README.md');

// as exceções conhecidas (veja o começo): os códigos fora da tabela, e as mensagens (o código e o começo dela)
const EXCECOES = {
	foraDaTabela: ['PAD_104', 'PAD_105', 'PAD_106', 'PAD_107', 'PAD_108', 'PAD_109'],
	mensagens: [
		// o mesmo código para duas coisas: o logo Globo e o desfazer do ARQUIVISTA (o conserto, em outra branch)
		{ codigo: 'PAD_114', comeco: 'logo Globo:' },
		// a tabela diz a causa com outras palavras (o mesmo sentido): sai quando a tabela ou a mensagem mudar
		{ codigo: 'PAD_043', comeco: 'método desconhecido' },
		{ codigo: 'PAD_044', comeco: 'escolha a atração do template' },
		{ codigo: 'PAD_044', comeco: 'preencha o nome da comp principal' },
		{ codigo: 'PAD_044', comeco: 'informe ao menos uma pasta de output' },
		{ codigo: 'PAD_044', comeco: 'efeito de variações' },
		{ codigo: 'PAD_053', comeco: '" ": preencha a pasta de templates' },
		{ codigo: 'PAD_072', comeco: "share ' ' não encontrado no mapeamento" },
		{ codigo: 'PAD_099', comeco: 'configuração: seção desconhecida' }
	]
};

const LIGACAO = ['para', 'pelo', 'pela', 'pelos', 'pelas', 'como', 'mais', 'menos', 'mesmo', 'mesma', 'quando', 'onde', 'esse', 'essa', 'esses', 'essas', 'este', 'esta', 'estes', 'estas', 'isso', 'isto', 'aqui', 'antes', 'depois', 'entre', 'sobre', 'sem', 'com', 'ainda', 'outra', 'outro', 'outras', 'outros', 'todo', 'toda', 'todos', 'todas', 'nada', 'nenhum', 'nenhuma', 'algum', 'alguma', 'alguns', 'algumas', 'pode', 'podem', 'deve', 'foram', 'sido', 'está', 'estão', 'esta', 'tem', 'têm', 'uma', 'umas', 'numa', 'num', 'dele', 'dela', 'deles', 'delas', 'seus', 'suas', 'nao', 'não', 'que', 'use', 'veja'];

function semAcento(text) {
	return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

const LIGACAO_SEM_ACENTO = LIGACAO.map(semAcento);

// as raízes das palavras que contam de um texto (5 primeiras letras, sem acento)
function raizes(text) {
	const out = {};

	semAcento(text.replace(/`[^`]*`/g, ' ')).split(/[^a-z0-9]+/).forEach(function (w) {
		if (w.length < 4 || /^\d+$/.test(w) || LIGACAO_SEM_ACENTO.indexOf(w) >= 0) return;
		out[w.slice(0, 4)] = true;
	});

	return out;
}

function files(dir) {
	return fs.readdirSync(dir, { withFileTypes: true }).reduce(function (list, e) {
		const p = path.join(dir, e.name);

		if (e.isDirectory()) return list.concat(files(p));

		return /\.(jsx|js)$/.test(e.name) ? list.concat(p) : list;
	}, []);
}

// ---------------------------------------------------------------
// a tabela do README: código → causa
// ---------------------------------------------------------------

function tabela() {
	const out = {};

	fs.readFileSync(README, 'utf8').split('\n').forEach(function (line) {
		if (!/^\|\s*`#PAD_/.test(line)) return;

		const cells = line.split(/(?<!\\)\|/);
		const codigos = cells[1];
		const causa = cells.slice(2, -1).join('|').trim();
		const faixa = codigos.match(/`#PAD_(\d+)`\s+a\s+`#PAD_(\d+)`/);

		if (faixa) {
			for (let n = +faixa[1]; n <= +faixa[2]; n++) out['PAD_' + ('00' + n).slice(-3)] = causa;
		}
		(codigos.match(/#PAD_[A-Z0-9_]+/g) || []).forEach(function (c) {
			out[c.slice(1)] = causa;
		});
	});

	return out;
}

// ---------------------------------------------------------------
// o host: cada código e as mensagens dele
// ---------------------------------------------------------------

const CODIGO = /#?(PAD_(?:PATH_)?\d{3})\b(?:\s*-\s*)?/g;
const targets = files(path.join(ROOT, 'host')).concat(files(path.join(ROOT, 'regras')));
const usos = []; // { codigo, mensagem, where }

// o texto da mensagem inteira: as strings da soma em que o código está ('#PAD_018 - comp "' + nome + '" não …'), com
// um espaço no lugar de cada variável
function textoDaSoma(node) {
	let top = node;

	while (top.parent && top.parent.kind === K.BinaryExpression && top.parent.operatorToken.kind === K.PlusToken) top = top.parent;
	if (top.parent && top.parent.kind === K.ParenthesizedExpression) top = top.parent;

	const partes = [];

	(function juntar(n) {
		if (n.kind === K.BinaryExpression && n.operatorToken.kind === K.PlusToken) {
			juntar(n.left);
			juntar(n.right);
		} else if (n.kind === K.ParenthesizedExpression) {
			juntar(n.expression);
		} else {
			partes.push(n.kind === K.StringLiteral || n.kind === K.NoSubstitutionTemplateLiteral ? n.text : ' ');
		}
	})(top);

	return partes.join('');
}

targets.forEach(function (file) {
	const src = ts.createSourceFile(file, readSource(file), ts.ScriptTarget.ES5, true, ts.ScriptKind.JS);

	(function walk(node) {
		if (node.kind === K.StringLiteral || node.kind === K.NoSubstitutionTemplateLiteral) {
			const text = textoDaSoma(node);
			const where = path.relative(path.join(ROOT, '..'), file) + ':' + (src.getLineAndCharacterOfPosition(node.getStart()).line + 1);
			let m;

			CODIGO.lastIndex = 0;
			// o código no começo de cada string da soma é lido uma vez só: pela string em que ele está
			if (!CODIGO.test(node.text)) return ts.forEachChild(node, walk);
			CODIGO.lastIndex = 0;
			while ((m = CODIGO.exec(text))) {
				const resto = text.slice(CODIGO.lastIndex);
				const proximo = resto.search(/#?PAD_(?:PATH_)?\d{3}\b/);

				if (node.text.indexOf(m[1]) < 0) continue;
				usos.push({ codigo: m[1], mensagem: (proximo >= 0 ? resto.slice(0, proximo) : resto).replace(/\s+/g, ' ').trim(), where: where });
			}
		}
		ts.forEachChild(node, walk);
	})(src);
});

const causas = tabela();
const problems = [];
const conhecidos = [];

function anotar(linha, conhecido) {
	(conhecido ? conhecidos : problems).push(linha);
}

const foraDaTabela = {};

usos.forEach(function (u) {
	if (causas.hasOwnProperty(u.codigo)) return;
	if (foraDaTabela[u.codigo]) return;

	foraDaTabela[u.codigo] = true;
	anotar(u.where + '  #' + u.codigo + ' usado no host e fora da tabela do README', EXCECOES.foraDaTabela.indexOf(u.codigo) >= 0);
});

usos.forEach(function (u) {
	if (!causas.hasOwnProperty(u.codigo) || !u.mensagem) return;

	const daCausa = raizes(causas[u.codigo]);
	const daMensagem = Object.keys(raizes(u.mensagem));

	if (daMensagem.length < 2) return; // curta demais para dizer o sentido (o resto vem de uma variável)
	if (daMensagem.some((r) => daCausa[r])) return;

	const conhecido = EXCECOES.mensagens.some(function (e) {
		return e.codigo === u.codigo && u.mensagem.indexOf(e.comeco) === 0;
	});

	anotar(u.where + '  #' + u.codigo + ' - "' + u.mensagem.slice(0, 60) + '": nada em comum com a causa da tabela ("' + causas[u.codigo].slice(0, 60) + '")', conhecido);
});

if (conhecidos.length) {
	console.log('exceções conhecidas (não falham; o motivo está no começo do script):\n');
	conhecidos.forEach((p) => console.log('  ' + p));
	console.log('');
}

if (problems.length) {
	console.log('códigos de erro fora da tabela do README ou com mensagem de outro sentido:\n');
	problems.forEach((p) => console.log('  ' + p));
	process.exit(1);
}

const distintos = Object.keys(usos.reduce((all, u) => ((all[u.codigo] = true), all), {}));

console.log('todo código de erro do host está na tabela do README, com mensagens do mesmo sentido (' + targets.length + ' arquivos, ' + distintos.length + ' códigos, ' + usos.length + ' usos).');
