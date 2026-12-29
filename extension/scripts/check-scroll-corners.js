// A barra de rolagem não entra nas quinas curvas: toda área que rola dentro de (ou sendo) um bloco de cantos
// arredondados tem que começar e terminar antes da curva. passa pelas telas de ui-states.js (as mesmas das outras
// checagens de UI, com as abas da configuração e os recentes d'O PROJETISTA) e aponta as que não. sai com 1 quando
// acha alguma, ou quando uma tela não deu para medir (veja o rodarTelas, em ui-states.js).
// uso: NODE_PATH=$(npm root -g) node extension/scripts/check-scroll-corners.js
const { rodarTelas } = require('./ui-states');

// as conhecidas: a tela → os trechos do problema (aparecem como "(conhecido)" e não falham). achadas quando a checagem
// passou a usar as telas de ui-states.js (antes só abria cada janela, sem as listas abertas): a lista suspensa aberta
// (.dropdown-popover) rola até a quina, sem o recuo do raio em cima e embaixo. ao consertar, tire a linha.
const EXCECOES = {
	'templates: produção aberta': ['dropdown-popover'],
	'templates: preset aberto': ['dropdown-popover'],
	'templates: preset aberto (340 px)': ['dropdown-popover'],
	'criador: caixa de texto aberta': ['dropdown-popover'],
	'criador: o tipo da atração nova aberto': ['dropdown-popover'],
	'configuração: tipos-de-projeto, as categorias': ['dropdown-popover']
};

function scan() {
	var out = [];

	Array.prototype.forEach.call(document.querySelectorAll('*'), function (node) {
		var cs = getComputedStyle(node);

		if (!/auto|scroll/.test(cs.overflowY) || node.tagName === 'TEXTAREA') return;
		// a rolagem escondida (barra, listas sem barra) não tem o que cortar
		if (cs.scrollbarWidth === 'none' || getComputedStyle(node, '::-webkit-scrollbar').display === 'none') return;

		var box = node.getBoundingClientRect();

		if (box.width < 2 || box.height < 2) return;

		for (var up = node; up && up !== document.documentElement; up = up.parentElement) {
			var us = getComputedStyle(up);
			var top = parseFloat(us.borderTopRightRadius) || 0;
			var bottom = parseFloat(us.borderBottomRightRadius) || 0;

			if (top < 6 && bottom < 6) continue;

			var ub = up.getBoundingClientRect();
			var right = ub.right - box.right;

			if (right < 0 || right > Math.max(top, bottom)) continue;

			var name = node.tagName.toLowerCase() + (node.id ? '#' + node.id : '') + (node.className && node.className.baseVal == null ? '.' + String(node.className).trim().split(/\s+/).join('.') : '');
			// a quina ocupa 'raio' de altura; a barra pode entrar até onde a curva ainda está a 'right' da borda
			var need = function (r) {
				return r > right ? r - Math.sqrt(Math.max(0, r * r - (r - right) * (r - right))) : 0;
			};

			if (top >= 6 && box.top - ub.top < need(top) - 1) out.push(name + ': em cima (falta ' + Math.round(need(top) - (box.top - ub.top)) + 'px)');
			if (bottom >= 6 && ub.bottom - box.bottom < need(bottom) - 1) out.push(name + ': embaixo (falta ' + Math.round(need(bottom) - (ub.bottom - box.bottom)) + 'px)');
			break;
		}
	});

	return out;
}

rodarTelas((page) => page.evaluate(scan), {
	excecoes: EXCECOES,
	resumo: { achou: (n) => n + ' rolagem(ns) dentro da quina curva.', nada: 'nenhuma barra de rolagem dentro das quinas curvas.' }
});
