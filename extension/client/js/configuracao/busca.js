/*

---------------------------------------------------------------
> a configuração: a busca de caminhos e o PROMeiro (aba BUSCAR)
---------------------------------------------------------------

O endereço da busca, os caminhos fixos e o endereço do PROMeiro.
O arquivo registra a aba no janela-de-configuracao.js (C.registrarAba): as seções da equipe que ela edita e o bind.

*/

(function () {
	'use strict';

	var C = window.PAD_JANELA_DE_CONFIGURACAO;
	var state = C.state;
	var $ = C.$;
	var el = C.el;
	var svg = C.svg;
	var updateDirty = C.updateDirty;

	function searchForSave() {
		return {
			url: state.search.url.trim(),
			caminhosFixos: state.search.caminhosFixos.map(function (r) {
				return { name: r.name.trim(), path: r.path.trim() };
			})
		};
	}

	function promeiroForSave() {
		return { url: state.promeiro.url.trim().replace(/\/+$/, '') };
	}

	function setSearch(sc) {
		var data = sc || {};

		state.search = {
			url: data.url || '',
			caminhosFixos: (data.caminhosFixos || []).map(function (r) {
				return { name: r.name || '', path: r.path || '' };
			})
		};
		renderSearch();
	}

	/* =========================================================
	   O PROMeiro (aba BUSCAR): o endereço, da equipe (a seção 'promeiro', regras/configuracao.js), e, deste
	   computador, o estado da chave do Padeiro (jmbillard/TEXTAO#140)
	   ========================================================= */

	var promeiroShown = null; // o endereço do PROMeiro do último estado mostrado

	function setPromeiro(p) {
		var before = promeiroShown;

		state.promeiro = { url: (p && p.url) || '' };
		$('search-promeiro').classList.remove('has-error');
		renderPromeiroUrl();
		// o endereço salvo mudou (ou a aba abriu): o estado da chave é lido de novo
		if (before !== state.promeiro.url) renderPromeiro(before !== null);
		promeiroShown = state.promeiro.url;
	}

	function renderPromeiroUrl() {
		var input = $('search-promeiro');

		if (input.value !== state.promeiro.url) input.value = state.promeiro.url;
		input.disabled = !state.available;
	}

	function bindPromeiro() {
		$('search-promeiro').addEventListener('input', function () {
			state.promeiro.url = this.value;
			this.classList.remove('has-error');
			updateDirty();
		});
	}

	// a chave do Padeiro deste computador no PROMeiro (js/promeiro.js): pendente, ligada, fora do ar ou sem endereço.
	// abrir a configuração com o endereço já salvo também pede a chave, se ainda não há uma
	function renderPromeiro(force) {
		var box = $('deste-computador-promeiro');

		if (!box || !window.PAD_PROMEIRO) return;

		box.textContent = '';
		box.appendChild(document.createTextNode('conferindo…'));

		PAD_PROMEIRO.state(force).then(function (s) {
			var text = PAD_PROMEIRO.describe(s);
			var cut = text.indexOf(':');

			box.textContent = '';
			box.dataset.state = s.estado;
			if (s.estado === 'pendente' || s.estado === 'ligada') {
				box.appendChild(el('b', 'promeiro-state', text.slice(0, cut)));
				box.appendChild(document.createTextNode(text.slice(cut)));
			} else {
				box.appendChild(document.createTextNode(text));
			}
		});
	}

	function renderSearch() {
		var hook = $('search-webhook');
		var list = $('caminhos-fixos-list');

		if (hook.value !== state.search.url) hook.value = state.search.url;
		hook.disabled = !state.available;
		$('btn-new-caminho-fixo').disabled = !state.available;
		list.textContent = '';

		state.search.caminhosFixos.forEach(function (row, i) {
			var box = el('div', 'drive-row caminho-fixo-row');
			var nameField = el('div', 'has-field-icon');
			var name = el('input', 'cfg-input');
			var icon = svg(C.SERVER_ICON);

			box.appendChild(PAD_SORT.handle());

			icon.setAttribute('class', 'field-icon');
			name.type = 'text';
			name.value = row.name;
			name.placeholder = 'nome (ex: #INGEST)';
			name.spellcheck = false;
			name.disabled = !state.available;
			name.setAttribute('aria-label', 'nome do caminho fixo ' + (i + 1));
			name.addEventListener('input', function () {
				row.name = name.value;
				updateDirty();
			});
			nameField.appendChild(icon);
			nameField.appendChild(name);
			box.appendChild(nameField);

			var path = C.pathField(row.path, '//servidor/share/pasta ou /Volumes/SHARE/pasta', 'caminho de ' + (row.name || 'caminho fixo ' + (i + 1)), function (v) {
				row.path = v;
			}, function (picked) {
				row.path = picked;
				if (!row.name) row.name = picked.replace(/[\\/]+$/, '').split(/[\\/]/).pop();
				renderSearch();
				updateDirty();
			}, function () {
				state.search.caminhosFixos.splice(i, 1);
				renderSearch();
				updateDirty();
			});

			box.appendChild(path);
			list.appendChild(box);
		});
	}

	function bindSearch() {
		$('search-webhook').addEventListener('input', function () {
			state.search.url = this.value;
			this.classList.remove('has-error');
			updateDirty();
		});

		$('btn-new-caminho-fixo').addEventListener('click', function () {
			state.search.caminhosFixos.push({ name: '', path: '' });
			renderSearch();
			updateDirty();
			$('caminhos-fixos-list').lastChild.querySelector('input.cfg-input').focus();
		});

		PAD_SORT.enable($('caminhos-fixos-list'), '.caminho-fixo-row', function (from, to) {
			var moved = state.search.caminhosFixos.splice(from, 1)[0];

			state.search.caminhosFixos.splice(to, 0, moved);
			renderSearch();
			updateDirty();
		});
	}

	Object.assign(C, {
		renderPromeiroUrl: renderPromeiroUrl,
		renderSearch: renderSearch
	});
	C.registrarAba({
		secoes: { search: { set: setSearch, forSave: searchForSave }, promeiro: { set: setPromeiro, forSave: promeiroForSave } },
		bind: function () {
			bindSearch();
			bindPromeiro();
		}
	});
})();
