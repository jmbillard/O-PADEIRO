/*

---------------------------------------------------------------
> checagem da sobreposição: nada passa por cima de nada (guia de UI)
---------------------------------------------------------------

Abre as janelas no navegador (modo de teste, mock-host.js), passa pelas telas de ui-states.js e lista:
- o texto que vaza da caixa dele (a caixa encolheu ou tem altura fixa, e o texto passa por cima do que vem embaixo);
- o texto que fica por cima de outro texto ou de um campo (um aviso posicionado fora do fluxo, em cima do campo).

  NODE_PATH=$(npm root -g) node extension/scripts/check-overlap.js [filtro do nome da tela]

Sem filtro, confere todas as telas de ui-states.js; o filtro (uma RegExp do nome) roda só as que batem, ex.
"^projeto" para O PROJETISTA. As sobreposições que já existiam quando a checagem passou a olhar todas as telas ficam
em EXCECOES, abaixo, com a tela e o trecho: aparecem na saída como "(conhecido)" e não falham. Ao consertar uma, tire
a linha dela.

Fica de fora o que flutua por cima de propósito: o rodapé grudado no fim da tela que rola (o que passa atrás dele
some no degradê), menus, dicas e listas abertas por cima (position fixed ou absolute com z-index). O balão do tour
flutua, mas nos passos das ferramentas é medido à parte: nada fora dele nem em reticências. Sai com código 1
quando acha alguma sobreposição fora das exceções ou quando uma tela não deu para medir (veja o rodarTelas, em
ui-states.js).

*/

const { rodarTelas } = require('./ui-states');

// as sobreposições conhecidas (veja o começo): a tela → os trechos do problema. Achadas quando a checagem passou a
// olhar todas as telas, sem filtro:
// - O CONFEITEIRO: um li (a lista dos passos) por cima do título, da dica e das linhas do formulário.
const EXCECOES = {
	criador: ['li por cima de '],
	'criador: atração nova escolhida na lista': ['li por cima de '],
	'criador: o tipo da atração nova aberto': ['li por cima de '],
	'criador: nome de outro template': ['li por cima de '],
	'criador: caixa de texto aberta': ['li por cima de ']
};

// roda na página
function findOverlaps() {
	const out = [];
	const name = function (n) {
		return n.id ? '#' + n.id : n.tagName.toLowerCase() + (typeof n.className === 'string' && n.className.trim() ? '.' + n.className.trim().split(/\s+/).join('.') : '');
	};
	const visible = function (n) {
		const cs = getComputedStyle(n);
		const r = n.getBoundingClientRect();

		return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && +cs.opacity > 0.05 && (n.offsetParent || cs.position === 'fixed');
	};
	// por cima de propósito: o rodapé grudado, o que flutua (fixed, ou absolute com z-index) e o que está escondido
	const floats = function (n) {
		for (let up = n; up && up !== document.body; up = up.parentElement) {
			const cs = getComputedStyle(up);

			if (cs.position === 'sticky' || cs.position === 'fixed') return true;
			if (cs.position === 'absolute' && cs.zIndex !== 'auto' && !/proj-status/.test(up.className)) return true;
			if (+cs.opacity < 0.05) return true;
		}

		return false;
	};
	const ownText = function (n) {
		return Array.prototype.some.call(n.childNodes, function (c) {
			return c.nodeType === 3 && c.textContent.trim();
		});
	};
	// o que aparece de uma caixa: sem o que o elemento (ou um de cima) corta ou rola para fora. o caminho cortado pelo começo
	// não está por baixo do rótulo, e a linha que a lista rolou não está atrás do rodapé
	const cut = function (r, n) {
		const box = { top: r.top, bottom: r.bottom, left: r.left, right: r.right };

		for (let up = n; up && up !== document.body; up = up.parentElement) {
			const cs = getComputedStyle(up);

			if (cs.overflowX === 'visible' && cs.overflowY === 'visible') continue;

			const c = up.getBoundingClientRect();

			box.top = Math.max(box.top, c.top);
			box.bottom = Math.min(box.bottom, c.bottom);
			box.left = Math.max(box.left, c.left);
			box.right = Math.min(box.right, c.right);
		}

		return box;
	};
	// a caixa do texto
	const textBox = function (n) {
		const range = document.createRange();

		range.selectNodeContents(n);

		return cut(range.getBoundingClientRect(), n);
	};
	const texts = [];
	const fields = [];

	document.querySelectorAll('body *').forEach(function (n) {
		if (!visible(n) || floats(n)) return;

		const cs = getComputedStyle(n);

		if (/^(INPUT|TEXTAREA)$/.test(n.tagName)) fields.push(n);
		if (cs.display === 'inline' || cs.display === 'contents' || !ownText(n)) return;
		texts.push(n);
		// vazou da caixa: a caixa ficou menor que o texto e não corta (o texto cai por cima do que vem embaixo)
		if (cs.overflowY === 'visible' && n.clientHeight > 0 && n.scrollHeight > n.clientHeight + 2) out.push(name(n) + ' vaza da caixa (' + n.clientHeight + ' de ' + n.scrollHeight + ' px): "' + n.textContent.trim().slice(0, 40) + '"');
	});

	const hit = function (a, b) {
		return Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 2 && Math.min(a.right, b.right) - Math.max(a.left, b.left) > 2;
	};
	const inside = function (r, box) {
		return r.top < box.bottom && r.bottom > box.top;
	};

	texts.forEach(function (t) {
		const a = textBox(t);

		// fora da área que aparece (rolado), não conta
		if (!inside(a, { top: 0, bottom: innerHeight })) return;
		texts.concat(fields).forEach(function (o) {
			if (o === t || o.contains(t) || t.contains(o)) return;
			if (fields.indexOf(o) < 0 && texts.indexOf(o) < texts.indexOf(t)) return; // cada par de textos uma vez

			const b = fields.indexOf(o) >= 0 ? cut(o.getBoundingClientRect(), o) : textBox(o);

			if (hit(a, b)) out.push(name(t) + ' por cima de ' + name(o) + ': "' + t.textContent.trim().slice(0, 40) + '"');
		});
	});

	// o passo de ferramenta do tour: o balão flutua (fica de fora acima) e corta o que passa dele. no tamanho do
	// manifest, o texto e os botões aparecem inteiros: nada fora do balão, nada em reticências
	const card = document.querySelector('.tour-card');

	if (card && card.querySelector('.tour-lines') && innerWidth >= 1400) {
		const c = card.getBoundingClientRect();

		card.querySelectorAll('.tour-kicker, .tour-title, .tour-lines em, .tour-lines .tour-mouse, .tour-actions button').forEach(function (n) {
			const r = n.getBoundingClientRect();
			const fora = r.top < c.top + 0.5 || r.bottom > c.bottom - 0.5 || r.left < c.left || r.right > c.right;
			const reticencias = !n.ownerSVGElement && n.tagName !== 'svg' && getComputedStyle(n).overflowX === 'hidden' && n.scrollWidth > n.clientWidth;

			if (fora || reticencias) out.push(name(n) + (fora ? ' fora do balão do tour' : ' em reticências no tour') + ': "' + n.textContent.trim().slice(0, 40) + '"');
		});
	}

	return Array.from(new Set(out));
}

rodarTelas(async (page) => {
	await page.waitForTimeout(300);

	return page.evaluate(findOverlaps);
}, {
	css: '*, *::before, *::after { transition: none !important; animation: none !important; }',
	filtro: process.argv[2] ? new RegExp(process.argv[2]) : null,
	excecoes: EXCECOES,
	resumo: { achou: (n) => n + ' sobreposição(ões).', nada: 'nada sobreposto.' }
});
