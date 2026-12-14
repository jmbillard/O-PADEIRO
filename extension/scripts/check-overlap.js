/*

---------------------------------------------------------------
> checagem da sobreposição: nada passa por cima de nada (guia de UI)
---------------------------------------------------------------

Abre as janelas no navegador (modo de teste, mock-host.js), passa pelas telas de ui-states.js e lista:
- o texto que vaza da caixa dele (a caixa encolheu ou tem altura fixa, e o texto passa por cima do que vem embaixo);
- o texto que fica por cima de outro texto ou de um campo (um aviso posicionado fora do fluxo, em cima do campo).

  NODE_PATH=$(npm root -g) node extension/scripts/check-overlap.js [filtro do nome da tela]

Sem filtro, confere as telas d'O PROJETISTA ("projeto: …"). As outras janelas ainda acusam casos a conferir (o
criador e o arquivista, com "." no filtro): quando forem resolvidos, o padrão passa a ser todas as telas.

Fica de fora o que flutua por cima de propósito: o rodapé grudado no fim da tela que rola (o que passa atrás dele
some no degradê), menus, dicas e listas abertas por cima (position fixed ou absolute com z-index). Sai com código 1
quando acha alguma sobreposição.

*/

const { chromium } = require('playwright');
const { CLIENT, CHECKS, windowSize, prepareContext } = require('./ui-states');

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
	// a caixa do texto, sem o que ela corta (overflow hidden) nem o que está fora da janela
	const textBox = function (n) {
		const range = document.createRange();

		range.selectNodeContents(n);

		const r = range.getBoundingClientRect();
		const box = { top: r.top, bottom: r.bottom, left: r.left, right: r.right };

		// o que a caixa (ou uma de cima) corta não aparece: o caminho cortado pelo começo não está por baixo do rótulo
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

			const b = fields.indexOf(o) >= 0 ? o.getBoundingClientRect() : textBox(o);

			if (hit(a, b)) out.push(name(t) + ' por cima de ' + name(o) + ': "' + t.textContent.trim().slice(0, 40) + '"');
		});
	});

	return Array.from(new Set(out));
}

(async () => {
	const browser = await chromium.launch();
	const context = await browser.newContext({ viewport: { width: 1100, height: 1000 } });
	const filter = new RegExp(process.argv[2] || '^projeto');
	let found = 0;

	await prepareContext(context);

	for (const [name, url, prepare] of CHECKS.filter((c) => filter.test(c[0]))) {
		const page = await context.newPage();
		const errors = [];

		page.on('pageerror', (err) => errors.push(err.message));
		await page.setViewportSize(windowSize(url)); // o tamanho padrão da janela (manifest)
		await page.goto(CLIENT + url);
		await page.waitForTimeout(1500);
		await page.addStyleTag({ content: '*, *::before, *::after { transition: none !important; animation: none !important; }' });

		try {
			if (prepare) await prepare(page);
		} catch (err) {
			errors.push('passo: ' + err.message.split('\n')[0]);
		}
		await page.waitForTimeout(300);

		const overlaps = await page.evaluate(findOverlaps);

		found += overlaps.length;
		console.log((overlaps.length ? '✗ ' : '✓ ') + name + (overlaps.length ? '\n  ' + overlaps.join('\n  ') : ''));
		if (errors.length) console.log('  ! ' + errors.join('\n  ! '));
		await page.close();
	}

	await browser.close();
	console.log(found ? '\n' + found + ' sobreposição(ões).' : '\nnada sobreposto.');
	process.exit(found ? 1 : 0);
})();
