/*

---------------------------------------------------------------
> checagem dos cantos concêntricos (guia de UI)
---------------------------------------------------------------

Abre as janelas no navegador (modo de teste, mock-host.js), passa pelas telas de ui-states.js e confere cada
elemento arredondado que fica num canto de outro arredondado: o raio de fora tem de ser o raio de dentro + o
respiro entre os dois + a borda de fora. Lista cada par fora da conta, com o raio que o de fora deveria ter.

  NODE_PATH=$(npm root -g) node extension/scripts/check-corners.js [filtro do nome da tela, uma RegExp]

Conta como "arredondado" o que aparece: com fundo, borda ou contorno por dentro, e também os botões, abas e
linhas (o fundo deles aparece no hover ou no escolhido). Um elemento só "está no canto" quando o respiro é
pequeno (até 24 px) e quase igual nos dois lados do canto. Pílulas contam com o raio real (metade da altura).

Precisa do Playwright. Sai com código 1 quando acha algum canto fora da conta ou quando uma tela não deu para medir
(erro na página, passo que falhou: veja o rodarTelas, em ui-states.js).

*/

const { rodarTelas } = require('./ui-states');

const MAX_GAP = 24; // respiro máximo para contar como "no canto"
const SKEW = 3; // diferença máxima entre o respiro de cima e o do lado
const TOLERANCE = 2.5; // px de folga na conta
const SETTLE_MS = 3000; // a espera máxima pelas animações finitas

// as conhecidas: a tela → os trechos do problema (aparecem como "(conhecido)" e não falham). O ARQUIVISTA renomeando na janela
// mínima (480 × 420): a tabela mede 112 px, poucas linhas à vista, e o ícone dela cai a ~22 px da quina de baixo. não é um
// canto: a linha rola, e o corte é o da rolagem. com mais uma linha à vista (a janela maior) a conta some.
// e o × do aviso flutuante (.toast, em componentes.css), igual em todas as janelas: o raio do aviso (14) não é concêntrico
// com o do × (11 + 10 de respiro), e acertar muda o aviso do padeiro inteiro
const X_DO_AVISO = ['⊃ button.toast-close'];
const EXCECOES = {
	'configuração: exportada': X_DO_AVISO,
	'configuração: rascunho recuperado': X_DO_AVISO,
	'configuração: conflito': X_DO_AVISO,
	'configuração: salvar sem a rede': X_DO_AVISO,
	// a caixa da atração nova dentro da lista aberta (raio 12, a do campo): já era assim quando a tela entrou
	'criador: atração nova escolhida na lista': ['div#atr-picker.atr-picker.combo (raio 12.0) ⊃ div.atr-nova-box'],
	'criador: o tipo da atração nova aberto': ['div#atr-picker.atr-picker.combo (raio 12.0) ⊃ div.atr-nova-box'],
	'arquivista: renomeando, janela mínima': ['div.fl-table (raio 16.0) ⊃ span.fl-st.is-use'],
	// os cantos do balão do tour (passo da configuração) fora da conta: o balão tem raio 30 para a barra de 84 px, e o ícone
	// (raio 20) e os botões (raio 14) de dentro não acompanham. Entram num mockup novo do tour, ainda por propor: até lá,
	// ficam como exceção, sem mudar o desenho do balão. Ao refazer o balão, tire a exceção.
	'tour: configuração da equipe': ['div.tour-card (raio 30.0) ⊃ span.tour-step-icon', 'div.tour-card (raio 30.0) ⊃ button.tour-btn.is-option']
};

// roda na página: as animações param antes da medida (o tamanho e o raio de um elemento animado mudam a cada
// quadro, e a conta dava um resultado diferente a cada rodada): as finitas terminam (espera até maxMs; a que não
// termina vai para o fim) e as infinitas (o forno do carregando: bk-rise, bk-oven…) param no começo
async function settleAnimations(maxMs) {
	const all = document.getAnimations();
	const finite = all.filter(function (a) {
		return isFinite(a.effect && a.effect.getComputedTiming().endTime);
	});

	all.forEach(function (a) {
		if (finite.indexOf(a) >= 0) return;
		a.pause();
		a.currentTime = 0;
	});
	await Promise.race([
		Promise.all(finite.map(function (a) {
			return a.finished.catch(function () {});
		})),
		new Promise(function (ok) {
			setTimeout(ok, maxMs);
		})
	]);
	finite.forEach(function (a) {
		if (a.playState !== 'finished' && a.playState !== 'idle') a.finish();
	});
	await new Promise(function (ok) {
		requestAnimationFrame(function () {
			requestAnimationFrame(ok);
		});
	});
}

// roda na página: os pares de cantos fora da conta
function findCorners(opts) {
	const INTERACTIVE = 'button, summary, a, [role="tab"], .tree-row, .dropdown-item, .combo-item';

	// o raio de um canto (0: em cima à esquerda, 1: em cima à direita, 2: embaixo à esquerda, 3: embaixo à direita):
	// cada canto conta por si (ex: a gaveta da barra, com o lado do puxador redondo)
	const CORNERS = ['borderTopLeftRadius', 'borderTopRightRadius', 'borderBottomLeftRadius', 'borderBottomRightRadius'];

	// como o navegador desenha: raios que não cabem num lado encolhem todos na mesma proporção
	function radius(e, rect, corner) {
		const cs = getComputedStyle(e);
		const r = CORNERS.map(function (k) {
			return parseFloat(cs[k]) || 0;
		});
		const f = Math.min(1, rect.width / (r[0] + r[1] || 1), rect.width / (r[2] + r[3] || 1), rect.height / (r[0] + r[2] || 1), rect.height / (r[1] + r[3] || 1));

		return r[corner || 0] * f;
	}

	function rounded(e, rect) {
		return Math.max(radius(e, rect, 0), radius(e, rect, 1), radius(e, rect, 2), radius(e, rect, 3));
	}

	function shows(e) {
		const cs = getComputedStyle(e);
		const border = parseFloat(cs.borderTopWidth) > 0 && !/rgba\(0, 0, 0, 0\)/.test(cs.borderTopColor) && cs.borderTopStyle !== 'none';
		const fill = !/rgba\(0, 0, 0, 0\)/.test(cs.backgroundColor) || cs.backgroundImage !== 'none';

		return border || fill || /inset/.test(cs.boxShadow) || e.matches(INTERACTIVE);
	}

	function visible(e) {
		const cs = getComputedStyle(e);

		return e.getClientRects().length && cs.visibility !== 'hidden' && parseFloat(cs.opacity) > 0;
	}

	function name(e) {
		const cls = String(e.className && e.className.baseVal !== undefined ? e.className.baseVal : e.className).trim().split(/\s+/).slice(0, 2).join('.');

		return e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + (cls ? '.' + cls : '');
	}

	const out = [];

	document.querySelectorAll('body *').forEach(function (e) {
		if (e instanceof SVGElement || !visible(e)) return;

		const er = e.getBoundingClientRect();

		if (er.width < 16 || er.height < 16) return;

		if (rounded(e, er) < 3 || !shows(e)) return;

		// o primeiro de fora que também aparece arredondado
		let a = e.parentElement;

		while (a && a !== document.body) {
			const ar0 = a.getBoundingClientRect();

			if (rounded(a, ar0) >= 3 && shows(a)) break;
			a = a.parentElement;
		}

		if (!a || a === document.body) return;

		const ar = a.getBoundingClientRect();
		const corners = [
			[er.left - ar.left, er.top - ar.top],
			[ar.right - er.right, er.top - ar.top],
			[er.left - ar.left, ar.bottom - er.bottom],
			[ar.right - er.right, ar.bottom - er.bottom]
		];

		for (let i = 0; i < corners.length; i++) {
			const dx = corners[i][0];
			const dy = corners[i][1];

			if (dx < 0 || dy < 0 || dx > opts.maxGap || dy > opts.maxGap || Math.abs(dx - dy) > opts.skew) continue;

			const r = radius(e, er, i);
			const R = radius(a, ar, i);

			if (r < 3 && R < 3) continue;

			const want = r + (dx + dy) / 2;

			if (Math.abs(R - want) > opts.tolerance) {
				out.push(name(a) + ' (raio ' + R.toFixed(1) + ') ⊃ ' + name(e) + ' (raio ' + r.toFixed(1) + ', respiro ' + ((dx + dy) / 2).toFixed(1) + ') → o de fora pede ' + want.toFixed(1));
				break;
			}
		}
	});

	return Array.from(new Set(out));
}

rodarTelas(async (page) => {
	await page.evaluate(settleAnimations, SETTLE_MS);

	return page.evaluate(findCorners, { maxGap: MAX_GAP, skew: SKEW, tolerance: TOLERANCE });
}, {
	css: '*, *::before, *::after { transition: none !important; animation-duration: 0s !important; }',
	excecoes: EXCECOES,
	filtro: process.argv[2] ? new RegExp(process.argv[2]) : null,
	resumo: { achou: (n) => n + ' canto(s) fora da conta.', nada: 'todos os cantos concêntricos.' }
});
