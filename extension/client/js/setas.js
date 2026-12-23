/*

---------------------------------------------------------------
> as setas de voltar e de desfazer (todas as janelas)
---------------------------------------------------------------

Voltar é a seta reta para a esquerda; desfazer (e voltar ao valor sugerido) é a seta curva para a esquerda. Os dois
desenhos moram só aqui: a janela que usa uma delas carrega este arquivo antes do código dela. Não ficam na biblioteca
de ícones (pasta icons/) porque ela é a do seletor dos tipos e das produções, e a janela do PROMeiro não a carrega.

  <svg data-seta="voltar" viewBox="0 0 24 24" aria-hidden="true"></svg>   → no HTML: ganha o desenho na abertura
  PAD_SETAS.voltar, PAD_SETAS.desfazer                                    → no JS: o <svg> pronto

*/

(function () {
	'use strict';

	var DESENHOS = {
		voltar: '<path d="M19 12H5M11 6l-6 6 6 6" />',
		desfazer: '<path d="M9 14 4.5 9.5 9 5" /><path d="M4.5 9.5H14a5.5 5.5 0 0 1 0 11h-3" />'
	};

	function svg(nome) {
		return '<svg viewBox="0 0 24 24" aria-hidden="true">' + DESENHOS[nome] + '</svg>';
	}

	Array.prototype.forEach.call(document.querySelectorAll('svg[data-seta]'), function (node) {
		node.innerHTML = DESENHOS[node.getAttribute('data-seta')];
	});

	window.PAD_SETAS = { voltar: svg('voltar'), desfazer: svg('desfazer') };
})();
