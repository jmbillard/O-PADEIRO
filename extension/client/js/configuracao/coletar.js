/*

---------------------------------------------------------------
> a configuração: o coletar (aba COLETAR)
---------------------------------------------------------------

A árvore dentro da pasta do projeto (a mesma do organizar); tipo na raiz = não é coletado.
O arquivo registra a aba no janela-de-configuracao.js (C.registrarAba): as seções da equipe que ela edita e o bind.

*/

(function () {
	'use strict';

	var C = window.PAD_JANELA_DE_CONFIGURACAO;
	var state = C.state;
	var $ = C.$;
	var el = C.el;
	var svg = C.svg;
	var toast = C.toast;
	var updateDirty = C.updateDirty;

	function coletarForSave() {
		var c = state.coletar;

		return {
			folders: c.folders.map(function (f) {
				return { name: f.name.trim(), parent: f.parent, contents: f.contents.slice() };
			})
		};
	}

	var COLETAR_TYPES = [
		['projeto', 'projeto (.aep)', ['M7 3.5h6.5L18 8v11.5a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1v-15a1 1 0 0 1 1-1z', 'M13.5 3.5V8H18']],
		['videos', 'vídeos', C.TYPES.filter(function (t) { return t[0] === 'videos'; })[0][2]],
		['sequencias', 'sequências de imagens', C.TYPES.filter(function (t) { return t[0] === 'sequencias'; })[0][2]],
		['imagens', 'imagens', C.TYPES.filter(function (t) { return t[0] === 'imagens'; })[0][2]],
		['audio', 'áudio', C.TYPES.filter(function (t) { return t[0] === 'audio'; })[0][2]],
		['dados', 'dados', C.TYPES.filter(function (t) { return t[0] === 'dados'; })[0][2]],
		['fontes', 'fontes', ['M5 8V5.5h14V8M12 5.5v13M9 18.5h6']],
		// não são coletados: dizem para onde a migração do CATADOR leva os renders e o que o projeto não usa
		['saidas', 'saídas (renders)', ['M4 6.5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z', 'M10.5 8.5v4l3.5-2z', 'M8 20h8M12 16.5V20']],
		['externos', 'arquivos externos', ['M4.5 8.5 12 4.5l7.5 4v7L12 19.5l-7.5-4z', 'M4.5 8.5 12 12.5l7.5-4M12 12.5v7']]
	];

	// a estrutura padrão (a mesma da tabela de seções, regras/configuracao.js: a seção coletar): o .aep em 01, os arquivos em 02, as saídas em 03
	var DEFAULT_COLETAR_FOLDERS = [
		{ name: '01_PROJETOS', parent: '', contents: ['projeto'] },
		{ name: '02_ARQUIVOS', parent: '', contents: [] },
		{ name: 'FONTS', parent: '02_ARQUIVOS', contents: ['fontes'] },
		{ name: 'IMAGENS', parent: '02_ARQUIVOS', contents: ['imagens', 'sequencias'] },
		{ name: 'VIDEOS', parent: '02_ARQUIVOS', contents: ['videos'] },
		{ name: 'AUDIOS', parent: '02_ARQUIVOS', contents: ['audio'] },
		{ name: 'DADOS', parent: '02_ARQUIVOS', contents: ['dados'] },
		{ name: '03_SAIDA', parent: '', contents: ['saidas'] },
		{ name: 'PREVIEWS', parent: '03_SAIDA', contents: [] },
		{ name: '04_REFS', parent: '', contents: [] },
		{ name: '05_EXTERNOS', parent: '', contents: ['externos'] }
	];

	function setColetar(c) {
		var data = c || {};

		state.coletar = {
			folders: (data.folders || []).map(function (f) {
				return { name: f.name || '', parent: f.parent || '', contents: (f.contents || []).slice() };
			})
		};
		renderColetar();
	}

	var colTree = C.makeTree({
		model: function () {
			return state.coletar;
		},
		types: COLETAR_TYPES,
		treeId: 'col-tree',
		typesId: 'col-types',
		paneId: 'pane-coletar',
		newBtnId: 'btn-new-col-folder',
		rootLabel: 'pasta do projeto',
		cleanNames: true,
		rootWhere: 'não é coletado',
		removeTitle: 'tirar da pasta (não é coletado)',
		whereFor: function (type) {
			if (type === 'saidas') return 'sem pasta: a migração usa 03_SAIDA';
			if (type === 'externos') return 'sem pasta: a migração usa 05_EXTERNOS';

			return null;
		},
		rowHint: function (f, depth) {
			var notes = [];

			if (f.contents.indexOf('projeto') >= 0) notes.push('o .aep: O PROJETISTA salva aqui');
			if (f.contents.indexOf('sequencias') >= 0) notes.push('uma subpasta por sequência');
			if (f.contents.indexOf('saidas') >= 0) notes.push('a migração traz os renders para cá');
			if (f.contents.indexOf('externos') >= 0) notes.push('a migração traz para cá o que o projeto não usa');
			if (!notes.length) return null;

			var sub = el('div', 'org-sub-hint');
			var icon = svg('pasta');

			icon.setAttribute('aria-hidden', 'true');
			sub.style.setProperty('--depth', depth + 2);
			sub.appendChild(icon);
			sub.appendChild(el('span', null, notes.join(' · ')));

			return sub;
		},
		after: function () {
			['btn-new-col-folder', 'btn-col-default'].forEach(function (id) {
				$(id).disabled = !state.available;
			});
		}
	});

	function renderColetar() {
		colTree.render();
	}

	function bindColetar() {
		colTree.bind();

		// troca a árvore pela estrutura padrão (01_PROJETOS, 02_ARQUIVOS, 03_SAIDA, 04_REFS, 05_EXTERNOS); salvar grava
		$('btn-col-default').addEventListener('click', function () {
			state.coletar.folders = JSON.parse(JSON.stringify(DEFAULT_COLETAR_FOLDERS));
			renderColetar();
			updateDirty();
			toast('success', 'estrutura padrão na árvore. salve para gravar.');
		});
	}

	Object.assign(C, {
		renderColetar: renderColetar
	});
	C.registrarAba({
		secoes: { coletar: { set: setColetar, forSave: coletarForSave } },
		bind: bindColetar
	});
})();
