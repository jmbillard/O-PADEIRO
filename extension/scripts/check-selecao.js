/*

---------------------------------------------------------------
> checagem do texto selecionado (guia de UI)
---------------------------------------------------------------

Abre as janelas no navegador (modo de teste, mock-host.js), passa pelas telas de ui-states.js e, em cada campo de texto
(input e textarea), lê a cor do ::selection e confere que o realce aparece: o fundo da seleção tem de se destacar do
fundo do campo (contraste de pelo menos 1.3) e a letra selecionada tem de ler bem sobre ele (4.5). Sobre o degradê
(campos de letra clara ou escura da tinta --on-brand) o fundo do campo é cada ponta do degradê.
Roda no tema claro, no escuro e num tema de cores claras (amarelo), como na lista "antes de enviar" do guia de UI.

  NODE_PATH=$(npm root -g) node extension/scripts/check-selecao.js

Sai com código 1 quando acha algum campo com a seleção que some ou quando uma tela não deu para medir.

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

rodarTelas((page) => page.evaluate(medirSelecao, TEMAS), {
	css: '*, *::before, *::after { transition: none !important; }',
	resumo: { achou: (n) => n + ' campo(s) com a seleção que some.', nada: 'a seleção aparece em todos os campos.' }
});
