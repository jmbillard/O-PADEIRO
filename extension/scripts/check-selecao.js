/*

---------------------------------------------------------------
> checagem do texto selecionado e da linha realçada (guia de UI)
---------------------------------------------------------------

Abre as janelas no navegador (modo de teste, mock-host.js), passa pelas telas de ui-states.js e, em cada campo de texto
(input e textarea), lê a cor do ::selection e confere que o realce aparece: o fundo da seleção tem de se destacar do
fundo do campo (contraste de pelo menos 1.3) e a letra selecionada tem de ler bem sobre ele (4.5). Sobre o degradê
(campos de letra clara ou escura da tinta --on-brand) o fundo do campo é cada ponta do degradê.

Nas listas (as sugestões, os seletores, os menus, os textos da busca, o JÁ NA PASTA e o menu da praça do PROMeiro), a
linha com o mouse ou com a seta em cima: ela ocupa a largura toda da lista, o realce aparece (contraste de pelo menos 1.15
com o fundo), muda a linha como ela estava parada (a do card é amarela, a escolhida tem fundo) e o texto em cima dele lê bem (4.5). A escolhida se
distingue de uma linha comum com o realce por algo além do fundo e da cor do texto: um ✓, um contorno ou o peso da letra.

O vidro dentro da caixa opaca: o que o CSS pinta com a tinta do degradê (--on-brand: textos, campos, botões, ícones)
some quando cai numa caixa de fundo cheio (a lista da atração aberta sobre o degradê). Em cada elemento assim, parado, com o
mouse e com o foco: o texto e o que aparece no campo vazio leem (4.5), o ícone também (3), e o contorno do controle se
separa da caixa (1.1).

Roda no tema claro, no escuro e num tema de cores claras (amarelo), como na lista "antes de enviar" do guia de UI.

  NODE_PATH=$(npm root -g) node extension/scripts/check-selecao.js

Sai com código 1 quando acha algum campo com a seleção que some, uma linha com o realce fraco ou cortado, um controle do vidro que some na caixa
opaca, ou quando uma tela não deu para medir.

*/

const fs = require('fs');
const path = require('path');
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
const LINHAS = [['.combo-item', 'is-hover'], ['.tipo-chip', 'is-hover'], ['.dropdown-item', 'is-active'], ['.menu-popover button', ''], ['.comp-title', ''], ['.text-row', ''], ['.wz-file', ''], ['.pr-menu-item', '']];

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

			const escolhida = e.matches('.is-on, .is-selected, [aria-checked="true"]');
			const jeito = t[0] + (escolhida ? ' escolhida' : '') + (e.matches('.is-card') ? ' do card' : '');

			if (vistas.some((v) => v.lista === lista && v.jeito === jeito)) return;
			e.scrollIntoView({ block: 'nearest' });

			const p = e.getBoundingClientRect();
			const x = p.left + 6;
			const y = p.top + p.height / 2;

			if (!e.contains(document.elementFromPoint(x, y))) return; // coberta por outra coisa
			vistas.push({ lista: lista, jeito: jeito });
			e.setAttribute('data-linha', linhas.length);
			linhas.push({ nome: nome, classe: t[1], escolhida: escolhida, lista: vistas.findIndex((v) => v.lista === lista) });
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

		const cs = getComputedStyle(n);
		const c = cor(cs.backgroundColor);
		const a = c.length > 3 ? c[3] : 1;
		const cheio = a === 1 ? c : fundo(n.parentElement).map((x, k) => c[k] * a + x * (1 - a));
		// o véu por cima do fundo da linha: um degradê de uma cor só
		const veu = /^linear-gradient\((rgba?\([^)]*\)), \1\)$/.exec(cs.backgroundImage);
		const v = veu ? cor(veu[1]) : null;

		return v ? cheio.map((x, k) => v[k] * (v.length > 3 ? v[3] : 1) + x * (1 - (v.length > 3 ? v[3] : 1))) : cheio;
	};
	const textos = [];
	const andar = document.createTreeWalker(e, NodeFilter.SHOW_TEXT);

	while (andar.nextNode()) {
		const dono = andar.currentNode.parentElement;

		if (andar.currentNode.textContent.trim() && dono.getClientRects().length) textos.push({ k: contraste(cor(getComputedStyle(dono).color).slice(0, 3), fundo(dono)), quem: String(dono.className).split(' ')[0] });
	}
	textos.sort((a, b) => a.k - b.k);

	// o que marca a escolhida além do fundo e da cor do texto (um contorno transparente não conta)
	const cs = getComputedStyle(e);
	const marca = [getComputedStyle(e, '::after').content, parseFloat(cs.borderTopWidth) ? cs.borderTopColor : '', cs.boxShadow, cs.fontWeight].join(' | ');

	return { realce: contraste(fundo(e), fundo(e.parentElement)), cores: fundo(e).concat(cor(cs.color).slice(0, 3)), acesa: e.matches('.is-hover, .is-active'), marca: marca, texto: textos[0] };
}

async function medirRealce(page) {
	const achadas = await page.evaluate(acharLinhas, LINHAS);
	const problemas = achadas.problemas;

	for (const tema of TEMAS) {
		if (!achadas.linhas.length) break;
		await page.evaluate((t) => PAD_THEME.apply(Object.assign({}, PAD_THEME.defaults, t)), tema[1]);

		const comuns = {}; // a marca de uma linha comum, por lista e modo
		const escolhidas = [];

		for (let i = 0; i < achadas.linhas.length; i++) {
			const linha = achadas.linhas[i];

			await page.mouse.move(1, 1);

			const parada = await page.evaluate(lerLinha, i);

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

				const onde = linha.lista + ' ' + modo;

				if (linha.escolhida) escolhidas.push({ onde: onde, marca: lido.marca, nome: nome });
				else comuns[onde] = lido.marca;
				if (parada && !parada.acesa && Math.max(...lido.cores.map((x, k) => Math.abs(x - parada.cores[k]))) < 6) problemas.push(nome + ': nada muda com o realce');
				if (lido.realce < 1.15) problemas.push(nome + ': o realce quase não aparece (' + lido.realce.toFixed(2) + ':1)');
				if (lido.texto && lido.texto.k < 4.5) problemas.push(nome + ': o texto ' + lido.texto.quem + ' lê mal sobre o realce (' + lido.texto.k.toFixed(2) + ':1)');
			}
		}
		escolhidas.forEach((e) => {
			if (comuns[e.onde] === e.marca) problemas.push(e.nome + ': a escolhida fica igual a uma linha comum');
		});
	}

	return problemas;
}

// os seletores das regras que usam a tinta do degradê, sem os estados (:hover, :focus, o menu aberto) e sem o ::after e cia
// (o CSS é lido do disco: a página aberta por file:// não deixa ler as próprias regras)
const CSS = path.join(__dirname, '..', 'client', 'css');
const DO_VIDRO = Array.from(new Set([].concat(...fs.readdirSync(CSS).filter((f) => /\.css$/.test(f)).map((f) => {
	const texto = fs.readFileSync(path.join(CSS, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

	// fora: a regra que só passa a tinta adiante, numa variável (--selecao-fundo), e a da barra de rolagem
	return [].concat(...(texto.match(/[^{}]+\{[^{}]*on-brand[^{}]*\}/g) || []).filter((regra) => !/scrollbar/.test(regra) && /[{;]\s*[a-z][\w-]*:[^;}]*on-brand/.test(regra)).map((regra) => regra.slice(0, regra.indexOf('{')).split(/,(?![^(]*\))/).map((q) => q
		.replace(/::[\w-]+/g, '').replace(/:not\(:[\w-]+\)|:(hover|active|focus-visible|focus-within|focus|disabled|checked)\b|\[aria-expanded="true"\]/g, '').trim())));
})))).filter((q) => q && !/^(:root|html|body|\d|from|to)/.test(q));

// o que o vidro pinta e está numa caixa opaca. i: null, só marca (data-vidro) e conta; senão, mede o de número i
function lerVidro(o) {
	const cor = (s) => (s.match(/[\d.]+/g) || []).map(Number);
	const lum = (c) => {
		const v = c.map((x) => (x / 255 <= 0.03928 ? x / 255 / 12.92 : Math.pow((x / 255 + 0.055) / 1.055, 2.4)));

		return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
	};
	const contraste = (a, b) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
	const alfa = (c) => (c.length > 3 ? c[3] : 1);
	const misturar = (c, base, op) => base.map((x, k) => c[k] * alfa(c) * op + x * (1 - alfa(c) * op));
	// o fundo atrás de n; null: é o degradê (o lugar do vidro)
	const fundo = (n) => {
		if (!n) return null;

		const cs = getComputedStyle(n);
		const c = cor(cs.backgroundColor);
		if (/gradient|url/.test(cs.backgroundImage)) return null;
		if (alfa(c) === 1) return c;

		const base = fundo(n.parentElement);

		return base && misturar(c, base, 1);
	};
	const tinta = cor(getComputedStyle(document.documentElement).getPropertyValue('--on-brand'));
	const eTinta = (c) => c.slice(0, 3).every((x, k) => Math.abs(x - tinta[k]) < 2);
	const some = (n) => !n.getClientRects().length || getComputedStyle(n).visibility === 'hidden' || !n.offsetParent && getComputedStyle(n).position !== 'fixed' && !(n instanceof SVGElement);

	if (o.i === null) {
		document.querySelectorAll('[data-vidro]').forEach((e) => e.removeAttribute('data-vidro'));

		const temTexto = (e) => Array.from(e.childNodes).some((n) => n.nodeType === 3 && n.textContent.trim());
		let n = 0;

		// os do vidro e os que só herdam a tinta
		document.querySelectorAll('body *').forEach((e) => {
			if (some(e) || e.disabled || e.closest('svg') !== null && e.tagName !== 'svg') return;
			if (!(e.matches(o.seletores) || temTexto(e) && eTinta(cor(getComputedStyle(e).color))) || !fundo(e.parentElement)) return;
			e.setAttribute('data-vidro', n++);
		});

		return n;
	}

	const e = document.querySelector('[data-vidro="' + o.i + '"]');

	if (!e || some(e)) return null;

	const nome = e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + (typeof e.className === 'string' && e.className ? '.' + e.className.trim().split(/\s+/).join('.') : '') + ' "' + (e.textContent || e.placeholder || '').replace(/\s+/g, ' ').trim().slice(0, 20) + '"';
	const out = { nome: nome, controle: e.matches('button, input, textarea, select, [tabindex]'), medidas: {}, problemas: [] };
	// só falha o que ainda está com a tinta: as outras cores (a de um tipo de arquivo, por exemplo) são de quem as escolheu
	const pedir = (o_que, k, min, c) => {
		out.medidas[o_que] = Math.min(k, out.medidas[o_que] || 99);
		if (k < min && eTinta(c)) out.problemas.push(o_que + ' ' + k.toFixed(2) + ':1');
	};
	// a tinta num selo ou num botão de cor própria (o tipo do arquivo, o número do PROMeiro) é o par dela: só não pode sumir
	const folha = ['--surface', '--surface-soft', '--surface-muted', '--blue-50'].map((n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim()).map((h) => [1, 3, 5].map((k) => parseInt(h.slice(k, k + 2), 16)));
	const minimo = (base, min) => (folha.some((f) => contraste(f, base) < 1.3) ? min : 1.5);
	const cs = getComputedStyle(e);
	const caixa = fundo(e.parentElement);
	const dentro = fundo(e);

	if (!dentro) return null; // um botão com o degradê próprio

	const andar = document.createTreeWalker(e, NodeFilter.SHOW_TEXT);

	while (andar.nextNode()) {
		const dono = andar.currentNode.parentElement;
		const base = fundo(dono);

		if (!base || !andar.currentNode.textContent.trim() || some(dono)) continue;

		const c = cor(getComputedStyle(dono).color);

		pedir('texto', contraste(misturar(c, base, 1), base), minimo(base, 4.5), c);
	}
	if (e.matches('input, textarea')) {
		pedir('texto', contraste(misturar(cor(cs.color), dentro, 1), dentro), 4.5, cor(cs.color));
		if (e.placeholder) pedir('campo vazio', contraste(misturar(cor(getComputedStyle(e, '::placeholder').color), dentro, 1), dentro), 4.5, cor(getComputedStyle(e, '::placeholder').color));
	}

	// os ícones: os de dentro e o do campo; e a setinha do seletor
	Array.from(e.tagName === 'svg' ? [e] : e.querySelectorAll('svg')).concat(Array.from(e.parentElement.children).filter((x) => x !== e && x.matches('.field-icon') && e.matches('input'))).forEach((svg) => {
		const s = getComputedStyle(svg);
		const c = s.stroke !== 'none' ? s.stroke : s.fill;
		const base = svg.matches('.field-icon') ? dentro : fundo(svg);

		if (base && !some(svg) && /rgb/.test(c)) pedir('ícone', contraste(misturar(cor(c), base, Number(s.opacity)), base), minimo(base, 3), cor(c));
	});
	if (e.matches('.dropdown-trigger') && e.closest('.select')) pedir('setinha', contraste(misturar(cor(getComputedStyle(e.closest('.select'), '::after').borderRightColor), dentro, 1), dentro), 3, cor(getComputedStyle(e.closest('.select'), '::after').borderRightColor));

	// a busca da lista aberta não tem contorno próprio: o da caixa vale para os dois
	if (e.matches('input, textarea, .dropdown-trigger') && !e.closest('.combo.is-open .combo-field')) pedir('contorno', Math.max(contraste(dentro, caixa), contraste(misturar(cor(cs.borderTopColor), dentro, 1), caixa)), 1.1, cor(cs.borderTopColor));

	return out;
}

async function medirVidro(page) {
	const problemas = [];

	for (const tema of TEMAS) {
		await page.evaluate((t) => PAD_THEME.apply(Object.assign({}, PAD_THEME.defaults, t)), tema[1]);
		await page.mouse.move(1, 1);

		const quantos = await page.evaluate(lerVidro, { i: null, seletores: DO_VIDRO.join(', ') });

		for (let i = 0; i < quantos; i++) {
			for (const modo of ['parado', 'mouse', 'foco']) {
				const e = page.locator('[data-vidro="' + i + '"]');

				if (modo === 'mouse') {
					const r = await e.boundingBox().catch(() => null);

					if (!r) break;
					await page.mouse.move(r.x + r.width / 2, r.y + r.height / 2);
				}
				if (modo === 'foco') {
					// sem o focus(): abriria e fecharia as listas. o CDP finge o estado
					await fingirFoco(page, i, true);
				}

				const lido = await page.evaluate(lerVidro, { i: i });

				if (modo === 'mouse') await page.mouse.move(1, 1);
				if (modo === 'foco') await fingirFoco(page, i, false);
				if (!lido) break;
				if (process.env.MEDIDAS) console.log('    ' + [tema[0], modo, lido.nome, JSON.stringify(lido.medidas, (k, v) => (typeof v === 'number' ? Number(v.toFixed(2)) : v))].join(' | '));
				lido.problemas.forEach((p) => problemas.push(lido.nome + ' (' + modo + ', ' + tema[0] + '): na caixa opaca, com as cores do vidro: ' + p));
				if (!lido.controle) break;
			}
		}
	}

	return problemas;
}

const sessoes = new WeakMap();

async function fingirFoco(page, i, ligado) {
	if (!sessoes.has(page)) {
		const nova = await page.context().newCDPSession(page);

		await nova.send('DOM.enable');
		await nova.send('CSS.enable');
		sessoes.set(page, nova);
	}

	const cdp = sessoes.get(page);
	const { root } = await cdp.send('DOM.getDocument', { depth: 0 });
	const { nodeId } = await cdp.send('DOM.querySelector', { nodeId: root.nodeId, selector: '[data-vidro="' + i + '"]' });

	if (nodeId) await cdp.send('CSS.forcePseudoState', { nodeId: nodeId, forcedPseudoClasses: ligado ? ['focus', 'focus-visible'] : [] });
}

rodarTelas(async (page) => (await medirRealce(page)).concat(await medirVidro(page), await page.evaluate(medirSelecao, TEMAS)), {
	css: '*, *::before, *::after { transition: none !important; }',
	resumo: { achou: (n) => n + ' problema(s) na seleção dos campos ou no realce das linhas.', nada: 'a seleção aparece em todos os campos e o realce, em todas as linhas.' }
});
