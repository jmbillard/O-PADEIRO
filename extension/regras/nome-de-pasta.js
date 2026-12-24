/*

---------------------------------------------------------------
> REGRA — o nome que o Windows aceita (a pasta e o arquivo novos)
---------------------------------------------------------------

O nome digitado para uma pasta nova (um nível do caminho do projeto ou do output) vira o nome que vai ao disco: sem
acento, em maiúsculas e com os espaços juntos. Saem os caracteres que o Windows e o compartilhamento de rede não
aceitam num nome (\ : * ? " < > |) e o ponto do fim (o Windows tira, calado, e a pasta seria outra). Não valem o nome
só de pontos (.. sairia da pasta), os que o Windows reserva (CON, PRN, AUX, NUL, COM1 a COM9, LPT1 a LPT9, também com uma
extensão) e o de mais de 255 caracteres. Só para o nome novo: o que já existe no disco é aberto como está.

  limpar('festa anual')  → { nome: 'FESTA ANUAL', tirados: false, recusado: false }
  limpar('A:B?')         → { nome: 'AB', tirados: true, recusado: false }
  limpar('S.O.S.')       → { nome: 'S.O.S', tirados: true, recusado: false }
  limpar('..')           → { nome: '', tirados: false, recusado: true }
  limpar('con')          → { nome: '', tirados: false, recusado: true }

tirados: saiu algum caractere; recusado: o nome não vale (nome vazio). Quem chama avisa a pessoa.

  recusa('NUL.aep')      → 'é um nome que o Windows reserva'
  recusa('FESTA')        → ''

recusa: por que o Windows não aceita este nome de arquivo ou de pasta, como ele está (nada é tirado), ou ''.

Regra compartilhada (ADR 0005): ES3, sem After e sem DOM. O painel carrega por <script> (window.PAD_NOME_DE_PASTA,
usada por js/projetista.js), o host por #include (project.jsx e files.jsx) e o teste em Node por require: node extension/scripts/test-regras.js.

*/

(function (root) {
	var PROIBIDOS = /[\\:*?"<>|]/g;
	var RESERVADOS = /^(CON|PRN|AUX|NUL|(COM|LPT)[1-9\u00b9\u00b2\u00b3])\s*(\.|$)/i;
	var MAX = 255;

	function recusa(nome) {
		var s = String(nome == null ? '' : nome);

		if (RESERVADOS.test(s)) return 'é um nome que o Windows reserva';
		if (/[\\\/:*?"<>|\x00-\x1f]/.test(s)) return 'tem um caractere que o Windows não aceita (\\ / : * ? " < > |)';
		if (/[. ]$/.test(s)) return 'termina em ponto ou espaço, e o Windows não aceita';
		if (s.length > MAX) return 'tem ' + s.length + ' caracteres, e o limite é ' + MAX;

		return '';
	}

	function limpar(texto) {
		var s = String(texto == null ? '' : texto);

		if (s.normalize) s = s.normalize('NFD');
		s = s.replace(/[\u0300-\u036f]/g, '').toUpperCase();

		var limpo = s.replace(PROIBIDOS, '');
		var nome = limpo.replace(/\s+/g, ' ').replace(/^\s+|\s+$/g, '');
		var semPonto = nome.replace(/[. ]+$/, '');
		var recusado = nome != '' && (!semPonto || RESERVADOS.test(semPonto) || semPonto.length > MAX);

		return { nome: recusado ? '' : semPonto, tirados: limpo != s || (!recusado && semPonto != nome), recusado: recusado };
	}

	var api = { limpar: limpar, recusa: recusa };

	// a variável global sempre (o painel do After tem window e também module, com o Node ligado); o module.exports no Node
	root.PAD_NOME_DE_PASTA = api;

	if (typeof module === 'object' && module && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : this);
