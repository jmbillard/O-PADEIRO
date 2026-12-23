/*

---------------------------------------------------------------
> a configuração: salvar por seção, e o aviso do conflito
---------------------------------------------------------------

Salvar manda só as seções da equipe que mudaram, cada uma com a versão que a janela leu (a base). O host junta com o que
está na rede (regras/juntar-secoes.js): o que só esta pessoa mudou é gravado; a seção que as duas mudaram volta como
conflito: não é gravada, continua como alteração não salva, e a aba dela ganha um aviso (os detalhes no tooltip). Recarregar
traz a da rede; salvar de novo grava a da pessoa por cima, só depois de confirmar. Se a rede mudou outra vez, avisa de novo.

  C.camposMudados() → os campos com alteração não salva
  C.guardarBases(res, menos) → o que está na rede, como o host mandou. A base só avança quando a tela mostra aquele
    valor (menos: os campos em que a tela ficou com o que a pessoa digitou): senão o próximo salvar gravaria o que está
    na tela por cima da mudança de outra pessoa, sem o conflito
  C.marcarConflito(campo, daRede, quando) → daRede: o valor da rede; quando: a data do arquivo (ms)
  C.camposParaSalvar(porCima) → { secoes, base, enviados, faltam }: o que vai ao host, e as seções em conflito, que ficam
    de fora. porCima: a pessoa confirmou, e elas vão também, sobre a versão da rede que ela foi avisada
  C.versaoDoConflito() → o que está para ser gravado por cima: a confirmação vale só para isso
  C.aplicarSalvo(res, enviados) → a resposta do host na janela, sem tirar o que foi digitado durante o salvar
  C.renderAvisoDaSecao() → o aviso da aba aberta (o conflito ou o rascunho) e os pontos das abas
  C.manterFoco(fn) → roda fn (que redesenha) e devolve o foco e o cursor ao mesmo campo

*/

(function () {
	'use strict';

	var C = window.PAD_JANELA_DE_CONFIGURACAO;
	var state = C.state;
	var $ = C.$;
	var el = C.el;
	var J = window.PAD_JUNTAR_SECOES;

	var ICON_ATENCAO = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4 2.5 20h19z" /><path d="M12 10v4.5M12 17.5v.01" /></svg>';

	// a aba de cada campo da configuração da equipe (C.CAMPOS)
	var ABA_DO_CAMPO = {
		productions: 'prods', tiposDeProjeto: 'tipos-de-projeto', coletar: 'coletar', rename: 'rename', organize: 'organize', search: 'search', promeiro: 'search',
		fonts: 'fonts', links: 'links', drives: 'network', registroDeUso: 'telemetry', webhookDoProjeto: 'telemetry', projetosRecentes: 'telemetry', appearance: 'appearance', bar: 'tools'
	};

	state.base = null; // { campo: o valor da rede, como o host mandou }; null: a configuração da equipe não foi lida
	state.formas = {}; // { campo: o JSON do que a janela mostrava com esse valor }: diferente, há alteração não salva
	state.conflitos = {}; // { campo: { rede: o valor da rede, quando: a data do arquivo } }; na tela, a da pessoa

	/* ---------- o foco ---------- */

	function ehCampo(node) {
		return !!node && /^(INPUT|TEXTAREA)$/.test(node.tagName) && !/^(checkbox|radio|button)$/.test(node.type);
	}

	// a pessoa está digitando na aba (de um campo)?
	function digitandoEm(aba) {
		var a = document.activeElement;

		return ehCampo(a) && $('pane-' + aba).contains(a);
	}

	function manterFoco(fn) {
		var a = document.activeElement;
		var pane = a && a.closest ? a.closest('.cfg-pane') : null;

		if (!pane) return fn();

		// o mesmo campo depois de redesenhar: o id ou, sem ele, o da mesma posição entre os de mesmo nome
		var label = a.getAttribute('aria-label') || '';
		var iguais = function () {
			return Array.prototype.filter.call(pane.querySelectorAll(a.tagName), function (n) {
				return n.className === a.className && (n.getAttribute('aria-label') || '') === label;
			});
		};
		var at = iguais().indexOf(a);
		var from = ehCampo(a) ? a.selectionStart : null;
		var to = ehCampo(a) ? a.selectionEnd : null;

		fn();

		if (document.activeElement === a) return;

		var node = a.id ? $(a.id) : iguais()[at];

		if (!node) return;

		node.focus({ preventScroll: true });
		if (from != null) node.setSelectionRange(from, to);
	}

	// o campo em foco não é redesenhado por algumas abas, e o termo pela metade só entra ao sair dele: sai antes de trocar o
	// que está na tela (o manterFoco devolve o foco)
	function sairDoCampo() {
		var a = document.activeElement;

		if (ehCampo(a) && a.blur) a.blur();
	}

	/* ---------- o que mudou ---------- */

	function limpo(campo, valor) {
		try {
			return window.PAD_CONFIGURACAO.limpar(window.PAD_CONFIGURACAO.CAMPOS_DO_PAINEL[campo], valor);
		} catch (err) {
			return valor;
		}
	}

	function mesmoValor(campo, a, b) {
		return J.iguais(limpo(campo, a), limpo(campo, b));
	}

	function guardarBase(campo, valor) {
		state.base[campo] = valor;
		state.formas[campo] = JSON.stringify(C.valorDoCampo(campo));
	}

	// a base de tudo, ao ler a configuração (res: a resposta do host); null: não foi lida
	function guardarBases(res, menos) {
		var antes = { base: state.base, formas: state.formas, conflitos: state.conflitos };

		state.base = res ? {} : null;
		state.formas = {};
		state.conflitos = {};
		if (res) {
			C.CAMPOS.forEach(function (campo) {
				if (!menos || menos.indexOf(campo) < 0) return guardarBase(campo, res[campo]);

				state.base[campo] = antes.base[campo];
				state.formas[campo] = antes.formas[campo];
				if (antes.conflitos[campo]) state.conflitos[campo] = antes.conflitos[campo];
			});
		}
	}

	// o que a janela mostra agora em cada campo, e os que mudaram desde então
	function fotoDaTela() {
		var foto = {};

		C.CAMPOS.forEach(function (campo) {
			foto[campo] = JSON.stringify(C.valorDoCampo(campo));
		});

		return foto;
	}

	function mudadosDesde(foto) {
		return C.CAMPOS.filter(function (campo) {
			return JSON.stringify(C.valorDoCampo(campo)) !== foto[campo];
		});
	}

	// põe na tela o valor da rede e só então avança a base. o que entrou no campo ao sair dele fica, com a base de antes
	function mostrarDaRede(campo, valor) {
		var antes = JSON.stringify(C.valorDoCampo(campo));

		manterFoco(function () {
			if (digitandoEm(ABA_DO_CAMPO[campo])) sairDoCampo();
			if (JSON.stringify(C.valorDoCampo(campo)) !== antes) return;

			C.porNoCampo(campo, valor);
			delete state.conflitos[campo];
			guardarBase(campo, valor);
		});
	}

	function camposMudados() {
		if (!state.base) return [];

		return C.CAMPOS.filter(function (campo) {
			return state.conflitos[campo] || JSON.stringify(C.valorDoCampo(campo)) !== state.formas[campo];
		});
	}

	/* ---------- os nomes das abas ---------- */

	function nomeDaAba(aba) {
		var label = $('tabs').querySelector('.tab[data-tab="' + aba + '"] .tab-label');

		return label ? label.textContent : aba;
	}

	// os campos → 'RENOMEAR', 'RENOMEAR e BUSCAR', 'TEMPLATES, RENOMEAR e BUSCAR' (cada aba uma vez, na ordem da janela)
	function nomesDasAbas(campos) {
		var abas = campos.map(function (campo) {
			return ABA_DO_CAMPO[campo];
		});
		var nomes = Array.prototype.filter.call($('tabs').querySelectorAll('.tab'), function (tab) {
			return abas.indexOf(tab.getAttribute('data-tab')) >= 0;
		}).map(function (tab) {
			return nomeDaAba(tab.getAttribute('data-tab'));
		});

		return nomes.length > 1 ? nomes.slice(0, -1).join(', ') + ' e ' + nomes[nomes.length - 1] : nomes[0] || '';
	}

	// mostra a primeira aba dos campos, se a aberta não é uma delas
	function mostrarAbaDe(campos) {
		var abas = campos.map(function (campo) {
			return ABA_DO_CAMPO[campo];
		});
		var primeira = Array.prototype.filter.call($('tabs').querySelectorAll('.tab'), function (tab) {
			return abas.indexOf(tab.getAttribute('data-tab')) >= 0;
		})[0];

		if (primeira && abas.indexOf(state.tab) < 0) C.showTab(primeira.getAttribute('data-tab'));
	}

	/* ---------- salvar ---------- */

	function camposParaSalvar(porCima) {
		var out = { secoes: {}, base: {}, enviados: {}, faltam: [] };

		camposMudados().forEach(function (campo) {
			var c = state.conflitos[campo];
			var valor = C.valorDoCampo(campo);

			// a pessoa voltou ao que tinha lido, ou deixou igual ao da rede: não há mais o que confirmar, e fica a da rede
			var resolvido = c && (mesmoValor(campo, valor, c.rede) || (state.base[campo] !== undefined && mesmoValor(campo, valor, state.base[campo])));

			if (c && !resolvido && !porCima) return out.faltam.push(campo);

			out.secoes[campo] = valor;
			out.base[campo] = c && !resolvido ? c.rede : state.base[campo];
			out.enviados[campo] = JSON.stringify(valor);
		});

		return out;
	}

	function marcarConflito(campo, daRede, quando) {
		state.conflitos[campo] = { rede: daRede, quando: quando };
	}

	function versaoDoConflito() {
		return JSON.stringify(state.conflitos);
	}

	function aplicarSalvo(res, enviados) {
		C.CAMPOS.forEach(function (campo) {
			var enviado = enviados[campo];
			var agora = JSON.stringify(C.valorDoCampo(campo));

			// as duas mudaram (ou a rede mudou de novo depois da confirmação)
			if (res.conflitos.indexOf(campo) >= 0) return marcarConflito(campo, res[campo], res.redeEm);

			if (enviado === undefined) {
				// a que ficou de fora do salvar, em conflito: a da rede pode ter mudado outra vez
				if (state.conflitos[campo]) {
					if (!mesmoValor(campo, res[campo], state.conflitos[campo].rede)) marcarConflito(campo, res[campo], res.redeEm);
					return;
				}
				// mudada só agora, durante o salvar: a base continua a de antes, e o próximo salvar junta
				if (agora !== state.formas[campo]) return;
				if (!mesmoValor(campo, res[campo], state.base[campo])) return mostrarDaRede(campo, res[campo]);

				return guardarBase(campo, res[campo]);
			}

			// nada foi gravado: a minha, limpa, era a que eu tinha lido, e a da rede é outra. mudada de novo durante o
			// salvar, a base continua a de antes
			if (res.gravadas.indexOf(campo) < 0 && !mesmoValor(campo, res[campo], JSON.parse(enviado))) {
				if (agora === enviado) mostrarDaRede(campo, res[campo]);
				return;
			}

			delete state.conflitos[campo];
			state.base[campo] = res[campo];
			state.formas[campo] = enviado;

			// como ficou gravada (limpa), só se nada mudou na tela e ninguém está digitando nela
			if (agora === enviado && !digitandoEm(ABA_DO_CAMPO[campo]) && !J.iguais(res[campo], JSON.parse(enviado))) mostrarDaRede(campo, res[campo]);
		});
	}

	/* ---------- o aviso e os pontos ---------- */

	function conflitosDaAba(aba) {
		return Object.keys(state.conflitos).filter(function (campo) {
			return ABA_DO_CAMPO[campo] === aba;
		});
	}

	// { dia: 'hoje', 'ontem', '22/12' ou, de outro ano, '22/12/2024'; hora: '14:40' }, ou null (sem a data)
	function diaEHora(ms) {
		if (!ms || ms < 1e11) return null;

		var d = new Date(ms);
		var hoje = new Date();
		var two = function (n) {
			return (n < 10 ? '0' : '') + n;
		};
		var days = Math.round((new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate()) - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 86400000);
		var dia = days === 0 ? 'hoje' : days === 1 ? 'ontem' : two(d.getDate()) + '/' + two(d.getMonth() + 1) + (d.getFullYear() === hoje.getFullYear() ? '' : '/' + d.getFullYear());

		return { dia: dia, hora: two(d.getHours()) + ':' + two(d.getMinutes()) };
	}

	// a data é a da última gravação do arquivo inteiro, e não a da seção: a mudança foi até ela.
	// ' até as 14:40', ' até ontem, às 14:40', ' até 22/12, às 14:40'
	function ateQuando(ms) {
		var q = diaEHora(ms);

		return q ? ' até ' + (q.dia === 'hoje' ? 'as ' : q.dia + ', às ') + q.hora : '';
	}

	function botaoDaFaixa(texto, className, onClick) {
		var btn = el('button', className, texto);

		btn.type = 'button';
		btn.addEventListener('click', onClick);

		return btn;
	}

	// o aviso do conflito desta aba, ou null: uma linha, e no tooltip as seções, até quando mudou e como resolver
	function avisoDoConflito(aba) {
		if (!conflitosDaAba(aba).length) return null;

		var campos = Object.keys(state.conflitos);
		var quando = Math.max.apply(null, campos.map(function (campo) {
			return state.conflitos[campo].quando || 0;
		}));

		return {
			key: 'conflito|' + aba + '|' + campos.join() + '|' + quando,
			className: 'sec-aviso is-warn',
			icon: ICON_ATENCAO,
			forte: nomeDaAba(aba) + ' mudou na rede',
			texto: ' e não foi salva',
			dica: 'em conflito: ' + nomesDasAbas(campos) + '\n'
				+ 'mudou na rede' + ateQuando(quando) + ', depois da sua leitura.\n'
				+ 'para ficar com a da rede: recarregar.\n'
				+ 'para gravar a sua por cima: salvar de novo e confirmar.'
		};
	}

	function renderAvisoDaSecao() {
		var box = $('sec-aviso');
		var faixa = state.base && (avisoDoConflito(state.tab) || (C.faixaDoRascunho && C.faixaDoRascunho()));

		renderPontos();

		if (!faixa) {
			box.hidden = true;
			box.dataset.key = '';
			return;
		}
		if (box.dataset.key === faixa.key) return;

		var text = el('span');

		box.dataset.key = faixa.key;
		box.className = faixa.className;
		box.innerHTML = faixa.icon;
		text.appendChild(el('b', null, faixa.forte));
		text.appendChild(document.createTextNode(faixa.texto));
		box.appendChild(text);
		// o tooltip.js troca o title por data-tip
		box.removeAttribute('data-tip');
		box.title = faixa.dica || '';
		if (faixa.botoes) faixa.botoes(box);
		box.hidden = false;
	}

	// o ponto de cada aba da equipe com alterações não salvas (a em conflito também não foi)
	function renderPontos() {
		var abas = camposMudados().map(function (campo) {
			return ABA_DO_CAMPO[campo];
		});

		Array.prototype.forEach.call($('tabs').querySelectorAll('.tab'), function (tab) {
			var mudou = abas.indexOf(tab.getAttribute('data-tab')) >= 0;
			var ponto = tab.querySelector('.tab-ponto');

			if (mudou && !ponto) {
				ponto = el('i', 'tab-ponto');
				ponto.setAttribute('role', 'img');
				ponto.setAttribute('aria-label', 'alterações não salvas');
				ponto.title = 'alterações não salvas';
				tab.appendChild(ponto);
			}
			if (ponto) ponto.hidden = !mudou;
		});
	}

	Object.assign(C, {
		manterFoco: manterFoco,
		digitandoEm: digitandoEm,
		sairDoCampo: sairDoCampo,
		fotoDaTela: fotoDaTela,
		mudadosDesde: mudadosDesde,
		diaEHora: diaEHora,
		mesmoValor: mesmoValor,
		guardarBases: guardarBases,
		camposMudados: camposMudados,
		camposParaSalvar: camposParaSalvar,
		marcarConflito: marcarConflito,
		versaoDoConflito: versaoDoConflito,
		aplicarSalvo: aplicarSalvo,
		nomesDasAbas: nomesDasAbas,
		mostrarAbaDe: mostrarAbaDe,
		botaoDaFaixa: botaoDaFaixa,
		renderAvisoDaSecao: renderAvisoDaSecao
	});
})();
