/*

---------------------------------------------------------------
> REGRA — o nome da pasta nova (O PROJETISTA)
---------------------------------------------------------------

O nome digitado para uma pasta nova (um nível do caminho do projeto ou do output) vira o nome que vai ao disco: sem
acento, em maiúsculas e com os espaços juntos. Saem os caracteres que o Windows e o compartilhamento de rede não
aceitam num nome (\ : * ? " < > |), e o nome que é só . ou .. não vale (seria a própria pasta ou a de cima: o
caminho sairia de onde devia ficar).

  limpar('festa anual')  → { nome: 'FESTA ANUAL', tirados: false, recusado: false }
  limpar('A:B?')         → { nome: 'AB', tirados: true, recusado: false }
  limpar('..')           → { nome: '', tirados: false, recusado: true }

tirados: saiu algum caractere; recusado: o nome era . ou .. (nome vazio). Quem chama avisa a pessoa.

Regra compartilhada (ADR 0005): ES3, sem After e sem DOM. O painel carrega por <script> (window.PAD_NOME_DE_PASTA,
usada por js/projetista.js) e o teste em Node por require: node extension/scripts/test-regras.js.

*/

(function (root) {
	var PROIBIDOS = /[\\:*?"<>|]/g;

	function limpar(texto) {
		var s = String(texto == null ? '' : texto);

		if (s.normalize) s = s.normalize('NFD');
		s = s.replace(/[\u0300-\u036f]/g, '').toUpperCase();

		var limpo = s.replace(PROIBIDOS, '');
		var nome = limpo.replace(/\s+/g, ' ').replace(/^\s+|\s+$/g, '');
		var recusado = nome == '.' || nome == '..';

		return { nome: recusado ? '' : nome, tirados: limpo != s, recusado: recusado };
	}

	var api = { limpar: limpar };

	// a variável global sempre (o painel do After tem window e também module, com o Node ligado); o module.exports no Node
	root.PAD_NOME_DE_PASTA = api;

	if (typeof module === 'object' && module && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : this);
