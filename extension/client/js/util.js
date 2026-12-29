/*

---------------------------------------------------------------
> utilidades compartilhadas pelos painéis
---------------------------------------------------------------

*/

(function () {
	'use strict';

	// Ícone da produção: literal de string binária (PNG) guardado na lista → data URL.
	function decodeIcon(literal) {
		if (typeof literal !== 'string' || literal.length < 2) return null;

		var quote = literal.charAt(0);

		if ((quote !== "'" && quote !== '"') || literal.charAt(literal.length - 1) !== quote) return null;

		var body = literal.slice(1, -1);
		var simple = { n: '\n', r: '\r', t: '\t', b: '\b', f: '\f', v: '\v', 0: '\0' };
		var out = '';

		for (var i = 0; i < body.length; i++) {
			var c = body.charAt(i);

			if (c !== '\\') {
				out += c;
				continue;
			}

			var n = body.charAt(++i);

			if (n === 'u') {
				out += String.fromCharCode(parseInt(body.substr(i + 1, 4), 16));
				i += 4;
			} else if (n === 'x') {
				out += String.fromCharCode(parseInt(body.substr(i + 1, 2), 16));
				i += 2;
			} else {
				out += Object.prototype.hasOwnProperty.call(simple, n) ? simple[n] : n;
			}
		}

		try {
			return 'data:image/png;base64,' + btoa(out);
		} catch (err) {
			return null;
		}
	}

	// Loader temático (css/loader.css): o forninho assando pãezinhos, que pulam na esteira e caem na cesta (o
	// desenho da equipe, canvas "O Padeiro — Loader"). Uma cena de 480 × 216, animada só por CSS (transform e
	// opacity); o título e a dica ficam embaixo, fora dela.
	var BAKERY = '<div style="position: absolute; left: 30px; top: 196px; width: 172px; height: 20px; background: radial-gradient(ellipse at center, rgba(0, 0, 0, 0.20) 0%, rgba(0, 0, 0, 0) 70%)"></div><div style="position: absolute; left: 176px; top: 200px; width: 178px; height: 12px; background: radial-gradient(ellipse at center, rgba(0, 0, 0, 0.12) 0%, rgba(0, 0, 0, 0) 70%)"></div><div style="position: absolute; left: 348px; top: 197px; width: 116px; height: 18px; background: radial-gradient(ellipse at center, rgba(0, 0, 0, 0.20) 0%, rgba(0, 0, 0, 0) 70%)"></div><div class="bk-steam" style="position: absolute; left: 72px; top: 10px; width: 10px; height: 10px; border-radius: 50%; background: #D4D4D4; animation-delay: calc(var(--dur, 4.8s) * -0.00)"></div><div class="bk-steam" style="position: absolute; left: 78px; top: 10px; width: 8px; height: 8px; border-radius: 50%; background: #D4D4D4; animation-delay: calc(var(--dur, 4.8s) * -0.17)"></div><div class="bk-steam" style="position: absolute; left: 68px; top: 10px; width: 9px; height: 9px; border-radius: 50%; background: #D4D4D4; animation-delay: calc(var(--dur, 4.8s) * -0.34)"></div><div style="position: absolute; left: 193.5px; top: 136px; width: 11px; height: 70px; border-radius: 0 0 5px 5px; background: #2D2D2D"></div><div style="position: absolute; left: 327.5px; top: 136px; width: 11px; height: 70px; border-radius: 0 0 5px 5px; background: #2D2D2D"></div><div style="position: absolute; left: 172px; top: 112px; width: 178px; height: 26px; box-sizing: border-box; border: 5px solid #2D2D2D; border-radius: 13px; background: #F1F1F1"></div><div class="bk-ticks" style="position: absolute; z-index: 1; left: 186px; top: 112px; width: 150px; height: 5px; background-image: repeating-linear-gradient(90deg, #9A9A9A 0, #9A9A9A 3px, transparent 3px, transparent 17.5px)"></div><div class="bk-spin" style="position: absolute; z-index: 1; left: 179px; top: 119px; width: 12px; height: 12px; border-radius: 50%; background: #8A8A8A; display: flex; align-items: center; justify-content: center"><div style="width: 2px; height: 8px; border-radius: 1px; background: #F1F1F1"></div></div><div class="bk-spin" style="position: absolute; z-index: 1; left: 255px; top: 119px; width: 12px; height: 12px; border-radius: 50%; background: #8A8A8A; display: flex; align-items: center; justify-content: center"><div style="width: 2px; height: 8px; border-radius: 1px; background: #F1F1F1"></div></div><div class="bk-spin" style="position: absolute; z-index: 1; left: 331px; top: 119px; width: 12px; height: 12px; border-radius: 50%; background: #8A8A8A; display: flex; align-items: center; justify-content: center"><div style="width: 2px; height: 8px; border-radius: 1px; background: #F1F1F1"></div></div><div class="bk-bun" style="position: absolute; z-index: 1; left: 140px; top: 86px; width: 40px; height: 26px; animation-delay: 0s"><div class="bk-wfade" aria-hidden="true" style="position: absolute; inset: 0; animation-delay: 0s"><div class="bk-wisp" aria-hidden="true" style="position: absolute; left: 10px; top: -12px; width: 3px; height: 9px; border-radius: 2px; background: #BDBDBD"></div><div class="bk-wisp" aria-hidden="true" style="position: absolute; left: 19px; top: -15px; width: 3px; height: 11px; border-radius: 2px; background: #BDBDBD; animation-delay: calc(var(--dur, 4.8s) * -0.08)"></div><div class="bk-wisp" aria-hidden="true" style="position: absolute; left: 28px; top: -12px; width: 3px; height: 9px; border-radius: 2px; background: #BDBDBD; animation-delay: calc(var(--dur, 4.8s) * -0.16)"></div></div><div class="bk-hop" style="position: relative; width: 40px; height: 26px; border-radius: 20px 20px 7px 7px / 19px 19px 7px 7px; background: #E9A857; box-shadow: inset 0 -5px 0 rgba(150, 84, 24, 0.28); animation-delay: 0s"><div style="position: absolute; left: 10px; top: 6px; width: 3px; height: 9px; border-radius: 2px; background: #B9742F; transform: rotate(24deg)"></div><div style="position: absolute; left: 18px; top: 4px; width: 3px; height: 10px; border-radius: 2px; background: #B9742F; transform: rotate(24deg)"></div><div style="position: absolute; left: 26px; top: 6px; width: 3px; height: 9px; border-radius: 2px; background: #B9742F; transform: rotate(24deg)"></div></div></div><div class="bk-bun" style="position: absolute; z-index: 1; left: 140px; top: 86px; width: 40px; height: 26px; animation-delay: calc(var(--dur, 4.8s) * -0.25)"><div class="bk-wfade" aria-hidden="true" style="position: absolute; inset: 0; animation-delay: calc(var(--dur, 4.8s) * -0.25)"><div class="bk-wisp" aria-hidden="true" style="position: absolute; left: 10px; top: -12px; width: 3px; height: 9px; border-radius: 2px; background: #BDBDBD"></div><div class="bk-wisp" aria-hidden="true" style="position: absolute; left: 19px; top: -15px; width: 3px; height: 11px; border-radius: 2px; background: #BDBDBD; animation-delay: calc(var(--dur, 4.8s) * -0.08)"></div><div class="bk-wisp" aria-hidden="true" style="position: absolute; left: 28px; top: -12px; width: 3px; height: 9px; border-radius: 2px; background: #BDBDBD; animation-delay: calc(var(--dur, 4.8s) * -0.16)"></div></div><div class="bk-hop" style="position: relative; width: 40px; height: 26px; border-radius: 20px 20px 7px 7px / 19px 19px 7px 7px; background: #E9A857; box-shadow: inset 0 -5px 0 rgba(150, 84, 24, 0.28); animation-delay: calc(var(--dur, 4.8s) * -0.25)"><div style="position: absolute; left: 10px; top: 6px; width: 3px; height: 9px; border-radius: 2px; background: #B9742F; transform: rotate(24deg)"></div><div style="position: absolute; left: 18px; top: 4px; width: 3px; height: 10px; border-radius: 2px; background: #B9742F; transform: rotate(24deg)"></div><div style="position: absolute; left: 26px; top: 6px; width: 3px; height: 9px; border-radius: 2px; background: #B9742F; transform: rotate(24deg)"></div></div></div><div class="bk-bun" style="position: absolute; z-index: 1; left: 140px; top: 86px; width: 40px; height: 26px; animation-delay: calc(var(--dur, 4.8s) * -0.5)"><div class="bk-wfade" aria-hidden="true" style="position: absolute; inset: 0; animation-delay: calc(var(--dur, 4.8s) * -0.5)"><div class="bk-wisp" aria-hidden="true" style="position: absolute; left: 10px; top: -12px; width: 3px; height: 9px; border-radius: 2px; background: #BDBDBD"></div><div class="bk-wisp" aria-hidden="true" style="position: absolute; left: 19px; top: -15px; width: 3px; height: 11px; border-radius: 2px; background: #BDBDBD; animation-delay: calc(var(--dur, 4.8s) * -0.08)"></div><div class="bk-wisp" aria-hidden="true" style="position: absolute; left: 28px; top: -12px; width: 3px; height: 9px; border-radius: 2px; background: #BDBDBD; animation-delay: calc(var(--dur, 4.8s) * -0.16)"></div></div><div class="bk-hop" style="position: relative; width: 40px; height: 26px; border-radius: 20px 20px 7px 7px / 19px 19px 7px 7px; background: #E9A857; box-shadow: inset 0 -5px 0 rgba(150, 84, 24, 0.28); animation-delay: calc(var(--dur, 4.8s) * -0.5)"><div style="position: absolute; left: 10px; top: 6px; width: 3px; height: 9px; border-radius: 2px; background: #B9742F; transform: rotate(24deg)"></div><div style="position: absolute; left: 18px; top: 4px; width: 3px; height: 10px; border-radius: 2px; background: #B9742F; transform: rotate(24deg)"></div><div style="position: absolute; left: 26px; top: 6px; width: 3px; height: 9px; border-radius: 2px; background: #B9742F; transform: rotate(24deg)"></div></div></div><div class="bk-bun" style="position: absolute; z-index: 1; left: 140px; top: 86px; width: 40px; height: 26px; animation-delay: calc(var(--dur, 4.8s) * -0.75)"><div class="bk-wfade" aria-hidden="true" style="position: absolute; inset: 0; animation-delay: calc(var(--dur, 4.8s) * -0.75)"><div class="bk-wisp" aria-hidden="true" style="position: absolute; left: 10px; top: -12px; width: 3px; height: 9px; border-radius: 2px; background: #BDBDBD"></div><div class="bk-wisp" aria-hidden="true" style="position: absolute; left: 19px; top: -15px; width: 3px; height: 11px; border-radius: 2px; background: #BDBDBD; animation-delay: calc(var(--dur, 4.8s) * -0.08)"></div><div class="bk-wisp" aria-hidden="true" style="position: absolute; left: 28px; top: -12px; width: 3px; height: 9px; border-radius: 2px; background: #BDBDBD; animation-delay: calc(var(--dur, 4.8s) * -0.16)"></div></div><div class="bk-hop" style="position: relative; width: 40px; height: 26px; border-radius: 20px 20px 7px 7px / 19px 19px 7px 7px; background: #E9A857; box-shadow: inset 0 -5px 0 rgba(150, 84, 24, 0.28); animation-delay: calc(var(--dur, 4.8s) * -0.75)"><div style="position: absolute; left: 10px; top: 6px; width: 3px; height: 9px; border-radius: 2px; background: #B9742F; transform: rotate(24deg)"></div><div style="position: absolute; left: 18px; top: 4px; width: 3px; height: 10px; border-radius: 2px; background: #B9742F; transform: rotate(24deg)"></div><div style="position: absolute; left: 26px; top: 6px; width: 3px; height: 9px; border-radius: 2px; background: #B9742F; transform: rotate(24deg)"></div></div></div><div style="position: absolute; z-index: 0; left: 368px; top: 158px; width: 76px; height: 20px; border-radius: 4px; background: #6E421B"></div><div class="bk-pile" style="position: absolute; z-index: 1; left: 366px; top: 144px; width: 80px; height: 40px"><div style="position: absolute; left: 2px; top: 6px; width: 40px; height: 26px; border-radius: 20px 20px 7px 7px / 19px 19px 7px 7px; background: #E9A857; box-shadow: inset 0 -5px 0 rgba(150, 84, 24, 0.28); transform: rotate(-12deg)"></div><div style="position: absolute; left: 38px; top: 7px; width: 40px; height: 26px; border-radius: 20px 20px 7px 7px / 19px 19px 7px 7px; background: #E9A857; box-shadow: inset 0 -5px 0 rgba(150, 84, 24, 0.28); transform: rotate(14deg)"></div><div style="position: absolute; left: 20px; top: 1px; width: 40px; height: 26px; border-radius: 20px 20px 7px 7px / 19px 19px 7px 7px; background: #E9A857; box-shadow: inset 0 -5px 0 rgba(150, 84, 24, 0.28); transform: rotate(4deg)"></div></div><div class="bk-wisp2" aria-hidden="true" style="position: absolute; z-index: 1; left: 392px; top: 130px; width: 3px; height: 13px; border-radius: 2px; background: #BDBDBD"></div><div class="bk-wisp2" aria-hidden="true" style="position: absolute; z-index: 1; left: 414px; top: 132px; width: 3px; height: 12px; border-radius: 2px; background: #BDBDBD; animation-delay: calc(var(--dur, 4.8s) * -0.2)"></div><div style="position: absolute; z-index: 3; left: 366px; top: 162px; width: 80px; height: 44px; border-radius: 4px 4px 16px 16px; background-color: #C98A4B; background-image: repeating-linear-gradient(90deg, rgba(110, 66, 27, 0.35) 0, rgba(110, 66, 27, 0.35) 2px, transparent 2px, transparent 10px); overflow: hidden; display: flex; flex-direction: column; justify-content: space-evenly"><div style="height: 3px; background: #A9692F"></div><div style="height: 3px; background: #A9692F"></div><div style="height: 3px; background: #A9692F"></div></div><div style="position: absolute; z-index: 3; left: 361px; top: 157px; width: 90px; height: 9px; border-radius: 5px; background: #B5763A"></div><div class="bk-oven" style="position: absolute; z-index: 2; left: 48px; top: 36px; width: 136px; height: 158px"><div style="position: absolute; left: 22px; top: -12px; width: 16px; height: 14px; border-radius: 3px 3px 0 0; background: #AD4223"></div><div style="position: absolute; left: 14px; bottom: -12px; width: 12px; height: 13px; border-radius: 0 0 4px 4px; background: #AD4223"></div><div style="position: absolute; right: 14px; bottom: -12px; width: 12px; height: 13px; border-radius: 0 0 4px 4px; background: #AD4223"></div><div style="position: absolute; right: -4px; top: 44px; width: 10px; height: 44px; border-radius: 3px; background: #2A1A14"></div><div style="position: absolute; inset: 0; border-radius: 18px; background: linear-gradient(165deg, #E76B47 0%, #E4572E 45%, #C04927 100%); box-shadow: inset 0 -8px 12px rgba(0, 0, 0, 0.1)"></div><div style="position: absolute; left: 16px; top: 12px; right: 16px; height: 10px; display: flex; align-items: center; gap: 8px"><div style="width: 10px; height: 10px; border-radius: 50%; background: #FFF3E0"></div><div style="width: 10px; height: 10px; border-radius: 50%; background: #FFF3E0"></div><div style="width: 10px; height: 10px; border-radius: 50%; background: #FFF3E0"></div><div style="flex: 1"></div><div class="bk-glow" style="width: 8px; height: 8px; border-radius: 50%; background: #FFD25E"></div></div><div style="position: absolute; left: 16px; top: 34px; width: 104px; height: 72px; border-radius: 12px; background: #2A1A14; overflow: hidden; box-shadow: 0 0 0 4px #FFF3E0, 0 0 0 5.5px rgba(0, 0, 0, 0.14); display: flex; align-items: flex-end; justify-content: center"><div class="bk-glow" style="position: absolute; inset: 0; background: #FF8A3D"></div><div class="bk-rise" style="position: relative; width: 46px; height: 30px; margin-bottom: 12px; border-radius: 20px 20px 7px 7px / 19px 19px 7px 7px; background: #E9A857; box-shadow: inset 0 -5px 0 rgba(150, 84, 24, 0.28)"></div><div style="position: absolute; left: 12px; right: 12px; bottom: 9px; height: 3px; border-radius: 2px; background: #2A1A14"></div><div class="bk-glint" aria-hidden="true" style="position: absolute; left: -50px; top: -30px; width: 40px; height: 140px; transform: rotate(24deg)"><div style="position: absolute; left: 0; top: 0; width: 16px; height: 140px; background: linear-gradient(90deg, rgba(255, 255, 255, 0), rgba(255, 255, 255, 0.5), rgba(255, 255, 255, 0))"></div><div style="position: absolute; left: 24px; top: 0; width: 6px; height: 140px; background: linear-gradient(90deg, rgba(255, 255, 255, 0), rgba(255, 255, 255, 0.4), rgba(255, 255, 255, 0))"></div></div></div><div style="position: absolute; left: 38px; top: 117px; width: 60px; height: 7px; border-radius: 4px; background: #FFF3E0"></div><div style="position: absolute; left: 16px; top: 136px; width: 104px; height: 4px; border-radius: 2px; background: #AD4223"></div><div style="position: absolute; left: 16px; top: 144px; width: 104px; height: 4px; border-radius: 2px; background: #AD4223"></div></div>';

	function ovenArt() {
		return '<div class="bakery">' + BAKERY + '</div>';
	}

	// Os loaders escritos direto no HTML (<div class="oven"></div>) recebem o desenho aqui.
	Array.prototype.forEach.call(document.querySelectorAll('.oven:empty'), function (node) {
		node.innerHTML = ovenArt();
	});

	function ovenLoader(title, hint, light, compact) {
		var box = document.createElement('div');

		box.className = 'oven-loader' + (light ? ' is-light' : '') + (compact ? ' is-compact' : '');
		box.setAttribute('role', 'status');
		box.innerHTML =
			'<div class="oven" aria-hidden="true">' + ovenArt() + '</div>' +
			'<strong class="oven-title"></strong><span class="oven-hint"></span>';
		box.querySelector('.oven-title').textContent = title;
		box.querySelector('.oven-hint').textContent = hint || '';

		return box;
	}

	// Caminho do sistema → URL de arquivo (preview).
	function fileUrl(path) {
		if (/^(data|file|https?):/.test(path)) return path;

		var s = String(path).replace(/\\/g, '/');
		var drive = /^[A-Za-z]:\//.test(s) ? s.slice(0, 2) : '';
		var rest = drive ? s.slice(2) : s;
		var encoded = rest.split('/').map(encodeURIComponent).join('/');

		if (s.indexOf('//') === 0) return 'file:' + encoded; // UNC → file://servidor/share/...
		if (drive) return 'file:///' + drive + encoded;

		return 'file://' + encoded;
	}

	// Todo erro mostrado tem um código #PAD_: os que chegam sem código são inesperados. Na tela, o texto vem
	// primeiro (é o que a pessoa lê) e o código no fim (é o que o suporte procura): "texto · PAD_032".
	function errorText(text) {
		text = String(text || '');

		var m = /^#(PAD_[A-Z0-9_]+)\s*-\s*([\s\S]*)$/.exec(text);

		if (!m) return /·\s*PAD_[A-Z0-9_]+$/.test(text) ? text : text.replace(/[\s.]+$/, '') + ' · PAD_099';

		return m[2].replace(/[\s.]+$/, '') + ' · ' + m[1]; // sem o ponto final antes do código
	}

	// A linha de status do rodapé das janelas: PAD_UTIL.statusLine(node ou id, opts) → status(text, kind). o erro passa
	// pelo errorText (o texto primeiro, o código no fim) e a classe fica a do node + ' is-' + kind. status() limpa.
	// opts (opcional):
	//   title: true repete o texto no title (a linha corta com reticências); false limpa o title; sem: não mexe
	//   clearAfter: ms para o que não é erro nem aviso ('warn') sumir sozinho
	//   onChange(text): depois de cada troca, com o texto mostrado
	function statusLine(node, opts) {
		var o = opts || {};
		var base = null;
		var timer = null;

		function status(text, kind) {
			var line = typeof node === 'string' ? document.getElementById(node) : node;

			if (base === null) base = line.classList[0] || '';
			clearTimeout(timer);
			line.textContent = kind === 'error' ? errorText(text) : text || '';
			if (o.title === true) line.title = line.textContent;
			if (o.title === false) line.title = '';
			line.className = base + (kind ? ' is-' + kind : '');
			if (o.onChange) o.onChange(line.textContent);
			if (o.clearAfter && text && kind !== 'error' && kind !== 'warn') timer = setTimeout(status, o.clearAfter);
		}

		return status;
	}

	// Aviso flutuante dos painéis (barra, acessorista, produções, criador): texto + botão de fechar.
	// Some sozinho depois de 'ms' (erros ficam mais tempo).
	function toast(box, baseClass, kind, text, ms) {
		clearTimeout(box._timer);

		var close = document.createElement('button');
		var body = document.createElement('span');

		body.className = 'toast-text';
		body.textContent = kind === 'error' ? errorText(text) : text;
		close.type = 'button';
		close.className = 'toast-close';
		close.textContent = '×';
		close.title = 'fechar aviso';
		close.setAttribute('aria-label', 'fechar aviso');
		close.addEventListener('click', function () {
			clearTimeout(box._timer);
			box.hidden = true;
		});

		box.className = baseClass + (kind ? ' is-' + kind : '');
		box.textContent = '';
		box.appendChild(body);
		box.appendChild(close);
		box.hidden = false;
		box._timer = setTimeout(function () {
			box.hidden = true;
		}, ms || (kind === 'error' ? 9000 : 4500));
	}

	// Menu "⋯" dos painéis: ajuda (a documentação do painel) e recarregar.
	function bindMenu(menu, docsUrl) {
		menu.addEventListener('click', function (e) {
			var btn = e.target.closest('button[data-action]');

			if (!btn) return;

			menu.removeAttribute('open');

			if (btn.dataset.action === 'docs') PAD_BRIDGE.openUrl(docsUrl);
			if (btn.dataset.action === 'reload') location.reload();
		});

		document.addEventListener('click', function (e) {
			if (!menu.contains(e.target)) menu.removeAttribute('open');
		});

		document.addEventListener('keydown', function (e) {
			if (e.key === 'Escape') menu.removeAttribute('open');
		});
	}

	// Caminho só para ler (não editável): ícone estático de pasta + o caminho, cortado com "…" se não couber.
	// O caminho inteiro fica na dica. label (opcional): o nome do glossário antes do caminho ("output", "saída"), que a
	// dica também diz.
	function pathLine(path, tag, label) {
		var node = document.createElement(tag || 'span');
		var text = document.createElement('span');

		node.className = 'path-line';
		node.title = label ? label + ': ' + path : path;
		node.innerHTML = iconMarkup('pasta');
		if (label) {
			var name = document.createElement('em');

			name.className = 'path-label';
			name.textContent = label;
			node.appendChild(name);
		}
		text.className = 'path-text';
		text.textContent = path;
		node.appendChild(text);

		return node;
	}

	// Data e hora curtas: hoje 14:32 · ontem 09:10 · terça 16:20 (até 6 dias atrás) · 28/10 14:32 · 28/10/2025 14:32
	var WEEKDAYS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];

	function when(iso) {
		var t = Date.parse(iso || '');

		if (isNaN(t)) return '';

		var d = new Date(t);
		var now = new Date();
		var pad = function (n) {
			return (n < 10 ? '0' : '') + n;
		};
		var day = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
		var time = pad(d.getHours()) + ':' + pad(d.getMinutes());

		// dias de calendário até hoje (meia-noite a meia-noite: a mudança de horário de verão não atrapalha)
		var days = Math.round((day - new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()) / 86400000);

		// como nos dados do projeto: tudo em maiúsculas, a hora antes do dia
		if (days <= 0) return time + ' HOJE';
		if (days === 1) return time + ' ONTEM';
		if (days <= 6) return time + ' ' + WEEKDAYS[d.getDay()].toUpperCase();

		return time + ' ' + pad(d.getDate()) + '/' + pad(d.getMonth() + 1) + (d.getFullYear() === now.getFullYear() ? '' : '/' + d.getFullYear());
	}

	// Os ícones da biblioteca (o seletor de ícones dos tipos e das produções): um arquivo por ícone na pasta
	// icons/ (nome.svg, ou nome.json para uma animação Lottie), na ordem de icons/icons.json (os que não estão nele
	// vêm depois, pelo nome). A pasta é a fonte, mas a janela não espera por ela: desenha com o que já tem (os ícones da
	// última leitura, guardados neste computador, ou o retrato icons/_snapshot.js, de scripts/build-icons.js) e confere a
	// pasta por trás, pelo Node; só o ícone que mudou é lido e redesenhado. Sem o Node (o navegador), só o retrato.
	var iconCache = null;
	var iconAliases = {}; // nome antigo → o ícone que ficou no lugar ({ "key", "same" } no icons.json)
	var iconFiles = {}; // os arquivos lidos: 'nome.svg' → { m, s, text } (a data, o tamanho e o conteúdo)
	var iconTried = {}; // os que não estão no que se tem, já procurados na pasta (iconNow)
	var ICONS_KEY = 'pad.icones';
	// os ícones que mudaram de nome junto com o código (o termo evitado saiu do nome do arquivo): o nome antigo, lido
	// por compatibilidade, continua achando o ícone já escolhido numa produção ou num tipo
	var ICONES_ANTIGOS = { 'barra-collect': 'barra-coletar' }; // nome antigo → o novo, lido por compatibilidade

	function iconDir() {
		var dir = decodeURIComponent(location.pathname).replace(/\/[^\/]*$/, '') + '/icons';

		if (location.host) return '//' + location.host + dir; // na rede (file://servidor/share/…)

		return /^\/[A-Za-z]:/.test(dir) ? dir.slice(1) : dir; // Windows: /C:/… → C:/…
	}

	function isIconFile(name) {
		return /\.(svg|json)$/i.test(name) && !/^_/.test(name);
	}

	// o arquivo está inteiro? (um .json sendo gravado não abre)
	function isWhole(file, text) {
		if (!/\.json$/i.test(file)) return /<svg/i.test(text);

		try {
			return !!JSON.parse(text);
		} catch (err) {
			return false;
		}
	}

	function iconOf(m, file, text) {
		return /\.json$/i.test(file)
			? { key: m.key, label: m.label || m.key, type: 'lottie', tint: m.tint !== false, data: JSON.parse(text) }
			: { key: m.key, label: m.label || m.key, type: 'svg', svg: text.replace(/<\?xml[^>]*>/, '').trim() };
	}

	// os arquivos lidos → { list, aliases }: a ordem e os nomes do icons.json, e depois os outros
	function iconsFrom(files) {
		var manifest = [];
		var aliases = {};
		var byKey = {};

		try {
			manifest = JSON.parse(files['icons.json'].text);
		} catch (err) { }

		manifest.forEach(function (m) {
			if (m.same) aliases[m.key] = m.same;
		});

		// um nome.json (Lottie) passa à frente do nome.svg: dá para trocar um desenho por uma animação sem apagar o svg
		Object.keys(files).forEach(function (f) {
			var k = f.replace(/\.(svg|json)$/i, '');

			if (f === 'icons.json' || !isWhole(f, files[f].text || '')) return;
			if (!byKey[k] || /\.json$/i.test(f)) byKey[k] = f;
		});

		var order = manifest.filter(function (m) {
			return byKey[m.key];
		}).concat(Object.keys(byKey).sort().filter(function (k) {
			return !manifest.some(function (m) {
				return m.key === k;
			});
		}).map(function (k) {
			return { key: k, label: k };
		}));

		return {
			aliases: aliases,
			list: order.map(function (m) {
				return iconOf(m, byKey[m.key], files[byKey[m.key]].text);
			})
		};
	}

	function iconList() {
		if (iconCache) return iconCache;

		iconCache = window.PAD_ICON_SNAPSHOT || [];
		iconAliases = window.PAD_ICON_ALIASES || {};
		if (!PAD_NODE.fs) return iconCache;

		// os da última leitura desta pasta
		try {
			var saved = JSON.parse(localStorage.getItem(ICONS_KEY) || 'null');

			if (saved && saved.dir === iconDir() && isWhole('icons.json', saved.files['icons.json'].text)) {
				var known = iconsFrom(saved.files);

				iconFiles = saved.files;
				iconCache = known.list;
				iconAliases = known.aliases;
			}
		} catch (err) { }

		checkIcons();

		return iconCache;
	}

	// a pasta conferida por trás: as datas de todos e o conteúdo só dos que mudaram. sem a rede, fica o que se tem
	async function checkIcons() {
		var fs = PAD_NODE.fs.promises;
		var dir = iconDir();

		try {
			var files = {};
			var read = 0;
			var names = (await fs.readdir(dir)).filter(isIconFile);

			// sem os ícones ou sem a lista deles, a pasta está sendo trocada (a atualização do padeiro): fica o que se tem
			if (names.length < 2 || names.indexOf('icons.json') < 0) return;

			await Promise.all(names.map(async function (f) {
				var st = await fs.stat(dir + '/' + f);
				var known = iconFiles[f];

				if (known && known.m === st.mtimeMs && known.s === st.size) {
					files[f] = known;
					return;
				}

				var text = await fs.readFile(dir + '/' + f, 'utf8');

				read++;
				if (isWhole(f, text)) files[f] = { m: st.mtimeMs, s: st.size, text: text };
				else if (known) files[f] = known; // pela metade: segue o de antes, e a próxima abertura lê de novo
			}));

			if (!read && names.length === Object.keys(iconFiles).length) return;

			if (!files['icons.json']) return;

			var now = iconsFrom(files);
			var old = {};

			iconCache.forEach(function (it) {
				old[it.key] = JSON.stringify(it);
			});
			iconFiles = files;
			iconCache = now.list;
			iconAliases = now.aliases;
			try {
				localStorage.setItem(ICONS_KEY, JSON.stringify({ dir: dir, files: files }));
			} catch (err) { }

			now.list.forEach(function (it) {
				if (old[it.key] && old[it.key] !== JSON.stringify(it)) repaintIcon(it.key);
			});
		} catch (err) { }
	}

	// o ícone que mudou na pasta, nos lugares em que já está na tela (o mesmo <svg>, com o desenho novo)
	function repaintIcon(key) {
		Array.prototype.forEach.call(document.querySelectorAll('svg[data-pad-icon]'), function (node) {
			if (iconKey(node.getAttribute('data-pad-icon')) !== key) return;

			var box = document.createElement('div');

			box.innerHTML = iconMarkup(key);

			var fresh = box.firstElementChild;

			if (!fresh) return;
			node.innerHTML = fresh.innerHTML;
			if (fresh.getAttribute('viewBox')) node.setAttribute('viewBox', fresh.getAttribute('viewBox'));
			node._lottie = false;
			node.classList.toggle('pad-lottie', fresh.classList.contains('pad-lottie'));
			node.classList.toggle('is-tint', fresh.classList.contains('is-tint'));
			if (fresh.hasAttribute('data-lottie')) {
				node.setAttribute('data-lottie', key);
				mountLottie(node);
			} else node.removeAttribute('data-lottie');
		});
	}

	// o ícone que não está no que se tem (novo na pasta, antes de a conferência terminar): lido na hora, só ele
	function iconNow(key) {
		if (!PAD_NODE.fs || !key || iconTried[key] || key.length > 80 || /[\\\/'"]/.test(key)) return null;
		iconTried[key] = true;

		var found = null;

		['.json', '.svg'].forEach(function (ext) {
			if (found) return;

			try {
				found = iconOf({ key: key }, key + ext, PAD_NODE.fs.readFileSync(iconDir() + '/' + key + ext, 'utf8'));
			} catch (err) { }
		});
		if (found) iconCache = iconCache.concat(found);

		return found;
	}

	function iconKey(key) {
		return ICONES_ANTIGOS[key] || iconAliases[key] || key;
	}

	function findIcon(key) {
		var list = iconList();

		key = iconKey(key);

		for (var i = 0; i < list.length; i++) {
			if (list[i].key === key) return list[i];
		}

		return iconNow(key);
	}

	// o desenho do ícone: o svg do arquivo (sem tamanho fixo: quem o mostra decide) ou, num Lottie, o lugar onde a
	// animação entra (montada sozinha quando aparece na página; toca ao passar o mouse)
	// className (opcional): a classe do <svg>
	var iconCopies = 0;

	function iconMarkup(key, className) {
		var it = findIcon(key);
		var cls = className ? ' ' + className : '';

		if (!it) return '';
		// Lottie: um <svg> de verdade (as regras de tamanho dos ícones valem para ele), com a animação dentro
		if (it.type === 'lottie') return '<svg viewBox="0 0 24 24" class="pad-lottie' + (it.tint ? ' is-tint' : '') + cls + '" data-pad-icon="' + it.key + '" data-lottie="' + it.key + '" aria-hidden="true"></svg>';

		// só a tag do svg perde o tamanho fixo (os retângulos de dentro mantêm o deles); '{u}' (ids de máscaras e
		// recortes) ganha um sufixo próprio de cada cópia
		var copy = '-i' + ++iconCopies;

		return it.svg.replace(/\{u\}/g, copy).replace(/<svg\b[^>]*>/, function (tag) {
			return tag.replace(/\s(width|height)="[^"]*"/g, '').replace(/<svg\b/, '<svg data-pad-icon="' + it.key + '" aria-hidden="true"' + (className ? ' class="' + className + '"' : ''));
		});
	}

	// os <svg data-icon="nome"> do HTML ganham o desenho do ícone da biblioteca (o svg fica com as classes e o
	// tamanho dele)
	function fillIcons(root) {
		Array.prototype.forEach.call(root.querySelectorAll('svg[data-icon]'), function (node) {
			var box = document.createElement('div');

			box.innerHTML = iconMarkup(node.getAttribute('data-icon'));
			if (box.firstElementChild) node.innerHTML = box.firstElementChild.innerHTML;
			node.setAttribute('data-pad-icon', node.getAttribute('data-icon'));
		});
	}

	// Lottie: carrega a biblioteca (lib/lottie_light.min.js) na primeira vez e monta cada lugar que aparecer
	var lottieLoading = null;

	function withLottie(fn) {
		if (window.lottie) return fn();
		if (!lottieLoading) {
			lottieLoading = [];

			var script = document.createElement('script');

			script.src = 'lib/lottie_light.min.js';
			script.onload = function () {
				lottieLoading.forEach(function (f) {
					f();
				});
			};
			document.head.appendChild(script);
		}
		lottieLoading.push(fn);
	}

	function mountLottie(node) {
		if (node._lottie) return;

		var it = findIcon(node.getAttribute('data-lottie'));

		if (!it || it.type !== 'lottie') return;
		node._lottie = true;
		withLottie(function () {
			// a animação monta num lugar à parte e o desenho dela passa para o nosso <svg> (a biblioteca segue
			// animando os mesmos elementos)
			var box = document.createElement('div');
			var anim = window.lottie.loadAnimation({ container: box, renderer: 'svg', loop: false, autoplay: false, animationData: JSON.parse(JSON.stringify(it.data)) });
			var drawn = box.querySelector('svg');
			var host = node.closest('button, .dropdown-item, .dropdown-trigger, .combo-item, .tab, .cat-line') || node;

			if (drawn) {
				node.setAttribute('viewBox', drawn.getAttribute('viewBox') || '0 0 24 24');
				while (drawn.firstChild) node.appendChild(drawn.firstChild);
			}

			anim.goToAndStop(0, true);
			host.addEventListener('mouseenter', function () {
				anim.goToAndPlay(0, true);
			});
		});
	}

	if (window.MutationObserver) {
		new MutationObserver(function (records) {
			records.forEach(function (r) {
				Array.prototype.forEach.call(r.addedNodes, function (n) {
					if (n.nodeType !== 1) return;
					if (n.matches && n.matches('.pad-lottie')) mountLottie(n);
					if (n.querySelectorAll) Array.prototype.forEach.call(n.querySelectorAll('.pad-lottie'), mountLottie);
				});
			});
		}).observe(document.documentElement, { childList: true, subtree: true });
	}

	// PAD_UTIL.tipoIcon(icon) → '<svg …>' do ícone escolhido para o tipo na aba TIPOS DE PROJETO ('' = sem
	// ícone: quem chama usa a pasta). nada pelo nome: vale só o escolhido
	function tipoIcon(icon) {
		return icon ? iconMarkup(icon) : '';
	}

	// a lista do seletor: [{ key, label, svg }]
	function iconLibrary() {
		return iconList().map(function (it) {
			return { key: it.key, label: it.label, svg: iconMarkup(it.key) };
		});
	}

	// A lixeira de uma linha (fora do campo, à direita): o mesmo botão da configuração
	var TRASH_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><g class="trash-lid"><path d="M4.5 7h15" /><path d="M10 7V5h4v2" /></g><path d="M6.5 7h11l-1 12.5h-9z" /><path d="M10 11v5M14 11v5" /></svg>';

	function trashButton(title, onClick) {
		var btn = document.createElement('button');

		btn.type = 'button';
		btn.className = 'row-del';
		btn.title = title;
		btn.setAttribute('aria-label', title);
		btn.innerHTML = TRASH_SVG;
		btn.addEventListener('click', onClick);

		return btn;
	}

	// Excluir uma linha: ela esmaece, 'done' monta a lista de novo (já sem ela) e o que estava embaixo (as linhas
	// seguintes, o '+ novo' e o resto da seção) desliza da posição antiga para a nova. opts (opcional):
	//   exclusive: enquanto uma linha esmaece, excluir outra não anima (só exclui)
	//   skipEnter: as linhas da lista montada de novo entram já paradas (sem a animação de entrada)
	var removing = false;

	function removeRow(row, done, opts) {
		var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
		var exclusive = !!(opts && opts.exclusive);
		var finish = function () {
			done();
			if (opts && opts.skipEnter && list) {
				Array.prototype.forEach.call(list.children, function (c) {
					c.style.animation = 'none';
				});
			}
		};
		var list = row && row.parentElement;

		if (!row || !row.animate || reduce || (exclusive && removing)) return finish();

		var index = Array.prototype.indexOf.call(list.children, row);
		var tops = Array.prototype.slice.call(list.children, index + 1).map(function (c) {
			return c.getBoundingClientRect().top;
		});
		var after = [];

		for (var node = list; node && node !== document.body; node = node.parentElement) {
			for (var sib = node.nextElementSibling; sib; sib = sib.nextElementSibling) after.push({ node: sib, top: sib.getBoundingClientRect().top });
			if (node.classList && (node.classList.contains('cfg-card') || node.classList.contains('cfg-pane'))) break;
		}

		var slide = function (n, oldTop) {
			var dy = oldTop - n.getBoundingClientRect().top;

			if (Math.abs(dy) >= 1) n.animate([{ transform: 'translateY(' + dy + 'px)' }, { transform: 'none' }], { duration: 220, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' });
		};

		row.style.pointerEvents = 'none';
		if (exclusive) removing = true;
		var fade = row.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 110, easing: 'ease-out', fill: 'forwards' });

		fade.onfinish = function () {
			if (exclusive) removing = false;
			finish();
			// a linha que só se esconde (não sai da página) volta ao normal para quando aparecer de novo (só o
			// esmaecimento daqui: as outras animações da linha seguem)
			fade.cancel();
			row.style.pointerEvents = '';
			Array.prototype.slice.call(list.children, index).forEach(function (c, j) {
				if (tops[j] != null) slide(c, tops[j]);
			});
			after.forEach(function (it) {
				if (document.body.contains(it.node)) slide(it.node, it.top);
			});
		};
	}

	// Depois de instalar fontes: pede ao After Effects que enxergue as novas e passe as camadas com fonte substituída
	// para a de verdade (host: fontsSync), de segundo em segundo, até não faltar nada (ou 'tries' vezes). 'done'
	// (opcional): outra condição para parar (ex: a conferência das fontes do template). → a última resposta do host
	async function syncFonts(call, tries, done) {
		var res = { supported: false, replaced: 0, missing: [] };
		var replaced = 0;

		for (var t = 0; t < (tries || 15); t++) {
			try {
				res = await call('fontsSync');
			} catch (err) {
				return res;
			}

			replaced += res.replaced || 0;

			var ok = done ? await done() : !res.missing.length;

			if (ok || (!res.supported && !done)) break;

			await new Promise(function (r) {
				setTimeout(r, 1000);
			});
		}

		res.replaced = replaced;

		return res;
	}

	// o atalho de desfazer do After Effects, como a pessoa usa: Cmd+Z no Mac (o Ctrl+Z não desfaz lá), Ctrl+Z no
	// Windows. para os avisos ("· Cmd+Z desfaz")
	var UNDO_KEY = /Mac/i.test((navigator.platform || '') + ' ' + (navigator.userAgent || '')) ? 'Cmd+Z' : 'Ctrl+Z';

	// O segundo clique de uma confirmação (migrar, renomear, limpar tudo…): o botão troca para "Confirmar" e o segundo
	// clique, no mesmo lugar, é que vale. o clique duplo (e.detail > 1) e o que vem logo depois da troca (o Ctrl+Enter
	// apertado duas vezes, o reflexo de quem já clicava) não valem: a pessoa precisa ter lido a pergunta.
	//   var segundo = PAD_UTIL.segundoClique();       // pausa em ms (700 por padrão)
	//   segundo.armar();                              // na hora em que o botão trocou para "Confirmar"
	//   if (!segundo.vale(e)) return;                 // no clique que confirma (e: o evento do clique; opcional)
	// o mesmo serve ao botão que aparece no lugar do outro (o Parar no lugar do Confirmar): arme quando ele aparecer
	function segundoClique(pausa) {
		var espera = pausa == null ? 700 : pausa;
		var desde = 0;

		return {
			armar: function () {
				desde = Date.now();
			},
			vale: function (e) {
				if (e && e.detail > 1) return false;

				return !desde || Date.now() - desde >= espera;
			}
		};
	}

	// O caminho colado: sem as aspas de "Copiar como caminho" do Windows (ou as simples, de arrastar do Terminal) e sem
	// os espaços das pontas. o mesmo entendimento em todo campo de caminho (o ADAPTADOR faz o dele em converter.js)
	function limparCaminho(text) {
		var t = String(text == null ? '' : text).trim();
		var m = /^(["'])([\s\S]*)\1$/.exec(t);

		while (m) {
			t = m[2].trim();
			m = /^(["'])([\s\S]*)\1$/.exec(t);
		}

		return t;
	}

	// O foco depois de refazer a tela: guarda quem tem o foco agora e devolve a função que o devolve depois (o botão que
	// ficou desligado durante a ação, a lista refeita). acha o elemento pelo id, ou pela tag com os data-* e o
	// aria-label dele; se ele não existe mais ou está desligado, vai para o primeiro plano B que der (um elemento, ou
	// uma lista deles, opcional). se a pessoa já levou o foco para outro lugar, não mexe.
	//   var voltar = PAD_UTIL.guardarFoco([botaoPrincipal, botaoDesfazer]);  … a ação e o render …  voltar();
	function guardarFoco(planoB) {
		var a = document.activeElement;
		var seletor = '';

		if (a && a !== document.body && a.tagName) {
			if (a.id) {
				seletor = '#' + (window.CSS && CSS.escape ? CSS.escape(a.id) : a.id);
			} else {
				var marca = '';

				Array.prototype.forEach.call(a.attributes, function (at) {
					if (/^data-/.test(at.name) || at.name === 'aria-label') marca += '[' + at.name + '="' + String(at.value).replace(/(["\\])/g, '\\$1') + '"]';
				});
				if (marca) seletor = a.tagName.toLowerCase() + marca; // sem marca nenhuma, qualquer um da tag serviria: fica só o plano B
			}
		}

		var pode = function (el) {
			return !!el && !el.disabled && !!el.getClientRects().length;
		};

		return function () {
			var ativo = document.activeElement;

			// o desligado ainda aparece como ativo em alguns navegadores: não é foco de verdade
			if (ativo && ativo !== document.body && !ativo.disabled) return;

			var alvo = null;

			try {
				alvo = seletor ? document.querySelector(seletor) : null;
			} catch (err) { }

			var outros = planoB ? [].concat(planoB) : [];

			for (var i = 0; !pode(alvo) && i < outros.length; i++) alvo = outros[i];
			if (pode(alvo)) alvo.focus();
		};
	}

	// as fontes enviadas ao Windows que não apareceram na pasta de fontes dele (o PowerShell não diz se deu certo)
	function semConfirmacao(names) {
		return 'enviadas, sem confirmação do Windows: ' + names.slice(0, 3).join(', ') + (names.length > 3 ? ' e mais ' + (names.length - 3) : '') + ' (confira na pasta Fontes)';
	}

	// o After Effects sem acesso à rede e aos arquivos: o erro, com o caminho das preferências de cada sistema
	function semRede(code) {
		return '#' + code + ' - sem acesso a rede... habilite "Allow Scripts to Write Files and Access Network" em ' + (UNDO_KEY === 'Cmd+Z' ? 'After Effects > Settings' : 'Edit > Preferences') + ' > Scripting & Expressions.';
	}

	/* ---------------------------------------------------------------
	   a barra: as gavetas e as ferramentas soltas (a mesma regra da tabela de seções, regras/configuracao.js: limparBarra)
	   items: a ordem, plana; as ferramentas de uma gaveta ficam juntas (a ordem delas é a de dentro da gaveta).
	   hidden: as ferramentas escondidas, 'gaveta:<chave>' (a gaveta inteira) e 'links'
	   --------------------------------------------------------------- */
	// o catálogo das ferramentas da barra, lido pela barra (bar.js: as ações), pelo tour (tour.js) e pela configuração
	// (configuracao/ferramentas.js, aba LAYOUT). key: o id (btn-<key>); label: o nome na barra; icon: o desenho (js/icons.js); name: o
	// apelido; win: a janela que o clique abre ('left', 'right' ou nenhuma); leftTip / rightTip: o que o clique esquerdo e o
	// direito fazem, na dica da barra. O tour e a configuração usam o mesmo nome e os mesmos textos da barra (barToolClicks).
	// nameBoth: o apelido vai nos dois cliques, como a dica da barra do botão do projeto
	// tour: false, o tour pula a ferramenta; tourExtra { l, r } e configExtra: a explicação que só o tour ou a configuração dá
	var BAR_TOOLS = [
		{ key: 'preencher', label: 'Preencher', icon: 'fill', name: 'A FORMA', win: 'left', leftTip: 'preencher um template e criar a fila de render' },
		{ key: 'duplicar', label: 'Duplicar', icon: 'duplicate', name: 'A FORMINHA', win: 'left', leftTip: 'duplicar a comp e preencher os textos selecionados' },
		{ key: 'criar-template', label: 'Criar', icon: 'template-new', name: 'O CONFEITEIRO', win: 'left', leftTip: 'criar um template a partir da comp aberta' },
		{ key: 'fontes', label: 'Fontes', icon: 'fonts', name: 'O TIPÓGRAFO', win: 'right', leftTip: 'instalar as fontes que faltam no projeto', rightTip: 'ver as fontes do projeto: trocar e copiar para uma pasta' },
		{ key: 'projeto', label: 'Projetos', icon: 'form', name: 'O PROJETISTA', win: 'left', leftTip: 'projeto novo pela atração ou um projeto recente', rightTip: 'alterar os dados do projeto aberto', nameBoth: true, configExtra: 'salvar o projeto' },
		{ key: 'coletar', label: 'Coletar', icon: 'coletar', name: 'O CATADOR', win: 'right', leftTip: 'coletar os arquivos do projeto na pasta dele', rightTip: 'ver os arquivos do projeto e resolver os que faltam' },
		{ key: 'render', label: 'Render', icon: 'render', name: 'O FORNO', leftTip: 'pôr o render final das comps na fila, na pasta de output', rightTip: 'pôr um preview das comps na fila, na pasta de previews' },
		{ key: 'importar', label: 'Importar AEP', icon: 'import', name: 'O VERSIONADOR', win: 'right', leftTip: 'importar um projeto do After de qualquer versão', rightTip: 'salvar o projeto em versões mais velhas do After',
			tourExtra: { l: ' (converte o mais novo)' } },
		// o conversor de caminhos (a janela d'O ADAPTADOR) fica sem botão por enquanto
		{ key: 'pastas', label: 'Pastas', icon: 'folders', name: 'O ADAPTADOR', leftTip: 'abrir a pasta do output (a do último item da fila de render)', rightTip: 'abrir a pasta do projeto' },
		{ key: 'copiar-output', label: 'Copiar output', icon: 'clipboard', name: 'O CONTINUÍSTA', leftTip: 'copiar dados e caminhos dos renders dos últimos 5 minutos', rightTip: 'copiar a imagem dos renders dos últimos 5 minutos',
			tourExtra: { r: ', para colar no Teams' } },
		{ key: 'renomear', label: 'Renomear', icon: 'rename', name: 'O ETIQUETADOR', leftTip: 'renomear as comps selecionadas', rightTip: 'renomear todos os outputs da fila de render' },
		{ key: 'organizar', label: 'Organizar', icon: 'organize', name: 'O CONTRARREGRA', win: 'right', leftTip: 'organizar o projeto (selecione antes as comps que vão para o render)', rightTip: 'aplicar etiquetas nos itens do projeto' },
		// o tour pula O ARQUIVISTA e o Logo Globo
		{ key: 'arquivos', label: 'Arquivos', icon: 'files', name: 'O ARQUIVISTA', win: 'left', leftTip: 'renomear os arquivos e as pastas de uma pasta', tour: false },
		{ key: 'buscar', label: 'Buscar', icon: 'search', name: 'O ACESSORISTA', win: 'left', leftTip: 'buscar caminhos de atrações, filmes, Teams e Trello', rightTip: 'buscar nos textos dos layers do projeto' },
		{ key: 'logo-globo', label: 'Logo Globo', icon: 'logo-globo', name: 'LOGO GLOBO', leftTip: 'logo animado', rightTip: 'logo parado', tour: false }
	];

	// as gavetas: o nome na barra, o ícone e o apelido (as ferramentas de dentro: BAR_GROUPS)
	var BAR_GROUP_INFO = {
		templates: { label: 'Templates', icon: 'templates', name: 'TEMPLATES' },
		projeto: { label: 'Projeto', icon: 'project', name: 'PROJETO' },
		organizar: { label: 'Organização', icon: 'organization', name: 'ORGANIZAÇÃO' }
	};

	// os dois cliques de uma ferramenta como a dica da barra os escreve: [apelido, texto]; o apelido vai só no clique
	// que abre a janela (win), ou nos dois (nameBoth). r: null, sem clique direito
	function barToolClicks(t) {
		return {
			l: [t.win === 'left' || t.nameBoth ? t.name : '', t.leftTip],
			r: t.rightTip ? [t.win === 'right' || t.nameBoth ? t.name : '', t.rightTip] : null
		};
	}

	function barTool(key) {
		return BAR_TOOLS.filter(function (t) {
			return t.key === key;
		})[0] || null;
	}

	var BAR_GROUPS = { templates: ['preencher', 'duplicar', 'criar-template'], projeto: ['projeto', 'fontes', 'coletar', 'render'], organizar: ['renomear', 'organizar', 'arquivos'] };
	var BAR_LOOSE = ['importar', 'pastas', 'copiar-output', 'buscar', 'logo-globo'];
	var BAR_DEFAULT = ['preencher', 'duplicar', 'criar-template', 'divider', 'projeto', 'fontes', 'coletar', 'render', 'divider', 'renomear', 'organizar', 'arquivos', 'divider', 'pastas', 'copiar-output', 'buscar', 'importar', 'logo-globo'];
	// a ferramenta nova que falta num layout guardado entra logo depois desta (se ela está na barra), não no fim
	var BAR_NEW_AFTER = { 'copiar-output': 'pastas' };

	function barGroupOf(key) {
		for (var g in BAR_GROUPS) {
			if (BAR_GROUPS[g].indexOf(key) >= 0) return g;
		}

		return '';
	}

	// o formato de antes (com 'templates' e as gavetas montadas pela primeira ferramenta) vira o de agora: cada
	// gaveta no lugar da primeira ferramenta dela, com a ordem de dentro padrão
	function barLayout(o) {
		var list = o && o.items && o.items.length ? o.items : BAR_DEFAULT;
		var old = list.indexOf('templates') >= 0;
		var items = [];
		var seen = {};
		var hidden = [];

		list.forEach(function (raw) {
			var key = String(raw).toLowerCase();

			if (key === 'divider') {
				if (items.length && items[items.length - 1] !== 'divider') items.push(key);
				return;
			}

			var group = key === 'templates' ? 'templates' : barGroupOf(key);

			if (group) {
				if (seen['gaveta:' + group]) return;
				seen['gaveta:' + group] = true;

				// as de dentro: na ordem da lista (as que faltam, no fim da gaveta); no formato de antes, a padrão
				var mine = old ? [] : list.filter(function (k) {
					return BAR_GROUPS[group].indexOf(k) >= 0;
				});

				BAR_GROUPS[group].forEach(function (m) {
					if (mine.indexOf(m) < 0) mine.push(m);
				});
				mine.forEach(function (m) {
					if (!seen[m]) {
						seen[m] = true;
						items.push(m);
					}
				});
				return;
			}

			if (BAR_LOOSE.indexOf(key) >= 0 && !seen[key]) {
				seen[key] = true;
				items.push(key);
			}
		});

		// gaveta ou ferramenta nova (ou esquecida): no fim
		Object.keys(BAR_GROUPS).forEach(function (g) {
			if (!seen['gaveta:' + g]) BAR_GROUPS[g].forEach(function (m) {
				items.push(m);
			});
		});
		BAR_LOOSE.forEach(function (k) {
			if (seen[k]) return;

			var at = BAR_NEW_AFTER[k] ? items.indexOf(BAR_NEW_AFTER[k]) : -1;

			if (at >= 0) items.splice(at + 1, 0, k);
			else items.push(k);
		});
		while (items.length && items[items.length - 1] === 'divider') items.pop();

		((o && o.hidden) || []).forEach(function (raw) {
			var k = String(raw).toLowerCase();

			if (k === 'templates') k = 'gaveta:templates';
			if ((k === 'links' || items.indexOf(k) >= 0 || (k.indexOf('gaveta:') === 0 && BAR_GROUPS[k.slice(7)])) && hidden.indexOf(k) < 0) hidden.push(k);
		});

		return { items: items, hidden: hidden };
	}

	// A barra de tokens das pastas de output de template: um clique põe o token no último campo de output usado (no
	// cursor), ou no primeiro. list: o elemento com os campos. onInput(input): avisa a mudança (o input dispara). Os
	// tokens são os que o host troca no output (regras/tokens-do-caminho.js: DO_OUTPUT); aqui, só a dica de cada um
	var OUT_TOKEN_HINTS = { ano: 'o ano atual (2026)', mes: 'o mês atual (01 a 12)', mes_extenso: 'o mês atual por extenso (NOVEMBRO)', proximo_mes: 'o próximo mês por extenso (DEZEMBRO)', proximo_mes_num: 'o número do próximo mês (12)', ano_proximo_mes: 'o ano do próximo mês (em dezembro, o que vem)', atracao: 'a atração do template' };

	function outputTokens(list) {
		var bar = document.createElement('div');
		var last = null;

		bar.className = 'out-tokens';
		list.addEventListener('focusin', function (e) {
			if (e.target.tagName === 'INPUT') last = e.target;
		});
		bar.appendChild(Object.assign(document.createElement('span'), { className: 'out-tokens-label', textContent: 'tokens (o caminho vale todo ano):' }));
		window.PAD_TOKENS_DO_CAMINHO.DO_OUTPUT.forEach(function (name) {
			var b = document.createElement('button');

			b.type = 'button';
			b.className = 'out-token';
			b.textContent = '{' + name + '}';
			b.title = OUT_TOKEN_HINTS[name];
			b.addEventListener('mousedown', function (e) {
				e.preventDefault(); // o campo continua com o foco (e o cursor)
			});
			b.addEventListener('click', function () {
				var input = last && last.isConnected ? last : list.querySelector('input');

				if (!input) return;

				var at = typeof input.selectionStart === 'number' && document.activeElement === input ? input.selectionStart : input.value.length;
				var end = typeof input.selectionEnd === 'number' && document.activeElement === input ? input.selectionEnd : at;
				var tok = '{' + name + '}';

				input.value = input.value.slice(0, at) + tok + input.value.slice(end);
				input.focus();
				input.setSelectionRange(at + tok.length, at + tok.length);
				input.dispatchEvent(new Event('input', { bubbles: true }));
			});
			bar.appendChild(b);
		});

		return bar;
	}

	// os avisos do host (o que era alert() nas libs antigas): na linha do rodapé da janela, como aviso. a barra tem o
	// dela (bar.js) e marca o evento como tratado
	window.addEventListener('pad-notes', function (e) {
		if (e.defaultPrevented || !e.detail || !e.detail.notes) return;

		var line = document.querySelector('.fw-status');

		if (!line) return;
		line.textContent = e.detail.notes.join(' · ');
		line.title = e.detail.notes.join('\n');
		line.className = 'fw-status is-error';
	});

	fillIcons(document);

	window.PAD_UTIL = { barTools: BAR_TOOLS, barTool: barTool, barToolClicks: barToolClicks, barGroupInfo: BAR_GROUP_INFO, barGroups: BAR_GROUPS, barDefault: BAR_DEFAULT, barGroupOf: barGroupOf, barLayout: barLayout, undoKey: UNDO_KEY, segundoClique: segundoClique, limparCaminho: limparCaminho, guardarFoco: guardarFoco, semRede: semRede, semConfirmacao: semConfirmacao, iconEntry: findIcon, trashButton: trashButton, removeRow: removeRow, decodeIcon: decodeIcon, ovenLoader: ovenLoader, fileUrl: fileUrl, toast: toast, statusLine: statusLine, errorText: errorText, bindMenu: bindMenu, pathLine: pathLine, when: when, tipoIcon: tipoIcon, iconMarkup: iconMarkup, fillIcons: fillIcons, iconLibrary: iconLibrary, syncFonts: syncFonts, outputTokens: outputTokens };

	// os arquivos de código que a página carrega (os <script src> e as folhas de estilo dela), relativos à pasta
	// extension, para a barra saber quando o código mudou na rede. doc: o documento; href: o endereço da página
	function codeFilesOf(doc, href) {
		var base = new URL('..', href).href; // a pasta extension (a de cima da client)
		var out = [];

		Array.prototype.forEach.call(doc.querySelectorAll('script[src], link[rel="stylesheet"][href]'), function (node) {
			var url = new URL(node.getAttribute('src') || node.getAttribute('href'), href).href.split(/[?#]/)[0];
			var file = url.indexOf(base) === 0 ? decodeURIComponent(url.slice(base.length)) : '';

			if (file && out.indexOf(file) < 0) out.push(file);
		});

		return out;
	}

	var DOUBLE_MS = 200; // o intervalo de um clique duplo rápido (depoisDeDigitar.guard)

	// a espera de quem digita num filtro: fn roda uma vez, depois da última letra (refazer uma lista longa a cada tecla
	// atrasava a letra). now(): o que está esperando roda já (o Enter e as setas usam a lista do texto de agora)
	function depoisDeDigitar(fn, ms) {
		var timer = null;

		function later() {
			clearTimeout(timer);
			timer = setTimeout(later.now, ms || 120);
		}

		later.now = function () {
			if (timer === null) return;
			clearTimeout(timer);
			timer = null;
			fn();
		};

		// a lista que o filtro refaz (list) e o campo dele (field). nos instantes da espera, ela ainda é a do texto de
		// antes: um clique ou o foco numa linha primeiro refaz a lista, e o clique não vale (a pessoa não viu a linha que
		// ficou ali). same(node): o mesmo elemento na lista refeita, para o foco (null se a linha saiu: vai para o campo)
		later.guard = function (list, field, same) {
			var ignore = false; // o clique em curso não vale
			var stoppedAt = -1e9; // a hora do último clique cancelado
			var halved = false; // o primeiro clique do clique duplo foi cancelado: o duplo não vale

			function stop(e) {
				e.preventDefault();
				e.stopImmediatePropagation();
			}

			list.addEventListener('mousedown', function (e) {
				if (e.target === list) return later.now(); // a barra de rolagem

				// o segundo de um clique duplo rápido saiu antes de a pessoa ver a lista nova; depois disso, vale
				ignore = timer !== null || (e.detail > 1 && e.timeStamp - stoppedAt < DOUBLE_MS);
				if (timer !== null) {
					stoppedAt = e.timeStamp;
					halved = true;
				} else if (e.detail <= 1) halved = false;
				if (!ignore) return;
				later.now();
				stop(e);
			}, true);
			['click', 'dblclick'].forEach(function (type) {
				list.addEventListener(type, function (e) {
					var off = type === 'dblclick' ? halved : ignore && e.detail; // detail 0: o Enter e o Espaço na linha

					if (timer === null && !off) return;
					later.now();
					stop(e);
				}, true);
			});
			list.addEventListener('focusin', function (e) {
				if (timer === null) return;

				var node = e.target;

				later.now();
				if (list.contains(document.activeElement)) return;
				((same && same(node)) || field).focus();
			});
		};

		return later;
	}

	var leiturasNoAr = []; // o larga() de cada leitura do digitado na pausa ou lendo: a janela fechando larga todas

	window.addEventListener('pagehide', function () {
		leiturasNoAr.slice().forEach(function (larga) {
			larga();
		});
	});

	// a leitura assíncrona do que a pessoa digita (a busca, a conversão, os nomes): espera a pausa, lê, e só a resposta do
	// texto de agora entra. o filtro na memória, sem resposta a esperar, usa o depoisDeDigitar.
	//   var busca = PAD_UTIL.leituraDoDigitado({
	//       pausa: 220,                               // ms depois da última letra
	//       ler: function (vez) { return call(…); },  // devolve a Promise do valor. entre um await e outro, conferir o vez.vale()
	//       mostrar: function (valor, vez) { … },     // mostrar, falhou e apagou: só para a vez de agora, e uma vez cada
	//       falhou: function (err, vez) { … },        // obrigatório: calar a falha é uma escolha escrita. também mostra o defeito do mostrar
	//       apagou: function (vez) { … },             // opcional: o texto ficou vazio (na hora, sem pausa e sem ler)
	//       vazio: function (vez) { … }               // opcional: o que conta como vazio (só espaços, por padrão). o que ele lançar é falha
	//   });
	//   busca.digitou(texto, contexto) → vez   // a pessoa mexeu: lê depois da pausa. a vez muda já na tecla: a resposta no ar não entra mais
	//   busca.le(texto, contexto, comPausa) → vez // a janela relê (a comp que mudou, os filmes que chegaram): já ou, comPausa, depois dela
	//   busca.larga() → vez                    // nada a ler: a de antes não vale mais, e quem espera é solto
	//   busca.desiste()                        // a pessoa saiu do campo: larga só a espera do Enter (desteTexto); a leitura segue
	//   busca.noAr(), busca.vez(), busca.lida() // na pausa ou lendo; a de agora; a última respondida (null: nenhuma, ou largada)
	//   await busca.espera(prazo, desteTexto)  // 'pronta' | 'falhou' | 'demorou' | 'largada', depois do mostrar. prazo 0: sem prazo
	// vez: { texto, contexto, falhou, vale() }; o contexto é o que a leitura precisa além do texto (de qual campo, a pasta).
	// o prazo é da espera: estourado, a leitura continua, e a resposta entra. desteTexto (o Enter): o digitou (mesmo que seja
	// o mesmo texto, colado por cima), o le de outro texto, o desiste ou outra espera dessas larga esta; o le do mesmo texto,
	// não. sem ele (o botão), a espera segue até a resposta do texto novo
	function leituraDoDigitado(o) {
		if (!o.falhou) throw new Error('leituraDoDigitado: falta o falhou');

		var vez = null;
		var lida = null;
		var noAr = false;
		var ocupada = false; // dentro do mostrar, do falhou, do apagou ou do vazio: quem espera só é solto no fim dele
		var timer = null;
		var esperas = [];

		function marcaNoAr(sim) {
			noAr = sim;
			leiturasNoAr = leiturasNoAr.filter(function (fn) {
				return fn !== larga;
			});
			if (sim) leiturasNoAr.push(larga);
		}

		// solta as esperas (as que passam no quais; sem ele, todas) com o resultado
		function solta(res, quais) {
			esperas = esperas.filter(function (e) {
				if (quais && !quais(e)) return true;
				clearTimeout(e.timer);
				e.resolve(res);

				return false;
			});
		}

		function resultado() {
			if (!lida) return 'largada';

			return lida.falhou ? 'falhou' : 'pronta';
		}

		function cria(texto, contexto) {
			var v = {
				texto: texto,
				contexto: contexto,
				falhou: false,
				vale: function () {
					return v === vez;
				}
			};

			return v;
		}

		function troca(v) {
			clearTimeout(timer);
			marcaNoAr(false);
			vez = v;
		}

		// o defeito da janela não vira uma rejeição sem dono nem prende quem espera: sai à parte, como erro da página
		function tenta(fn) {
			try {
				fn();

				return null;
			} catch (err) {
				setTimeout(function () {
					throw err;
				}, 0);

				return { err: err };
			}
		}

		function fim(v, falhou, fn) {
			if (!v.vale()) return;

			var dentro = ocupada;

			marcaNoAr(false); // antes de mostrar: ele pode começar outra leitura, e quem espera segue esperando
			v.falhou = falhou;
			lida = v;
			ocupada = true;

			var defeito = tenta(fn);

			if (defeito) v.falhou = true;
			if (defeito && !falhou && v.vale()) tenta(function () {
				o.falhou(defeito.err, v);
			});
			ocupada = dentro;
			if (!dentro && !noAr) solta(resultado());
		}

		function ler(v, fn) {
			new Promise(function (resolve) {
				resolve(fn(v)); // o que ele lançar na hora também é falha
			}).then(function (valor) {
				fim(v, false, function () {
					o.mostrar(valor, v);
				});
			}, function (err) {
				fim(v, true, function () {
					o.falhou(err, v);
				});
			});
		}

		function largaOEnter(menosO) {
			solta('largada', function (e) {
				return e.desteTexto && e.texto !== menosO;
			});
		}

		function comeca(texto, contexto, pessoa, comPausa) {
			var v = cria(texto, contexto);
			var pausa = comPausa ? o.pausa : 0;
			var leitura = o.ler;
			var dentro = ocupada;
			var vazio = false;

			// antes de trocar a vez: o que o vazio fizer com a leitura fica para trás, e vale esta
			ocupada = true;
			try {
				vazio = o.vazio ? o.vazio(v) : !String(texto).trim();
			} catch (err) {
				pausa = 0;
				leitura = function () {
					throw err;
				};
			}
			ocupada = dentro;

			troca(v);
			largaOEnter(pessoa ? undefined : texto);

			if (vazio) {
				fim(v, false, function () {
					if (o.apagou) o.apagou(v);
				});

				return v;
			}

			marcaNoAr(true);
			if (pausa) timer = setTimeout(function () {
				ler(v, leitura);
			}, pausa);
			else ler(v, leitura);

			return v;
		}

		function larga() {
			var v = cria('');

			troca(v);
			lida = null;
			solta('largada');

			return v;
		}

		return {
			digitou: function (texto, contexto) {
				return comeca(texto, contexto, true, true);
			},
			le: function (texto, contexto, comPausa) {
				return comeca(texto, contexto, false, comPausa);
			},
			larga: larga,
			desiste: function () {
				largaOEnter();
			},
			noAr: function () {
				return noAr;
			},
			vez: function () {
				return vez;
			},
			lida: function () {
				return lida;
			},
			espera: function (prazo, desteTexto) {
				if (!noAr && !ocupada) return Promise.resolve(resultado());
				if (desteTexto) largaOEnter();

				return new Promise(function (resolve) {
					var e = { texto: vez ? vez.texto : '', desteTexto: !!desteTexto, resolve: resolve, timer: null };

					if (prazo) e.timer = setTimeout(function () {
						solta('demorou', function (x) {
							return x === e;
						});
					}, prazo);
					esperas.push(e);
				});
			}
		};
	}

	window.PAD_UTIL.depoisDeDigitar = depoisDeDigitar;
	window.PAD_UTIL.leituraDoDigitado = leituraDoDigitado;
	window.PAD_UTIL.vigiar = PAD_BRIDGE.vigiar; // o vigia periódico: js/bridge.js (as páginas sem o util.js também usam)
	window.PAD_UTIL.codeFilesOf = codeFilesOf;
})();
