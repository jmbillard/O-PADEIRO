/*

---------------------------------------------------------------
> a configuração: salvar por seção e escolher a versão no conflito
---------------------------------------------------------------

Salvar manda só as seções da equipe que mudaram, cada uma com a versão que a janela leu (a base). O host junta com o que
está na rede (regras/juntar-secoes.js): o que só esta pessoa mudou é gravado; a seção que as duas mudaram volta como
conflito, e a aba dela ganha a faixa com as duas versões ("a minha" e "a da rede"). Nada é gravado por cima do que a outra
pessoa salvou sem a escolha: até lá, a seção fica de fora do salvar. Escolhida a versão, a que está na tela é a que vale.

  C.camposMudados() → os campos com alteração não salva
  C.guardarBase(campo, valor) → o que está na rede, como o host mandou; a tela já mostra esse valor
  C.marcarConflito(campo, daRede, quando) → a tela tem a minha; daRede: o valor da rede; quando: a data do arquivo (ms)
  C.camposParaSalvar() → { secoes, base, enviados, faltam }: o que vai ao host e as abas que esperam a escolha
  C.aplicarSalvo(res, enviados) → a resposta do host na janela, sem tirar o que foi digitado durante o salvar
  C.renderAvisoDaSecao() → a faixa da aba aberta e os pontos das abas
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
	state.conflitos = {}; // { campo: { minha, daRede (o que cada versão mostra), rede (como veio), quando, versao, escolhida } }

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
	function guardarBases(res) {
		state.base = res ? {} : null;
		state.formas = {};
		state.conflitos = {};
		if (res) {
			C.CAMPOS.forEach(function (campo) {
				guardarBase(campo, res[campo]);
			});
		}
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

	function camposParaSalvar() {
		var out = { secoes: {}, base: {}, enviados: {}, faltam: [] };

		camposMudados().forEach(function (campo) {
			var c = state.conflitos[campo];
			var valor = C.valorDoCampo(campo);

			if (c && !c.escolhida) return out.faltam.push(campo);

			out.secoes[campo] = valor;
			out.base[campo] = c ? c.rede : state.base[campo];
			out.enviados[campo] = JSON.stringify(valor);
		});

		return out;
	}

	function marcarConflito(campo, daRede, quando) {
		state.conflitos[campo] = { minha: C.valorDoCampo(campo), daRede: daRede, rede: daRede, quando: quando, versao: 'minha', escolhida: false };
	}

	function aplicarSalvo(res, enviados) {
		C.CAMPOS.forEach(function (campo) {
			var enviado = enviados[campo];
			var agora = JSON.stringify(C.valorDoCampo(campo));

			// as duas mudaram (ou a rede mudou de novo depois da escolha): a da tela é a minha, e falta escolher
			if (res.conflitos.indexOf(campo) >= 0) return marcarConflito(campo, res[campo], res.redeEm);

			if (enviado === undefined) {
				// a que ficou de fora do salvar, à espera da escolha: a da rede pode ter mudado outra vez
				if (state.conflitos[campo]) {
					if (!mesmoValor(campo, res[campo], state.conflitos[campo].rede)) marcarConflito(campo, res[campo], res.redeEm);
					return;
				}
				// mudada só agora, durante o salvar: a base continua a de antes, e o próximo salvar junta
				if (agora !== state.formas[campo]) return;
				if (!mesmoValor(campo, res[campo], state.base[campo])) {
					manterFoco(function () {
						C.porNoCampo(campo, res[campo]);
					});
				}

				return guardarBase(campo, res[campo]);
			}

			delete state.conflitos[campo];
			state.base[campo] = res[campo];

			// como ficou gravada (limpa), só se nada mudou na tela e ninguém está digitando nela
			if (agora === enviado && !digitandoEm(ABA_DO_CAMPO[campo]) && !J.iguais(res[campo], JSON.parse(enviado)) && campo !== 'fonts') {
				manterFoco(function () {
					C.porNoCampo(campo, res[campo]);
				});
				state.formas[campo] = JSON.stringify(C.valorDoCampo(campo));
			} else {
				state.formas[campo] = enviado;
			}
		});
	}

	/* ---------- a faixa e os pontos ---------- */

	function conflitosDaAba(aba) {
		return Object.keys(state.conflitos).filter(function (campo) {
			return ABA_DO_CAMPO[campo] === aba;
		});
	}

	// a versão escolhida vai para a tela; a outra fica guardada como estava (com o que foi editado em cima dela)
	function escolher(aba, versao) {
		if ((aba === 'appearance' || aba === 'tools') && !state.editTeam) C.setEditTeam(true);

		conflitosDaAba(aba).forEach(function (campo) {
			var c = state.conflitos[campo];

			c.escolhida = true;
			if (c.versao === versao) return;

			c[c.versao] = C.valorDoCampo(campo);
			c.versao = versao;
			C.porNoCampo(campo, c[versao]);
		});
		C.updateDirty();
	}

	// 'às 14:40', 'ontem, às 14:40', 'em 22/12, às 14:40'
	function quandoMudou(ms) {
		if (!ms || ms < 1e11) return ''; // sem a data do arquivo

		var d = new Date(ms);
		var hoje = new Date();
		var two = function (n) {
			return (n < 10 ? '0' : '') + n;
		};
		var days = Math.round((new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate()) - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 86400000);

		return (days <= 0 ? '' : days === 1 ? 'ontem, ' : 'em ' + two(d.getDate()) + '/' + two(d.getMonth() + 1) + ', ') + 'às ' + two(d.getHours()) + ':' + two(d.getMinutes());
	}

	function botaoDaFaixa(texto, className, onClick) {
		var btn = el('button', className, texto);

		btn.type = 'button';
		btn.addEventListener('click', onClick);

		return btn;
	}

	// a faixa do conflito desta aba, ou null
	function faixaDoConflito(aba) {
		var campos = conflitosDaAba(aba);

		if (!campos.length) return null;

		var c = state.conflitos[campos[0]];
		var escolhida = campos.every(function (campo) {
			return state.conflitos[campo].escolhida;
		});

		return {
			key: ['conflito', aba, c.versao, escolhida, c.quando].join('|'),
			className: 'sec-aviso is-warn',
			icon: ICON_ATENCAO,
			forte: nomeDaAba(aba) + ' mudou na rede' + (' ' + quandoMudou(c.quando)).replace(/ $/, ''),
			texto: escolhida ? ', depois que você abriu. salve de novo para valer a versão que está na tela' : ', depois que você abriu. escolha a versão e salve de novo',
			botoes: function (box) {
				var group = el('span', 'sec-escolha');

				group.setAttribute('role', 'group');
				group.setAttribute('aria-label', 'versão');
				[['minha', 'a minha'], ['daRede', 'a da rede']].forEach(function (v) {
					var btn = botaoDaFaixa(v[1], c.versao === v[0] ? 'is-on' : '', function () {
						escolher(aba, v[0]);
						// a faixa foi refeita: o foco continua na versão clicada
						var on = $('sec-aviso').querySelector('.sec-escolha .is-on');

						if (on) on.focus();
					});

					btn.setAttribute('aria-pressed', String(c.versao === v[0]));
					group.appendChild(btn);
				});
				box.appendChild(group);
			}
		};
	}

	function renderAvisoDaSecao() {
		var box = $('sec-aviso');
		var faixa = state.base && (faixaDoConflito(state.tab) || (C.faixaDoRascunho && C.faixaDoRascunho()));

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
		faixa.botoes(box);
		box.hidden = false;
	}

	// o ponto de cada aba da equipe: alterações não salvas, ou a versão que falta escolher
	function renderPontos() {
		var mudadas = {};

		camposMudados().forEach(function (campo) {
			var aba = ABA_DO_CAMPO[campo];

			mudadas[aba] = mudadas[aba] === 'conflito' || state.conflitos[campo] ? 'conflito' : 'mudou';
		});

		Array.prototype.forEach.call($('tabs').querySelectorAll('.tab'), function (tab) {
			var estado = mudadas[tab.getAttribute('data-tab')];
			var ponto = tab.querySelector('.tab-ponto');
			var title = estado === 'conflito' ? 'mudou na rede: escolha a versão' : 'alterações não salvas';

			if (!estado) {
				if (ponto) ponto.hidden = true;
				return;
			}
			if (!ponto) {
				ponto = el('i', 'tab-ponto');
				ponto.setAttribute('role', 'img');
				tab.appendChild(ponto);
			}
			ponto.classList.toggle('is-warn', estado === 'conflito');
			ponto.title = title;
			ponto.setAttribute('aria-label', title);
			ponto.hidden = false;
		});
	}

	Object.assign(C, {
		manterFoco: manterFoco,
		digitandoEm: digitandoEm,
		mesmoValor: mesmoValor,
		guardarBases: guardarBases,
		camposMudados: camposMudados,
		camposParaSalvar: camposParaSalvar,
		marcarConflito: marcarConflito,
		aplicarSalvo: aplicarSalvo,
		nomesDasAbas: nomesDasAbas,
		mostrarAbaDe: mostrarAbaDe,
		botaoDaFaixa: botaoDaFaixa,
		renderAvisoDaSecao: renderAvisoDaSecao
	});
})();
