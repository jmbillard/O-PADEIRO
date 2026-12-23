/*

---------------------------------------------------------------
> REGRA — o texto: as pontas, os acentos e os símbolos
---------------------------------------------------------------

As três limpezas de texto que as outras regras e o host usam, num lugar só (antes, uma cópia em cada regra):

  trim(' a b ')              → 'a b' (null e undefined: '')
  semAcento('Ação Ñ Å')      → 'Acao N A' (também o acento separado, NFD, como o macOS grava o nome)
  semEspeciais('Café_+ Já!') → 'Cafe Ja' (os acentos saem, os símbolos e o _ viram espaço, os espaços se juntam;
                               o mapa do replaceSpecialCharacters do padeiro antigo: Å e Ñ viram espaço)

Regra compartilhada (ADR 0005): ES3, sem After e sem DOM. Carrega antes das regras que a usam: o host por #include
(a variável global PAD_TEXTO), o painel por <script> e o teste em Node por require:
node extension/scripts/test-regras.js.

*/

(function (root) {
	var ACENTOS = [
		[/[\u00C0-\u00C5]/g, 'A'], [/[\u00E0-\u00E5]/g, 'a'], [/[\u00C8-\u00CB]/g, 'E'], [/[\u00E8-\u00EB]/g, 'e'],
		[/[\u00CC-\u00CF]/g, 'I'], [/[\u00EC-\u00EF]/g, 'i'], [/[\u00D2-\u00D6]/g, 'O'], [/[\u00F2-\u00F6]/g, 'o'],
		[/[\u00D9-\u00DC]/g, 'U'], [/[\u00F9-\u00FC]/g, 'u'], [/\u00C7/g, 'C'], [/\u00E7/g, 'c'], [/\u00D1/g, 'N'], [/\u00F1/g, 'n'],
		[/[\u0300-\u036F]/g, '']
	];

	// o mapa antigo (sem Å, Ñ nem o NFD): o que ele não conhece vira espaço com os símbolos
	var ACENTOS_ANTIGOS = [
		[/[\u00C0-\u00C4]/g, 'A'], [/[\u00E0-\u00E4]/g, 'a'], [/[\u00C8-\u00CB]/g, 'E'], [/[\u00E8-\u00EB]/g, 'e'],
		[/[\u00CC-\u00CF]/g, 'I'], [/[\u00EC-\u00EF]/g, 'i'], [/[\u00D2-\u00D6]/g, 'O'], [/[\u00F2-\u00F6]/g, 'o'],
		[/[\u00D9-\u00DC]/g, 'U'], [/[\u00F9-\u00FC]/g, 'u'], [/\u00C7/g, 'C'], [/\u00E7/g, 'c']
	];

	function trim(value) {
		return String(value == null ? '' : value).replace(/^\s+|\s+$/g, '');
	}

	function trocar(value, mapa) {
		var s = String(value == null ? '' : value);

		for (var i = 0; i < mapa.length; i++) s = s.replace(mapa[i][0], mapa[i][1]);

		return s;
	}

	function semAcento(value) {
		return trocar(value, ACENTOS);
	}

	function semEspeciais(value) {
		var t = trocar(value, ACENTOS_ANTIGOS)
			.replace(/[^\w\s-]/g, ' ')
			.replace(/[\s_]+/g, ' ')
			.replace(/^\W+|\W+$/, ''); // só a primeira ponta, como no padeiro antigo

		return trim(t);
	}

	var api = { trim: trim, semAcento: semAcento, semEspeciais: semEspeciais };

	root.PAD_TEXTO = api;

	if (typeof module === 'object' && module && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : this);
