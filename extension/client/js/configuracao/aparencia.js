/*

---------------------------------------------------------------
> a configuração: a aparência (aba APARÊNCIA)
---------------------------------------------------------------

O tema da equipe e o deste computador, com a roda de cores; a janela mostra a prévia enquanto edita.
O arquivo registra a aba no janela-de-configuracao.js (C.registrarAba): as seções da equipe que ela edita e o bind.

*/

(function () {
	'use strict';

	var C = window.PAD_JANELA_DE_CONFIGURACAO;
	var state = C.state;
	var $ = C.$;
	var el = C.el;
	var toast = C.toast;
	var imageFileToIcon = C.imageFileToIcon;
	var prefsForSave = C.prefsForSave;
	var updateDirty = C.updateDirty;

	function appearanceForSave() {
		return state.team.appearance ? Object.assign({}, state.team.appearance) : null;
	}

	// o da equipe (rede)
	function setAppearance(a) {
		state.team.appearance = Object.assign({}, PAD_THEME.defaults, a || {});
		state.savedAppearance = Object.assign({}, state.team.appearance);
		activatePrefs();
	}

	// as deste computador: sem personalização, uma cópia das da equipe
	function setPersonalizadas(p) {
		var data = p || {};

		state.custom = { appearance: !!data.appearance, bar: !!data.bar };
		state.mine.appearance = Object.assign({}, PAD_THEME.defaults, data.appearance || state.team.appearance || {});
		state.mine.bar = PAD_UTIL.barLayout(JSON.parse(JSON.stringify(data.bar || state.team.bar || { items: C.DEFAULT_BAR.slice(), hidden: [] })));
		state.prefsSnapshot = JSON.stringify(prefsForSave());
		activatePrefs();
	}

	// aponta state.appearance / state.bar para o que se edita agora e redesenha
	function activatePrefs() {
		// sem personalização, a pessoa vê (e começa a editar) o da equipe atual
		if (state.mine.appearance && !state.custom.appearance && state.team.appearance) state.mine.appearance = Object.assign({}, state.team.appearance);
		if (state.mine.bar && !state.custom.bar && state.team.bar) state.mine.bar = JSON.parse(JSON.stringify(state.team.bar));

		var src = state.editTeam || !state.mine.appearance ? state.team : state.mine;

		state.appearance = src.appearance;
		state.bar = src.bar || state.team.bar || state.bar;
		if (state.appearance) {
			renderAppearance();
			PAD_THEME.apply(state.appearance);
		}
		C.renderTools();
		C.renderScope();
	}

	// cada mudança vira prévia nesta janela; as outras mudam ao salvar
	// hex ↔ HSV (matiz 0-360, saturação e brilho 0-100), para os sliders das amostras
	function hexToHsv(hex) {
		var r = parseInt(hex.substr(1, 2), 16) / 255;
		var g = parseInt(hex.substr(3, 2), 16) / 255;
		var b = parseInt(hex.substr(5, 2), 16) / 255;
		var max = Math.max(r, g, b);
		var d = max - Math.min(r, g, b);
		var h = 0;

		if (d) {
			if (max === r) h = ((g - b) / d) % 6;
			else if (max === g) h = (b - r) / d + 2;
			else h = (r - g) / d + 4;
			h = (h * 60 + 360) % 360;
		}

		return { h: h, s: max ? (d / max) * 100 : 0, v: max * 100 };
	}

	function hsvToHex(h, sat, val) {
		var s = sat / 100;
		var v = val / 100;
		var c = v * s;
		var x = c * (1 - Math.abs(((h / 60) % 2) - 1));
		var m = v - c;
		var rgb = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];

		return '#' + rgb.map(function (n) {
			var t = Math.round((n + m) * 255);

			return (t < 16 ? '0' : '') + t.toString(16);
		}).join('');
	}

	// a matiz de cada amostra fica guardada: com saturação ou brilho em zero, a cor não tem matiz
	var swatchHue = {};

	function hueOf(key, hex) {
		var hsv = hexToHsv(hex);

		if (hsv.s > 0 && hsv.v > 0) swatchHue[key] = hsv.h;

		return swatchHue[key] != null ? swatchHue[key] : hsv.h;
	}

	// a saturação de cada amostra também fica guardada: com brilho zero a cor perde a saturação
	var swatchSatMem = {};

	function swatchSat(key) {
		var hsv = hexToHsv(state.appearance[key]);

		if (hsv.v > 0) swatchSatMem[key] = hsv.s;

		return swatchSatMem[key] != null ? swatchSatMem[key] : hsv.s;
	}

	function mixHex(a, b) {
		var out = '#';

		for (var i = 1; i < 7; i += 2) {
			var v = Math.round((parseInt(a.substr(i, 2), 16) + parseInt(b.substr(i, 2), 16)) / 2);

			out += (v < 16 ? '0' : '') + v.toString(16);
		}

		return out;
	}

	// as duas amostras: a 1 é o início do degradê (no sólido, a cor do fundo: 'accent'); a 2, o fim
	function slotKey(slot) {
		if (String(slot) === '2') return 'gradientEnd';

		return state.appearance && state.appearance.background === 'solid' ? 'accent' : 'gradientStart';
	}

	function changeAppearance(key, value) {
		var a = state.appearance;

		// a cor 1 é a mesma nos dois modos: ao trocar, passa de um campo para o outro
		if (key === 'background' && value !== a.background) {
			if (value === 'solid') a.accent = a.gradientStart;
			else a.gradientStart = a.accent;
		}

		a[key] = value;

		// no degradê só há início e fim: o destaque (botões, realces) é o tom do meio entre os dois
		if (state.appearance.background !== 'solid' && (key === 'gradientStart' || key === 'gradientEnd')) {
			state.appearance.accent = mixHex(state.appearance.gradientStart, state.appearance.gradientEnd);
		}
		PAD_THEME.apply(state.appearance);
		renderAppearance();
		updateDirty();
	}

	function renderAppearance() {
		var a = state.appearance;

		if (!a) return;

		[['app-mode', 'mode'], ['app-bg', 'background']].forEach(function (pair) {
			$(pair[0]).value = a[pair[1]];
			$(pair[0]).disabled = !state.available;
			PAD_DROPDOWN.refresh($(pair[0]));
		});

		var solid = a.background === 'solid';

		['1', '2'].forEach(function (slot) {
			var key = slotKey(slot);
			var dot = document.querySelector('.swatch-dot[data-slot="' + slot + '"]');
			var hex = document.querySelector('[data-hex="' + slot + '"]');
			var row = hex.closest('.swatch-row');
			var hsv = hexToHsv(a[key]);
			var h = hueOf(key, a[key]);
			var val = row.querySelector('[data-val]');
			var off = slot === '2' && solid; // sólido: a segunda cor fica desabilitada (não some)

			dot.style.setProperty('--dot', a[key]);
			dot.classList.toggle('is-disabled', off);
			placeSwatchDot(dot, h, swatchSat(key));
			if (document.activeElement !== hex) hex.value = a[key];
			hex.disabled = !state.available || off;
			row.style.setProperty('--dot', a[key]);
			row.classList.toggle('is-disabled', off);
			row.querySelector('.swatch-name').textContent = slot === '2' ? 'fim' : solid ? 'cor' : 'início';

			// os trilhos mostram o que cada slider faz com esta cor
			if (document.activeElement !== val) val.value = Math.round(hsv.v);
			val.disabled = !state.available || off;
			val.style.setProperty('--track', 'linear-gradient(to right, #000, ' + hsvToHex(h, hsv.s, 100) + ')');
		});

		ensureSwatchOpen();
		updateSwatchWheel();

		$('app-font').value = a.font;
		$('app-font').disabled = !state.available;
		PAD_DROPDOWN.refresh($('app-font'));

		var box = $('app-logo-box');
		var logo = a.logo ? PAD_UTIL.decodeIcon(a.logo) : null;
		var img = box.querySelector('img');

		box.querySelector('.appearance-loaf').style.display = logo ? 'none' : '';
		if (logo && !img) {
			img = el('img');
			img.alt = '';
			box.appendChild(img);
		}
		if (img) {
			if (logo) img.src = logo;
			else img.remove();
		}

		['app-logo-pick', 'app-logo-reset', 'app-defaults'].forEach(function (id) {
			$(id).disabled = !state.available;
		});
		$('app-logo-reset').hidden = !a.logo;
	}

	// a amostra anda pelo miolo todo: o ângulo em volta do centro é a matiz (0° em cima, sentido horário) e a
	// distância do centro é a saturação (no centro, 0; na borda, 100). a distância é medida "em quadrado" (o
	// maior entre x e y), para a saturação máxima ser a borda inteira, cantos incluídos.
	// SWATCH_SPAN: do centro até onde a amostra encosta na borda do miolo (metade do miolo, 62.5px, menos o
	// raio dela, 15px): num canto, ela fica concêntrica com o canto arredondado do miolo
	var SWATCH_SPAN = 47.5;

	// a partir do centro (o css centraliza a amostra em 50% / 50%): funciona com a aba ainda escondida
	function placeSwatchDot(dot, hue, sat) {
		var a = hue * Math.PI / 180;
		var sx = Math.sin(a);
		var sy = -Math.cos(a);
		var k = SWATCH_SPAN * Math.max(0, Math.min(100, sat)) / 100 / Math.max(Math.abs(sx), Math.abs(sy));

		dot.style.left = 'calc(50% + ' + (k * sx).toFixed(1) + 'px)';
		dot.style.top = 'calc(50% + ' + (k * sy).toFixed(1) + 'px)';
	}

	// arrastar uma amostra (ou clicar/arrastar no quadradinho, para a linha aberta) muda a matiz e a saturação;
	// o CEP não entrega pointer events: mouse events
	function bindSwatchDrag() {
		var tile = document.querySelector('.swatch-tile');
		var drag = null;

		if (!tile) return;

		// o ponto do mouse (preso ao miolo) → matiz e saturação
		function pointAt(e) {
			var box = tile.getBoundingClientRect();
			var dx = Math.max(-SWATCH_SPAN, Math.min(SWATCH_SPAN, e.clientX - (box.left + box.width / 2)));
			var dy = Math.max(-SWATCH_SPAN, Math.min(SWATCH_SPAN, e.clientY - (box.top + box.height / 2)));

			return {
				h: dx || dy ? (Math.atan2(dx, -dy) * 180 / Math.PI + 360) % 360 : null,
				s: Math.max(Math.abs(dx), Math.abs(dy)) / SWATCH_SPAN * 100
			};
		}

		function apply(e) {
			var key = slotKey(drag.slot);
			var hsv = hexToHsv(state.appearance[key]);
			var pt = pointAt(e);
			var h = pt.h == null ? hueOf(key, state.appearance[key]) : pt.h;

			swatchHue[key] = h;
			// sem brilho nenhuma cor aparece: volta a ter brilho
			changeAppearance(key, hsvToHex(h, pt.s, hsv.v < 8 ? 80 : hsv.v));
		}

		function move(e) {
			if (!drag) return;
			if (!drag.moved && Math.abs(e.clientX - drag.x) + Math.abs(e.clientY - drag.y) < 4) return;
			drag.moved = true;
			tile.classList.add('is-dragging');
			drag.dot.classList.add('is-dragging');
			apply(e);
		}

		function up() {
			if (!drag) return;
			document.removeEventListener('mousemove', move);
			document.removeEventListener('mouseup', up);
			tile.classList.remove('is-dragging');
			drag.dot.classList.remove('is-dragging');
			// arrastou: o clique que vem depois não abre o seletor de cor
			if (drag.moved) {
				var swallow = function (e) {
					e.preventDefault();
					e.stopPropagation();
				};

				tile.addEventListener('click', swallow, true);
				setTimeout(function () {
					tile.removeEventListener('click', swallow, true);
				}, 0);
			}
			drag = null;
		}

		tile.addEventListener('mousedown', function (e) {
			var dot = e.target.closest('.swatch-dot');
			var open = document.querySelector('.swatch-row.is-open:not(.is-disabled)');

			if (e.button !== 0 || !state.available) return;
			if (!dot && !open) return;
			if (!dot) dot = tile.querySelector('.swatch-dot[data-slot="' + open.getAttribute('data-slot') + '"]');
			if (!dot || dot.classList.contains('is-disabled')) return;

			drag = { dot: dot, slot: dot.getAttribute('data-slot'), x: e.clientX, y: e.clientY, moved: false };
			openSwatchRow(document.querySelector('.swatch-row[data-slot="' + drag.slot + '"]'));
			document.addEventListener('mousemove', move);
			document.addEventListener('mouseup', up);

			// no fundo do quadradinho o clique já leva a amostra até ali
			if (!e.target.closest('.swatch-dot')) {
				e.preventDefault();
				drag.moved = true;
				tile.classList.add('is-dragging');
				dot.classList.add('is-dragging');
				apply(e);
			}
		});
	}

	// o miolo do quadradinho mostra as cores no brilho da cor ativa (a da linha aberta)
	function updateSwatchWheel() {
		var tile = document.querySelector('.swatch-tile');
		var row = document.querySelector('.swatch-row.is-open');
		var a = state.appearance;

		if (!tile || !row || !a) return;

		var slot = row.getAttribute('data-slot');
		var hsv = hexToHsv(a[slotKey(slot)]);
		var stops = [];

		// a amostra ativa fica por cima da outra
		Array.prototype.forEach.call(tile.querySelectorAll('.swatch-dot'), function (dot) {
			dot.classList.toggle('is-active', dot.getAttribute('data-slot') === slot);
		});

		// as matizes em volta, saturadas na borda e indo para o cinza no centro (a saturação), no brilho da cor ativa
		var gray = hsvToHex(0, 0, hsv.v);
		var g = parseInt(gray.substr(1, 2), 16);

		for (var h = 0; h <= 360; h += 30) stops.push(hsvToHex(h % 360, 100, hsv.v));
		tile.style.setProperty('--wheel', 'radial-gradient(circle at center, ' + gray + ' 0, ' + gray + ' 6%, rgba(' + g + ',' + g + ',' + g + ',0) 72%), conic-gradient(' + stops.join(', ') + ')');
	}

	function openSwatchRow(row) {
		Array.prototype.forEach.call(document.querySelectorAll('.swatch-row'), function (r) {
			var on = r === row;

			r.classList.toggle('is-open', on);
			r.querySelector('.swatch-head').setAttribute('aria-expanded', on ? 'true' : 'false');
			r.querySelector('.swatch-sliders').hidden = !on;
		});
		updateSwatchWheel();
	}

	// sempre uma linha aberta (e não a desabilitada): a primeira, se for preciso
	function ensureSwatchOpen() {
		var rows = Array.prototype.slice.call(document.querySelectorAll('.swatch-row'));
		var open = rows.filter(function (r) {
			return r.classList.contains('is-open') && !r.classList.contains('is-disabled');
		});

		if (!open.length && rows.length) openSwatchRow(rows[0]);
	}

	function bindAppearance() {

		[['app-mode', 'mode'], ['app-bg', 'background']].forEach(function (pair) {
			PAD_DROPDOWN.enhance($(pair[0]), pair[0] === 'app-mode' ? 'mode' : 'background');
			$(pair[0]).addEventListener('change', function () {
				changeAppearance(pair[1], $(pair[0]).value);
			});
		});

		bindSwatchDrag();

		// brilho: muda a cor da amostra mantendo a matiz e a saturação (as do quadradinho)
		Array.prototype.forEach.call(document.querySelectorAll('[data-val]'), function (range) {
			range.addEventListener('input', function () {
				var key = slotKey(range.getAttribute('data-val'));
				var h = hueOf(key, state.appearance[key]);

				changeAppearance(key, hsvToHex(h, swatchSat(key), +range.value));
			});
		});

		// clicar na linha (amostra, nome, hex) abre os sliders dela; sempre uma aberta (a do quadradinho alinha com ela)
		Array.prototype.forEach.call(document.querySelectorAll('.swatch-head'), function (head) {
			function toggle() {
				var row = head.closest('.swatch-row');

				if (!row.classList.contains('is-disabled')) openSwatchRow(row);
			}

			head.addEventListener('click', function (e) {
				if (e.target.matches('input') && head.closest('.swatch-row').classList.contains('is-open')) return; // editando o hex
				toggle();
			});
			head.addEventListener('keydown', function (e) {
				if ((e.key === 'Enter' || e.key === ' ') && e.target === head) {
					e.preventDefault();
					toggle();
				}
			});
		});

		Array.prototype.forEach.call(document.querySelectorAll('[data-hex]'), function (hex) {
			hex.addEventListener('input', function () {
				var v = hex.value.trim().toLowerCase();

				if (/^#?[0-9a-f]{6}$/.test(v)) changeAppearance(slotKey(hex.getAttribute('data-hex')), v.charAt(0) === '#' ? v : '#' + v);
			});
			hex.addEventListener('blur', renderAppearance);
		});

		PAD_DROPDOWN.enhance($('app-font'), 'font');
		$('app-font').addEventListener('change', function () {
			changeAppearance('font', this.value);
		});

		$('app-logo-pick').addEventListener('click', async function () {
			var file = PAD_BRIDGE.pickFile('Selecione a logo da barra', ['png', 'jpg', 'jpeg']);

			if (!file) return;

			try {
				changeAppearance('logo', await imageFileToIcon(file, true));
			} catch (err) {
				toast('error', err.message);
			}
		});

		$('app-logo-reset').addEventListener('click', function () {
			changeAppearance('logo', '');
		});

		$('app-defaults').addEventListener('click', function () {
			Object.assign(state.appearance, PAD_THEME.defaults); // o mesmo objeto (o da pessoa ou o da equipe)
			PAD_THEME.apply(state.appearance);
			renderAppearance();
			updateDirty();
		});
	}

	Object.assign(C, {
		setPersonalizadas: setPersonalizadas,
		activatePrefs: activatePrefs,
		renderAppearance: renderAppearance
	});
	C.registrarAba({
		secoes: { appearance: { set: setAppearance, forSave: appearanceForSave } },
		bind: bindAppearance
	});
})();
