/*

---------------------------------------------------------------
> REGRA — os projetos recentes (o registro de cada .aep aberto e a lista d'O PROJETISTA)
---------------------------------------------------------------

Todo .aep aberto no After (por qualquer caminho) e todo projeto salvo pela primeira vez vai, em segundo plano, ao
registro do projeto: o mesmo envio do webhook do projeto (regras/webhook-do-projeto.js), sem card e sem cadastro. A
barra percebe a troca do projeto aberto e pede o envio ao host; o host confere aqui se o mesmo .aep já foi registrado
há pouco (por ele ou pel'O PROJETISTA), para não mandar um envio a cada abertura. Do registro sai a lista dos projetos
recentes que O PROJETISTA mostra: no clique no campo vazio, os abertos hoje e nos 3 dias anteriores (os seus em cima, os da equipe embaixo);
digitando, todos os que batem com o texto. O formato da leitura (o PROMeiro ou o n8n) fica em docs/webhook-projeto.md,
"os projetos recentes".

  ESPERA → ms: o mesmo .aep registrado há menos que isso não vai de novo (10 min)

  devoRegistrar(marcas, aep, agora) → { enviar, marcas }
    marcas: { <chave do .aep>: ms } (o que já foi registrado; o host guarda num arquivo deste computador)
    enviar: false quando o mesmo .aep (sem caixa; a barra do Windows ou a do Mac) foi registrado há menos que ESPERA.
    marcas: as de antes sem as vencidas e, quando envia, com a deste .aep agora

  daRede(aep, drives) → true quando o .aep está num volume da rede: só ele vai ao registro (o .aep deste computador, na pasta do
    usuário, na Área de Trabalho ou no Auto-Save do After, não é projeto da equipe). Rede: \\servidor\share, /Volumes/…
    (menos o disco do Mac, Macintosh HD) e a letra do drive que está no mapa de drives (drives: { L: algo }); C: nunca.
    O Auto-Save e o (converted) ficam de fora em qualquer volume

  lista(resposta) → [{ nome, aep, designer, sigla, login, quando (ms), momento }], ou null (fora do formato)
    resposta: { projetos: [...] }, o objeto ou o JSON em texto, ou embrulhado numa lista pelo n8n. o item sem .aep ou sem
    data fica de fora; sem nome, o nome do .aep; sem designer, o login (ou a sigla)

  nomes(resposta) → { <login ou sigla, sem caixa>: nome do designer }
    o que a resposta sabe dos nomes: o mapa `designers` (login/sigla → nome, do PROMeiro) e, de cada projeto, o designer
    que não é o próprio login ou sigla (o n8n não manda o mapa, mas o nome vem em cada projeto). Resposta fora do
    formato ou sem nenhum nome: {}. O mapa vale só para mostrar: o metadado do .aep guarda o login e não muda

  nomeNaTela(mapa, usuario) → o nome do designer desse login (ou sigla), sem caixa; sem cadastro, o próprio usuario

  separar(lista, eu) → { seus, daEquipe }
    eu: { login, sigla } deste computador. seus: o login ou a sigla iguais (sem caixa); os outros são da equipe

  DIAS_DO_CAMPO_VAZIO → 3: quantos dias antes de hoje a lista do campo vazio ainda mostra (hoje + 3 = 4 dias)

  dosUltimosDias(lista, agora, dias) → os da lista abertos ou criados desde a meia-noite de `dias` dias antes de agora
    (na hora deste computador; 0 é só hoje), na mesma ordem. O campo vazio usa DIAS_DO_CAMPO_VAZIO; os mais antigos
    aparecem só na busca (7 dias)

  quandoNaTela(ms, agora) → 'hoje 14:18', 'ontem 09:10' ou 'sex 11/12 09:34' (o dia da semana e a data)

  PRAZO_DA_CONFERENCIA → ms: quanto vale a conferência de um .aep na rede (1 min, o mesmo da lista)

  aConferir(aeps, conferidos, agora) → os .aep (sem repetir) que precisam ir à rede: os que nunca foram conferidos ou
    cuja conferência venceu. A lista pode ter centenas; só os que aparecem (os de hoje no campo vazio, os que batem na
    busca) passam por aqui, e cada um vai à rede no máximo uma vez por PRAZO_DA_CONFERENCIA.
    conferidos: { <aep>: { existe: true | false | null, em: ms } } (null: a conferência está em andamento)

  semOsQueSumiram(lista, conferidos) → a lista sem os .aep que a última conferência achou fora; o que nunca foi
    conferido (ou está sendo) continua na lista

Regra compartilhada (ADR 0005): ES3, sem After e sem DOM. O host carrega por #include (PAD_PROJETOS_RECENTES:
devoRegistrar, no projectRegistro), o painel por <script> (a lista, n'O PROJETISTA) e o teste em Node por require:
node extension/scripts/test-regras.js.

*/

(function (root) {
	var ESPERA = 10 * 60 * 1000;
	var PRAZO_DA_CONFERENCIA = 60 * 1000;
	var DIAS_DO_CAMPO_VAZIO = 3;
	var DIAS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];

	function texto(value) {
		return String(value == null ? '' : value).replace(/^\s+|\s+$/g, '');
	}

	// o .aep com a barra normal e sem caixa: o mesmo arquivo dito pelo Windows ou pelo Mac na mesma máquina
	function chaveDoAep(aep) {
		return texto(aep).replace(/\\/g, '/').toLowerCase();
	}

	function devoRegistrar(marcas, aep, agora) {
		var k = chaveDoAep(aep);
		var novas = {};
		var enviar = !!k;

		for (var m in marcas) {
			if (!marcas.hasOwnProperty(m) || !(agora - marcas[m] < ESPERA)) continue;
			novas[m] = marcas[m];
			if (m == k) enviar = false;
		}

		if (enviar) novas[k] = agora;

		return { enviar: enviar, marcas: novas };
	}

	function daRede(aep, drives) {
		var p = texto(aep).replace(/\\/g, '/');

		if (!/\.aep$/i.test(p) || /(^|\/)Adobe After Effects [^\/]*Auto-Save(\/|$)/i.test(p) || /\(converted\)[^\/]*$/i.test(p)) return false;
		if (/^\/\/[^\/]+\/[^\/]+/.test(p)) return true;
		if (/^\/Volumes\/(?!Macintosh HD(\/|$))[^\/]+\//i.test(p)) return true;

		var drive = /^([A-Za-z]):\//.exec(p);

		return !!drive && drive[1].toUpperCase() != 'C' && !!(drives && drives[drive[1].toUpperCase()]);
	}

	function nomeDoAep(aep) {
		var partes = texto(aep).split(/[\\\/]/);

		return partes[partes.length - 1].replace(/\.aep$/i, '');
	}

	// a resposta como objeto: o JSON em texto, ou embrulhada numa lista pelo n8n (uma só)
	function abrir(resposta) {
		var r = resposta;

		if (typeof r == 'string') {
			try {
				r = JSON.parse(r);
			} catch (err) {
				return null;
			}
		}

		if (r instanceof Array) r = r.length == 1 ? r[0] : null;

		return r && typeof r == 'object' ? r : null;
	}

	function lista(resposta) {
		var r = abrir(resposta);

		if (!r || !(r.projetos instanceof Array)) return null;

		var out = [];

		for (var i = 0; i < r.projetos.length; i++) {
			var p = r.projetos[i];
			var aep = p && typeof p == 'object' ? texto(p.aep) : '';
			var quando = aep ? Date.parse(texto(p.quando)) : NaN;

			if (!/\.aep$/i.test(aep) || isNaN(quando)) continue;

			var login = texto(p.login);
			var sigla = texto(p.sigla);

			out.push({ nome: texto(p.nome) || nomeDoAep(aep), aep: aep, designer: texto(p.designer) || login || sigla, sigla: sigla, login: login, quando: quando, momento: texto(p.momento) });
		}

		return out;
	}

	function chaveDoNome(usuario) {
		return texto(usuario).toLowerCase();
	}

	function nomes(resposta) {
		var r = abrir(resposta);
		var mapa = {};
		var i;
		var k;

		if (!r) return mapa;

		if (r.designers && typeof r.designers == 'object' && !(r.designers instanceof Array)) {
			for (k in r.designers) {
				if (r.designers.hasOwnProperty(k) && chaveDoNome(k) && texto(r.designers[k])) mapa[chaveDoNome(k)] = texto(r.designers[k]);
			}
		}

		if (r.projetos instanceof Array) {
			for (i = 0; i < r.projetos.length; i++) {
				var p = r.projetos[i];
				var nome = p && typeof p == 'object' ? texto(p.designer) : '';
				var chaves = p && typeof p == 'object' ? [chaveDoNome(p.login), chaveDoNome(p.sigla)] : [];

				// o designer igual ao login ou à sigla é o "sem cadastro" do n8n: não é nome
				if (!nome || chaveDoNome(nome) == chaves[0] || chaveDoNome(nome) == chaves[1]) continue;

				for (k = 0; k < chaves.length; k++) {
					if (chaves[k] && !mapa.hasOwnProperty(chaves[k])) mapa[chaves[k]] = nome;
				}
			}
		}

		return mapa;
	}

	function nomeNaTela(mapa, usuario) {
		var k = chaveDoNome(usuario);

		return k && mapa && mapa.hasOwnProperty(k) ? mapa[k] : texto(usuario);
	}

	function separar(itens, eu) {
		var login = texto(eu && eu.login).toUpperCase();
		var sigla = texto(eu && eu.sigla).toUpperCase();
		var out = { seus: [], daEquipe: [] };

		for (var i = 0; i < itens.length; i++) {
			var p = itens[i];
			var seu = (login && texto(p.login).toUpperCase() == login) || (sigla && texto(p.sigla).toUpperCase() == sigla);

			(seu ? out.seus : out.daEquipe).push(p);
		}

		return out;
	}

	function dois(n) {
		return (n < 10 ? '0' : '') + n;
	}

	// a meia-noite do dia de agora, na hora deste computador
	function meiaNoiteDe(agora) {
		var hoje = new Date(agora);

		return new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate()).getTime();
	}

	// a meia-noite de `dias` dias antes do dia de agora (o calendário, não 24 h: vale na virada do horário de verão)
	function meiaNoiteAntes(agora, dias) {
		var hoje = new Date(agora);

		return new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() - dias).getTime();
	}

	function dosUltimosDias(itens, agora, dias) {
		var meiaNoite = meiaNoiteAntes(agora, dias);
		var out = [];

		for (var i = 0; i < itens.length; i++) {
			if (itens[i].quando >= meiaNoite) out.push(itens[i]);
		}

		return out;
	}

	function quandoNaTela(ms, agora) {
		var d = new Date(ms);
		var hora = dois(d.getHours()) + ':' + dois(d.getMinutes());
		var meiaNoite = meiaNoiteDe(agora);

		if (ms >= meiaNoite) return 'hoje ' + hora;
		if (ms >= meiaNoiteAntes(agora, 1)) return 'ontem ' + hora;

		return DIAS[d.getDay()] + ' ' + dois(d.getDate()) + '/' + dois(d.getMonth() + 1) + ' ' + hora;
	}

	function aConferir(aeps, conferidos, agora) {
		var out = [];
		var vistos = {};

		for (var i = 0; i < aeps.length; i++) {
			var aep = aeps[i];
			var c = conferidos && conferidos.hasOwnProperty(aep) ? conferidos[aep] : null;

			if (!aep || vistos.hasOwnProperty(aep)) continue;
			vistos[aep] = true;
			if (c && agora - c.em < PRAZO_DA_CONFERENCIA) continue;
			out.push(aep);
		}

		return out;
	}

	function semOsQueSumiram(itens, conferidos) {
		var out = [];

		for (var i = 0; i < itens.length; i++) {
			var c = conferidos && conferidos.hasOwnProperty(itens[i].aep) ? conferidos[itens[i].aep] : null;

			if (!c || c.existe !== false) out.push(itens[i]);
		}

		return out;
	}

	var api = { ESPERA: ESPERA, DIAS_DO_CAMPO_VAZIO: DIAS_DO_CAMPO_VAZIO, PRAZO_DA_CONFERENCIA: PRAZO_DA_CONFERENCIA, aConferir: aConferir, semOsQueSumiram: semOsQueSumiram, devoRegistrar: devoRegistrar, daRede: daRede, lista: lista, nomes: nomes, nomeNaTela: nomeNaTela, separar: separar, dosUltimosDias: dosUltimosDias, quandoNaTela: quandoNaTela };

	// a variável global sempre (o painel do After tem window e também module, com o Node ligado); o module.exports no Node
	root.PAD_PROJETOS_RECENTES = api;

	if (typeof module === 'object' && module && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : this);
