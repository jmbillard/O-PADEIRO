/*

---------------------------------------------------------------
> a configuração: os links da barra (aba LINKS)
---------------------------------------------------------------

Os links da equipe e os deste computador (gravados à parte, fora do arquivo da rede).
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
	var imageFileToIcon = C.imageFileToIcon;
	var updateDirty = C.updateDirty;

	function linksForSave() {
		return state.links.map(function (l) {
			return { name: l.name.trim(), url: l.url.trim(), icon: l.icon || '' };
		});
	}

	function linksDesteComputadorForSave() {
		return state.linksDesteComputador.map(function (l) {
			return { name: l.name.trim(), url: l.url.trim(), icon: l.icon || '' };
		});
	}

	var LINK_ICON = ['M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1', 'M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1'];

	function setLinks(list) {
		state.links = (list || []).map(function (l) {
			return { name: l.name || '', url: l.url || '', icon: l.icon || '' };
		});
		renderLinks();
	}

	function faviconUrl(url) {
		var m = /^(https?:\/\/[^\/?#]+)/i.exec(String(url).trim());

		return m ? m[1] + '/favicon.ico' : '';
	}

	// o ícone do link: o escolhido, o favicon do site ou, sem nenhum, o desenho de link
	function linkIconContent(box, link) {
		var src = PAD_UTIL.decodeIcon(link.icon) || faviconUrl(link.url);

		box.textContent = '';

		if (!src) return box.appendChild(svg(LINK_ICON));

		var img = el('img');

		img.alt = '';
		img.addEventListener('error', function () {
			box.textContent = '';
			box.appendChild(svg(LINK_ICON));
		});
		img.src = src;
		box.appendChild(img);
	}

	var PERSON_BADGE = '<svg viewBox="0 0 11 11" aria-hidden="true"><circle class="badge-bg" cx="5.5" cy="5.5" r="5.5" /><circle cx="5.5" cy="4" r="1.5" /><path d="M2.9 9.17C3.2 7.3 4.3 6.6 5.5 6.6S7.8 7.3 8.1 9.17A4.5 4.5 0 0 1 2.9 9.17z" /></svg>';

	function renderLinks() {
		renderLinkList(state.links, 'link-list', false);
		renderLinkList(state.linksDesteComputador, 'links-deste-computador-list', true);
		$('btn-new-link').disabled = !state.available;
	}

	// 'linksDesteComputador': os links deste computador (editáveis mesmo sem a lista da rede)
	function renderLinkList(links, listId, desteComputador) {
		var list = $(listId);
		var enabled = desteComputador || state.available;

		list.textContent = '';

		links.forEach(function (link, i) {
			var row = el('div', 'link-row');
			var iconWrap = el('div', 'link-icon');
			var iconBtn = el('button', 'prod-icon');
			var name = el('input', 'cfg-input');

			iconBtn.type = 'button';
			iconBtn.title = link.icon ? 'ícone escolhido: clique para trocar' : 'ícone do site (favicon): clique para escolher outra imagem';
			iconBtn.disabled = !enabled;
			linkIconContent(iconBtn, link);
			iconBtn.addEventListener('click', async function () {
				var file = PAD_BRIDGE.pickFile('Selecione o ícone do link', ['png', 'jpg', 'jpeg']);

				if (!file) return;

				try {
					link.icon = await imageFileToIcon(file);
					renderLinks();
					updateDirty();
				} catch (err) {
					toast('error', err.message);
				}
			});
			iconWrap.appendChild(iconBtn);

			if (desteComputador) {
				var badge = el('span', 'link-badge');

				badge.innerHTML = PERSON_BADGE;
				iconWrap.appendChild(badge);
			}

			if (link.icon) {
				var reset = el('button', 'link-reset');

				reset.type = 'button';
				reset.innerHTML = PAD_SETAS.desfazer;
				reset.title = 'voltar para o ícone do site';
				reset.setAttribute('aria-label', 'voltar para o ícone do site');
				reset.addEventListener('click', function () {
					link.icon = '';
					renderLinks();
					updateDirty();
				});
				iconWrap.appendChild(reset);
			}

			name.type = 'text';
			name.value = link.name;
			name.placeholder = 'nome (aparece na dica)';
			name.spellcheck = false;
			name.disabled = !enabled;
			name.setAttribute('aria-label', 'nome do link ' + (i + 1));
			name.addEventListener('input', function () {
				link.name = name.value;
				updateDirty();
			});

			var url = C.driveField(link.url, 'https://site.com/pagina', 'endereço do link ' + (link.name || i + 1), 'globo', function (v) {
				link.url = v;
				if (!link.icon) linkIconContent(iconBtn, link); // o favicon acompanha o endereço
			}, function () {
				links.splice(i, 1);
				renderLinks();
				updateDirty();
			});

			if (desteComputador) {
				url.querySelector('input').disabled = false;
				url.querySelector('.row-del').disabled = false; // os meus links: editáveis mesmo sem a lista da rede
			}

			row.appendChild(PAD_SORT.handle());
			row.appendChild(iconWrap);
			row.appendChild(name);
			row.appendChild(url);
			list.appendChild(row);
		});
	}

	function bindLinks() {
		[['btn-new-link', 'link-list', 'links'], ['btn-new-link-deste-computador', 'links-deste-computador-list', 'linksDesteComputador']].forEach(function (k) {
			$(k[0]).addEventListener('click', function () {
				state[k[2]].push({ name: '', url: '', icon: '' });
				renderLinks();
				updateDirty();
				$(k[1]).lastChild.querySelector('input.cfg-input').focus();
			});

			PAD_SORT.enable($(k[1]), '.link-row', function (from, to) {
				var moved = state[k[2]].splice(from, 1)[0];

				state[k[2]].splice(to, 0, moved);
				renderLinks();
				updateDirty();
			});
		});
	}

	Object.assign(C, {
		linksDesteComputadorForSave: linksDesteComputadorForSave,
		renderLinks: renderLinks
	});
	C.registrarAba({
		secoes: { links: { set: setLinks, forSave: linksForSave } },
		bind: bindLinks
	});
})();
