/*

---------------------------------------------------------------
> a configuração: o mapa de drives (aba REDE)
---------------------------------------------------------------

As letras de drive e os servidores da rede, como cada computador os vê.
O arquivo registra a aba no janela-de-configuracao.js (C.registrarAba): as seções da equipe que ela edita e o bind.

*/

(function () {
	'use strict';

	var C = window.PAD_JANELA_DE_CONFIGURACAO;
	var call = C.call;
	var state = C.state;
	var $ = C.$;
	var el = C.el;
	var svg = C.svg;
	var miniButton = C.miniButton;
	var rowDelete = C.rowDelete;
	var updateDirty = C.updateDirty;

	function drivesForSave() {
		var d = state.drives;

		return {
			drives: d.drives.map(function (r) {
				return { letter: r.letter.trim().replace(/:$/, '').toUpperCase(), path: r.path.trim() };
			}),
			shares: d.shares.map(function (r) {
				return { share: r.share.trim(), server: r.server.trim() };
			}),
			defaultServer: d.defaultServer.trim()
		};
	}

	var SERVER_ICON = ['M5.5 4.5h13a1.5 1.5 0 0 1 1.5 1.5v3a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 9V6a1.5 1.5 0 0 1 1.5-1.5zM5.5 13.5h13a1.5 1.5 0 0 1 1.5 1.5v3a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 18v-3a1.5 1.5 0 0 1 1.5-1.5z', 'M7.5 7.5h.01M7.5 16.5h.01'];
	var NETWORK_ICON = ['M5.5 6h13a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2z', 'M3.5 13h17', 'M16.5 15.5h.01M13.5 15.5h.01']; // um HD

	function setDrives(d) {
		var clone = JSON.parse(JSON.stringify(d || { drives: [], shares: [], defaultServer: '' }));

		state.drives = {
			drives: clone.drives || [],
			shares: clone.shares || [],
			defaultServer: clone.defaultServer || ''
		};
		renderDrives();
	}

	// um campo com ícone e o × de remover dentro (como os caminhos das produções)
	function driveField(value, placeholder, label, icon, onInput, onRemove) {
		var line = el('div', 'cfg-path has-field-icon no-btn');
		var input = el('input', 'cfg-input');
		var remove = rowDelete('excluir', onRemove);
		var ico = svg(icon);

		ico.setAttribute('class', 'field-icon');
		input.type = 'text';
		input.value = value;
		input.placeholder = placeholder;
		input.spellcheck = false;
		input.setAttribute('aria-label', label);
		input.disabled = !state.available;
		remove.disabled = !state.available;
		input.addEventListener('input', function () {
			onInput(input.value);

			var row = line.closest('.drive-row');

			if (row) row.classList.remove('has-error');
			updateDirty();
		});
		line.appendChild(ico);
		line.appendChild(input);
		line.appendChild(remove);

		return line;
	}

	// campo de termos em chips: a vírgula (ou Enter) fecha o termo; backspace no campo vazio apaga o último.
	// o valor continua o texto "A, B, C" (o mesmo que a configuração guarda)
	function tagField(value, placeholder, label, icon, onInput, onRemove, clean) {
		var line = el('div', 'cfg-path has-field-icon tag-field no-btn');
		var box = el('div', 'cfg-input tag-box');
		var input = el('input', 'tag-input');
		var remove = rowDelete('excluir', onRemove);
		var ico = svg(icon);
		var tags = split(value);

		function split(text) {
			return String(text || '').split(',').map(function (x) {
				return x.trim();
			}).filter(Boolean);
		}

		function emit() {
			onInput(tags.concat(split(input.value)).join(', '));
			updateDirty();
		}

		function has(term) {
			return tags.some(function (t) {
				return t.toUpperCase() === term.toUpperCase();
			});
		}

		function commit() {
			split(input.value).forEach(function (term) {
				term = clean ? clean(term) : term.toUpperCase(); // como os outros campos do tipo
				if (term && !has(term)) tags.push(term);
			});
			input.value = '';
			draw();
			emit();
		}

		function draw() {
			Array.prototype.slice.call(box.querySelectorAll('.tag-chip')).forEach(function (c) {
				c.remove();
			});
			tags.forEach(function (term, i) {
				var chip = el('span', 'tag-chip');
				var x = el('button', 'tag-chip-x');

				chip.appendChild(el('span', null, term));
				x.type = 'button';
				x.title = 'tirar ' + term;
				x.setAttribute('aria-label', 'tirar ' + term);
				x.disabled = !state.available;
				x.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7 7 17" /></svg>';
				x.addEventListener('click', function (e) {
					e.stopPropagation();
					tags.splice(i, 1);
					draw();
					emit();
					input.focus();
				});
				chip.appendChild(x);
				box.insertBefore(chip, input);
			});
			input.placeholder = tags.length ? '' : placeholder;
		}

		ico.setAttribute('class', 'field-icon');
		input.type = 'text';
		input.spellcheck = false;
		input.setAttribute('aria-label', label);
		input.disabled = !state.available;
		remove.disabled = !state.available;
		input.addEventListener('input', function () {
			if (input.value.indexOf(',') >= 0) commit();
			else emit();
		});
		input.addEventListener('keydown', function (e) {
			if (e.key === 'Enter') {
				e.preventDefault();
				commit();
			} else if (e.key === 'Backspace' && !input.value && tags.length) {
				tags.pop();
				draw();
				emit();
			}
		});
		input.addEventListener('blur', function () {
			if (input.value.trim()) commit();
		});
		box.addEventListener('mousedown', function (e) {
			if (e.target === box) {
				e.preventDefault();
				input.focus();
			}
		});
		box.appendChild(input);
		draw();
		line.appendChild(ico);
		line.appendChild(box);
		line.appendChild(remove);

		return line;
	}

	// Campo de caminho com o botão de escolher a pasta e o × à direita (sem ícone de pasta à esquerda: o botão
	// já diz o que é). onPick recebe o caminho escolhido.
	function pathField(value, placeholder, label, onInput, onPick, onRemove) {
		var line = el('div', 'cfg-path one-btn');
		var input = el('input', 'cfg-input');
		var pick = miniButton('folder', 'escolher a pasta', async function () {
			var picked = PAD_BRIDGE.pickFolder(label, input.value);

			if (!picked) return;

			try {
				picked = (await call('canonicalPath', { path: picked })).path || picked;
			} catch (err) { }

			input.value = picked;
			onPick(picked);
		});
		var remove = rowDelete('excluir', onRemove);

		input.type = 'text';
		input.value = value;
		input.placeholder = placeholder;
		input.spellcheck = false;
		input.setAttribute('aria-label', label);
		input.disabled = pick.disabled = remove.disabled = !state.available;
		input.addEventListener('input', function () {
			onInput(input.value);
			updateDirty();
		});
		line.appendChild(input);
		line.appendChild(pick);
		line.appendChild(remove);

		return line;
	}

	function renderDrives() {
		if (!state.drives) return;

		var drives = $('drive-list');
		var shares = $('share-list');

		drives.textContent = '';
		shares.textContent = '';

		state.drives.drives.forEach(function (row, i) {
			var box = el('div', 'drive-row');
			var letter = el('input', 'cfg-input drive-letter');

			letter.type = 'text';
			letter.maxLength = 2;
			letter.value = row.letter ? row.letter.replace(/:$/, '') + ':' : '';
			letter.placeholder = 'X:';
			letter.title = 'letra do drive no Windows';
			letter.setAttribute('aria-label', 'letra do drive ' + (i + 1));
			letter.disabled = !state.available;
			letter.addEventListener('input', function () {
				row.letter = letter.value.replace(/[^a-z]/gi, '').slice(0, 1).toUpperCase();
				box.classList.remove('has-error');
				updateDirty();
			});
			letter.addEventListener('blur', function () {
				letter.value = row.letter ? row.letter + ':' : '';
			});

			box.appendChild(letter);
			box.appendChild(driveField(row.path, '//servidor/share/pasta', 'caminho de rede do drive ' + (row.letter || i + 1), NETWORK_ICON, function (v) {
				row.path = v;
			}, function () {
				state.drives.drives.splice(i, 1);
				renderDrives();
				updateDirty();
			}));
			drives.appendChild(box);
		});

		state.drives.shares.forEach(function (row, i) {
			var box = el('div', 'drive-row is-share');
			var share = el('input', 'cfg-input');

			share.type = 'text';
			share.value = row.share;
			share.placeholder = 'nome do volume';
			share.title = 'nome do volume no Mac (/Volumes/NOME)';
			share.spellcheck = false;
			share.setAttribute('aria-label', 'nome do volume ' + (i + 1));
			share.disabled = !state.available;
			share.addEventListener('input', function () {
				row.share = share.value;
				box.classList.remove('has-error');
				updateDirty();
			});

			box.appendChild(share);
			box.appendChild(driveField(row.server, 'servidor.empresa.com', 'servidor do volume ' + (row.share || i + 1), SERVER_ICON, function (v) {
				row.server = v;
			}, function () {
				state.drives.shares.splice(i, 1);
				renderDrives();
				updateDirty();
			}));
			shares.appendChild(box);
		});

		var server = $('default-server');

		if (server.value !== state.drives.defaultServer) server.value = state.drives.defaultServer;
		server.disabled = !state.available;
		['btn-new-drive', 'btn-new-share'].forEach(function (id) {
			$(id).disabled = !state.available;
		});
	}

	function bindDrives() {
		$('btn-new-drive').addEventListener('click', function () {
			state.drives.drives.push({ letter: '', path: '' });
			renderDrives();
			updateDirty();
			$('drive-list').lastChild.querySelector('input').focus();
		});

		$('btn-new-share').addEventListener('click', function () {
			state.drives.shares.push({ share: '', server: '' });
			renderDrives();
			updateDirty();
			$('share-list').lastChild.querySelector('input').focus();
		});

		$('default-server').addEventListener('input', function () {
			state.drives.defaultServer = this.value;
			updateDirty();
		});
	}

	Object.assign(C, {
		SERVER_ICON: SERVER_ICON,
		driveField: driveField,
		tagField: tagField,
		pathField: pathField,
		renderDrives: renderDrives
	});
	C.registrarAba({
		secoes: { drives: { set: setDrives, forSave: drivesForSave } },
		bind: bindDrives
	});
})();
