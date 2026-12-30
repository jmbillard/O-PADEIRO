/*

---------------------------------------------------------------
> ATRAÇÕES — a busca e a atração nova (O PROJETISTA e O CONFEITEIRO)
---------------------------------------------------------------

A busca das atrações (o índice do webhook, a mesma cópia do acessorista, ou o índice local da configuração >
buscar), os tipos da aba TIPOS DE PROJETO (para uma atração nova) e o seletor: o campo, os cartões das atrações
achadas e a "nova atração" (nome + tipo), abrindo embaixo. → window.PAD_ATTRACTIONS

*/

(function () {
	'use strict';

	var call = PAD_BRIDGE.call;

	// os tokens do caminho e o nome do .aep: a regra do host (regras/tokens-do-caminho.js)
	var TOK = window.PAD_TOKENS_DO_CAMINHO;
	// nome de arquivo: sem acentos e símbolos, em maiúsculas
	var aepName = TOK.nomeDoAep;
	// o nome do .aep: o mesmo, mas o ano de produção de um filme fica entre parênteses (NAO NAO OLHE (2022) CHAMADA)
	var aepFileName = TOK.nomeDoAepComAno;

	/* ---------------------------------------------------------------
	   a claquete → a atração, procurada aqui mesmo, na memória (rápido a cada tecla): as atrações do índice da
	   busca (webhook, a mesma cópia do acessorista) ou, no índice local (configuração > buscar), as pastas.
	   - completa: o nome (ou um pattern) é o começo da claquete ('MAIS VOCE' para 'MAIS VOCE 30 10');
	   - parcial: o começo da claquete é o começo do nome ('la na minha' → 'Lá na Minha Terra', 'GREP 6 11' →
	     'G REPORTER'), a partir de 3 letras.
	   a completa vem primeiro (a mais específica antes); sem o painel no AE (navegador de teste), pergunta ao host.
	   --------------------------------------------------------------- */

	var SEARCH_INDEX = window.PAD_SEARCH_INDEX; // qual índice, a cópia e o download (js/search-index.js)
	// copyNote: no modo local, a linha com a data da cópia em uso ('' fora dele)
	var source = { info: null, list: null, stamp: '', refreshing: null, cards: [], copyNote: '' };
	var CARD_DAYS = 7; // os cards do Trello que viram sugestão n'O PROJETISTA: os que entraram nos últimos 7 dias
	var INDEX_MAX_AGE = 10 * 60 * 1000; // a cópia do índice do webhook: baixada de novo se tiver mais de 10 min


	// baixa o índice pelo Node do painel (sem travar o After Effects) e troca a cópia: do PROMeiro, com a chave ligada
	// (#143), ou do webhook (js/search-index.js decide). um download por vez.
	function refreshIndex(fs) {
		if (source.refreshing) return source.refreshing;

		var info = source.info;

		source.refreshing = SEARCH_INDEX.downloadTeam(info).then(function (text) {
			SEARCH_INDEX.writeCopy(fs, info, text); // confere o formato antes de trocar a cópia
		}).finally(function () {
			source.refreshing = null;
		});

		return source.refreshing;
	}

	// a busca da atração pela claquete: a chave de cada nome e os pontos (regras/busca-da-atracao.js)
	var BUSCA = window.PAD_BUSCA_DA_ATRACAO;
	var wordKey = BUSCA.chave;
	var scoreKey = BUSCA.pontos;
	var scoreAny = BUSCA.pontosNoMeio;
	var folderKeys = BUSCA.chavesDaPasta;

	function keyOf(text) {
		return aepName(text).replace(/\s+/g, '');
	}

	// caminho para mostrar: no Mac, o de rede (//servidor/share/...) vira /Volumes/share/...
	function displayPath(path) {
		var p = String(path || '').replace(/\\/g, '/');

		if (source.info && source.info.platform === 'Mac' && /^\/\/[^\/]+\/./.test(p)) return '/Volumes/' + p.replace(/^\/\/[^\/]+\//, '');
		if (source.info && source.info.platform !== 'Mac') return p.replace(/\//g, '\\');

		return p;
	}

	// as pastas do índice local
	function localCandidates() {
		var L = window.PAD_LOCAL_INDEX;
		var info = L.info(source.info.localIndex);

		if (!info.exists) return [];
		if (source.list && source.stamp === 'local|' + info.generated) return source.list;

		var data = L.load(source.info.localIndex);

		source.stamp = 'local|' + info.generated;
		source.list = (data ? data.items : []).filter(function (it) {
			return !it.file;
		}).map(function (it) {
			return { name: it.name, path: it.path, depth: it.depth, keys: [wordKey(it.name)] };
		}).filter(function (it) {
			return it.keys[0].f.length >= 2;
		});

		return source.list;
	}

	// as atrações do índice do webhook (a cópia do acessorista). a cópia que existir vale na hora; velha, uma nova
	// é baixada em segundo plano pelo Node do painel (o curl do host trava o After Effects e a digitação). só sem
	// cópia nenhuma o host baixa (plano B). no modo local, só a cópia: nada de rede.
	async function webhookCandidates(fs) {
		var copyOnly = SEARCH_INDEX.choice(source.info) === 'copia';
		var file = SEARCH_INDEX.copyPath(fs, source.info);
		var stat = null;

		try {
			stat = fs.statSync(file);
		} catch (err) { }

		var text = '';

		if (copyOnly) {
			if (!stat) throw new Error('#PAD_058 - modo local: não há cópia do índice da busca neste computador. com a rede da equipe, desligue o modo local; ou escolha o índice local em configuração > buscar.');
		} else if (!stat) {
			try {
				await refreshIndex(fs);
				file = SEARCH_INDEX.copyPath(fs, source.info);
				stat = fs.statSync(file);
			} catch (err) {
				try {
					text = (await call('searchDownload', {})).text;
					file = SEARCH_INDEX.copyPath(fs, source.info);
					stat = fs.statSync(file);
				} catch (err2) { }
			}
		} else if (Date.now() - stat.mtimeMs > INDEX_MAX_AGE) {
			refreshIndex(fs).catch(function () { });
		}

		var stamp = 'webhook|' + file + '|' + (stat ? stat.mtimeMs : 0);

		if (source.list && source.stamp === stamp) return source.list;

		try {
			if (!text) text = fs.readFileSync(file, 'utf8');
		} catch (err) {
			throw new Error(SEM_INDICE);
		}

		var data = SEARCH_INDEX.unwrap(JSON.parse(text));
		var roots = data.roots || {};
		var full = function (p) {
			var m = /^([a-z]+):(.*)$/.exec(p || '');

			return m && roots[m[1]] ? roots[m[1]] + '/' + m[2] : p || '';
		};

		source.stamp = stamp;
		source.copyNote = copyOnly ? SEARCH_INDEX.copyNote(data.generated, stat ? stat.mtimeMs : 0) : '';
		source.cards = recentCards(data.trello);
		source.list = (data.atracoes || []).filter(function (a) {
			return a && a.name && (a.proj || a.out);
		}).map(function (a) {
			return {
				name: a.name,
				cat: a.cat || '',
				path: full(a.proj) || full(a.out),
				out: full(a.out),
				depth: 0,
				keys: [wordKey(a.name)].concat((a.pattern || []).map(wordKey), folderKeys(full(a.proj))).filter(function (k) {
					return k.f;
				})
			};
		}).concat((data.filmes || []).filter(function (f) {
			return f && f.name;
		}).map(function (f) {
			// os filmes: o nome, o ano e o output; a pasta do projeto vem do tipo de filmes (janela de projeto)
			return { name: f.name, cat: 'FILME', year: f.year ? String(f.year) : '', isFilm: true, path: '', out: full(f.out), depth: 1, keys: [wordKey(f.name)].filter(function (k) {
				return k.f;
			}) };
		}));
		guessCardAttractions(source.cards, source.list);

		return source.list;
	}

	// o card sem vínculo no banco (sem 'atr') aponta a atração pelo começo da claquete, com o nome e os padrões dela
	// (DOMINGAO 25/11 → DOMINGÃO COM HUCK, padrão DOMINGAO). sem nenhuma, o card fica sem atração (vira atração nova
	// na claquete). o de filme ('fil') vai pelo filme (o link do card no webhook dos filmes)
	function guessCardAttractions(cards, list) {
		(cards || []).forEach(function (c) {
			if (c.atr || c.fil) return;

			var it = (list || []).filter(function (x) {
				return !x.isFilm && x.keys.some(function (k) {
					return scoreKey(k, c.words) >= 1000;
				});
			})[0];

			if (it) {
				c.atr = aepName(it.name);
				c.guess = true;
			}
		});
	}

	/* ---------------------------------------------------------------
	   a camada de dados da equipe: os filmes recentes, os projetos recentes e o aviso do .aep que sumiu. com a chave do
	   Padeiro, do PROMeiro (js/promeiro.js); sem ela, com o PROMeiro fora do ar ou sem itens, do n8n (os endereços do
	   searchInfo), pelo Node do painel (PAD_NODE). um tratamento de falha só, para os três:
	     - o PROMeiro que falha ou não tem itens passa a vez ao n8n (a resposta dele, sem itens, fica de reserva);
	     - a falha do n8n (fora do ar, HTTP fora do 200, JSON inválido) volta como erro, nunca como lista vazia;
	     - sem o endereço do n8n, ninguém foi perguntado: sem resposta e sem erro.
	   --------------------------------------------------------------- */

	var daEquipe = {
		// a lista 'chave' ('filmes', 'projetos'). doPromeiro: a leitura do PROMeiro (→ o corpo ou null), quando tem;
		// endereco: o webhook do n8n. → { data: a resposta (null: nenhuma), erro: a falha do n8n (null: sem falha) }
		ler: async function (chave, doPromeiro, endereco) {
			var data = null;
			var erro = null;

			if (doPromeiro) {
				data = await doPromeiro().catch(function () {
					return null;
				});
			}

			if (!temItens(data, chave) && endereco) {
				var doN8n = await PAD_NODE.fetchJson(endereco).catch(function (err) {
					erro = err;

					return null;
				});

				if (doN8n) data = doN8n;
			}

			return { data: data, erro: erro };
		},

		// o aviso (o .aep que sumiu): ao PROMeiro (doPromeiro → true quando ele aceitou) e, sem ele, ao n8n. → true (alguém
		// recebeu) ou false (sem para onde mandar); rejeita com a falha do n8n
		avisar: async function (doPromeiro, endereco, corpo) {
			if (doPromeiro && await doPromeiro().catch(function () {
				return false;
			})) return true;
			if (!endereco) return false;

			await PAD_NODE.postJson(endereco, corpo);

			return true;
		}
	};

	/* ---------------------------------------------------------------
	   os filmes recentes: os criados na base nos últimos dias. com a chave do Padeiro, do PROMeiro (js/promeiro.js,
	   jmbillard/TEXTAO#142, no mesmo formato); sem ela, do webhook dos filmes (searchInfo.films). O PROJETISTA mostra
	   com o campo vazio, a produzir primeiro. baixados uma vez por janela aberta, pelo Node do painel (PAD_NODE, sem
	   travar o After).
	   → [{ name, year, exib, sessao, poster }]
	   --------------------------------------------------------------- */

	var films = { list: null, loading: null };

	// a resposta do webhook: { filmes: [...] }, a lista direto ou embrulhada pelo n8n ([{ filmes: [...] }] ou um item
	// por filme: [{ json: {...} }]). os campos em português (titulo, ano, exibicao) ou em inglês (name, year)
	// sem resposta (null): nenhum filme; a resposta sem a lista (o texto que não é JSON, um objeto de outro formato) é erro
	function parseFilms(data) {
		if (data == null) return [];
		if (typeof data === 'string') data = JSON.parse(data);

		var list = data && data.filmes ? data.filmes : data instanceof Array && data.length === 1 && data[0] && data[0].filmes ? data[0].filmes : data;

		if (!(list instanceof Array)) throw new Error('filmes recentes: a resposta não tem a lista dos filmes');

		return list.map(function (f) {
			f = f && f.json ? f.json : f;
			if (!f) return null;

			var year = String(f.ano || f.year || '').trim();
			var exib = String(f.exibicao || f.exib || '').trim();
			var iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(exib);

			return {
				name: String(f.titulo || f.name || '').trim(),
				year: /^\d{4}$/.test(year) ? year : '',
				exib: iso ? iso[3] + '/' + iso[2] : exib, // 2026-12-05 → 05/12
				exibIso: iso ? iso[0] : '', // para pôr em ordem (a exibição mais próxima em cima)
				sessao: String(f.sessao || '').trim(),
				poster: /^https?:\/\//i.test(String(f.poster || '')) ? String(f.poster) : '',
				trello: String(f.trello || '').trim() // o link do card do filme no Trello (o card de filme leva a ele)
			};
		}).filter(function (f) {
			return f && f.name;
		});
	}

	// o pôster de um filme como data: (o <img> mostra). o servidor dos pôsteres (o Teable)
	// responde com Cross-Origin-Resource-Policy: same-origin, e o Chromium do CEP (o painel é file://) recusa a
	// imagem num <img src="https://…">: o Node do painel baixa (ele não confere esse cabeçalho). segue até 3
	// redirecionamentos; o que não é imagem (o JSON de erro do Teable, a página de login do Cloudflare) é falha.
	// um download por endereço, guardado enquanto a janela está aberta (a lista de filmes renova o link a cada 10 min)
	var posters = {};

	function posterData(url) {
		if (posters[url]) return posters[url];

		posters[url] = PAD_NODE.request(url, { headers: { Accept: 'image/*' }, redirects: 3 }).then(function (res) {
			var type = String(res.headers['content-type'] || '').split(';')[0].trim();

			if (res.status !== 200 || !/^image\//i.test(type)) throw new Error('HTTP ' + res.status + ' ' + type);

			return 'data:' + type + ';base64,' + res.base64();
		});
		// a falha não fica guardada: na próxima vez que a linha aparecer, tenta de novo
		posters[url].catch(function () {
			delete posters[url];
		});

		return posters[url];
	}

	// o endereço para o <img> do pôster: com o Node, o data: baixado; sem ele (o navegador de teste), o próprio endereço
	function posterSrc(url) {
		if (!url) return Promise.reject(new Error('sem pôster'));
		if (!PAD_NODE.fs || /^data:/i.test(url)) return Promise.resolve(url);

		return posterData(url);
	}

	// os filmes recentes (uma vez por janela). a falha (o PROMeiro e o n8n sem resposta, o JSON inválido do n8n) rejeita
	// com o erro e não fica guardada: quem pede decide o que mostrar, e a próxima vez tenta de novo
	function recentFilms() {
		// a lista vale 10 min (o painel fica aberto o dia todo: os filmes novos e os pôsteres, com link que expira)
		if (films.list && Date.now() - films.at < 600000) return Promise.resolve(films.list);
		if (films.loading) return films.loading;

		films.loading = (async function () {
			if (!source.info) source.info = await call('searchInfo');

			var lido = await daEquipe.ler('filmes', window.PAD_PROMEIRO && PAD_PROMEIRO.films, source.info.films);

			if (lido.erro && !temItens(lido.data, 'filmes')) throw lido.erro;

			films.list = parseFilms(lido.data);
			films.at = Date.now();

			return films.list;
		})().finally(function () {
			films.loading = null;
		});

		return films.loading;
	}

	/* ---------------------------------------------------------------
	   os projetos recentes: os .aep que a equipe criou ou abriu nos últimos 7 dias (regras/projetos-recentes.js), a
	   lista d'O PROJETISTA ao clicar no campo vazio. com a chave do Padeiro, do PROMeiro (js/promeiro.js); sem ela, ou
	   com o PROMeiro fora do ar, do webhook projetos-recentes do n8n (searchInfo.recentes). a lista vale 1 min: a
	   janela lê ao abrir e de novo sozinha, para o clique mostrar na hora. no modo local, nada (false). a falha não fica no
	   cache: a próxima chamada (o clique, o foco da janela) lê de novo.
	   a lista pode ter centenas de .aep: na rede, só os que aparecem são conferidos (conferirRecentes: os de hoje, já na
	   leitura, e os que batem na busca, quando ela muda), cada um no máximo uma vez por minuto. o que nunca foi
	   conferido aparece como veio (o clique confere de novo antes de abrir).
	   → [{ nome, aep, designer, sigla, login, quando, momento }], null (ninguém respondeu) ou false (modo local)
	   --------------------------------------------------------------- */

	var recentes = { list: undefined, at: 0, loading: null, nomes: {}, semEndereco: false }; // nomes: login ou sigla (sem caixa) → o nome do designer
	// semEndereco: a última leitura não teve resposta, e o arquivo da equipe não tem a seção PROJETOS_RECENTES nem o
	// SEARCH de onde ela sai (o endereço do n8n só existe nele): a lista diz que falta o endereço, não "não deu para ler"

	// a resposta (do PROMeiro ou do n8n) tem algum item na lista 'chave'?
	function temItens(data, chave) {
		return !!(data && data[chave] instanceof Array && data[chave].length);
	}
	var AEP_LEITURA_MS = 5000; // a rede lenta: passou disso, os .aep sem resposta ficam (não dá para saber; o abrir confere de novo)

	var aepsAvisados = {}; // os .aep que o servidor já foi avisado que sumiram (uma vez por .aep, nesta janela)
	var conferidos = {}; // <aep> → { existe: true | false | null (conferindo), em: ms } (regras/projetos-recentes.js)

	// o estado de cada .aep neste computador → { <aep>: 'existe' | 'sumiu' | 'fora' | 'incerto' }.
	//   existe: está lá; sumiu: a pasta dele lê e o arquivo não está (a prova de que foi apagado); fora: o volume não está
	//   montado aqui, a pasta não lê ou deu erro (nunca prova nada: só não aparece); incerto: a rede não respondeu a tempo.
	// com o Node do painel (como as pastas, ADR 0003) ele confere e o host só converte o caminho; sem o Node, o host
	// confere. nunca monta. o que sumiu de verdade é avisado ao servidor, calado (avisarSumiu)
	async function aepsEstado(aeps) {
		var out = {};

		if (!aeps.length) return out;

		var fs = PAD_NODE.fs;

		if (fs && fs.promises) {
			var path = PAD_NODE.path;
			var conv = await call('projectAepsExistem', { paths: aeps, list: false });
			var late = {};
			var reads = aeps.map(function (aep, i) {
				var file = conv.fs[i];

				if (!file) return 'fora';

				return fs.promises.stat(file).then(function (st) {
					return st.isFile() ? 'existe' : 'fora';
				}, function (err) {
					if (!err || (err.code !== 'ENOENT' && err.code !== 'ENOTDIR')) return 'fora';

					return fs.promises.readdir(path.dirname(file)).then(function () {
						return 'sumiu';
					}, function () {
						return 'fora';
					});
				});
			});
			var done = await Promise.race([Promise.all(reads), new Promise(function (resolve) {
				setTimeout(function () {
					resolve(late);
				}, AEP_LEITURA_MS);
			})]);

			aeps.forEach(function (aep, i) {
				out[aep] = done === late ? 'incerto' : done[i];
			});
		} else {
			var res = await call('projectAepsExistem', { paths: aeps });

			aeps.forEach(function (aep, i) {
				out[aep] = res.existem[i] ? 'existe' : res.pastas[i] ? 'sumiu' : 'fora';
			});
		}

		aeps.forEach(function (aep) {
			if (out[aep] === 'sumiu') avisarSumiu(aep);
		});

		return out;
	}

	// quais .aep existem aqui (ou não dá para saber) → { <aep>: true | false }
	async function aepsExist(aeps) {
		var estados = await aepsEstado(aeps);
		var out = {};

		aeps.forEach(function (aep) {
			out[aep] = estados[aep] === 'existe' || estados[aep] === 'incerto';
		});

		return out;
	}

	// o .aep que provadamente não existe mais sai também do servidor (todos os registros dele): com a chave do Padeiro,
	// do PROMeiro; sem ela, pelo webhook do n8n. em segundo plano, calado, uma vez por .aep; a falha não faz nada (o
	// cache de 1 min já esconde, e a próxima janela tenta de novo)
	function avisarSumiu(aep) {
		if (aepsAvisados[aep]) return;
		aepsAvisados[aep] = true;

		(async function () {
			if (!source.info) source.info = await call('searchInfo');

			// no modo local, só o PROMeiro (o n8n fica de fora)
			await daEquipe.avisar(window.PAD_PROMEIRO && function () {
				return PAD_PROMEIRO.projectGone(aep);
			}, source.info.local ? '' : source.info.sumiu, { aep: aep });
		})().catch(function () {
			aepsAvisados[aep] = false;
		});
	}

	// confere na rede só estes .aep (os que aparecem), menos os conferidos no último minuto → true quando algum que
	// estava na lista se mostrou fora (a tela desenha de novo). a conferência que falha não fica guardada e não esconde nada
	async function conferirRecentes(aeps) {
		var faltam = PAD_PROJETOS_RECENTES.aConferir(aeps, conferidos, Date.now());
		var antes = {};

		if (!faltam.length) return false;

		faltam.forEach(function (aep) {
			antes[aep] = conferidos[aep];
			conferidos[aep] = { existe: antes[aep] ? antes[aep].existe : null, em: Date.now() };
		});

		var found = await aepsExist(faltam).catch(function () {
			return null;
		});
		var agora = Date.now();
		var sumiu = false;

		faltam.forEach(function (aep) {
			if (!found) {
				if (antes[aep]) conferidos[aep] = antes[aep];
				else delete conferidos[aep];

				return;
			}
			if (found[aep] === false && !(antes[aep] && antes[aep].existe === false)) sumiu = true;
			conferidos[aep] = { existe: found[aep] !== false, em: agora };
		});

		return sumiu;
	}

	function recentProjects() {
		if (recentes.at && Date.now() - recentes.at < 60000) return Promise.resolve(recentes.list);
		if (recentes.loading) return recentes.loading;

		recentes.loading = (async function () {
			if (!source.info) source.info = await PAD_BRIDGE.poll('searchInfo', {}, true);
			// o modo local e os projetos recentes desligados pela equipe (aba TELEMETRIA): o clique no campo vazio não abre nada
			if (source.info.local || source.info.recentesLigado === false) return false;

			// o PROMeiro que responde sem nenhum projeto não esconde o n8n (daEquipe.ler); a falha do n8n, sem projetos de
			// ninguém, fica sem resposta (null: a nota "não deu para ler")
			var data = (await daEquipe.ler('projetos', window.PAD_PROMEIRO && PAD_PROMEIRO.recentProjects, source.info.recentes)).data;

			recentes.semEndereco = !data && (source.info.naoConfiguradas || []).indexOf('projetosRecentes') >= 0;

			// os nomes dos designers vêm da mesma leitura (só para mostrar); sem resposta, ficam os da última
			if (data) recentes.nomes = PAD_PROJETOS_RECENTES.nomes(data);

			var list = PAD_PROJETOS_RECENTES.lista(data);

			// os do campo vazio (hoje e os 3 dias anteriores) chegam conferidos; os mais antigos, só quando a busca os mostra
			if (list) await conferirRecentes(PAD_PROJETOS_RECENTES.dosUltimosDias(list, Date.now(), PAD_PROJETOS_RECENTES.DIAS_DO_CAMPO_VAZIO).map(function (p) {
				return p.aep;
			}));

			return list;
		})().catch(function () {
			return null;
		}).then(function (list) {
			recentes.list = list;
			if (list !== null) recentes.at = Date.now();

			return list;
		}).finally(function () {
			recentes.loading = null;
		});

		return recentes.loading;
	}

	// a última lista lida, sem esperar (sem os que a conferência achou fora): undefined enquanto a primeira leitura não
	// terminou
	function recentProjectsNow() {
		return recentes.list ? PAD_PROJETOS_RECENTES.semOsQueSumiram(recentes.list, conferidos) : recentes.list;
	}

	// quantos projetos a última leitura trouxe, antes da conferência (0 antes dela ou sem resposta): com algum lido e
	// nenhum à vista, todos estão fora deste computador (o volume não está montado)
	function recentProjectsLidos() {
		return recentes.list ? recentes.list.length : 0;
	}

	// a última leitura ficou sem resposta porque o arquivo da equipe não tem o endereço (a seção PROJETOS_RECENTES)
	function recentProjectsSemEndereco() {
		return recentes.semEndereco;
	}

	// o nome de cada designer (login ou sigla, sem caixa → nome) da última leitura dos recentes, sem esperar; {} antes dela
	function designerNamesNow() {
		return recentes.nomes;
	}

	// o .aep que sumiu depois da leitura sai da lista guardada (a próxima leitura confere tudo de novo)
	function recentProjectsDrop(aep) {
		conferidos[aep] = { existe: false, em: Date.now() };
		if (recentes.list) recentes.list = recentes.list.filter(function (p) {
			return p.aep !== aep;
		});
	}

	/* ---------------------------------------------------------------
	   os cards do Trello: o grupo NO TRELLO d'O PROJETISTA (um card por linha, com o designer e o status) e a
	   referência para abrir o projeto da atração. só os cards que entraram nos últimos 7 dias ('at', a data) e não
	   estão finalizados ('fim'). o índice de antes (sem 'at') não sugere nada. os de filme ('fil') vêm marcados: O
	   PROJETISTA liga cada um ao filme recente (cardFilm, abaixo).
	   → [{ claq, red, ed, des (o designer), st (o status: PRODUZINDO, EM APROVAÇÃO…), card, link, at, time, atr, fil, words }]
	   --------------------------------------------------------------- */

	// open: a lista das Produções do PROMeiro (só as em Entrada e Produzindo): todas valem, sem o limite dos 7 dias e
	// também sem a data de entrada (o PROMeiro já deixou de fora as entregues)
	function recentCards(list, open) {
		var since = Date.now() - CARD_DAYS * 86400000;

		return (list || []).filter(function (c) {
			var at = c && c.at ? Date.parse(String(c.at)) : NaN;

			if (!c || !c.claq || c.fim) return false;

			return open || (!isNaN(at) && at >= since && at <= Date.now() + 86400000);
		}).map(function (c) {
			var time = c.at ? Date.parse(String(c.at)) : NaN;

			// producao: a Produção do PROMeiro (o aviso do Padeiro volta com ela); '' no card do webhook
			// link: o link curto do card (shortLink ou shortUrl), quando a lista traz (o 'trello' do filme recente é ele)
			return { claq: String(c.claq), red: c.red || '', ed: c.ed || '', des: String(c.des || '').trim(), st: String(c.st || '').trim(), card: String(c.card || ''), link: String(c.shortUrl || c.shortLink || ''), at: c.at ? String(c.at) : '', time: isNaN(time) ? 0 : time, atr: c.atr ? aepName(c.atr) : '', fil: !!c.fil, filmeTitulo: c.filmeTitulo ? String(c.filmeTitulo) : '', producao: c.producao ? String(c.producao) : '', words: aepName(c.claq).split(' ').filter(Boolean) };
		}).sort(function (a, b) {
			return b.time - a.time; // o mais novo primeiro
		});
	}

	// o filme do card de filme (O PROJETISTA), entre os filmes recentes, por ordem de certeza:
	//   1. o link do card: o 'trello' do filme é o link do mesmo card. ele traz o id longo (24 caracteres, o 'card' do
	//      buscar) ou só o link curto (https://trello.com/c/XXXXXXXX, o que o n8n manda hoje), que casa com o link
	//      curto do card quando a lista dos cards traz (c.link);
	//   2. o nome do filme que o pedido da janela PROMeiro manda (c.filme);
	//   3. no card de filme (c.fil) sem link que case: o título do filme escrito na claquete (S.VESP 23/12 A CASA DO
	//      LAGO), o mais longo que couber; o título que a Produção do PROMeiro traz (c.filmeTitulo); ou a sessão do card
	//      (c.atr, a atração) com o dia da claquete igual ao da exibição (S.TARDE 17/12 → o filme da Sessão da Tarde de
	//      17/12), quando só um filme bate
	function cardFilm(c, films) {
		films = films || [];

		if (!c || !films.length) return null;

		var id = String(c.card || '');
		var curto = /(?:\/c\/|^)([A-Za-z0-9]{8})(?:[\/?#]|$)/.exec(String(c.link || ''));
		var byLink = films.filter(function (f) {
			return f.trello && ((id.length >= 6 && f.trello.indexOf(id) >= 0) || (curto && f.trello.indexOf('/c/' + curto[1]) >= 0));
		})[0];

		if (byLink) return byLink;
		if (c.filme) return filmByTitle(c.filme, films);
		if (!c.fil) return null;

		return filmInClaq(c, films) || filmByTitle(c.filmeTitulo, films) || filmBySessionDay(c, films);
	}

	function filmByTitle(title, films) {
		if (!title) return null;

		return films.filter(function (f) {
			return filmKey(f.name) === filmKey(title);
		})[0] || null;
	}

	// o título do filme sem o ano entre parênteses (O FAROL (2019) → O FAROL), para comparar
	function filmKey(text) {
		return aepName(String(text || '').replace(/\(\d{4}\)/g, ' '));
	}

	// o filme recente cujo título inteiro está na claquete (as palavras em seguida); o título mais longo ganha
	function filmInClaq(c, films) {
		var claq = ' ' + aepName(c.claq) + ' ';

		return films.filter(function (f) {
			var t = aepName(f.name);

			return t.length >= 3 && claq.indexOf(' ' + t + ' ') >= 0;
		}).sort(function (a, b) {
			return aepName(b.name).length - aepName(a.name).length;
		})[0] || null;
	}

	// o filme recente da sessão do card (a atração dele) exibido no dia escrito na claquete (17/12, 29-11): só quando
	// um filme só bate
	function filmBySessionDay(c, films) {
		var dia = /(?:^|\D)(\d{1,2})[\/-](\d{1,2})(?!\d)/.exec(String(c.claq || ''));

		if (!dia || !c.atr) return null;

		var dm = ('0' + dia[2]).slice(-2) + '-' + ('0' + dia[1]).slice(-2);
		var hits = films.filter(function (f) {
			return f.sessao && aepName(f.sessao) === aepName(c.atr) && String(f.exibIso || '').slice(5) === dm;
		});

		return hits.length === 1 ? hits[0] : null;
	}

	/* ---------------------------------------------------------------
	   as Produções do PROMeiro no lugar dos cards do webhook (jmbillard/TEXTAO#140): com a chave do Padeiro ligada, o
	   grupo NO TRELLO mostra as Produções em Entrada e Produzindo (js/promeiro.js). sem a chave, com ela pendente ou
	   com o PROMeiro fora do ar, continuam os cards do webhook do n8n. lida ao abrir a janela e de novo a cada minuto,
	   em segundo plano (a busca não espera mais que um instante por ela).
	   --------------------------------------------------------------- */

	// films: as Produções de filme ('fil'): no NO TRELLO, como os cards de filme do webhook (O PROJETISTA liga cada uma
	// ao filme pelo card); aqui, também para o aviso do filme escolhido em FILMES, sem o card (#141)
	var fromPromeiro = { cards: null, films: null, at: 0, loading: null };
	var PROMEIRO_FRESH = 60000;
	var PROMEIRO_WAIT = 1500; // quanto a busca espera pela primeira leitura

	function refreshPromeiro() {
		if (!window.PAD_PROMEIRO) return Promise.resolve(null);
		if (fromPromeiro.loading) return fromPromeiro.loading;
		if (fromPromeiro.at && Date.now() - fromPromeiro.at < PROMEIRO_FRESH) return Promise.resolve(fromPromeiro.cards);

		fromPromeiro.loading = PAD_PROMEIRO.productions().then(function (list) {
			fromPromeiro.cards = list ? recentCards(list, true) : null;
			fromPromeiro.films = list ? list.filter(function (c) {
				return c && c.fil && c.producao;
			}) : null;
			fromPromeiro.at = Date.now();

			return fromPromeiro.cards;
		}).catch(function () {
			return null;
		}).finally(function () {
			fromPromeiro.loading = null;
		});

		return fromPromeiro.loading;
	}

	// os cards que valem agora: os do PROMeiro (lidos), senão os do webhook. espera um instante pela leitura em curso
	async function currentCards() {
		var pending = refreshPromeiro();

		await Promise.race([pending, new Promise(function (resolve) {
			setTimeout(resolve, PROMEIRO_WAIT);
		})]);

		// o card da Produção sem a atração ligada: pela claquete, como os do índice (guessCardAttractions)
		if (fromPromeiro.cards && source.list) guessCardAttractions(fromPromeiro.cards, source.list);

		return fromPromeiro.cards || source.cards;
	}

	// a Produção do filme (o aviso do Padeiro ao abrir ou criar o projeto do filme, jmbillard/TEXTAO#141): a do PROMeiro
	// com o título do filme no 'filmeTitulo' (sem ele, na atração, 'atr') ou no começo da claquete → o id dela, ou ''
	// (sem a chave ligada, fora do ar ou sem Produção). não espera mais que um instante pela lista
	async function filmProduction(name) {
		var key = aepName(name);

		if (!key) return '';

		await Promise.race([refreshPromeiro(), new Promise(function (resolve) {
			setTimeout(resolve, PROMEIRO_WAIT);
		})]);

		var hit = (fromPromeiro.films || []).filter(function (c) {
			return aepName(c.filmeTitulo || c.atr || '') === key || (aepName(c.claq || '') + ' ').indexOf(key + ' ') === 0;
		})[0];

		return hit ? String(hit.producao) : '';
	}

	// a janela abriu: já pede a lista (a primeira busca não espera a rede)
	if (window.PAD_PROMEIRO) refreshPromeiro();

	// o card mais novo de uma atração → { claq, red, ed, card, at, more } ou null. o card ligado a uma atração no banco
	// ('atr') vale só para ela (Fut Fem Amis → AMISTOSOS DA SELECAO FEMININA, não FUTEBOL); o card sem vínculo, pelas
	// chaves dela (o nome e os padrões) no começo da claquete
	function cardFor(it, cards) {
		var name = aepName(it.name);
		var hits = (cards || []).filter(function (c) {
			if (c.fil) return false; // o card de filme leva ao filme, não a uma atração
			if (c.atr) return c.atr === name;

			return it.keys.some(function (k) {
				return scoreKey(k, c.words) >= 1000;
			});
		});

		if (!hits.length) return null;

		// all: todos os cards dela (o mais novo primeiro): O PROJETISTA mostra um por linha (o prêmio, com um card para cada peça)
		return { claq: hits[0].claq, red: hits[0].red, ed: hits[0].ed, card: hits[0].card, at: hits[0].at, producao: hits[0].producao, more: hits.length - 1, all: hits.map(function (h) {
			return { claq: h.claq, red: h.red, ed: h.ed, card: h.card, at: h.at, producao: h.producao };
		}) };
	}

	// a configuração da busca mudou com a janela aberta (js/search-index.js)? ao voltar para a janela, a próxima busca
	// usa a origem nova (sem chamar o host a cada tecla)
	async function watchSearchSource() {
		if (document.hidden || !source.info) return;

		try {
			var info = await call('searchInfo');

			if (SEARCH_INDEX.signature(info) === SEARCH_INDEX.signature(source.info)) return;

			source.info = info;
			source.list = null;
			source.stamp = '';
			source.copyNote = '';
		} catch (err) { }
	}

	window.addEventListener('focus', watchSearchSource);

	async function candidates() {
		if (!source.info) source.info = await call('searchInfo');

		var fs = PAD_NODE.fs;
		var local = SEARCH_INDEX.choice(source.info) === 'indiceLocal';
		var canLocal = local && window.PAD_LOCAL_INDEX && PAD_LOCAL_INDEX.available();

		if (local ? !canLocal : !fs) return null; // navegador de teste: o host responde

		return local ? localCandidates() : await webhookCandidates(fs);
	}

	// sem o Node do painel (navegador de teste), no modo local: a data da cópia que o host usa, lida uma vez
	async function hostCopyNote() {
		if (source.copyNote || SEARCH_INDEX.choice(source.info) !== 'copia') return;

		try {
			var copy = await call('searchCopy');

			if (copy.text) source.copyNote = SEARCH_INDEX.copyNote(SEARCH_INDEX.unwrap(JSON.parse(copy.text)).generated, copy.modified);
		} catch (err) { }
	}

	// → { claquete, matches: [{ name, tipo, path, out, display, score }], cards } (o mesmo formato do host). cards:
	// os cards recentes do Trello (todos: O PROJETISTA escolhe os que batem com o digitado, js/projetista.js)
	async function findAttractions(claq) {
		var list = await candidates();

		if (!list) {
			// navegador de teste (ou sem o Node): o host responde; os cards passam pelo mesmo filtro dos do índice (com a
			// chave do PROMeiro ligada, as Produções dele no lugar dos cards: withPromeiroCards)
			var res = await call('projectLookup', { claquete: claq });

			await hostCopyNote();

			return withPromeiroCards({ claquete: res.claquete, matches: res.matches || [], cards: recentCards(res.cards) });
		}

		var local = SEARCH_INDEX.choice(source.info) === 'indiceLocal';
		var cards = local ? [] : await currentCards();
		var words = aepName(claq).split(' ').filter(Boolean);
		var found = [];

		list.forEach(function (it) {
			var score = 0;

			it.keys.forEach(function (k) {
				score = Math.max(score, scoreAny(k, words));
			});

			if (score) found.push({ it: it, score: score, card: local || it.isFilm ? null : cardFor(it, cards) });
		});

		// pela claquete dos cards novos: o card ligado a uma atração no banco traz ela, mesmo que o nome dela não bata com
		// o digitado (fut → o card FUT FEM AMIS 29/11 → AMISTÓSOS DA SELEÇÃO FEMININA, ao lado do FUTEBOL)
		if (!local) {
			(cards || []).forEach(function (c) {
				if (!c.atr || c.fil || !scoreAny(wordKey(c.claq), words)) return;

				var it = list.filter(function (x) {
					return !x.isFilm && aepName(x.name) === c.atr;
				})[0];

				if (!it) return;

				var had = found.filter(function (f) {
					return f.it === it;
				})[0];

				if (had) had.viaCard = true;
				else found.push({ it: it, score: 1000, card: cardFor(it, cards), viaCard: true });
			});
		}

		// achou pela claquete completa: as parciais saem (senão a claquete inteira cairia na etapa PASTA); as que vieram
		// por um card ficam
		if (found.some(function (f) {
			return f.score >= 1000;
		})) {
			found = found.filter(function (f) {
				return f.score >= 1000 || f.viaCard;
			});
		}

		var seen = {};
		var matches = found.sort(function (a, b) {
			// a atração com card novo no Trello primeiro (a referência para abrir o projeto dela)
			return (b.card ? 1 : 0) - (a.card ? 1 : 0) || b.score - a.score || a.it.depth - b.it.depth || a.it.name.length - b.it.name.length;
		}).filter(function (f) {
			var key = local ? f.it.path : (f.it.isFilm ? 'f|' : '') + aepName(f.it.name);

			if (seen[key]) return false;

			seen[key] = true;
			return true;
		}).slice(0, 40).map(function (f) {
			return { name: f.it.name, tipo: local ? 'PASTAS' : f.it.isFilm ? 'FILME' + (f.it.year ? ' · ' + f.it.year : '') : f.it.cat || 'ATRAÇÕES', path: f.it.path, out: f.it.out || '', display: displayPath(f.it.path), score: f.score, isFilm: !!f.it.isFilm, year: f.it.year || '', trello: f.card };
		});

		return { claquete: aepName(claq), matches: matches, cards: cards || [] };
	}

	// a resposta do host (sem o Node do painel: o navegador de teste) com os cards do PROMeiro no lugar dos dela, quando
	// a chave está ligada: o card de cada atração pelo nome e pelos padrões dela, como no índice
	async function withPromeiroCards(res) {
		var cards = await currentCards();

		if (!cards || cards === source.cards) return res;

		var list = res.matches.filter(function (m) {
			return !m.isFilm;
		}).map(function (m) {
			return { name: m.name, match: m, keys: [wordKey(m.name)].concat((m.patterns || []).map(wordKey)).filter(function (k) {
				return k.f;
			}) };
		});

		// a Produção sem a atração ligada: pela claquete, com as atrações que o host achou (como no índice)
		guessCardAttractions(cards, list);
		list.forEach(function (it) {
			it.match.trello = cardFor(it, cards);
		});

		res.matches.sort(function (a, b) {
			return (b.trello ? 1 : 0) - (a.trello ? 1 : 0);
		});
		res.cards = cards;

		return res;
	}

	// Os tipos de projeto (configuração > TIPOS DE PROJETO): o caminho de cada um, com tokens. o que não pode ser
	// acessado (rede fora ou modo local) vai para a pasta dos projetos deste computador: {tipo}/{atracao}
	function tipoBase(c, fallback) {
		var pattern = c.reachable ? c.path : String(fallback || '~/Desktop').replace(/[\\\/]+$/, '') + '/{tipo}/{atracao}';
		var fixed = pattern.split('{')[0].replace(/[\\\/][^\\\/]*$/, '');

		return { label: c.name, icon: c.icon, pattern: pattern, outPattern: c.reachable ? c.output || '' : '', filePattern: c.file || '', path: fixed, display: displayPath(fixed), offline: !c.reachable };
	}

	// O caminho do tipo com os tokens trocados (regras/tokens-do-caminho.js): {atracao} {ano} {mes} {mes_extenso}
	// {proximo_mes} {proximo_mes_num} {ano_proximo_mes} (o ano do próximo mês, ou o escolhido n'O PROJETISTA) {tipo} (e o
	// nome antigo dele) {letra} {ano_producao} {designer}

	// o ano do projeto: o de agora, ou o escolhido n'O PROJETISTA (o BBB do ano que vem começa antes)
	var yearOverride = 0;

	function projectYear() {
		return yearOverride || new Date().getFullYear();
	}

	function setYear(y) {
		yearOverride = y && +y !== new Date().getFullYear() ? +y : 0;
	}

	// um caminho que já existe (o do índice) no ano escolhido: 2026 → 2027 e, num nome de pasta, 26 → 27 (BBB 26).
	// yearly (o tipo da atração tem {ano} no caminho): a pasta de um ano que passou também vem para o ano do projeto
	// (…/2025/RETROSPECTIVA 2025 → …/2026/RETROSPECTIVA 2026)
	function shiftYear(path, yearly) {
		var now = new Date().getFullYear();
		var to = projectYear();
		var from = now;

		if (!path) return path;
		if (yearly) {
			var years = (String(path).match(/(?:^|[^0-9])20\d\d(?![0-9])/g) || []).map(function (m) {
				return Number(m.slice(-4));
			});
			var last = years.length ? Math.max.apply(null, years) : 0;

			if (last && last < to) from = last;
		}

		// o ano curto (BBB 26) só no ano de agora: um número antigo de dois dígitos pode ser outra coisa
		return swapYear(path, from, to, from === now);
	}

	// um ano pelo outro em todas as pastas do caminho; curto: também o de dois dígitos (BBB 26 → BBB 27)
	function swapYear(path, from, to, curto) {
		if (!path || from === to) return path;

		return String(path).split(/([\\\/])/).map(function (seg) {
			seg = seg.replace(new RegExp('(^|[^0-9])' + from + '(?![0-9])', 'g'), '$1' + to);

			return curto ? seg.replace(new RegExp('(^|[\\s_\\-])' + String(from).slice(2) + '(?![0-9A-Za-z])', 'g'), '$1' + String(to).slice(2)) : seg;
		}).join('');
	}

	// os anos (20xx) escritos num caminho
	function anosDe(path) {
		return (String(path || '').match(/(?:^|[^0-9])20\d\d(?![0-9])/g) || []).map(function (m) {
			return Number(m.slice(-4));
		});
	}

	// o caminho em dois, no caractere at: antes (o que nunca muda de ano) e dela
	function corta(path, at) {
		return { antes: path.slice(0, at), dela: path.slice(at) };
	}

	// o volume (/Volumes/ON AIR 2026, \\servidor\pasta, L:) e o resto
	function semVolume(path) {
		path = String(path || '');

		return corta(path, (/^(\/Volumes\/[^\/]+|[\\\/]{2}[^\\\/]+[\\\/][^\\\/]+|[A-Za-z]:)[\\\/]?/i.exec(path) || [''])[0].length);
	}

	// onde o ano da atração está no caminho, e onde o chip o troca. → { antes (o volume e as pastas de cima, como ON AIR
	// 2021/BBB), dela }: da pasta da atração (a última com o nome dela, fora o ano: BBB, BBB 2026) para baixo ou, se vier antes,
	// da que é só o ano (2026/BBB). com outro nome, da última com um ano (BBB 2025/CASA). num tipo com {ano} (base), do
	// primeiro token do caminho dele para baixo. saida: o caminho é o do output
	function pastasDoAno(path, name, base, saida) {
		path = String(path || '');

		var em = semVolume(path).antes.length;

		if (base && /\{ano\}/.test(base.pattern || '')) {
			var barras = function (t) {
				return String(t || '').replace(/\\/g, '/').toLowerCase();
			};
			var fixo = barras(saida ? base.outPattern : base.pattern).split('{')[0].replace(/[^\/]*$/, '');

			return corta(path, barras(path).indexOf(fixo) === 0 ? Math.max(em, fixo.length) : em);
		}

		var semAno = function (t) {
			return aepName(t).replace(/(^| )20\d\d(?= |$)/g, '').trim();
		};
		var nome = semAno(name);
		var pastas = [];
		var re = /[^\\\/]+/g;
		var m;

		re.lastIndex = em;
		while ((m = re.exec(path))) {
			if (!/^0?1[ _]?PROJETOS?$/i.test(m[0])) pastas.push({ em: m.index, nome: m[0] });
		}
		if (!pastas.length) return corta(path, em);

		// a última que serve com um ano dali para baixo; sem ano em nenhuma, a última que serve
		var ultima = function (serve) {
			var servem = pastas.filter(serve);

			return servem.filter(function (x) {
				return anosDe(path.slice(x.em)).length;
			}).pop() || servem.pop();
		};
		var dela = (nome && (ultima(function (x) {
			return semAno(x.nome) === nome;
		}) || ultima(function (x) {
			return (' ' + semAno(x.nome) + ' ').indexOf(' ' + nome + ' ') >= 0;
		}))) || ultima(function () {
			return true;
		});
		var anos = anosDe(path.slice(dela.em));
		var soAno = pastas.filter(function (x) {
			return x.em < dela.em && /^20\d\d$/.test(x.nome) && (!anos.length || anos.indexOf(Number(x.nome)) >= 0);
		}).pop();

		return corta(path, (soAno || dela).em);
	}

	// a sigla do designer deste computador ({designer}): a janela de projeto diz qual é (setDesigner), quando lê o
	// projeto aberto
	var designerSigla = '';

	function setDesigner(sigla) {
		designerSigla = aepName(sigla || '');
	}

	// year: o ano de produção do filme ({ano_producao}); sem ele, o token sai junto dos parênteses (e do espaço antes)
	// month: o mês do card do Trello ({ index: 0-11, year }), que vale mais que a data de hoje (monthOf): JANEIRO NA
	// GLOBO → os tokens de mês e de ano são os de janeiro (o próximo)
	function fillPattern(pattern, name, tipo, year, month) {
		return TOK.preencher(pattern, TOK.valores(new Date(), {
			ano: yearOverride,
			mes: month,
			atracao: aepName(name),
			tipo: aepName(tipo),
			letra: TOK.letra(name),
			ano_producao: /^\d{4}$/.test(String(year || '')) ? String(year) : '',
			designer: designerSigla
		}));
	}

	// os tipos de projeto da equipe (configuração > TIPOS DE PROJETO); sem nenhum, a pasta é livre (escolher a pasta…)
	async function newBases() {
		var cfg = null;

		try {
			cfg = await call('projectTypes');
		} catch (err) { }

		return (cfg && cfg.tipos || []).map(function (c) {
			return tipoBase(c, cfg.fallback);
		});
	}

	// o mês escrito numa claquete (JANEIRO NA GLOBO, MOOD MARÇO 2027) → { index, year } ou null. sem o ano escrito, o
	// próximo daquele mês: em dezembro, JANEIRO é o do ano que vem; o mês de agora (ou o anterior) é deste ano
	function monthOf(text) {
		var words = aepName(text).split(' ');
		var index = -1;

		words.some(function (w) {
			index = TOK.MESES.indexOf(w);
			return index >= 0;
		});
		if (index < 0) return null;

		var typed = /\b(20\d\d)\b/.exec(aepName(text));
		var now = new Date();
		var year = now.getFullYear() + (index < now.getMonth() - 1 ? 1 : 0);

		return { index: index, year: typed ? Number(typed[1]) : year };
	}

	/* ---------------------------------------------------------------
	   a atração nova: o caminho do tipo com os tokens trocados (sem tipo: dentro da pasta escolhida)
	   --------------------------------------------------------------- */

	function resolveNew(base, name) {
		name = String(name || '').trim().toUpperCase(); // a atração nova em maiúsculas (com os acentos)

		if (base.pattern) {
			var path = fillPattern(base.pattern, name, base.label);

			return { name: name, path: path, display: displayPath(path), out: base.outPattern ? fillPattern(base.outPattern, name, base.label) : '', isNew: true };
		}

		var sep = /\\/.test(base.path) ? '\\' : '/';

		return { name: name, path: base.path.replace(/[\\\/]+$/, '') + sep + aepName(name), display: base.display + '/' + aepName(name), out: '', isNew: true };
	}

	// o ícone do tipo da atração (aba TIPOS DE PROJETO), ou a pasta
	function iconFor(match, bases) {
		var base = (bases || []).filter(function (b) {
			return b.label && match.tipo && aepName(b.label) === aepName(match.tipo);
		})[0];

		return (base && PAD_UTIL.tipoIcon(base.icon)) || ICONS.folder;
	}

	/* ---------------------------------------------------------------
	   o seletor: o campo, os cartões (as achadas e a "nova atração") e a nova (nome + tipo) embaixo.
	   escolher uma achada fecha a lista; a nova fica aberta enquanto é preenchida.
	   picker(root, { onChange(atr | null) }) → { get(), set(atr), focus() }
	   atr: { name, path, out, display, isNew }
	   --------------------------------------------------------------- */

	var ICONS = {
		tv: '<svg class="field-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="m8.5 3.5 3.5 4 3.5-4" /><rect x="3" y="7.5" width="18" height="13" rx="2.5" /><rect x="5.5" y="10" width="10.5" height="8" rx="2" /><path d="M18.5 11.5h.01M18.5 15h.01" /></svg>',
		folder: PAD_UTIL.iconMarkup('pasta'),
		plus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>',
		search: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6" /><path d="m20 20-4.5-4.5" /></svg>',
		file: '<svg class="field-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3.5h6.5L18 8v11.5a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1v-15a1 1 0 0 1 1-1z" /><path d="M13.5 3.5V8H18" /></svg>'
	};
	var LIST_MAX = 4;
	// sem a cópia do índice, ou a busca que não respondeu a tempo
	var SEM_INDICE = '#PAD_058 - não foi possível carregar o índice das atrações. verifique a conexão e o workflow.';
	var LOOKUP_MS = 120;
	var PREF_BASE = 'pad.project.base'; // o último tipo de uma atração nova (o mesmo da janela de projeto)

	function el(tag, className, text) {
		var node = document.createElement(tag);

		if (className) node.className = className;
		if (text != null) node.textContent = text;

		return node;
	}

	/* a lista com busca (combo): o campo e, embaixo, na mesma caixa, a lista (grupos e itens de uma linha).
	   abre e fecha animada (motion.js, pelo hidden) e acompanha a altura quando o conteúdo muda. */

	// um item: o ícone, o nome e, à direita, o detalhe; o marcado fica em destaque
	// ano (notaComAno): o fim da nota, que nunca é cortado
	function comboRow(icon, title, meta, selected, onPick, tip, ano) {
		var item = el('button', 'combo-item' + (selected ? ' is-on' : ''));

		item.type = 'button';
		item.setAttribute('role', 'option');
		item.setAttribute('aria-selected', String(!!selected));
		if (icon) item.insertAdjacentHTML('afterbegin', icon);
		item.appendChild(el('span', 'combo-title', title));
		if (ano) {
			var nota = item.appendChild(el('small', 'combo-meta tem-ano'));

			if (meta) nota.appendChild(el('span', 'combo-meta-tipo', meta));
			nota.appendChild(el('span', 'combo-meta-ano', (meta ? '\u00a0· ' : '') + ano));
		} else if (meta) item.appendChild(el('small', 'combo-meta', meta));
		if (tip) item.title = tip;
		item.addEventListener('mousedown', function (e) {
			e.preventDefault(); // o campo não perde o foco (a lista não fecha antes do clique)
		});
		item.addEventListener('click', onPick);

		return item;
	}

	// as atrações com o nome repetido na lista (BBB 2026 e BBB 2027) dizem o ano da pasta de cada uma. → (atração) => o ano ou ''
	function anoDasRepetidas(matches) {
		var vezes = {};

		matches.forEach(function (m) {
			if (!m.isFilm) vezes[aepName(m.name)] = (vezes[aepName(m.name)] || 0) + 1;
		});

		return function (m) {
			return !m.isFilm && vezes[aepName(m.name)] > 1 ? String(anosDe(pastasDoAno(m.path || m.oldPath, m.name, m.base).dela).pop() || '') : '';
		};
	}

	function group(label) {
		return el('p', 'combo-group', label);
	}

	// separa as partes da lista (ex: as atrações achadas e a "nova atração"): uma linha que não vai de ponta a ponta
	function sep() {
		return el('hr', 'combo-sep');
	}

	// troca o conteúdo do painel animando a altura (de onde estava para onde vai)
	function resize(panel, change) {
		var open = !panel.hidden && panel.isConnected && panel.animate;
		var from = open ? panel.offsetHeight : 0;

		change();

		if (!open || panel.hidden) return;

		var to = panel.offsetHeight;

		if (Math.abs(to - from) > 1) panel.animate([{ height: from + 'px' }, { height: to + 'px' }], { duration: 220, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' });
	}

	// o último pedaço do caminho (a pasta da atração e a de cima), para o detalhe do item
	function pathTail(path) {
		var parts = String(path || '').replace(/[\\\/]+$/, '').split(/[\\\/]/);

		return parts.slice(-2).join('/');
	}

	function pref(key, value) {
		try {
			if (value === undefined) return localStorage.getItem(key) || '';
			localStorage.setItem(key, value);
		} catch (err) { }

		return '';
	}

	function picker(root, opts) {
		opts = opts || {};

		var st = { matches: [], picked: null, choice: '', bases: null, falha: '', lendoBases: null, pickedBase: null, edited: false }; // falha: o erro da busca que falhou; lendoBases: a leitura dos tipos, uma só
		var field = el('div', 'has-field-icon atr-field combo-field');
		var input = el('input', 'cfg-input');
		var list = el('div', 'combo-panel atr-list');
		var nova = el('div', 'atr-nova');
		var box = el('div', 'atr-nova-box');
		var row = el('div', 'atr-nova-row');
		var nameField = el('div', 'has-field-icon');
		var name = el('input', 'cfg-input');
		var selWrap = el('span', 'select select-large');
		var select = el('select');
		var pickBtn = el('button', 'wz-pick');
		var preview = el('p', 'wz-preview');

		input.type = 'text';
		input.spellcheck = false;
		input.autocomplete = 'off';
		input.placeholder = opts.placeholder || 'ex: DOMINGÃO';
		input.setAttribute('aria-label', 'Atração');
		field.insertAdjacentHTML('afterbegin', ICONS.tv);
		field.appendChild(input);

		name.type = 'text';
		name.spellcheck = false;
		name.autocomplete = 'off';
		name.placeholder = 'nome da atração';
		name.setAttribute('aria-label', 'Nome da atração nova');
		nameField.insertAdjacentHTML('afterbegin', ICONS.file);
		nameField.appendChild(name);
		select.setAttribute('aria-label', 'Tipo de projeto');
		selWrap.appendChild(select);
		pickBtn.type = 'button';
		pickBtn.hidden = true;
		pickBtn.innerHTML = ICONS.folder + '<span>escolher a pasta…</span>';
		row.appendChild(nameField);
		row.appendChild(selWrap);
		row.appendChild(pickBtn);
		box.appendChild(row);
		box.appendChild(preview);
		nova.appendChild(box);
		list.hidden = true;
		list.setAttribute('role', 'listbox');
		root.classList.add('combo');
		root.appendChild(field);
		root.appendChild(list);

		function emit() {
			if (opts.onChange) opts.onChange(st.picked);
		}

		// os tipos de projeto (os ícones da lista e a nova atração), lidos uma vez só. ninguém mais espera por eles
		function ensureBases() {
			if (!st.lendoBases) st.lendoBases = lerBases();

			return st.lendoBases;
		}

		async function lerBases() {
			try {
				st.bases = await newBases();
			} catch (err) {
				st.bases = [];
			}

			var last = pref(PREF_BASE);
			var free = !st.bases.length;

			selWrap.hidden = free;
			pickBtn.hidden = !free;
			select.textContent = '';
			st.bases.forEach(function (b, i) {
				var opt = el('option', null, b.label);

				opt.value = String(i);
				if (b.label === last) opt.selected = true;
				select.appendChild(opt);
			});

			var other = el('option', null, 'nenhuma destas: escolher a pasta…');

			other.value = 'pick';
			select.appendChild(other);
			if (window.PAD_DROPDOWN) {
				PAD_DROPDOWN.enhance(select, function (value) {
					var base = st.bases[+value];
					var icon = value === 'pick' ? ICONS.search : (base && PAD_UTIL.tipoIcon(base.icon)) || ICONS.folder;

					return icon.replace('<svg', '<svg class="dropdown-svg"');
				});
				PAD_DROPDOWN.refresh(select);
			}
			iconesDosTipos();
		}

		// os tipos chegaram com a lista já na tela: só os ícones trocam (o realce, o foco e a escolha ficam)
		function iconesDosTipos() {
			var titles = list.querySelectorAll('.combo-item > .combo-title');

			st.matches.slice(0, LIST_MAX).forEach(function (m, i) {
				var title = titles[i];

				if (!title || i === titles.length - 1) return; // a última é a nova atração
				while (title.previousSibling) title.previousSibling.remove();
				title.insertAdjacentHTML('beforebegin', iconFor(m, st.bases));
			});
		}

		function novaBase() {
			if (!st.bases || !st.bases.length || select.value === 'pick') return st.pickedBase;

			return st.bases[+select.value] || null;
		}

		// a nova: o caminho que ela vai ter (da pasta da atração em diante, em destaque) e a escolha
		function updateNova() {
			var base = novaBase();
			var n = aepName(name.value);

			preview.textContent = '';
			if (base && base.pattern) {
				var full = displayPath(fillPattern(base.pattern, n || '…', base.label));
				var head = displayPath(fillPattern(base.pattern.slice(0, base.pattern.indexOf('{atracao}')), n || '…', base.label));
				var cut = full.indexOf(head) === 0 ? head.length - 1 : full.lastIndexOf('/');

				preview.appendChild(el('span', null, full.slice(0, cut + 1)));
				preview.appendChild(el('b', null, full.slice(cut + 1)));
			} else if (base) {
				preview.appendChild(el('span', null, base.display + '/'));
				preview.appendChild(el('b', null, n || '…'));
			}

			st.picked = base && n ? resolveNew(base, name.value) : null;
			if (st.picked && base.pattern) pref(PREF_BASE, base.label);
			emit();
		}

		function typedName() {
			// o que foi digitado, sem os números do fim (DOMINGÃO 9 11 → DOMINGÃO)
			return input.value.trim().replace(/(\s+[0-9][^\s]*)+$/, '').toUpperCase();
		}

		function render() {
			var shown = st.matches.slice(0, LIST_MAX);
			var typed = aepName(input.value);
			var open = !!typed && !(st.picked && !st.picked.isNew && st.choice !== 'new');
			var ano = anoDasRepetidas(st.matches);

			resize(list, function () {
				list.textContent = '';
				list.appendChild(group(st.falha || (shown.length ? 'atrações' : 'nenhuma atração com esse nome')));
				shown.forEach(function (m, i) {
					list.appendChild(comboRow(iconFor(m, st.bases), m.name.toUpperCase(), m.tipo || '', st.choice === 'm' + i, function () {
						choose('m' + i);
					}, m.display, ano(m)));
				});
				list.appendChild(sep());
				list.appendChild(comboRow(ICONS.plus, 'nova atração', aepName(name.value) || typedName() || 'o nome digitado', st.choice === 'new', function () {
					choose('new');
				}));
				list.appendChild(nova);
				nova.classList.toggle('is-open', st.choice === 'new' && !!st.bases);
			});
			list.hidden = !open;
			root.classList.toggle('is-open', open);
		}

		async function choose(key) {
			st.choice = key;

			if (key === 'new') {
				await ensureBases();
				if (st.choice !== 'new') return; // largada antes de os tipos chegarem
				if (!st.edited) name.value = typedName();
				render();
				updateNova();
				name.focus();
				return;
			}

			var m = st.matches[+key.slice(1)];

			st.picked = { name: m.name.toUpperCase(), path: m.path, out: m.out || '', display: m.display, isNew: false };
			input.value = st.picked.name;
			render();
			emit();
		}

		function mostraAsAchadas(matches) {
			st.matches = matches;
			st.falha = '';
			render();
			ensureBases(); // a lista não espera os tipos
			if (st.choice === 'new' && st.bases) updateNova();
		}

		// a nova atração escolhida, ainda sem os tipos (nada abriu): digitar outro texto ou sair do seletor larga a escolha
		function largaANova() {
			if (st.choice === 'new' && !st.bases) st.choice = '';
		}

		// a busca do texto digitado. no ar, a lista na tela ainda é a do texto de antes
		var busca = PAD_UTIL.leituraDoDigitado({
			pausa: LOOKUP_MS,
			vazio: function (vez) {
				return !aepName(vez.texto);
			},
			ler: async function (vez) {
				return (await findAttractions(vez.texto)).matches;
			},
			mostrar: mostraAsAchadas,
			// "nenhuma atração" levaria a criar uma que já existe
			falhou: function (err) {
				var codigo = /PAD_[A-Z0-9_]+$/.exec(PAD_UTIL.errorText(err && err.message));

				st.matches = [];
				st.falha = 'não deu para buscar as atrações · ' + codigo[0];
				render();
				ensureBases();
				if (st.choice === 'new' && st.bases) updateNova();
			},
			apagou: function () {
				st.matches = [];
				st.falha = '';
				render();
			}
		});

		function lookup() {
			largaANova();
			st.picked = null;
			if (st.choice !== 'new') st.choice = '';
			if (st.choice === 'new' && !st.edited) name.value = typedName();
			emit();
			busca.digitou(input.value);
		}

		// a lista ainda é a do texto de antes: o Enter vale quando a deste chegar, se até lá ninguém escolheu nem saiu do seletor
		async function enterNaQueVem() {
			if (await busca.espera(0, true) !== 'pronta') return;
			if (st.choice || !root.contains(document.activeElement)) return;
			choose(count() ? 'm0' : 'new');
		}

		input.addEventListener('input', function () {
			st.hover = '';
			lookup();
		});
		// fora do campo e da lista: fecha (a nova atração, sendo preenchida, fica)
		root.addEventListener('focusout', function () {
			setTimeout(function () {
				if (root.contains(document.activeElement)) return;
				busca.desiste(); // saiu: o Enter à espera não escolhe mais, nem se a pessoa voltar
				largaANova();
				if (st.choice === 'new') return;

				list.hidden = true;
				root.classList.remove('is-open');
			}, 120);
		});
		input.addEventListener('focus', function () {
			if (aepName(input.value) && !st.picked && st.matches.length) render();
		});
		// setas: andam pela lista (a nova atração é a última); Enter escolhe a marcada (ou a primeira)
		var count = function () {
			return Math.min(st.matches.length, LIST_MAX);
		};

		PAD_COMBO.keys(input, {
			isOpen: function () {
				return !list.hidden;
			},
			closedKey: function (e) {
				return e.key === 'Enter' && busca.noAr();
			},
			list: list,
			rows: function () {
				return Array.prototype.slice.call(list.querySelectorAll('.combo-item'));
			},
			first: 0,
			count: function () {
				return count() + 1;
			},
			current: function () {
				if (st.hover === 'new') return count();

				return /^m\d+$/.test(st.hover || '') ? +st.hover.slice(1) : -1;
			},
			mark: function (at) {
				st.hover = at === count() ? 'new' : 'm' + at;
				Array.prototype.forEach.call(list.querySelectorAll('.combo-item'), function (it, i) {
					it.classList.toggle('is-hover', i === at);
				});
			},
			enter: function (at, e) {
				if (st.choice === 'new') return;
				e.preventDefault();
				if (e.repeat) return; // a tecla presa não é outro Enter
				if (busca.noAr()) return enterNaQueVem();
				choose(st.hover || (count() ? 'm0' : 'new'));
			},
			escape: function () {
				list.hidden = true;
				root.classList.remove('is-open');
			}
		});
		name.addEventListener('input', function () {
			st.edited = true;
			updateNova();
			var items = list.querySelectorAll('.combo-item');
			var sub = items.length ? items[items.length - 1].querySelector('.combo-meta') : null;

			if (sub && st.choice === 'new') sub.textContent = aepName(name.value) || 'o nome digitado';
		});
		select.addEventListener('change', function () {
			if (select.value === 'pick') {
				var picked = PAD_BRIDGE.pickFolder('Pasta onde a atração nova vai ficar');

				if (picked) st.pickedBase = { path: picked, display: displayPath(picked) };
			}
			updateNova();
		});
		pickBtn.addEventListener('click', function () {
			var picked = PAD_BRIDGE.pickFolder('Pasta onde a atração nova vai ficar');

			if (!picked) return;

			st.pickedBase = { path: picked, display: displayPath(picked) };
			pickBtn.querySelector('span').textContent = displayPath(picked);
			updateNova();
		});

		// o índice já carrega ao abrir: a primeira tecla não espera por ele
		candidates().catch(function () { });

		return {
			get: function () {
				return st.picked;
			},
			// uma atração já gravada (ex: a config do template): fica escolhida, sem lista
			set: function (atr) {
				st.matches = [];
				st.falha = '';
				st.choice = '';
				st.edited = false;
				busca.larga(); // a busca que estava no ar era do texto de antes
				st.picked = atr && atr.name ? { name: String(atr.name), path: atr.path || '', out: atr.out || '', display: displayPath(atr.path || ''), isNew: false } : null;
				input.value = st.picked ? st.picked.name : '';
				render();
			},
			focus: function () {
				input.focus();
			},
			input: input
		};
	}

	window.PAD_ATTRACTIONS = {
		aepName: aepName,
		aepFileName: aepFileName,
		recentFilms: recentFilms,
		cardFilm: cardFilm,
		recentProjects: recentProjects,
		recentProjectsNow: recentProjectsNow,
		recentProjectsLidos: recentProjectsLidos,
		recentProjectsSemEndereco: recentProjectsSemEndereco,
		designerNamesNow: designerNamesNow,
		recentProjectsDrop: recentProjectsDrop,
		conferirRecentes: conferirRecentes,
		aepsExist: aepsExist,
		aepsEstado: aepsEstado,
		filmProduction: filmProduction,
		posterSrc: posterSrc,
		displayPath: displayPath,
		find: findAttractions,
		candidates: candidates,
		tipos: newBases,
		fillPattern: fillPattern,
		monthOf: monthOf,
		projectYear: projectYear,
		setYear: setYear,
		setDesigner: setDesigner,
		shiftYear: shiftYear,
		swapYear: swapYear,
		anosDe: anosDe,
		semVolume: semVolume,
		pastasDoAno: pastasDoAno,
		anoDasRepetidas: anoDasRepetidas,
		resolveNew: resolveNew,
		iconFor: iconFor,
		LIST_MAX: LIST_MAX,
		SEM_INDICE: SEM_INDICE,
		PREF_BASE: PREF_BASE,
		pref: pref,
		row: comboRow,
		group: group,
		sep: sep,
		resize: resize,
		pathTail: pathTail,
		mode: function () {
			return source.info ? source.info.mode : '';
		},
		// no modo local: 'modo local · cópia do índice de …' (a cópia em uso na última busca); fora dele, ''
		copyNote: function () {
			return source.copyNote;
		},
		picker: picker
	};
})();
