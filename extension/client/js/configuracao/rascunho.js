/*

---------------------------------------------------------------
> a configuração: o rascunho do que não foi salvo
---------------------------------------------------------------

O que a pessoa mudou nas abas da equipe e não salvou fica guardado neste computador (localStorage), um rascunho por
janela, com a versão de cada seção que ela tinha lido (a base). Ao abrir, a faixa oferece recuperar ou descartar; nada é
posto na janela sem a pessoa pedir, e recuperar não salva: é o disquete que manda para a rede.

  - só as seções da equipe que mudaram. O que é deste computador salva sozinho, e a chave de acesso ao PROMeiro não é
    uma seção da equipe: nenhum dos dois entra;
  - vale só para o arquivo da equipe em que nasceu (res.equipe: o da rede, também quando a janela está com a cópia deste
    computador; o caminho cru, comparado pelo mapa de drives de agora). O de outro arquivo fica guardado, calado;
  - some ao salvar, ao descartar (dois cliques) ou quando a janela volta ao que estava. O que já é igual ao da rede (a
    janela fechou durante o salvar) não é oferecido;
  - a rede mudou depois dele: a seção que só o rascunho mudou volta; a que os dois mudaram pede a versão (juntar.js);
  - duas janelas: cada uma guarda o seu, e o que uma apagar da outra ela guarda de novo enquanto tiver a mudança na tela;
  - sem lugar para guardar (cheio, bloqueado): um aviso (#PAD_186), e a janela continua. O recuperado só sai do lugar
    dele depois de guardado de novo.

*/

(function () {
	'use strict';

	var C = window.PAD_JANELA_DE_CONFIGURACAO;
	var state = C.state;
	var toast = C.toast;

	var PREFIXO = 'pad.configuracao.rascunho.';
	var FORMATO = 1;
	var ESPERA_MS = 300; // depois da última mudança
	var ICON_RELOGIO = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></svg>';

	var minhaChave = novaChave(); // a do rascunho desta janela
	var guardado = ''; // o que está nela (sem a hora)
	var timer = null;
	var avisou = false; // o #PAD_186 já foi mostrado
	var naoPassou = ''; // a chave do rascunho recuperado que não coube na desta janela: sai quando ela salvar ou descartar
	var equipe = ''; // de que arquivo da equipe é a configuração aberta: o caminho como o host o vê
	var mapa = null; // o mapa de drives da equipe
	var daCopia = false;

	state.rascunho = null; // o oferecido na faixa: { chave, em, minhas, base }

	function novaChave() {
		return PREFIXO + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
	}

	// o rascunho é deste arquivo da equipe? os dois caminhos crus, comparados pelo mapa de drives de agora (o de quando ele
	// foi guardado pode ter mudado). montado com outro nome (VFX e VFX-1) é o mesmo arquivo; o de outro servidor, não
	function desteArquivo(r) {
		return typeof r.equipe === 'string' && (r.equipe === equipe || PAD_CAMINHOS.chaveDoLugar(r.equipe, mapa) === PAD_CAMINHOS.chaveDoLugar(equipe, mapa));
	}

	/* ---------- guardar ---------- */

	// as seções mudadas e a base de cada uma. a em conflito também, com a base de antes: o conflito aparece de novo
	function conteudo() {
		var out = { v: FORMATO, equipe: equipe, minhas: {}, base: {} };

		C.camposMudados().forEach(function (campo) {
			out.minhas[campo] = C.valorDoCampo(campo);
			out.base[campo] = state.base[campo];
		});

		return out;
	}

	function apagar(chave) {
		try {
			localStorage.removeItem(chave);
		} catch (err) { }
	}

	function gravar(chave, dado) {
		try {
			localStorage.setItem(chave, JSON.stringify(dado));
			return true;
		} catch (err) {
			return false;
		}
	}

	// guarda agora. → true se o que está na tela por salvar ficou guardado
	function guardarRascunho() {
		clearTimeout(timer);
		timer = null;

		if (!state.base) return false; // a configuração não foi lida: nada a comparar, e nada a apagar

		var dado = conteudo();

		if (!Object.keys(dado.minhas).length) {
			if (guardado) apagar(minhaChave);
			if (naoPassou) apagar(naoPassou);
			guardado = naoPassou = '';
			return false;
		}

		var texto = JSON.stringify(dado);

		if (texto === guardado) return true;

		if (gravar(minhaChave, Object.assign({ em: Date.now() }, dado))) {
			guardado = texto;
			avisou = false;
			if (naoPassou) apagar(naoPassou); // agora coube
			naoPassou = '';

			return true;
		}

		if (!avisou) toast('error', '#PAD_186 - o rascunho não pôde ser guardado neste computador: salve antes de fechar a janela.');
		avisou = true;

		return false;
	}

	function guardarLogo() {
		if (!timer) timer = setTimeout(guardarRascunho, ESPERA_MS);
	}

	// a janela vai ler tudo de novo: o que está guardado fica como o rascunho de uma janela que fechou
	// → true se o que não foi salvo ficou guardado
	function soltarRascunho() {
		var ficou = guardarRascunho();

		if (guardado) minhaChave = novaChave();
		guardado = naoPassou = '';

		return ficou;
	}

	// o que a pessoa mandou descartar (recarregar)
	function descartarDaJanela() {
		clearTimeout(timer);
		timer = null;
		apagar(minhaChave);
		if (naoPassou) apagar(naoPassou);
		guardado = naoPassou = '';
	}

	/* ---------- procurar ---------- */

	function ehObjeto(v) {
		return !!v && typeof v === 'object' && !Array.isArray(v);
	}

	// o rascunho guardado numa chave, ou null (estragado, de outro formato)
	function ler(chave) {
		try {
			var r = JSON.parse(localStorage.getItem(chave));

			return r && r.v === FORMATO && ehObjeto(r.minhas) && ehObjeto(r.base) ? { chave: chave, equipe: r.equipe, em: Number(r.em) || 0, minhas: r.minhas, base: r.base } : null;
		} catch (err) {
			return null;
		}
	}

	// só o que ainda falta: sem o que já é igual ao da rede, e sem o que não é um campo da configuração
	function camposDoRascunho(r) {
		return C.CAMPOS.filter(function (campo) {
			return r.minhas[campo] != null && !C.mesmoValor(campo, r.minhas[campo], state.base[campo]);
		});
	}

	// o mais novo dos rascunhos deste arquivo da equipe, fora o desta janela
	function procurarRascunho() {
		var chaves = [];
		var achado = null;

		state.rascunho = null;
		if (!state.base) return;

		try {
			for (var i = 0; i < localStorage.length; i++) {
				var chave = localStorage.key(i);

				if (chave && chave.indexOf(PREFIXO) === 0 && chave !== minhaChave) chaves.push(chave);
			}
		} catch (err) {
			return;
		}

		chaves.forEach(function (chave) {
			var r = ler(chave);

			if (!r || !desteArquivo(r)) return;

			// a cópia deste computador pode ser antiga: igual a ela não quer dizer salvo
			if (!camposDoRascunho(r).length) return daCopia ? null : apagar(chave);
			if (!achado || r.em > achado.em) achado = r;
		});
		state.rascunho = achado;
	}

	// ao ler a configuração da equipe (res: a resposta do host). com o arquivo ilegível, o que está na tela é a última
	// leitura: espera a próxima para comparar
	function abrirRascunho(res) {
		equipe = String(res.equipe || res.configPath || '');
		mapa = res.drives;
		daCopia = !!res.fromCopy;
		state.rascunho = null;
		if (!res.error) procurarRascunho();
	}

	/* ---------- recuperar e descartar ---------- */

	function recuperar() {
		var r = state.rascunho && (ler(state.rascunho.chave) || state.rascunho);

		if (!r) return;

		var mudados = C.camposMudados();
		var voltaram = [];
		var conflitos = [];
		var ficam = [];

		camposDoRascunho(r).forEach(function (campo) {
			// já mudada nesta abertura: o que está na tela não é trocado, e o rascunho espera
			if (mudados.indexOf(campo) >= 0) {
				if (!C.mesmoValor(campo, C.valorDoCampo(campo), r.minhas[campo])) ficam.push(campo);
				return;
			}

			var daRede = state.base[campo];

			try {
				C.porNoCampo(campo, r.minhas[campo]);
			} catch (err) {
				C.porNoCampo(campo, daRede);
				return ficam.push(campo);
			}

			voltaram.push(campo);

			if (r.base[campo] === undefined || !C.mesmoValor(campo, r.base[campo], daRede)) {
				C.marcarConflito(campo, daRede, state.stamp);
				state.base[campo] = r.base[campo];
				conflitos.push(campo);
			}
		});

		var passou = passarParaEsta(r, ficam);

		if (!voltaram.length) {
			C.updateDirty();
			return toast(null, C.nomesDasAbas(ficam) + ' já mudou nesta janela: salve ou recarregue antes de recuperar.');
		}
		// a aparência e o layout da equipe só aparecem na edição deles
		if (voltaram.indexOf('appearance') >= 0 || voltaram.indexOf('bar') >= 0) C.setEditTeam(true);
		C.mostrarAbaDe(voltaram);
		C.updateDirty();
		if (!passou) return toast('error', '#PAD_186 - rascunho recuperado: ' + C.nomesDasAbas(voltaram) + '. o que mudar daqui em diante não cabe neste computador: salve antes de fechar a janela.');

		toast('success', 'rascunho recuperado: ' + C.nomesDasAbas(voltaram) + '. ' + (conflitos.length ? C.nomesDasAbas(conflitos) + ' mudou na rede: confira antes de salvar.' : 'confira e salve no disquete.') + (ficam.length ? ' ' + C.nomesDasAbas(ficam) + ' já tinha mudado aqui e continua no rascunho.' : ''));
	}

	// o que voltou passa a ser o rascunho desta janela, e só depois de guardado sai do outro. → false: não coube
	function passarParaEsta(r, ficam) {
		var dado = conteudo();
		var texto = JSON.stringify(dado);

		if (gravar(minhaChave, Object.assign({ em: Date.now() }, dado))) {
			guardado = texto;
		} else if (!ficam.length && gravar(r.chave, Object.assign({ em: Date.now() }, dado))) {
			// não cabem os dois: esta janela fica com a chave do outro (trocar o texto de uma chave é inteiro ou nada)
			minhaChave = r.chave;
			guardado = texto;
		} else {
			// não coube: o outro continua guardado, para a próxima vez
			avisou = true;
			if (!ficam.length) {
				naoPassou = r.chave;
				state.rascunho = null;
			}

			return false;
		}

		if (ficam.length) {
			var resto = { v: FORMATO, em: r.em, equipe: r.equipe, minhas: {}, base: {} };

			ficam.forEach(function (campo) {
				resto.minhas[campo] = r.minhas[campo];
				resto.base[campo] = r.base[campo];
			});
			gravar(r.chave, resto); // não gravou: fica o inteiro, e o que já voltou sai dele ao salvar
		} else if (r.chave !== minhaChave) {
			apagar(r.chave);
		}

		procurarRascunho();

		return true;
	}

	function descartar() {
		C.confirmar('descartar o rascunho', 'o rascunho some deste computador: clique de novo para descartar.', function () {
			if (state.rascunho) apagar(state.rascunho.chave);
			C.$('toast').hidden = true;
			procurarRascunho(); // outro mais antigo, de outra janela
			C.updateDirty();
		});
	}

	/* ---------- a faixa ---------- */

	function faixaDoRascunho() {
		var r = state.rascunho;

		if (!r) return null;

		var campos = camposDoRascunho(r);
		var nomes = C.nomesDasAbas(campos);

		if (!nomes) return null;

		var q = C.diaEHora(r.em);

		return {
			key: ['rascunho', r.chave, nomes].join('|'),
			className: 'sec-aviso',
			icon: ICON_RELOGIO,
			forte: 'rascunho' + (q ? ' de ' + q.dia + ', ' + q.hora : ''),
			texto: ' · ' + nomes + (/ e /.test(nomes) ? ' mudaram e não foram salvas' : ' mudou e não foi salva'),
			botoes: function (box) {
				box.appendChild(C.botaoDaFaixa('descartar', 'sec-acao', descartar));
				box.appendChild(C.botaoDaFaixa('recuperar', 'sec-acao is-principal', recuperar));
			}
		};
	}

	function bindRascunho() {
		// fechar, trocar de janela ou recarregar logo depois da última tecla
		window.addEventListener('pagehide', guardarRascunho);
		window.addEventListener('beforeunload', guardarRascunho);
		window.addEventListener('blur', guardarRascunho);

		// outra janela apagou o desta (descartou, limpou): com a mudança ainda na tela, guarda de novo
		window.addEventListener('storage', function (e) {
			if ((e.key === minhaChave && e.newValue === null) || e.key === null) {
				guardado = '';
				guardarRascunho();
			}
			// o oferecido saiu (a janela dele salvou, ou outra o recuperou)
			if (state.rascunho && (e.key === state.rascunho.chave || e.key === null)) {
				procurarRascunho();
				C.renderAvisoDaSecao();
			}
		});
	}

	Object.assign(C, {
		guardarRascunho: guardarRascunho,
		guardarLogo: guardarLogo,
		soltarRascunho: soltarRascunho,
		descartarDaJanela: descartarDaJanela,
		abrirRascunho: abrirRascunho,
		faixaDoRascunho: faixaDoRascunho
	});
	C.registrarAba({ bind: bindRascunho });
})();
