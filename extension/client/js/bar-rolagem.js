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

Cabendo tudo, nenhuma seta e nenhum degradê.

*/

(function () {
	'use strict';

	var bar = document.getElementById('bar');
	var ini = document.getElementById('bar-rolar-ini');
	var fim = document.getElementById('bar-rolar-fim');
	var raf = 0;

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

	// 1 px de folga: o tamanho do conteúdo é arredondado e a rolagem pode ficar a uma fração do fim
	function medir() {
		raf = 0;

		var p = pos();
		var temIni = p > 1;
		var temFim = max() - p > 1;

		ini.hidden = !temIni;
		fim.hidden = !temFim;
		document.body.classList.toggle('tem-mais-ini', temIni);
		document.body.classList.toggle('tem-mais-fim', temFim);
	}

	function agendar() {
		if (!raf) raf = requestAnimationFrame(medir);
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

	// a roda comum (vertical) rola a barra deitada; o que já é de lado (touchpad) o navegador cuida
	bar.addEventListener('wheel', function (e) {
		if (vertical() || max() <= 1 || Math.abs(e.deltaX) >= Math.abs(e.deltaY)) return;

		bar.scrollLeft += e.deltaY * (e.deltaMode === 1 ? 16 : 1);
	}, { passive: true });

	bar.addEventListener('scroll', agendar, { passive: true });
	window.addEventListener('resize', agendar);

	// o conteúdo cresce ou encolhe (links da equipe chegando, gaveta abrindo, fonte carregada)
	if (window.ResizeObserver) {
		var vigia = new ResizeObserver(agendar);

		vigia.observe(bar);
		Array.prototype.forEach.call(bar.children, function (filho) {
			vigia.observe(filho);
		});
	}

	if (document.fonts && document.fonts.ready) document.fonts.ready.then(agendar);
	agendar();
})();
