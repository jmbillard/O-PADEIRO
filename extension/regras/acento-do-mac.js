/*

---------------------------------------------------------------
> REGRA — o acento do Mac lido errado (o til de LUISÃO que virou LUISAÃÉO)
---------------------------------------------------------------

O macOS grava o nome da pasta com o acento separado da letra (NFD: LUISÃO = 'A' + o til U+0303). Em UTF-8, o til
separado são os bytes CC 83; lidos como Mac Roman (a codificação antiga do Mac), viram 'Ã' (CC) + 'É' (83), e a pasta
aparece como LUISAÃÉO. Foi assim que a atração Pablo & Luisão chegou ao índice da busca (a PASTA DO PROJETO no
banco das atrações): o painel só mostrava o que veio.

consertar(texto) → o texto com o acento de volta: cada par Mac Roman que é um acento separado em UTF-8 (depois de uma
  letra) volta a ser o acento; e todo texto vem com o acento junto (NFC, onde houver normalize: o ExtendScript não tem).
  só conserta o que não acontece num nome de verdade ('Ã' ou 'Õ' seguido de 'É', 'Ç', 'á'… logo depois de uma letra,
  ou '√' seguido de um deles): ÃO, ÇÃO, ÕES ficam como estão.
consertarTudo(valor) → o mesmo, em todo texto de um objeto ou lista (o índice da busca inteiro); o resto fica igual.

Regra compartilhada (ADR 0005): ES3, sem After e sem DOM. O painel carrega por <script> (window.PAD_ACENTO_DO_MAC: o
índice da busca, js/search-index.js, e o envio do webhook do projeto), o host por #include (a variável global
PAD_ACENTO_DO_MAC) e o teste em Node por require (module.exports): node extension/scripts/test-regras.js.

*/

(function (root) {
	// Mac Roman de 0x80 a 0xBF (os bytes de continuação do UTF-8), na ordem
	var CONTINUACAO = '\u00C4\u00C5\u00C7\u00C9\u00D1\u00D6\u00DC\u00E1\u00E0\u00E2\u00E4\u00E3\u00E5\u00E7\u00E9\u00E8' +
		'\u00EA\u00EB\u00ED\u00EC\u00EE\u00EF\u00F1\u00F3\u00F2\u00F4\u00F6\u00F5\u00FA\u00F9\u00FB\u00FC' +
		'\u2020\u00B0\u00A2\u00A3\u00A7\u2022\u00B6\u00DF\u00AE\u00A9\u2122\u00B4\u00A8\u2260\u00C6\u00D8' +
		'\u221E\u00B1\u2264\u2265\u00A5\u00B5\u2202\u2211\u220F\u03C0\u222B\u00AA\u00BA\u03A9\u00E6\u00F8';
	// o primeiro byte em Mac Roman: CC ('Ã') e CD ('Õ') abrem os acentos separados (U+0300 a U+036F); C3 ('√'), as
	// letras acentuadas juntas (U+00C0 a U+00FF)
	var PRIMEIRO = { '\u00C3': 0xCC, '\u00D5': 0xCD, '\u221A': 0xC3 };
	var SUSPEITO = /[\u00C3\u00D5\u221A]/;

	function letra(c) {
		return !!c && /[A-Za-z]/.test(c);
	}

	function nfc(s) {
		return s.normalize ? s.normalize('NFC') : s;
	}

	function consertar(texto) {
		var s = String(texto == null ? '' : texto);

		if (!SUSPEITO.test(s)) return nfc(s);

		var out = '';
		var i = 0;

		while (i < s.length) {
			var c = s.charAt(i);
			var b1 = PRIMEIRO.hasOwnProperty(c) ? PRIMEIRO[c] : 0;
			var b2 = b1 && i + 1 < s.length ? CONTINUACAO.indexOf(s.charAt(i + 1)) : -1;

			if (b2 >= 0) {
				var cp = ((b1 & 0x1F) << 6) | b2; // b2 já é o byte menos 0x80 (os 6 bits de baixo)
				var ok = false;

				if (b1 == 0xC3) ok = cp >= 0xC0;
				else ok = cp <= 0x36F && letra(out.charAt(out.length - 1));

				if (ok) {
					out += String.fromCharCode(cp);
					i += 2;
					continue;
				}
			}

			out += c;
			i++;
		}

		return nfc(out);
	}

	function consertarTudo(valor) {
		var k;
		var out;

		if (typeof valor == 'string') return consertar(valor);
		if (!valor || typeof valor != 'object') return valor;

		if (valor instanceof Array) {
			out = [];
			for (k = 0; k < valor.length; k++) out.push(consertarTudo(valor[k]));

			return out;
		}

		out = {};
		for (k in valor) {
			if (valor.hasOwnProperty(k)) out[k] = consertarTudo(valor[k]);
		}

		return out;
	}

	var api = { consertar: consertar, consertarTudo: consertarTudo };

	// a variável global sempre (o painel do After tem window e também module, com o Node ligado); o module.exports no Node
	root.PAD_ACENTO_DO_MAC = api;

	if (typeof module === 'object' && module && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : this);
