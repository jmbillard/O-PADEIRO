/*

---------------------------------------------------------------
> a configuração: a lista de produções (aba TEMPLATES)
---------------------------------------------------------------

As linhas da lista (nome do menu, ícone e pasta de templates), o filtro e a conferência das pastas.
A lista é o centro da configuração: o janela-de-configuracao.js a lê e grava direto (state.rows), sem C.registrarAba.

*/

(function () {
	'use strict';

	var C = window.PAD_JANELA_DE_CONFIGURACAO;
	var call = C.call;
	var state = C.state;
	var $ = C.$;
	var el = C.el;
	var miniButton = C.miniButton;
	var rowDelete = C.rowDelete;
	var updateDirty = C.updateDirty;
	var load = C.load;

	/* =========================================================
	   Estado das linhas
	   ========================================================= */

	function newRow(data) {
		return {
			id: state.nextId++,
			name: data.name || '',
			icon: data.icon || '',
			path: data.templatesPath || '',
			exists: null,
			error: false
		};
	}

	function listForSave() {
		return state.rows.map(function (r) {
			return { name: r.name.trim(), icon: r.icon, templatesPath: r.path.trim() };
		});
	}

	/* =========================================================
	   Interface
	   ========================================================= */

	function iconSrc(row) {
		return PAD_UTIL.decodeIcon(row.icon) || PAD_UTIL.decodeIcon(state.newIcon) || ''; // sem ícone: mostra o padrão (não é gravado)
	}

	// a produção da equipe com caminho deste computador (regras/caminhos.js, a mesma regra do host, pelo mapa de drives
	// da aba REDE) é ignorada: cada um cria as suas em templates, neste computador
	function dotClass(row) {
		if (PAD_CAMINHOS.desteComputador(row.path, state.drives)) return 'prod-dot is-ignored';

		return 'prod-dot' + (row.exists === true ? ' is-ok' : row.exists === false ? ' is-missing' : '');
	}

	function dotTitle(row) {
		if (PAD_CAMINHOS.desteComputador(row.path, state.drives)) return 'caminho deste computador: a produção é ignorada (cada um cria as suas em produções deste computador, embaixo)';

		return row.exists === true ? 'pasta de templates encontrada' : row.exists === false ? 'pasta de templates não localizada' : 'verificando a pasta…';
	}

	function buildRow(row) {
		var box = el('div', 'prod-row');
		var grip = PAD_SORT.handle();
		var iconBtn = el('button', 'tipo-icon prod-icon'); // o ícone dentro do campo do nome, como nos tipos de projeto
		var img = el('img');
		var nameBox = el('div', 'tipo-name');
		var name = el('input', 'cfg-input');
		var pathWrap = el('div', 'prod-path');
		var path = el('input', 'cfg-input');
		var dot = el('span', dotClass(row));

		// o ícone no seletor de produção (painel de templates): um da biblioteca de ícones (pasta icons/). um ícone
		// antigo (imagem PNG) continua aparecendo até ser trocado
		iconBtn.type = 'button';
		iconBtn.title = 'ícone que aparece no seletor de produção (opcional): clique para escolher';
		if (row.icon && !/^['"]/.test(row.icon)) {
			iconBtn.innerHTML = PAD_UTIL.iconMarkup(row.icon);
		} else if (row.icon) {
			img.alt = '';
			img.src = iconSrc(row);
			iconBtn.appendChild(img);
		} else {
			iconBtn.classList.add('is-empty');
			iconBtn.innerHTML = PAD_UTIL.iconMarkup('pasta');
		}
		iconBtn.addEventListener('click', function (e) {
			e.stopPropagation();
			C.openIconPicker(iconBtn, row, { title: 'ícone da produção', pane: 'pane-prods', render: render, none: true });
		});

		name.type = path.type = 'text';
		name.value = row.name;
		name.placeholder = 'nome no menu';
		name.title = 'nome que aparecerá no menu';
		name.spellcheck = path.spellcheck = false;
		name.addEventListener('input', function () {
			row.name = name.value;
			box.classList.remove('has-error');
			updateDirty();
		});

		path.value = row.path;
		path.placeholder = '//servidor/share/pasta de templates';
		path.title = 'caminho da pasta de templates';
		dot.title = dotTitle(row);

		var checkTimer = null;

		path.addEventListener('input', function () {
			row.path = path.value;
			row.exists = null;
			dot.className = dotClass(row);
			dot.title = dotTitle(row);
			box.classList.toggle('is-ignored', PAD_CAMINHOS.desteComputador(row.path, state.drives));
			box.classList.remove('has-error');
			updateDirty();

			clearTimeout(checkTimer);
			checkTimer = setTimeout(function () {
				checkFolders([row]);
			}, 700);
		});

		var pick = miniButton('folder', 'escolher a pasta de templates', async function () {
			var picked = PAD_BRIDGE.pickFolder('Selecione a pasta de templates', path.value);

			if (!picked) return;

			try {
				path.value = (await call('canonicalPath', { path: picked })).path;
			} catch (err) {
				path.value = picked;
			}

			path.dispatchEvent(new Event('input'));
		});

		var remove = rowDelete('excluir a produção', function () {
			state.rows = state.rows.filter(function (r) {
				return r !== row;
			});
			render();
			updateDirty();
		});

		// o campo do caminho leva o status (à esquerda) e os botões de pasta e de excluir (à direita)
		var actions = el('div', 'prod-path-actions');

		actions.appendChild(pick);
		pathWrap.appendChild(dot);
		pathWrap.appendChild(path);
		pathWrap.appendChild(actions);

		nameBox.appendChild(iconBtn);
		nameBox.appendChild(name);
		box.appendChild(grip);
		box.appendChild(nameBox);
		box.appendChild(pathWrap);
		box.appendChild(remove);
		box.classList.add('has-del');

		row.nodes = { box: box, dot: dot, name: name, path: path };
		box.classList.toggle('is-ignored', PAD_CAMINHOS.desteComputador(row.path, state.drives));

		if (row.error) box.classList.add('has-error');

		return box;
	}

	function render() {
		var list = $('list');

		list.textContent = '';

		if (!state.rows.length) {
			list.appendChild(el('p', 'prods-empty', 'nenhuma produção: clique em “+ nova produção”.'));
			appendNewButton();
			appendFileInfo();
			return;
		}

		state.rows.forEach(function (row) {
			list.appendChild(buildRow(row));
		});

		appendNewButton();
		appendFileInfo();
		applyFilter();
	}

	// Filtro por nome ou pasta (só esconde as linhas: salvar grava a lista inteira).
	function fold(str) {
		return String(str).toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
	}

	function applyFilter() {
		var key = fold($('filter').value.trim());
		var shown = 0;
		var list = $('list');
		var empty = list.querySelector('.prods-nomatch');

		state.rows.forEach(function (row) {
			if (!row.nodes) return;

			// linhas novas (ainda sem nome) e com erro ficam sempre à vista
			var match = key === '' || row.name.trim() === '' || row.error || fold(row.name + ' ' + row.path).indexOf(key) >= 0;

			row.nodes.box.hidden = !match;
			if (match) shown++;
		});

		if (empty) empty.remove();

		list.classList.toggle('is-filtered', key !== '');

		if (state.rows.length && !shown) list.insertBefore(el('p', 'prods-empty prods-nomatch', 'nenhuma produção casa com “' + $('filter').value.trim() + '”.'), state.newBtn.parentNode === list ? state.newBtn : null);
	}

	// ↑ ↓ num campo vão para o mesmo campo da linha de cima / de baixo.
	function moveBetweenRows(e) {
		if ((e.key !== 'ArrowUp' && e.key !== 'ArrowDown') || e.altKey || e.shiftKey || PAD_KEYS.isMod(e)) return;

		var input = e.target;

		if (input.tagName !== 'INPUT') return;

		var rows = Array.prototype.filter.call($('list').querySelectorAll('.prod-row'), function (box) {
			return !box.hidden;
		});
		var box = input.closest('.prod-row');
		var at = rows.indexOf(box);
		var column = Array.prototype.indexOf.call(box.querySelectorAll('input'), input);
		var next = rows[at + (e.key === 'ArrowDown' ? 1 : -1)];

		if (!next) return;

		e.preventDefault();

		var target = next.querySelectorAll('input')[column];

		target.focus();
		target.setSelectionRange(target.value.length, target.value.length);
		next.scrollIntoView({ block: 'nearest' });
	}

	// Verifica quais pastas existem (a leitura é pelo After Effects, que pode demorar na rede).
	async function checkFolders(rows) {
		try {
			var res = await call('checkFolders', {
				paths: rows.map(function (r) {
					return r.path;
				})
			});

			rows.forEach(function (row, i) {
				row.exists = res.exists[i];

				if (row.nodes) {
					row.nodes.dot.className = dotClass(row);
					row.nodes.dot.title = dotTitle(row);
				}
			});
		} catch (err) { }
	}

	// "+ nova produção": logo abaixo das produções, como o "+ novo output" do criador
	function appendNewButton() {
		state.newBtn.hidden = false;
		$('list').appendChild(state.newBtn);
	}

	// o caminho da lista fica no fim da lista de pastas
	function appendFileInfo() {
		if (state.fileInfo && !state.fileInfo.hidden) $('list').appendChild(state.fileInfo);
	}

	function showFileInfo(res) {
		var info = state.fileInfo || (state.fileInfo = el('p', 'prods-file'));

		info.textContent = '';
		info.appendChild(PAD_UTIL.pathLine(res.configPath || '—'));
		// a lista é sempre a compartilhada: a etiqueta só aparece quando ela não está acessível
		if (!res.shared) info.appendChild(el('span', 'prods-tag is-local', 'inacessível'));
		info.title = res.shared ? res.configPath : 'a lista compartilhada (junto do padeiro, na rede) não está acessível.';
		info.hidden = false;
	}

	// Sem a lista compartilhada não há o que editar: a lista é uma só para a equipe (nada de cópia neste computador).
	function setAvailable(available) {
		state.available = available;
		['btn-carregar', 'btn-salvar-copia'].forEach(function (id) {
			$(id).disabled = !available;
		});
		state.newBtn.disabled = !available;
		C.renderRegistroDeUso();
		C.renderWebhookDoProjeto();
		C.renderDrives();
		C.renderRename();
		C.renderOrganize();
		C.renderSearch();
		C.renderPromeiroUrl();
		C.renderLinks();
		C.renderAppearance();
		C.renderTiposDeProjeto();
		C.renderColetar();
		C.renderTools();
	}

	function showUnavailable(message) {
		var list = $('list');
		var box = el('div', 'prods-unavailable');
		var retry = el('button', 'button button-primary', 'Tentar de novo');

		retry.type = 'button';
		retry.addEventListener('click', load);
		box.appendChild(el('strong', null, 'lista compartilhada inacessível'));
		box.appendChild(el('span', null, message));
		box.appendChild(retry);
		list.textContent = '';
		list.appendChild(box);
		appendFileInfo();
	}

	Object.assign(C, {
		newRow: newRow,
		listForSave: listForSave,
		render: render,
		applyFilter: applyFilter,
		moveBetweenRows: moveBetweenRows,
		checkFolders: checkFolders,
		showFileInfo: showFileInfo,
		setAvailable: setAvailable,
		showUnavailable: showUnavailable
	});
})();
