/*

---------------------------------------------------------------
> REGRA — a pasta mais próxima que existe
---------------------------------------------------------------

O navegador de pastas abre na pasta de um caminho (a pasta do projeto, o output). Se essa pasta ainda não existe (o
projeto novo, a atração nova), ele abre na mais próxima que existe subindo pelo caminho: a mãe, a avó…

A conta vai de cima para baixo (a raiz, depois cada pasta do caminho) e para na primeira que não existe: assim só se
pergunta por uma pasta cuja mãe existe. No compartilhamento de rede do macOS, perguntar por uma pasta que não existe
faz o sistema lembrar que "não existe" por uns segundos (host/lib/disco.js: padListedFolder).

Não vai ao disco: quem chama passa existe(caminho) → true/false (o host: padListedFolder).

  achar('/Volumes/VFX/PROGRAMAS/NOVA/2026', existe) → '/Volumes/VFX/PROGRAMAS' (se NOVA ainda não existe)

Vale para /Volumes/… e /Users/… (a raiz é /), K:\… (a raiz é K:/) e \\servidor\share\… (a raiz é //servidor/share).
Sai com barras normais; '' quando nem a raiz existe.

Regra compartilhada (ADR 0005): ES3, sem After e sem DOM. O host carrega por #include (a variável global
PAD_PASTA_MAIS_PROXIMA, usada por host/project.jsx) e o teste em Node por require:
node extension/scripts/test-regras.js.

*/

(function (root) {
	// → { raiz, pastas } ou null (o caminho vazio ou relativo)
	function partes(path) {
		var p = String(path == null ? '' : path).replace(/\\/g, '/').replace(/^\s+|\s+$/g, '');
		var m;

		if ((m = /^(\/\/[^\/]+\/[^\/]+)(\/.*)?$/.exec(p))) return { raiz: m[1], pastas: pastasDe(m[2]) };
		if ((m = /^([A-Za-z]:)(\/.*)?$/.exec(p))) return { raiz: m[1] + '/', pastas: pastasDe(m[2]) };
		if (p.charAt(0) == '/') return { raiz: '/', pastas: pastasDe(p) };

		return null;
	}

	function pastasDe(resto) {
		var out = [];
		var list = String(resto || '').split('/');

		for (var i = 0; i < list.length; i++) {
			if (list[i]) out.push(list[i]);
		}

		return out;
	}

	// o caminho da raiz até a pasta n (0: a própria raiz)
	function ate(p, n) {
		var corpo = p.pastas.slice(0, n).join('/');

		if (!n) return p.raiz;

		return p.raiz.charAt(p.raiz.length - 1) == '/' ? p.raiz + corpo : p.raiz + '/' + corpo;
	}

	function achar(path, existe) {
		var p = partes(path);
		var achada = '';

		if (!p) return '';

		for (var n = 0; n <= p.pastas.length; n++) {
			var c = ate(p, n);

			if (!existe(c)) break;
			achada = c;
		}

		return achada;
	}

	var api = { achar: achar };

	// a variável global sempre (o painel do After tem window e também module, com o Node ligado); o module.exports no Node
	root.PAD_PASTA_MAIS_PROXIMA = api;

	if (typeof module === 'object' && module && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : this);
