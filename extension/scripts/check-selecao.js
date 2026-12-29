/*

---------------------------------------------------------------
> checagem do texto selecionado e da linha realçada (guia de UI)
---------------------------------------------------------------

Abre as janelas no navegador (modo de teste, mock-host.js), passa pelas telas de ui-states.js e, em cada campo de texto
(input e textarea), lê a cor do ::selection e confere que o realce aparece: o fundo da seleção tem de se destacar do
fundo do campo (contraste de pelo menos 1.3) e a letra selecionada tem de ler bem sobre ele (4.5). Sobre o degradê
(campos de letra clara ou escura da tinta --on-brand) o fundo do campo é cada ponta do degradê.

Nas listas (as sugestões, os seletores, os menus e os textos da busca), a linha com o mouse ou com a seta em cima: ela
ocupa a largura toda da lista, o realce aparece (contraste de pelo menos 1.15 com o fundo) e o texto em cima dele lê
bem (4.5).

Roda no tema claro, no escuro e num tema de cores claras (amarelo), como na lista "antes de enviar" do guia de UI.

  NODE_PATH=$(npm root -g) node extension/scripts/check-selecao.js

Sai com código 1 quando acha algum campo com a seleção que some, uma linha com o realce fraco ou cortado, ou quando uma tela não deu para medir.

*/

const { rodarTelas } = require('./ui-states');

const TEMAS = [
	['claro', { mode: 'light' }],
	['escuro', { mode: 'dark' }],
	['cores claras', { mode: 'light', accent: '#ffd75e', gradientStart: '#fff3b0', gradientEnd: '#ffc94a' }]
];

function medirSelecao(temas) {
	const num = (s) => (s.match(/[\d.]+/g) || []).map(Number);
	const lum = (c) => {
		const v = c.map((x) => {
			x /= 255;
			return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4);
		});

		return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
	};
	const contraste = (a, b) => {
		const x = lum(a);
		const y = lum(b);

		return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
	};
	const rgba = (s) => {
		const n = num(s);

		return { c: n.slice(0, 3), a: n.length > 3 ? n[3] : 1 };
	};
	const misturar = (f, base) => f.c.map((x, i) => x * f.a + base[i] * (1 - f.a));
	const css = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
	const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
	const fundoDe = (e) => {
		for (let n = e; n; n = n.parentElement) {
			const c = rgba(getComputedStyle(n).backgroundColor);

			if (c.a === 1) return c.c;
		}

		return [255, 255, 255];
	};
	const out = [];

	temas.forEach(function (t) {
		PAD_THEME.apply(Object.assign({}, PAD_THEME.defaults, t[1]));

		const tinta = css('--on-brand').split(/\s+/).map(Number);
		const pontas = ['--blue-400', '--blue-mid', '--blue-600'].map((n) => hex(css(n)));

		document.querySelectorAll('input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=color]), textarea').forEach(function (e) {
			const r = e.getBoundingClientRect();
			const cs = getComputedStyle(e);

			if (!r.width || cs.visibility === 'hidden') return;

			const sel = getComputedStyle(e, '::selection');
			const letra = num(sel.color).slice(0, 3);
			const cor = num(cs.color).slice(0, 3);
			const sobreDegrade = cor.every((x, i) => Math.abs(x - tinta[i]) < 2);
			const bases = sobreDegrade ? pontas : [fundoDe(e)];
			const nome = (e.id || e.className || e.tagName) + ' (' + t[0] + ')';

			bases.forEach(function (base) {
				const f = rgba(sel.backgroundColor);
				const fundo = misturar(f, base);

				if (contraste(fundo, base) < 1.3) out.push(nome + ': o realce da seleção se confunde com o fundo (' + contraste(fundo, base).toFixed(2) + ':1)');
				if (contraste(fundo, letra) < 4.5) out.push(nome + ': a letra selecionada lê mal sobre o realce (' + contraste(fundo, letra).toFixed(2) + ':1)');
			});
		});
	});

	return Array.from(new Set(out));
}

// as linhas das listas e a classe com que as setas marcam cada uma (os menus e a busca só têm o mouse)
const LINHAS = [['.combo-item', 'is-hover'], ['.tipo-chip', 'is-hover'], ['.dropdown-item', 'is-active'], ['.menu-popover button', ''], ['.comp-title', ''], ['.text-row', '']];

// a largura de cada linha e, da primeira linha de cada lista (e da escolhida), onde pôr o mouse
function acharLinhas(tipos) {
	const problemas = [];
	const linhas = [];
	const vistas = [];

	tipos.forEach(function (t) {
		document.querySelectorAll(t[0]).forEach(function (e) {
			if (!e.offsetWidth || e.disabled || getComputedStyle(e).visibility === 'hidden') return;

			const lista = e.parentElement;
			const cs = getComputedStyle(lista);
			const largura = lista.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
			const nome = t[0] + ' em ' + (lista.id || lista.className) + ' "' + e.textContent.trim().slice(0, 24) + '"';

			// os tipos ficam numa grade de três colunas (a largura é a da coluna); offsetWidth: sem a escala de um menu abrindo
			if (t[0] !== '.tipo-chip' && e.offsetWidth < largura - 1) problemas.push(nome + ': a linha não ocupa a lista toda (' + e.offsetWidth + ' de ' + Math.round(largura) + ' px)');

			const escolhida = e.matches('.is-on, .is-selected');

			if (vistas.some((v) => v.lista === lista && v.tipo === t[0] && v.escolhida === escolhida)) return;
			e.scrollIntoView({ block: 'nearest' });

			const p = e.getBoundingClientRect();
			const x = p.left + 6;
			const y = p.top + p.height / 2;

			if (!e.contains(document.elementFromPoint(x, y))) return; // coberta por outra coisa
			vistas.push({ lista: lista, tipo: t[0], escolhida: escolhida });
			e.setAttribute('data-linha', linhas.length);
			linhas.push({ x: x, y: y, nome: nome, classe: t[1] });
		});
	});

	return { problemas: problemas, linhas: linhas };
}

// o contraste do realce com o fundo da lista e o do pior texto da linha; null quando a lista fechou ou se redesenhou
function lerLinha(i) {
	const e = document.querySelector('[data-linha="' + i + '"]');

	if (!e) return null;

	const cor = (s) => (s.match(/[\d.]+/g) || []).map(Number);
	const lum = (c) => {
		const v = c.map((x) => (x / 255 <= 0.03928 ? x / 255 / 12.92 : Math.pow((x / 255 + 0.055) / 1.055, 2.4)));

		return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
	};
	const contraste = (a, b) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
	const fundo = (n) => {
		if (!n) return [255, 255, 255];

		const c = cor(getComputedStyle(n).backgroundColor);
		const a = c.length > 3 ? c[3] : 1;

		if (a === 1) return c;

		const base = fundo(n.parentElement);

		return base.map((x, k) => c[k] * a + x * (1 - a));
	};
	const textos = [];
	const andar = document.createTreeWalker(e, NodeFilter.SHOW_TEXT);

	while (andar.nextNode()) {
		const dono = andar.currentNode.parentElement;

		if (andar.currentNode.textContent.trim() && dono.getClientRects().length) textos.push({ k: contraste(cor(getComputedStyle(dono).color).slice(0, 3), fundo(dono)), quem: String(dono.className).split(' ')[0] });
	}
	textos.sort((a, b) => a.k - b.k);

	return { realce: contraste(fundo(e), fundo(e.parentElement)), texto: textos[0] };
}

async function medirRealce(page) {
	const achadas = await page.evaluate(acharLinhas, LINHAS);
	const problemas = achadas.problemas;

	for (const tema of TEMAS) {
		if (!achadas.linhas.length) break;
		await page.evaluate((t) => PAD_THEME.apply(Object.assign({}, PAD_THEME.defaults, t)), tema[1]);

		for (let i = 0; i < achadas.linhas.length; i++) {
			const linha = achadas.linhas[i];

			for (const modo of linha.classe ? ['mouse', 'setas'] : ['mouse']) {
				if (modo === 'mouse') {
					// a linha volta para a vista (a de outra lista rolou a caixa)
					const p = await page.evaluate((n) => {
						const e = document.querySelector('[data-linha="' + n + '"]');

						if (!e) return null;
						e.scrollIntoView({ block: 'nearest' });

						const r = e.getBoundingClientRect();

						return { x: r.left + 6, y: r.top + r.height / 2 };
					}, i);

					if (!p) continue;
					await page.mouse.move(p.x, p.y);
					await page.mouse.move(p.x + 2, p.y);
				} else {
					await page.mouse.move(1, 1);
					await page.evaluate((o) => {
						const e = document.querySelector('[data-linha="' + o.i + '"]');

						if (e) e.classList.add(o.classe);
					}, { i: i, classe: linha.classe });
				}

				const lido = await page.evaluate(lerLinha, i);

				if (modo === 'setas') await page.evaluate((o) => {
					const e = document.querySelector('[data-linha="' + o.i + '"]');

					if (e) e.classList.remove(o.classe);
				}, { i: i, classe: linha.classe });
				if (!lido) continue;

				const nome = linha.nome + ' (' + modo + ', ' + tema[0] + ')';

				if (lido.realce < 1.15) problemas.push(nome + ': o realce quase não aparece (' + lido.realce.toFixed(2) + ':1)');
				if (lido.texto && lido.texto.k < 4.5) problemas.push(nome + ': o texto ' + lido.texto.quem + ' lê mal sobre o realce (' + lido.texto.k.toFixed(2) + ':1)');
			}
		}
	}

	return problemas;
}

rodarTelas(async (page) => (await medirRealce(page)).concat(await page.evaluate(medirSelecao, TEMAS)), {
	css: '*, *::before, *::after { transition: none !important; }',
	resumo: { achou: (n) => n + ' problema(s) na seleção dos campos ou no realce das linhas.', nada: 'a seleção aparece em todos os campos e o realce, em todas as linhas.' }
});
