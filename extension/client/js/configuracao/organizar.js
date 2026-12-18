/*

---------------------------------------------------------------
> a configuração: o organizar (aba ORGANIZAR)
---------------------------------------------------------------

A árvore (esquerda) e os tipos de item (direita), com arrastar e soltar por eventos de mouse (o CEP não entrega os
de ponteiro nem o arrastar nativo).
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

	function commaList(text) {
		return String(text).split(',').map(function (x) {
			return x.trim();
		}).filter(Boolean);
	}

	function organizeForSave() {
		var o = state.organize;

		return {
			folders: o.folders.map(function (f) {
				return { name: f.name.trim(), parent: f.parent, contents: f.contents.slice() };
			}),
			renderComments: commaList(o.renderComments),
			editComments: commaList(o.editComments),
			autoComment: o.autoComment.trim(),
			dataExtensions: commaList(o.dataExtensions),
			commentSubfolders: o.commentSubfolders,
			fileTags: commaList(o.fileTags)
		};
	}

	var TYPES = [
		['render', 'comps de render', ['M3.5 6.5a2 2 0 0 1 2-2h13a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z', 'M10 9.5v5l4.5-2.5z']],
		['editaveis', 'comps editáveis', ['M3.5 6.5a2 2 0 0 1 2-2h13a2 2 0 0 1 2 2v5', 'M3.5 6.5v11a2 2 0 0 0 2 2h5', 'M14.5 20.5v-2.6l5-5a1.8 1.8 0 0 1 2.6 2.6l-5 5z']],
		['precomps', 'outras comps', ['M3.5 6.5a2 2 0 0 1 2-2h13a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z', 'M7.5 4.5v15M16.5 4.5v15']],
		['videos', 'vídeos', ['M4 6.5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z', 'M16 10l4-2.5v9L16 14']],
		['imagens', 'imagens', ['M4 6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z', 'm4.5 16 4.5-4.5 4 4 2.5-2.5 4 4', 'M15 9h.01']],
		['sequencias', 'sequências de imagens', ['M8 4.5h10.5a1.5 1.5 0 0 1 1.5 1.5v10.5', 'M5.5 7h11a1.5 1.5 0 0 1 1.5 1.5v11a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 4 19.5v-11A1.5 1.5 0 0 1 5.5 7z', 'm4.5 18 4-4 3.5 3.5 2-2 3.5 3.5']],
		['audio', 'áudio', ['M4 10v4M8 7v10M12 4v16M16 8v8M20 11v2']],
		['solidos', 'sólidos', ['M5 5h14v14H5z']],
		['dados', 'dados', ['M4 5.5h16v13H4z', 'M4 10h16M4 14.5h16M10 5.5v13']],
		['missing', 'arquivos ausentes', ['M12 4 3 19.5h18z', 'M12 10v4.5M12 17.5h.01']]
	];

	function setOrganize(o) {
		var data = o || {};

		state.organize = {
			folders: (data.folders || []).map(function (f) {
				return { name: f.name || '', parent: f.parent || '', contents: (f.contents || (f.content ? [f.content] : [])).slice() };
			}),
			renderComments: (data.renderComments || []).join(', '),
			editComments: (data.editComments || ['EDIT']).join(', '),
			autoComment: data.autoComment || '',
			dataExtensions: (data.dataExtensions || []).join(', '),
			commentSubfolders: data.commentSubfolders !== false,
			fileTags: (data.fileTags || ['FUNDO', 'LOGO', 'FOTO', 'TRILHA', 'LOC']).join(', ')
		};
		renderOrganize();
	}

	var orgTree = C.makeTree({
		model: function () {
			return state.organize;
		},
		types: TYPES,
		treeId: 'org-tree',
		typesId: 'org-types',
		paneId: 'pane-organize',
		newBtnId: 'btn-new-folder',
		rootLabel: 'raiz do projeto',
		rootWhere: 'na raiz do projeto',
		removeTitle: 'tirar da pasta (vai para a raiz)',
		whereFor: function (type) {
			return type === 'editaveis' ? 'sem pasta: ficam com as outras comps' : null;
		},
		rowHint: function (f, depth) {
			var o = state.organize;

			// as etiquetas dos itens viram subpastas desta pasta (se ligado): uma subpasta "fantasma" mostra isso
			if (!o.commentSubfolders || !f.contents.length) return null;

			var sub = el('div', 'org-sub-hint');
			var example = f.contents.indexOf('render') >= 0 ? ' (RODAPE, CARTAO…)' : '';
			var icon = svg('pasta');

			icon.setAttribute('aria-hidden', 'true');
			sub.style.setProperty('--depth', depth + 2);
			sub.title = 'itens com etiqueta ficam numa subpasta com o nome da etiqueta (desligue em "etiquetas viram subpastas", à direita)';
			sub.appendChild(icon);
			sub.appendChild(el('span', null, 'etiquetas viram subpastas' + example));

			return sub;
		},
		after: organizeFields
	});

	function renderOrganize() {
		orgTree.render();
	}

	// os campos de termos da aba ORGANIZAR em chips (o mesmo campo dos termos do renomear). o campo de texto do
	// HTML fica escondido; o chip é refeito só quando o valor muda de fora (abrir, recarregar)
	var ORG_CHIPS = [
		['org-render', 'renderComments', 'EXPORT, TEMPLATE', C.TAG_ICON],
		['org-edit', 'editComments', 'EDIT', C.TAG_ICON],
		['org-data', 'dataExtensions', '.csv, .json, .txt', 'pasta', function (t) {
			var ext = t.toLowerCase().replace(/^\*?\.*/, '').replace(/[^a-z0-9]/g, '');

			return ext ? '.' + ext : '';
		}],
		['org-files', 'fileTags', 'FUNDO, LOGO, FOTO, TRILHA, LOC', C.TAG_ICON]
	];

	function organizeChips() {
		var o = state.organize;

		ORG_CHIPS.forEach(function (c) {
			var input = $(c[0]);
			var wrap = input.closest('.has-field-icon');
			var holder = wrap.nextElementSibling && wrap.nextElementSibling.classList.contains('org-terms') ? wrap.nextElementSibling : null;
			var key = (state.available ? '1|' : '0|') + o[c[1]];

			if (!holder) {
				holder = el('div', 'org-terms');
				wrap.parentNode.insertBefore(holder, wrap.nextSibling);
				wrap.hidden = true;
			}
			if (holder.dataset.key === key) return;

			var field = C.tagField(o[c[1]], c[2], input.getAttribute('aria-label') || c[2], c[3], function (v) {
				o[c[1]] = v;
				input.value = v;
				holder.dataset.key = (state.available ? '1|' : '0|') + v;
			}, function () { }, c[4]);
			var del = field.querySelector('.row-del');

			if (del) del.remove(); // um campo só, sem a lixeira
			holder.textContent = '';
			holder.dataset.key = key;
			holder.appendChild(field);
		});
	}

	// os campos à direita (etiquetas de render, extensões...)
	function organizeFields() {
		var o = state.organize;
		var fields = { 'org-render': 'renderComments', 'org-edit': 'editComments', 'org-auto': 'autoComment', 'org-data': 'dataExtensions', 'org-files': 'fileTags' };

		Object.keys(fields).forEach(function (id) {
			if ($(id).value !== o[fields[id]]) $(id).value = o[fields[id]];
			$(id).disabled = !state.available;
		});
		organizeChips();
		$('org-sub').checked = o.commentSubfolders;
		$('org-sub').disabled = !state.available;
		$('btn-new-folder').disabled = !state.available;
	}

	function bindOrganize() {
		orgTree.bind();

		[['org-render', 'renderComments'], ['org-edit', 'editComments'], ['org-auto', 'autoComment'], ['org-data', 'dataExtensions'], ['org-files', 'fileTags']].forEach(function (pair) {
			$(pair[0]).addEventListener('input', function () {
				state.organize[pair[1]] = this.value;
				updateDirty();
			});
		});

		$('org-sub').addEventListener('change', function () {
			state.organize.commentSubfolders = this.checked;
			renderOrganize();
			updateDirty();
		});
	}

	Object.assign(C, {
		TYPES: TYPES,
		renderOrganize: renderOrganize
	});
	C.registrarAba({
		secoes: { organize: { set: setOrganize, forSave: organizeForSave } },
		bind: bindOrganize
	});
})();
