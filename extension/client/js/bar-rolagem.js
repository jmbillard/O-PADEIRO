/*

---------------------------------------------------------------
> A BARRA QUE NÃO CABE: a seta na ponta que tem mais
---------------------------------------------------------------

A barra rola no sentido dela (deitada, de lado; em pé, para baixo) e não mostrava que rola: o botão do fim ficava
cortado e os outros sumiam sem aviso. Aqui, onde algo não cabe:

  - o que sai da tela some num degradê (css: body.tem-mais-ini / body.tem-mais-fim);
  - a seta na ponta que tem mais (#bar-rolar-ini e #bar-rolar-fim, do bar.html) rola a barra uma página; chegando ao
    fim, a seta passa para o começo. em pé, as setas ficam embaixo (o que falta) e em cima (o que passou);
  - a roda do mouse rola a barra deitada (em pé, o navegador já rola);
  - Tab até um botão fora da tela rola até ele (o navegador faz isso): as setas acompanham pelo evento de rolagem.

Cabendo tudo, nenhuma seta e nenhum degradê. As contas, na ordem:

  1. apertar: deitada e sem caber, os espaços da barra encolhem (body.aperto-1, depois aperto-2) antes de pôr a seta. quem
     decide é a medida, não a largura da janela: se cabe apertada a 894 px, cabe a 920 (a largura em que cabe é monotônica);
  2. o que falta de cada lado (h) só vira seta com mais de LIMIAR px escondidos: um corte de uns pixels não pede seta;
  3. o tamanho e o número de setas dependem do espaço (L, no sentido da barra) e do menor botão (R): sempre sobra um botão
     inteiro. as duas setas só se couberem; senão, a da frente, e no fim a de volta. em espaço apertado a seta é menor;
  4. o degradê tem a medida da seta (--ini-v / --fim-v: a faixa apagada, que também não recebe clique) e o resto do espaço
     (--ini-g / --fim-g: o degradê, nunca mais comprido que o que falta). o foco do teclado respeita a mesma margem
     (scroll-padding), e durante o tour não há degradê nem seta.

*/

(function () {
	'use strict';

	var bar = document.getElementById('bar');
	var ini = document.getElementById('bar-rolar-ini');
	var fim = document.getElementById('bar-rolar-fim');
	var raf = 0;
	var quieto = 0; // enquanto uma gaveta abre ou fecha, o aperto espera (o conteúdo muda de tamanho no meio do movimento)
	var espera = 0;
	var propria = false; // o resize que nós mesmos mandamos
	var leve = false;

	// o que falta (px escondidos) para a seta aparecer; o espaço do degradê; a seta cheia e a compacta (tamanho e margem)
	var LIMIAR = 24;
	var DEGRADE = 46;
	var MINIMO = 8;
	var CHEIA = { s: 34, m: 8 };
	var COMPACTA = { s: 26, m: 3 };

	if (!bar || !ini || !fim) return;

	function vertical() {
		return window.matchMedia('(max-aspect-ratio: 1/1)').matches;
	}

	function pos() {
		return vertical() ? bar.scrollTop : bar.scrollLeft;
	}

	function max() {
		return vertical() ? bar.scrollHeight - bar.clientHeight : bar.scrollWidth - bar.clientWidth;
	}

	// a faixa apagada de uma seta: a margem, a seta e a folga (4 px; nenhuma na compacta, que vive de espaço contado)
	function vazioDe(t) {
		return t.m + t.s + (t === CHEIA ? 4 : 0);
	}

	// o menor botão da barra, no sentido dela (o que tem de sobrar inteiro)
	function menorBotao(v) {
		var btns = bar.querySelectorAll('.bar-btn');

		for (var i = 0; i < btns.length; i++) {
			var r = btns[i].getBoundingClientRect();
			var n = v ? r.height : r.width;

			if (n > 0) return Math.round(n);
		}

		return v ? 38 : 78;
	}

	// 1. o aperto: do menor ao maior, o primeiro que faz caber (nenhum cabendo, o maior). só deitada, e só quando o
	// tamanho muda (não a cada rolagem). as gavetas medem o botão mais largo ao ouvir o resize (bar.js): cada aperto
	// testado manda esse aviso (só para o bar.js: o nosso próprio resize ignora o que é nosso), senão a conta de um
	// aperto usaria a largura dos botões do outro
	function apertar(v) {
		var quer = 0;

		if (!v && (Date.now() < quieto || document.querySelector('.bar-drawer.is-open'))) return;

		if (!v) {
			for (quer = 0; quer < 2; quer++) {
				definirNivel(quer);
				if (max() <= 1) break;
			}
		}

		definirNivel(quer);
	}

	function nivelAtual() {
		var c = document.body.classList;

		return c.contains('aperto-2') ? 2 : c.contains('aperto-1') ? 1 : 0;
	}

	function definirNivel(n) {
		if (nivelAtual() === n) return;

		document.body.classList.toggle('aperto-1', n === 1);
		document.body.classList.toggle('aperto-2', n === 2);
		propria = true;
		window.dispatchEvent(new Event('resize'));
		propria = false;
	}

	// 3. quantas setas, de que tamanho e que degradê, para o espaço L e o botão R
	function planejar(v, L, hIni, hFim, R) {
		var quer = { ini: hIni > LIMIAR, fim: hFim > LIMIAR };
		var tam = CHEIA;
		var n = (quer.ini ? 1 : 0) + (quer.fim ? 1 : 0);
		var mostra = { ini: quer.ini, fim: quer.fim };

		// k setas de tamanho t: cada uma com a faixa apagada e o menor degradê, e ainda um botão inteiro
		function cabe(t, k) {
			return L >= k * (vazioDe(t) + MINIMO) + R;
		}

		if (n === 2) {
			if (cabe(CHEIA, 2)) tam = CHEIA;
			else if (cabe(COMPACTA, 2)) tam = COMPACTA;
			else {
				// só a da frente; no fim da barra, a de volta
				mostra = { ini: false, fim: true };
				n = 1;
				tam = cabe(CHEIA, 1) ? CHEIA : COMPACTA;
			}
		} else if (n === 1) {
			tam = cabe(CHEIA, 1) ? CHEIA : COMPACTA;
		}

		var vazio = vazioDe(tam);
		// o degradê deixa, quando dá, a parte limpa de dois botões (assim, em qualquer posição da rolagem há um inteiro)
		var grad = n ? Math.max(MINIMO, Math.min(DEGRADE, (L - 2 * R - 10) / n - vazio)) : 0;

		return {
			mostra: mostra,
			tam: tam,
			ini: { v: mostra.ini ? vazio : 0, g: mostra.ini ? Math.min(grad, hIni) : 0 },
			fim: { v: mostra.fim ? vazio : 0, g: mostra.fim ? Math.min(grad, hFim) : 0 }
		};
	}

	function medir() {
		raf = 0;

		var v = vertical();

		if (!leve) apertar(v);
		leve = true;

		var L = v ? bar.clientHeight : bar.clientWidth;
		var p = pos();
		var plano = planejar(v, L, p, max() - p, menorBotao(v));
		var st = document.body.style;

		ini.hidden = !plano.mostra.ini;
		fim.hidden = !plano.mostra.fim;
		document.body.classList.toggle('tem-mais-ini', plano.mostra.ini);
		document.body.classList.toggle('tem-mais-fim', plano.mostra.fim);
		st.setProperty('--seta', plano.tam.s + 'px');
		st.setProperty('--margem', plano.tam.m + 'px');
		st.setProperty('--ini-v', plano.ini.v + 'px');
		st.setProperty('--ini-g', Math.round(plano.ini.g) + 'px');
		st.setProperty('--fim-v', plano.fim.v + 'px');
		st.setProperty('--fim-g', Math.round(plano.fim.g) + 'px');
	}

	// o foco do teclado nunca fica na faixa apagada nem no degradê: o botão focado rola até a parte limpa da barra. o
	// navegador só rola até ele aparecer, e aparecer no degradê não basta; e a parte limpa muda com a posição (a 24 px do
	// fim não há degradê), então a conta procura, da posição de agora para fora, a mais próxima em que ele cabe limpo
	bar.addEventListener('focusin', function (e) {
		if (document.body.classList.contains('is-touring') || !bar.contains(e.target)) return;

		var v = vertical();
		var r = e.target.getBoundingClientRect();
		var L = v ? bar.clientHeight : bar.clientWidth;
		var R = menorBotao(v);
		var p0 = pos();
		var teto = max();
		var a0 = (v ? r.top : r.left) + p0; // onde ele está no conteúdo (sem a rolagem)
		var tam = v ? r.height : r.width;

		for (var d = 0; d <= teto; d += 2) {
			for (var lado = 0; lado < 2; lado++) {
				var q = p0 + (lado ? -d : d);

				if (q < 0 || q > teto || (lado && !d)) continue;

				var plano = planejar(v, L, q, teto - q, R);
				var a = a0 - q;

				if (a >= plano.ini.v + plano.ini.g - 0.5 && a + tam <= L - plano.fim.v - plano.fim.g + 0.5) {
					if (q !== p0) bar.scrollTo(v ? { top: q, behavior: 'auto' } : { left: q, behavior: 'auto' });

					return;
				}
			}
		}
	});

	// leve: só rolou (as setas e o degradê); o resto (o aperto) só quando o tamanho muda
	function agendar(rolou) {
		if (rolou !== true) leve = false;
		if (!raf) raf = requestAnimationFrame(medir);
	}

	// uma gaveta abrindo ou fechando muda o tamanho do conteúdo no meio do movimento: o aperto só muda depois dela
	function esperar() {
		quieto = Date.now() + 700;
		clearTimeout(espera);
		espera = setTimeout(function () {
			agendar();
		}, 750);
	}

	// uma página: 80% do que se vê (o resto, o degradê e a seta, fica à vista no lugar de onde veio)
	function rolar(sentido) {
		var v = vertical();
		var passo = Math.max(120, Math.round((v ? bar.clientHeight : bar.clientWidth) * 0.8)) * sentido;
		var suave = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
		var alvo = Math.max(0, Math.min(max(), pos() + passo));

		if (bar.scrollTo) bar.scrollTo(v ? { top: alvo, behavior: suave ? 'smooth' : 'auto' } : { left: alvo, behavior: suave ? 'smooth' : 'auto' });
		else if (v) bar.scrollTop = alvo;
		else bar.scrollLeft = alvo;
	}

	ini.addEventListener('click', function () {
		rolar(-1);
	});
	fim.addEventListener('click', function () {
		rolar(1);
	});

	// a roda comum (vertical) rola a barra deitada; em pé, o navegador rola quando o mouse está na barra: a faixa apagada
	// (que não recebe clique) fica fora dela, então a roda é tratada aqui nos dois sentidos. o que já é de lado
	// (touchpad) o navegador cuida
	document.addEventListener('wheel', function (e) {
		if (!bar.contains(e.target) && e.target !== document.body) return;
		if (max() <= 1 || Math.abs(e.deltaX) >= Math.abs(e.deltaY)) return;

		var d = e.deltaY * (e.deltaMode === 1 ? 16 : 1);

		if (vertical()) {
			if (e.target === document.body) bar.scrollTop += d;
		} else bar.scrollLeft += d;
	}, { passive: true });

	bar.addEventListener('scroll', function () {
		agendar(true);
	}, { passive: true });
	window.addEventListener('resize', function () {
		if (!propria) agendar();
	});
	document.addEventListener('click', esperar, true);
	document.addEventListener('keydown', esperar, true);

	// o conteúdo cresce ou encolhe (links da equipe chegando, gaveta abrindo, fonte carregada)
	if (window.ResizeObserver) {
		var vigia = new ResizeObserver(function () {
			agendar();
		});

		vigia.observe(bar);
		Array.prototype.forEach.call(bar.children, function (filho) {
			vigia.observe(filho);
		});
	}

	if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () {
		agendar();
	});
	agendar();
})();
