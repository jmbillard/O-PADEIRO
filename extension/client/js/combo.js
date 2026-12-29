/*

---------------------------------------------------------------
> o campo com lista de sugestões: o teclado e a linha marcada
---------------------------------------------------------------

O campo em que se digita e a lista de sugestões abre embaixo (a atração d'O PROJETISTA e do criador, a pasta do
output, a categoria do tipo na configuração, a fonte que substitui outra). As setas andam pela lista, Enter escolhe,
Tab completa e Esc fecha; cada campo diz o que é a lista dele e o que cada tecla faz. A lista do <select> é a do
dropdown.js.

  PAD_COMBO.keys(input, o)
    o.isOpen() → a lista está aberta. fechada, as teclas passam, menos a que o.closedKey(e) aceitar (→ true)
    o.count() → quantas opções as setas percorrem; o.current() → a marcada (-1: nenhuma); o.mark(i) → marca a i
    o.first → a primeira que a seta para cima alcança (-1, o padrão: sai da lista; 0: fica na primeira)
    o.wrap → as setas dão a volta (da última para a primeira); sem ele, param na ponta
    o.openOnArrow() → a seta com a lista fechada abre a lista (e a seta anda nela)
    o.enter(i, e), o.tab(i, e), o.escape(e) → o que Enter, Tab (sem Shift) e Esc fazem, com a marcada (i); cada um
      chama o e.preventDefault() quando trata a tecla
    o.list, o.rows() → a lista (o elemento) e as linhas dela. o Enter vale para a última linha usada: com uma marcada, o
      mouse que se mexe em cima de outra leva a marca (o.markRow(linha), ou o.mark(i, true)). sem nenhuma marcada, o mouse
      não marca: o Enter é o do texto digitado
  PAD_COMBO.mexeu(e) → o mouse se mexeu de verdade? a lista que abre ou rola por baixo dele também solta um mousemove
  PAD_COMBO.teclado(doc) → a marca veio sem o mouse: a linha embaixo dele não aparece realçada até ele se mexer

*/

(function () {
	'use strict';

	function keys(input, o) {
		if (o.list) mouse(o);
		input.addEventListener('keydown', function (e) {
			if (!o.isOpen() && !(o.closedKey && o.closedKey(e)) && !(o.openOnArrow && isArrow(e))) return;

			if (isArrow(e)) return arrow(e, o);
			if (e.key === 'Enter' && o.enter) o.enter(o.current(), e);
			else if (e.key === 'Tab' && !e.shiftKey && o.tab) o.tab(o.current(), e);
			else if (e.key === 'Escape' && o.escape) o.escape(e);
		});
	}

	function mexeu(e) {
		return !!(e.movementX || e.movementY);
	}

	// a marca segue o mouse, para o Enter e o realce serem sempre da mesma linha
	function mouse(o) {
		o.list.addEventListener('mousemove', function (e) {
			if (!mexeu(e) || !o.isOpen() || o.current() < 0) return;

			var rows = o.rows();
			var at = rows.findIndex(function (row) {
				return row.contains(e.target);
			});

			if (at < 0 || rows[at].disabled || rows[at].classList.contains('is-hover')) return;
			if (o.markRow) o.markRow(rows[at]);
			else o.mark(at, true);
		});
	}

	function isArrow(e) {
		return e.key === 'ArrowDown' || e.key === 'ArrowUp';
	}

	function arrow(e, o) {
		if (!o.isOpen() && o.openOnArrow) o.openOnArrow();

		var n = o.count();

		if (!n && !o.openOnArrow) return;
		e.preventDefault();
		if (!n) return;

		var down = e.key === 'ArrowDown';
		var at = o.current();
		var first = o.first == null ? -1 : o.first;

		teclado(e.currentTarget.ownerDocument);
		if (o.wrap) {
			if (down) at = at < n - 1 ? at + 1 : 0;
			else at = at > 0 ? at - 1 : n - 1;
		} else {
			at = Math.max(first, Math.min(n - 1, at + (down ? 1 : -1)));
		}

		o.mark(at);
	}

	// as setas andando: o mouse parado em cima da lista não realça uma segunda linha (.is-teclado, attractions.css), até
	// ele se mexer de verdade (a lista que rola por baixo dele também solta um mousemove, sem movimento)
	function teclado(doc) {
		var root = doc.documentElement;

		if (root.classList.contains('is-teclado')) return;

		root.classList.add('is-teclado');
		doc.addEventListener('mousemove', function solta(e) {
			if (!mexeu(e)) return;

			root.classList.remove('is-teclado');
			doc.removeEventListener('mousemove', solta);
		});
	}

	window.PAD_COMBO = { keys: keys, mexeu: mexeu, teclado: teclado };
})();
