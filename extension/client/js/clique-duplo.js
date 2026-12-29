/*

---------------------------------------------------------------
> o clique duplo que vale como um clique só
---------------------------------------------------------------

Numa lista de escolha (as sugestões, o <select>, os ícones, os tokens), num item de menu, na estrela de um fixado ou no
botão que exclui uma linha, o primeiro clique já muda a lista ou fecha o menu, e o segundo cairia no que ficou debaixo do
mouse: a mesma pasta de novo, uma de dentro, a lixeira da linha seguinte, o botão que a lista cobria. Vale para todas as
janelas: cada página carrega este arquivo antes dos outros.

A sequência rápida inteira vale um clique: o intervalo conta desde o último clique, mesmo o que não valeu.

Os cliques em linhas diferentes valem todos (o navegador só conta detail > 1 no mesmo lugar), como o que vem depois de
CLIQUE_DUPLO_MS sem clicar e o teclado (detail 0). A linha da árvore de templates, onde o clique duplo importa, e a estrela dela, que
não sai do lugar, ficam de fora. O segundo clique de uma confirmação é outra coisa: PAD_UTIL.segundoClique.

*/

(function () {
	'use strict';

	var ESCOLHAS = '.combo-item, .dropdown-item, .tipo-chip, .icon-pop button, .out-token, .tok';
	var MENUS = '.menu-popover button, .pr-menu-item';
	var EXCLUIR = '.row-del, .tipo-del, .tag-chip-x, .org-chip button, .org-remove, .tree-item:not([data-section=""]) .tree-star';
	var UM_CLIQUE = [ESCOLHAS, MENUS, EXCLUIR].join(', ');
	var CLIQUE_DUPLO_MS = 500;
	var ultimo = { em: -1e9, umClique: false }; // o último clique, valendo ou não. umClique: a sequência passou por uma lista
	var repetido = false; // o clique em curso repete o anterior (o segundo do clique duplo, o terceiro…)

	function parar(e) {
		e.preventDefault(); // nem o foco muda
		e.stopImmediatePropagation();
	}

	document.addEventListener('mousedown', function (e) {
		var umClique = !!(e.target.closest && e.target.closest(UM_CLIQUE));

		repetido = e.detail > 1 && e.timeStamp - ultimo.em < CLIQUE_DUPLO_MS && (umClique || ultimo.umClique);
		ultimo = { em: e.timeStamp, umClique: umClique || (repetido && ultimo.umClique) };
		if (repetido) parar(e);
	}, true);
	['click', 'dblclick'].forEach(function (type) {
		document.addEventListener(type, function (e) {
			if (repetido && e.detail) parar(e);
		}, true);
	});
})();
