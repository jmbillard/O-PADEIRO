/* eslint-disable no-undef */
/*

---------------------------------------------------------------
> a janela de configuração (O PRODUTOR), no host
---------------------------------------------------------------

A lista é o 'O_PADEIRO_GLOBAL_config.json' compartilhado pela equipe.
Como mais de uma pessoa pode editar, salvar confere se o arquivo mudou desde que o editor o leu.

*/

// As seções da configuração da equipe que o editor mostra, e as personalizadas deste computador: a mesma resposta ao
// abrir (PADX.configuracaoDaEquipe) e ao gravar (PADX.saveConfiguracaoDaEquipe).
function padSecoesDaEquipe() {
	return {
		registroDeUso: padLerSecao('registroDeUso'),
		drives: padLerSecao('mapaDeDrives'),
		rename: padLerSecao('regraDoRenomear'),
		organize: padLerSecao('organizar'),
		search: padLerSecao('buscaDeCaminhos'),
		links: padLerSecao('links'),
		appearance: padLerSecao('aparencia'), // a da equipe (cada computador pode personalizar: personalizadas)
		tiposDeProjeto: padLerSecao('tiposDeProjeto'),
		webhookDoProjeto: padLerSecao('webhookDoProjeto'), // aba TELEMETRIA: o webhook do projeto (vazio: nada é enviado)
		projetosRecentes: padLerSecao('projetosRecentes'), // aba TELEMETRIA: { ligado, leitura } dos projetos recentes
		promeiro: padLerSecao('promeiro'), // aba BUSCAR: o endereço do PROMeiro (vazio: nada fala com ele)
		coletar: padLerSecao('coletar'),
		bar: padLerSecao('barra'),
		fonts: padReadFonts(),
		personalizadas: padPersonalizadas()
	};
}

// Grava a configuração compartilhada, de um destes dois jeitos:
//   a: { secoes, base } → só as seções que a pessoa mudou, juntadas com o que está na rede agora (padSalvarPorSecao). É o
//     do editor;
//   a: { productions, …as seções, stamp } → todas de uma vez; 'stamp' é a data do arquivo quando foi lido, e a mudança de
//     outra pessoa, em qualquer seção, recusa tudo (#PAD_065).
PADX.saveConfiguracaoDaEquipe = function (a) {
	if (a.secoes) return padSalvarPorSecao(a.secoes, a.base || {});

	if (padLocalForced()) throw new Error('#PAD_096 - modo local: a configuração da equipe fica na rede. desligue o modo local (configuração > DESTE COMPUTADOR) para editar.');

	// um "não existe" sozinho (outra pessoa salvando agora) não é a rede fora: pergunta de novo
	if (padConfigIsCopy() || !PAD_CONFIG_CACHE.path) {
		$.sleep(300);
		padConfigInvalidate();
	}
	if (padConfigIsCopy()) throw new Error('#PAD_096 - sem a rede: a configuração aberta é a cópia deste computador, só para ler. tente de novo com a rede.');

	var file = padConfigFileParaSalvar();
	var adaptador = padConfigArquivo(file);
	var doc = null;
	var failed = false;

	for (var t = 0; t < 2 && !doc; t++) {
		if (t) {
			$.sleep(150);
			padVoltarDaTroca(file.fsName); // no meio da troca de outra pessoa, espera ela acabar (se ela caiu, o de antes volta)
		}

		try {
			doc = adaptador.ler();
			failed = false;
		} catch (err) {
			failed = true;
		}
	}

	// não deu para ler (a rede caiu no meio, outro programa gravando, JSON quebrado): gravar agora criaria um documento só
	// com as seções do painel e apagaria as outras. recusa, sem gravar nada
	if (!doc) {
		if (failed && file.exists) throw new Error('#PAD_143 - a configuração da equipe não pôde ser lida agora, e gravar apagaria o que não está no editor: nada foi gravado. tente de novo; se continuar, ' + padComoRecuperarAEquipe(file));
		if (padArquivoDaTroca(file.fsName)) throw padErroOutraPessoa();

		throw new Error('#PAD_055 - não foi possível gravar a lista: o arquivo da equipe não apareceu na pasta agora. tente de novo em instantes.');
	}

	// o que está na rede é o que o editor mostrou? pelo conteúdo: a data pode vir velha (o cache da rede) ou não vir, e o
	// mesmo conteúdo com outra data não é mudança de ninguém. sem a lista na memória (o After reiniciado), só pela data
	var shown = padListaMostrada(a.stamp);

	if (shown && !padMesmaLista(shown.data, doc)) throw padErroOutraPessoa();

	// as seções da tabela, limpas (lança a mensagem da limpeza sem gravar nada); as que não vierem ficam como estão
	var data = PAD_CONFIGURACAO.aplicar(doc, PAD_CONFIGURACAO.secoesDoPainel(a));

	var date = shown ? shown.date : a.stamp || 0;

	if (padDataMudou(file.fsName, date)) {
		if (!shown) throw padErroOutraPessoa();
		date = 0;
	}

	padGuardarBak(file, doc, adaptador.lido);

	// outra pessoa pode salvar enquanto isto grava: a troca confere de novo se o arquivo é o que foi lido aqui
	adaptador.antes = { texto: adaptador.lido, data: date == 1 ? 0 : date }; // 1: não é uma data (padConfigStamp)

	try {
		adaptador.gravar(PAD_CONFIGURACAO.EQUIPE, data);
	} catch (err) {
		if (/^#PAD_065/.test(err.message)) throw err;
		if (err.incerto) throw new Error('#PAD_055 - não deu para confirmar se a lista foi gravada: a rede caiu logo depois da troca, ou outra pessoa salvou junto. use "recarregar" e confira antes de salvar de novo.');

		throw new Error('#PAD_055 - não foi possível gravar a lista (a de antes continua valendo): ' + padSemCodigo(err.message));
	}

	padConfigInvalidate(); // relê o que foi salvo

	var res = padSecoesDaEquipe();

	// a data do que foi salvo. outra pessoa já salvou por cima: a dela não serve (o próximo salvar daqui apagaria a mudança
	// dela sem o #PAD_065)
	res.stamp = padMesmaLista(PAD_CONFIG_CACHE.data, data) ? padStampDoLido() : padStampDaLista(1, data);
	res.productions = data.PRODUCTIONS;
	res.configPath = file.fsName;

	return res;
};

// Grava as seções que a pessoa mudou ({ campo do painel: valor }), cada uma só se a da rede ainda é a que ela leu (base):
// a regra é a PAD_JUNTAR_SECOES. A que as duas mudaram não é gravada e volta em 'conflitos', com o valor da rede na
// resposta. Outra pessoa gravou no meio desta gravação (o #PAD_065, de qualquer passo): lê de novo e junta outra vez, até 4
// (a terceira e a quarta só enquanto não passou PAD_SALVAR_MAX_MS: o After fica preso, e cada volta pode esperar 6 s pela
// troca de alguém. a segunda, sempre: numa rede lenta, a primeira sozinha já passa do prazo).
// → as seções como estão na rede, mais { gravadas, conflitos, redeEm: a data do arquivo antes desta gravação }
var PAD_SALVAR_MAX_MS = 8000;

function padSalvarPorSecao(minhas, base) {
	var start = new Date().getTime();

	if (padLocalForced()) throw new Error('#PAD_096 - modo local: a configuração da equipe fica na rede. desligue o modo local (configuração > DESTE COMPUTADOR) para editar.');

	for (var tentativa = 0; tentativa < 4 && (tentativa < 2 || new Date().getTime() - start < PAD_SALVAR_MAX_MS); tentativa++) {
		var r = null;

		// a recusa de qualquer passo (a data ou o conteúdo na rede não é o que se leu): relê e junta de novo
		try {
			r = padJuntarEGravar(minhas, base);
		} catch (err) {
			if (!/^#PAD_065/.test(err.message)) throw err;
		}

		if (r) return r;

		padConfigInvalidate();
		$.sleep(150);
	}

	throw new Error('#PAD_065 - outra pessoa está salvando a configuração agora: nada foi salvo. tente de novo.');
}

function padErroSemARede() {
	return new Error('#PAD_185 - sem a rede: nada foi salvo na equipe.');
}

// uma tentativa. outra pessoa gravou no meio: null ou o #PAD_065
function padJuntarEGravar(minhas, base) {
	var file, adaptador, doc, redeEm;

	// um "não existe" sozinho (outra pessoa salvando agora) não é a rede fora: pergunta de novo
	if (padConfigIsCopy() || !PAD_CONFIG_CACHE.path) {
		$.sleep(300);
		padConfigInvalidate();
	}
	if (padConfigIsCopy()) throw padErroSemARede();

	try {
		file = padConfigFileParaSalvar();
	} catch (err) {
		if (/^#PAD_065/.test(err.message)) throw err;

		throw padErroSemARede();
	}

	adaptador = padConfigArquivo(file);

	// no meio da troca de outra pessoa, espera ela acabar (se ela caiu, o arquivo de antes volta ao lugar)
	var before = file.exists ? null : padArquivoDaTroca(file.fsName);

	if (!padVoltarDaTroca(file.fsName)) {
		var now = padArquivoDaTroca(file.fsName);

		// a mesma troca, depois da espera: ela caiu e o arquivo não volta. esperar de novo não adianta
		if (now && before && now.fsName == before.fsName) throw new Error('#PAD_055 - nada foi salvo: alguém caiu no meio de um salvar, e o arquivo da equipe não pôde voltar ao lugar (está em uso, ou a pasta não deixa trocar). tente de novo; se continuar, peça permissão para criar e apagar arquivos em ' + padDisplayPath(file.parent.fsName) + '.');
		if (now) return null;

		throw padErroSemARede();
	}

	try {
		redeEm = padDataDoArquivo(file); // antes de ler: se mudar no meio, a troca recusa
		doc = adaptador.ler();
	} catch (err) {
		if (/^#PAD_065/.test(err.message)) throw err;
		if (file.exists) throw new Error('#PAD_143 - a configuração da equipe não pôde ser lida agora, e gravar apagaria o que não está no editor: nada foi gravado. tente de novo; se continuar, ' + padComoRecuperarAEquipe(file));
	}

	// o arquivo sumiu (a rede, a troca de outra pessoa): nunca nasce um novo só com o que esta pessoa mudou
	if (!doc) throw padErroSemARede();

	var r = PAD_JUNTAR_SECOES.noDocumento(PAD_CONFIGURACAO, doc, minhas, base);

	if (r.gravadas.length) {
		padGuardarBak(file, doc, adaptador.lido);
		adaptador.antes = { texto: adaptador.lido, data: redeEm };

		try {
			adaptador.gravar(PAD_CONFIGURACAO.EQUIPE, r.doc);
		} catch (err) {
			if (/^#PAD_065/.test(err.message)) throw err;
			if (err.incerto) throw new Error('#PAD_055 - não deu para confirmar se a configuração foi gravada: a rede caiu logo depois da troca, ou outra pessoa salvou junto. salve de novo.');

			throw new Error('#PAD_055 - não foi possível gravar a configuração (a de antes continua valendo): ' + padSemCodigo(err.message));
		}
	}

	padConfigInvalidate(); // as outras leituras pegam o que está na rede agora

	// a resposta sai do documento gravado (ou lido), não de outra leitura: a base do editor é exatamente o que ele viu
	var res = { stamp: r.gravadas.length ? padDataDoArquivo(padLiteralFile(file.fsName)) : redeEm, configPath: file.fsName, gravadas: r.gravadas, conflitos: r.conflitos, redeEm: redeEm, personalizadas: padPersonalizadas() };
	var campos = PAD_CONFIGURACAO.CAMPOS_DO_PAINEL;

	for (var campo in campos) {
		if (campos.hasOwnProperty(campo)) res[campo] = PAD_CONFIGURACAO.lerDe(r.doc, campos[campo]);
	}

	res.fonts.defaultBank = padDefaultFontBank();

	return res;
}

// O arquivo da equipe para gravar: o da rede, nunca a cópia deste computador nem o que está fora do lugar no meio da
// troca de outra pessoa (padGravarTrocando).
function padConfigFileParaSalvar() {
	if (!PAD_CONFIG_CACHE.path) throw new Error(padNoSharedListError());

	var file = padLiteralFile(PAD_CONFIG_CACHE.path); // conferido agora (padConfigIsCopy)

	if (!/\.troca-\d+-\d+\.json$/i.test(file.fsName)) return file;

	return padLiteralFile(file.parent.fsName + '/' + PAD_CONFIG_NAME);
}

// Uma cópia da lista anterior, por segurança (lista compartilhada pela equipe): o texto que acabou de ser lido (um JSON
// válido), nunca um arquivo cortado por cima da cópia boa, nem um sem produções ({}) por cima de uma com elas
function padGuardarBak(file, doc, texto) {
	var bak = padConfigBakFile(file);
	var has = function (d) {
		return !!d && d.PRODUCTIONS instanceof Array && d.PRODUCTIONS.length > 0;
	};

	try {
		if (!has(doc) && has(padLerJson(bak, null))) return;
		padGravarTrocando(bak, padJsonSemPares(texto));
	} catch (err) { }
}

// O que fazer com o arquivo da equipe que não se lê: a cópia da versão anterior, se ela serve
function padComoRecuperarAEquipe(file) {
	var bak = padConfigBakFile(file);
	var name = padSlash(file.fsName).replace(/^.*\//, '');
	var where = padDisplayPath(file.parent.fsName);

	if (!padLerJson(bak, null)) return 'confira o arquivo ' + padDisplayPath(file.fsName) + '.';

	return 'recupere pela cópia da versão anterior: em ' + where + ', mude o nome do ' + name + ' (guarde o arquivo) e renomeie o ' + padSlash(bak.fsName).replace(/^.*\//, '') + ' para ' + name + '.';
}

// a mensagem de um erro sem o código dela, para entrar em outra
function padSemCodigo(message) {
	return String(message).replace(/^#PAD_\w+ - /, '');
}

// Carrega a lista de produções de um arquivo (no formato do arquivo da equipe). a: { path }
PADX.readProducoesFile = function (a) {
	var file = new File(a.path);

	if (!file.exists) throw new Error('#PAD_056 - arquivo não encontrado.');

	var data;

	try {
		data = padLerJson(file);
	} catch (err) {
		throw new Error('#PAD_057 - não deu para carregar: o arquivo não é uma lista de produções válida.');
	}

	return { productions: PAD_CONFIGURACAO.limpar('producoes', data.PRODUCTIONS) };
};

// Salva uma cópia da lista de produções em outro arquivo (no formato do arquivo da equipe). a: { path, productions }
PADX.writeProducoesFile = function (a) {
	PAD_CONFIGURACAO.gravar(padConfigArquivo(new File(a.path)), { producoes: a.productions });

	return { path: a.path };
};

// Um arquivo que o padeiro usa como configuração (a da equipe, a de outra equipe, a das versões antigas, a cópia da
// versão anterior ou qualquer um da pasta de dados deste computador)? Exportar por cima de um deles trocaria a
// configuração de alguém.
function padEhArquivoDeConfiguracao(path) {
	var p = padSlash(path).toLowerCase();

	return /(^|\/)o_padeiro_(global_)?config(\.[^\/]*)?\.json$/.test(p) || p.indexOf(padSlash(padConfigCopyFile().parent.fsName).toLowerCase() + '/') == 0;
}

// Exporta a configuração da equipe, como está na rede agora, para um arquivo no mesmo formato (PAD_CONFIGURACAO.paraExportar:
// só as seções da equipe; a chave de acesso deste computador nunca esteve nela). a: { path } → { path, fora }
PADX.exportarConfiguracaoDaEquipe = function (a) {
	var dest = padFileFromText(a.path);
	var file = padConfigFile();
	var doc = null;

	if (padEhArquivoDeConfiguracao(dest.fsName)) throw new Error('#PAD_189 - exportar: este é um arquivo de configuração em uso. escolha outro nome.');
	if (!file || padLocalMode()) throw new Error('#PAD_188 - sem a rede, a configuração da equipe não pôde ser lida: nada foi exportado.');

	try {
		doc = padConfigArquivo(file).ler();
	} catch (err) { }

	var r = PAD_CONFIGURACAO.paraExportar(doc);

	try {
		padGravarJson(dest, r.doc, '\t');
	} catch (err) {
		throw new Error('#PAD_187 - exportar: não foi possível gravar o arquivo (' + padSemCodigo(err.message) + ').');
	}

	return { path: dest.fsName, fora: r.fora, tirados: r.tirados };
};

// Caminho no formato de rede neutro ('//servidor/share/...'), como as listas existentes guardam.
PADX.canonicalPath = function (a) {
	return { path: PAD_CAMINHOS.paraWin(a.path, padMapaDeDrives()) };
};

// Quais pastas existem (para o indicador de cada produção). a: { paths }
PADX.checkFolders = function (a) {
	var result = [];

	for (var i = 0; i < a.paths.length; i++) {
		try {
			result.push(new Folder(padPath(a.paths[i])).exists);
		} catch (err) {
			result.push(false);
		}
	}

	return { exists: result };
};

/*

---------------------------------------------------------------
> as seções da configuração da equipe
---------------------------------------------------------------

As seções da configuração da equipe (produções, mapa de drives, regra do renomear, organizar, busca de caminhos,
links e barra) ficam na tabela de seções (regras/configuracao.js): onde cada uma mora, o padrão, a limpeza e os
nomes antigos. Aqui, o que o host faz com elas: as variáveis globais do host (padApplyConfig) e os pedidos do painel.

*/

// Links deste computador: os do designer (a seção linksDesteComputador: 'computador_links.json' na pasta de dados
// do usuário), mesma forma e mesma limpeza dos da equipe.
PADX.linksDesteComputador = function () {
	return { links: padLerSecao('linksDesteComputador') };
};

// a: { links }
PADX.saveLinksDesteComputador = function (a) {
	try {
		padGravarSecoes({ linksDesteComputador: a.links || [] });
	} catch (err) {
		throw new Error(err.message.replace('#PAD_087 - links:', '#PAD_087 - meus links:'));
	}

	return { links: padLerSecao('linksDesteComputador') };
};

/*

---------------------------------------------------------------
> ferramentas da barra (aba LAYOUT da configuração)
---------------------------------------------------------------

'BAR' na configuração da equipe e em computador_personalizado.json (a deste computador): as seções barra e barraDesteComputador da
tabela de seções (regras/configuracao.js), { items: [...], hidden: [...] }, a mesma limpeza.

*/

// A barra deste computador: a personalizada ou, sem ela, a da equipe.
function padReadBar() {
	return padLerSecao('barraDesteComputador') || padLerSecao('barra');
}

// Links para a barra (os da equipe e os deste computador), com a data das duas listas (a barra só redesenha quando muda).
PADX.barLinks = function () {
	var arquivoDosLinks = padArquivoDesteComputador(PAD_CONFIGURACAO.LINKS_DESTE_COMPUTADOR);
	var stamp = '';

	// a data da configuração vem do cache (padConfigData): sem perguntar de novo à rede
	try {
		padConfigData();
	} catch (err) { }

	try {
		stamp = PAD_CONFIG_CACHE.stamp + '|' + (arquivoDosLinks.exists ? arquivoDosLinks.modified.getTime() : 0) + '|' + padPersonalizadasStamp();
	} catch (err) { }

	var bar = padReadBar();

	return { stamp: stamp, links: padLerSecao('links'), linksDesteComputador: padLerSecao('linksDesteComputador'), items: bar.items, hidden: bar.hidden, localMode: padLocalMode(), localForced: padLocalForced() };
};


/*

---------------------------------------------------------------
> aparência (aba APARÊNCIA da configuração)
---------------------------------------------------------------

'APPEARANCE' no O_PADEIRO_GLOBAL_config.json (a seção aparencia da tabela de seções; a deste computador é a
aparenciaDesteComputador): o tema de todas as janelas (aplicado por client/js/theme.js).
  mode          → light, dark ou auto (segue o sistema)
  background    → gradient (degradê) ou solid (a cor de destaque)
  accent        → cor de destaque (#rrggbb); gradientStart / gradientEnd → as pontas do degradê
  font          → inter, system, helvetica, segoe, roboto, georgia ou mono
  logo          → PNG (literal de string binária, como o ícone das produções) no lugar do pãozinho; vazio = o pãozinho

*/

// A aparência deste computador: a personalizada ou, sem ela, a da equipe.
function padReadAppearance() {
	return padLerSecao('aparenciaDesteComputador') || padLerSecao('aparencia');
}

// O tema, com a data dos arquivos (as janelas só reaplicam quando mudam).
PADX.appearance = function () {
	var stamp = 0;

	try {
		padConfigData();
	} catch (err) { }

	stamp = PAD_CONFIG_CACHE.stamp + '|' + padPersonalizadasStamp();

	return { stamp: stamp, appearance: padReadAppearance() };
};

/*

---------------------------------------------------------------
> aparência e layout deste computador
---------------------------------------------------------------

'computador_personalizado.json' (antes 'personal_config.json') na pasta de dados do usuário: { APPEARANCE, BAR }, só
as que a pessoa personalizou. Sem elas, vale a da equipe (APPEARANCE e BAR do O_PADEIRO_GLOBAL_config.json, na rede).

*/

function padPersonalizadasStamp() {
	return padDataDoArquivo(padArquivoDesteComputador(PAD_CONFIGURACAO.PERSONALIZADO));
}

// { appearance, bar }: as personalizadas (null = usa a da equipe)
function padPersonalizadas() {
	return { appearance: padLerSecao('aparenciaDesteComputador'), bar: padLerSecao('barraDesteComputador') };
}

PADX.prefsPersonalizadas = function () {
	return padPersonalizadas();
};

// a: { appearance, bar } (null = voltar à da equipe; sem o campo, fica como está). O arquivo guarda só as
// personalizadas.
PADX.savePrefsPersonalizadas = function (a) {
	padGravarSecoes({ aparenciaDesteComputador: a.appearance, barraDesteComputador: a.bar });

	return padPersonalizadas();
};

// De que arquivo da equipe é a configuração aberta: o da rede, também quando o que se lê agora é a cópia deste computador
// ou o de antes, no meio da troca de quem está salvando (o rascunho do editor só vale para o arquivo em que nasceu)
function padArquivoDaEquipe(file) {
	if (/\.troca(-\d+)*\.json$/i.test(file.fsName)) return file.parent.fsName + '/' + PAD_CONFIG_NAME;
	if (file.fsName == padConfigCopyFile().fsName) return padSharedConfigPath();

	return file.fsName;
}

// Lista de produções (nome, pasta de templates e ícone).
PADX.configuracaoDaEquipe = function () {
	var configFile = padConfigFile();
	var list;
	var error = null;

	if (!configFile) return { configPath: padDisplayPath(padSharedConfigPath()), shared: false, stamp: 0, productions: [], error: padNoSharedListError() };

	// a data já conferida aqui diz se o arquivo mudou desde a última leitura: relê na hora, e o stamp que vai ao editor é
	// sempre o do conteúdo que ele mostra (senão a mudança de outra pessoa seria apagada sem o #PAD_065)
	if (configFile.fsName == PAD_CONFIG_CACHE.path) {
		var data = padDataDoArquivo(configFile);

		if (data && data != PAD_CONFIG_CACHE.stamp) padConfigInvalidate();
	}

	try {
		padConfigData();
	} catch (err) {
		error = configFile.exists ? err.message : 'arquivo de produções não encontrado';
	}

	// ilegível agora, com a última leitura boa (ou a cópia) no lugar: vai no 'error' (quem abre o editor no meio da queda
	// também precisa saber), e o aviso desta mesma chamada, se houve, não repete
	if (!error && PAD_CONFIG_CACHE.error) {
		error = padAvisoDaEquipeIlegivel();
		padTirarAviso(error);
	}

	list = padLerSecao('producoes'); // na ordem do arquivo (o editor arrasta para reordenar)

	var stamp = padStampDoLido(); // a desta lista: o resto da resposta demora, e outra pessoa pode salvar no meio

	var productions = [];
	var mapa = padMapaDeDrives();

	for (var i = 0; i < list.length; i++) {
		productions.push({
			name: list[i].name,
			templatesPath: list[i].templatesPath, // o da equipe (o editor da configuração edita este)
			path: list[i].templatesPath,
			ignored: PAD_CAMINHOS.desteComputador(list[i].templatesPath, mapa), // caminho deste computador: fora do painel (cada um cria a sua)
			icon: list[i].icon || null // literal de string binária (PNG); decodificado no painel
		});
	}

	var res = {
		configPath: configFile.fsName,
		equipe: padArquivoDaEquipe(configFile),
		shared: true,
		stamp: stamp,
		productions: productions,
		localProductions: padProducoesDesteComputador(), // as produções deste computador (configuração > templates)
		localMode: padLocalMode(), // no modo local, o painel mostra só as deste computador
		lists: padLerSecao('listaDosTemplates'), // quantos recentes e quantos dias de novos (neste computador)
		localForced: padLocalForced(),
		fromCopy: padConfigIsCopy(),
		error: error
	};
	var secoes = padSecoesDaEquipe();

	for (var k in secoes) {
		if (secoes.hasOwnProperty(k)) res[k] = secoes[k];
	}

	return res;
};
