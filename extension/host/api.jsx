/* eslint-disable no-undef */
/*

---------------------------------------------------------------
> API do painel
---------------------------------------------------------------

Cada método de PADX recebe um objeto (JSON) e devolve dados simples (serializáveis).
O painel chama sempre por PADX_call, que devolve '{ ok, data }' ou '{ ok: false, error }'.

O preenchimento e a criação da fila de render são divididos em passos (begin / step / finish)
para o painel mostrar o progresso e o status de cada item.

*/

var PADX = {};

// Extensões de template permitidas
var PADX_TEMPLATE_EXT = ['.aep', '.aet'];

// Estado da execução em andamento (entre as chamadas dos passos)
var PADX_run = null;

function PADX_call(method, argsJson) {
	var res;
	var notes = [];
	var outerAlert = $.global.alert;

	// nenhum alert() nativo (a caixa do After, herança do script antigo): o que as libs avisam fica recolhido e vai
	// para o painel junto da resposta (res.notes). o desvio vale só durante a chamada: os outros scripts do After
	// continuam com o alert deles
	PADX_alerts = notes;
	$.global.alert = padAlertToPanel;

	try {
		var args = argsJson ? JSON.parse(argsJson) : {};

		if (typeof PADX[method] !== 'function') throw new Error('#PAD_043 - método desconhecido: ' + method);

		padApplyConfig(); // drives e renomear vêm da configuração compartilhada (relida quando o arquivo muda)

		res = { ok: true, data: PADX[method](args) };
	} catch (err) {
		var msg = err.message || String(err);

		// todo erro chega ao painel com um código: os sem código são inesperados
		res = { ok: false, error: /^#PAD_/.test(msg) ? msg : '#PAD_099 - erro inesperado: ' + msg };
	} finally {
		padUndoClose(); // nenhum grupo de desfazer fica aberto entre uma chamada e outra
		PADX_alerts = null;
		$.global.alert = outerAlert;
	}

	if (notes.length) res.notes = notes;

	return JSON.stringify(res);
}

/*

---------------------------------------------------------------
> utilidades
---------------------------------------------------------------

*/

// Acesso a rede / arquivos do After Effects ('Allow Scripts to Write Files and Access Network').
function netAccess() {
	return app.preferences.getPrefAsLong('Main Pref Section', 'Pref_SCRIPTING_FILE_NETWORK_SECURITY') == 1;
}

// Os avisos das libs (padAviso, globals.js; era o alert() do padeiro antigo) ficam recolhidos aqui e voltam ao
// painel, que mostra no próprio visual. o host nunca abre a caixa do After (check-alertas.js confere).
var PADX_alerts = null;

// a rede de segurança para os scripts de template (_script.js, na rede) que ainda chamam alert(): durante uma
// chamada do painel (PADX_call), o alert vira um aviso ao painel; fora dela, cada script do After tem o seu. no After,
// o alert nativo pode não ceder a este desvio: por isso o código do padeiro chama padAviso, nunca alert
function padAlertToPanel(msg) {
	padAviso(msg);
}

// Executa 'fn' recolhendo os alerts. Retorna { messages, data }.
function padGatherAlerts(fn) {
	var data;
	var messages;
	var outer = PADX_alerts; // a chamada (PADX_call) já recolhe: volta para ela no fim

	PADX_alerts = [];

	try {
		data = fn();
	} finally {
		messages = PADX_alerts;
		PADX_alerts = outer;
	}

	return { messages: messages, data: data };
}

// Lista de comps do projeto.
function getComps() {
	var compArray = [];

	for (var i = 1; i <= app.project.numItems; i++) {
		var comp = app.project.item(i);

		if (comp instanceof CompItem) compArray.push(comp);
	}

	return compArray;
}

function padPath(pathStr) {
	var path = normalizeNetworkPath(pathStr, { silent: true });

	// no macOS, normalizeNetworkPath escapa aspas ("D\'AVILA") para outro uso: aqui o caminho vai para File/Folder
	return appOs == 'Mac' && path ? path.replace(/\\(['"])/g, '$1') : path;
}

// Caminho para MOSTRAR nas janelas: sempre no formato do sistema atual (/Volumes/... no macOS,
// \\servidor\... no Windows), qualquer que seja o formato guardado (lista, config, workflow).
// O conversor de caminhos é a exceção: ele mostra os dois formatos.
function padDisplayPath(pathStr) {
	if (!pathStr) return pathStr || '';

	var path = padPath(pathStr) || String(pathStr);
	var shown;

	try {
		shown = Folder.decode(new Folder(path).fsName);
	} catch (err) {
		shown = path;
	}

	return padNoVolumeSuffix(shown);
}

// Sem o sufixo que o macOS põe ao montar o mesmo share de novo (/Volumes/VFX-1 → /Volumes/VFX): os caminhos são
// gravados e mostrados assim; o volume certo (resolveMacVolumePath, via padPath) só entra ao abrir, criar ou montar.
function padNoVolumeSuffix(path) {
	return String(path || '').replace(/^(\/Volumes\/[^\/]+?)-[1-5](?=\/|$)/i, '$1');
}

function padDisplayPaths(list) {
	var out = [];

	for (var i = 0; i < list.length; i++) out.push(padDisplayPath(list[i]));

	return out;
}

/*

---------------------------------------------------------------
> deste computador (configuração > DESTE COMPUTADOR)
---------------------------------------------------------------

As seções deste computador ficam na tabela de seções (regras/configuracao.js): 'computador_config.json' na pasta de
dados do usuário, com a sigla do designer, a pasta dos projetos, o output local, os presets de render, as produções
deste computador, o modo local, o registro de uso ligado, o índice local, a lista dos templates e as fontes. O
adaptador dos arquivos é o de host/productions.jsx (padLerSecao / padGravarSecoes).

Modo local (o mesmo que acontece quando a rede cai): nada tenta a rede. a configuração vem da última cópia guardada
neste computador, os templates das pastas daqui, os projetos vão para a pasta dos projetos (ou a Área de Trabalho), os
renders para o output local (ou a Área de Trabalho) e os registros de uso esperam a volta para a rede.

*/

// O modo local ligado à mão (configuração > DESTE COMPUTADOR).
function padLocalForced() {
	return padLerSecao('modoLocal');
}

// Modo local: ligado à mão ou a rede fora (a configuração da equipe só existe como a cópia deste
// computador). Os dois funcionam igual: nada tenta a rede.
function padLocalMode() {
	return padLocalForced() || padConfigIsCopy();
}

// a sigla que vem do login, completa (quem quiser uma sigla muda na configuração > DESTE COMPUTADOR)
function padSiglaDoLogin() {
	return PAD_CONFIGURACAO.limpar('sigla', system.userName || '');
}

// Sigla do designer: a deste computador ou, sem ela, a do login.
function padSigla() {
	return padLerSecao('sigla') || padSiglaDoLogin();
}

PADX.prefsDesteComputador = function () {
	var sigla = padLerSecao('sigla');

	return {
		user: sigla == padSiglaDoLogin() ? '' : sigla,
		defaultUser: padSiglaDoLogin(),
		projects: padLerSecao('pastaDosProjetos'),
		outputs: padLerSecao('outputLocal'),
		render: padLerSecao('presetsDeRender'),
		productions: padProducoesDesteComputador(),
		log: padLerSecao('registroDeUsoLigado'),
		localMode: padLocalForced(),
		search: padLerSecao('indiceLocal'),
		fontsUpload: padLerSecao('fontesNoBanco'),
		fontsCheck: padLerSecao('fontesConferir'),
		lists: padLerSecao('listaDosTemplates'),
		localIndex: scriptPreferencesPath + '/indice_local.json',
		offline: !padLocalForced() && padConfigIsCopy(), // a rede caiu: o modo local está valendo sozinho
		hasConfigCopy: padConfigCopyFile().exists
	};
};

// a: { user, projects, outputs, render: { final, preview }, productions, log, localMode, search, fontsUpload, fontsCheck, lists }
// (só os campos enviados mudam; o computador_config.json é regravado inteiro pela tabela, limpo, sem as chaves
// antigas; o arquivo antigo fica no lugar no beta)
PADX.savePrefsDesteComputador = function (a) {
	var campos = { pastaDosProjetos: a.projects, outputLocal: a.outputs, presetsDeRender: a.render, registroDeUsoLigado: a.log, indiceLocal: a.search, fontesNoBanco: a.fontsUpload, fontesConferir: a.fontsCheck, listaDosTemplates: a.lists };
	// as produções deste computador vão sempre: sem a lista guardada, a convertida das pastas de antes ('templates', que
	// sai do arquivo nesta gravação)
	var valores = { producoesDesteComputador: padProducoesDesteComputador() };

	for (var campo in campos) {
		if (campos.hasOwnProperty(campo) && campos[campo] != null) valores[campo] = campos[campo];
	}

	// a sigla igual à do login fica vazia (vale a do login, mesmo se o login mudar)
	if (a.user != null) {
		var sigla = PAD_CONFIGURACAO.limpar('sigla', a.user);

		valores.sigla = sigla == padSiglaDoLogin() ? '' : sigla;
	}

	if (a.productions != null) {
		var team = padLerSecao('producoes');
		var names = {};
		var p;

		for (p = 0; p < team.length; p++) if (!padIsLocalPath(team[p].templatesPath)) names[team[p].name.toUpperCase()] = true;

		for (p = 0; p < a.productions.length; p++) {
			var pname = String(a.productions[p].name || '').replace(/^\s+|\s+$/g, '');
			var ppath = String(a.productions[p].path || '').replace(/^\s+|\s+$/g, '');

			if (!pname && !ppath) continue;
			if (!pname || !ppath) throw new Error('#PAD_098 - produção deste computador ' + (p + 1) + ': precisa de um nome e de uma pasta.');
			if (names[pname.toUpperCase()]) throw new Error('#PAD_098 - produção deste computador "' + pname + '": já existe uma produção da equipe com esse nome.');

			names[pname.toUpperCase()] = true;
		}

		valores.producoesDesteComputador = a.productions;
	}
	if (a.localMode != null) valores.modoLocal = a.localMode === true;

	if (valores.modoLocal && !padLocalForced() && !padConfigCopyFile().exists) {
		// liga o modo local: guarda já a cópia da configuração, se a rede ainda estiver aí
		try {
			padConfigData();
		} catch (err) { }

		if (!padConfigCopyFile().exists) throw new Error('#PAD_096 - modo local: ainda não há uma cópia da configuração neste computador. abra a configuração uma vez com a rede conectada e ligue de novo.');
	}

	padGravarSecoes(valores);
	padConfigInvalidate();

	return PADX.prefsDesteComputador();
};


// Caminho deste computador (não da rede): a pasta do usuário (~, /Users, /home), o disco do Mac
// (/Volumes/Macintosh HD) ou uma letra do Windows que não está no mapa de drives da rede (C:\...).
// Produções da equipe com caminho assim são ignoradas: cada um cria as suas em configuração > templates (neste computador).
function padIsLocalPath(path) {
	var p = String(path == null ? '' : path).replace(/^\s+|\s+$/g, '').replace(/\\/g, '/');

	if (/^~(\/|$)/.test(p) || /^\/(Users|home)\//i.test(p) || /^\/Volumes\/Macintosh HD(\/|$)/i.test(p)) return true;

	var drive = /^([A-Za-z]):(\/|$)/.exec(p);

	return !!drive && !(DRIVE_MAP && DRIVE_MAP[drive[1].toUpperCase()]);
}

// Produções deste computador (configuração > templates): [{ name, path }], independentes das da equipe. Sem a lista
// ainda (versão anterior): as pastas deste computador escolhidas para as produções da equipe com caminho deste
// computador ('templates': { 'produção': pasta }, ex: Ω MINHA PASTA) viram produções deste computador, gravadas na
// primeira gravação deste computador (savePrefsDesteComputador, que tira 'templates'). Não é um nome antigo da tabela de
// seções: a conversão depende das produções da equipe e do mapa de drives.
function padProducoesDesteComputador() {
	var list = padLerSecao('producoesDesteComputador');

	if (list) return list;

	// as pastas de antes: o primeiro arquivo da seção que ainda as tenha (o deste computador ou o de antes,
	// machine_config.json, que fica no lugar no beta), pela tabela
	var secao = PAD_CONFIGURACAO.secao('producoesDesteComputador');
	var arquivos = [secao.arquivo].concat(secao.arquivosAntigos || []);
	var d = null;

	for (var a = 0; a < arquivos.length; a++) {
		d = PAD_CONFIG_ADAPTADOR.ler(arquivos[a]);

		if (d && d.templates) break;
	}

	d = d || {};
	var old = d.templates && typeof d.templates == 'object' ? d.templates : {};
	var team = padLerSecao('producoes');
	var rows = [];

	for (var i = 0; i < team.length; i++) {
		if (padIsLocalPath(team[i].templatesPath)) rows.push({ name: team[i].name, path: old[team[i].name] });
	}

	return PAD_CONFIGURACAO.limpar('producoesDesteComputador', rows);
}

// Cópia da configuração da equipe guardada neste computador (para o modo local).
function padConfigCopyFile() {
	return new File(scriptPreferencesPath + '/config_copy.json');
}

// Configuração da equipe COMPARTILHADA ('O_PADEIRO_GLOBAL_config.json'): fica na pasta do padeiro na rede,
// ao lado da pasta da extensão. o nome O_PADEIRO_GLOBAL_config.json separa do arquivo das versões antigas ('O_PADEIRO_config.json'),
// que continuam lendo e gravando o seu sem estragar este. Procura, nesta ordem:
//   1. o caminho gravado pelo instalador em 'shared_config.txt' (pasta de dados do usuário; um caminho com o
//      nome antigo vale como a mesma pasta com o nome novo);
//   2. o arquivo na pasta que contém a pasta da extensão.
// Na primeira vez, só com o arquivo antigo na pasta: ele é copiado com o nome novo (o antigo fica).
var PAD_CONFIG_NAME = 'O_PADEIRO_GLOBAL_config.json';
var PAD_CONFIG_OLD_NAME = 'O_PADEIRO_config.json';

// a pasta do instalador (shared_config.txt) ou, sem ele, a de cima da extensão → o caminho com o nome novo
function padSharedConfigCandidates() {
	var out = [];
	var pointer = new File(scriptPreferencesPath + '/shared_config.txt');

	if (pointer.exists) {
		try {
			var path = readFileContent(pointer).replace(/^\s+|\s+$/g, '');

			if (path != '') out.push(new File(path).parent.fsName + '/' + PAD_CONFIG_NAME);
		} catch (err) { }
	}

	out.push(new Folder(PADX_HOST_PATH).parent.parent.fsName + '/' + PAD_CONFIG_NAME);

	return out;
}

// Caminho esperado da configuração da equipe: o que o instalador gravou ou, sem ele, o arquivo ao lado da extensão.
function padSharedConfigPath() {
	return padSharedConfigCandidates()[0];
}

function padSharedConfigFile() {
	var list = padSharedConfigCandidates();

	for (var i = 0; i < list.length; i++) {
		var file = new File(list[i]);

		if (file.exists) return file;

		// migração: só o arquivo antigo nesta pasta → a cópia com o nome novo
		var old = new File(file.parent.fsName + '/' + PAD_CONFIG_OLD_NAME);

		if (old.exists) {
			try {
				old.copy(file.fsName);
			} catch (err) { }

			return file.exists ? file : old;
		}
	}

	return null;
}

// Arquivo da lista de produções: o compartilhado na rede (todos usam a lista mais atual). No modo local
// ligado, a cópia guardada neste computador na última leitura da rede (sem tocar na rede).
function padConfigFile() {
	var copy = padConfigCopyFile();

	if (padLocalForced()) return copy.exists ? copy : null;

	// sem a rede: a cópia (só leitura), para o padeiro continuar funcionando
	return padSharedConfigFile() || (copy.exists ? copy : null);
}

// A configuração lida agora é a cópia deste computador (modo local ligado ou rede fora)?
// (usa a leitura guardada de padConfigData: no máximo uma ida à rede a cada 1,5 s)
function padConfigIsCopy() {
	try {
		padConfigData();
	} catch (err) { }

	return PAD_CONFIG_CACHE.path != '' && PAD_CONFIG_CACHE.path == padConfigCopyFile().fsName;
}

// Conteúdo da configuração compartilhada, já interpretado. O arquivo fica na rede e é lido por várias
// seções e janelas o tempo todo: só é lido de novo quando a data dele muda, e a data é conferida no máximo
// a cada 1,5 s. Quem usa não altera o objeto (as funções padClean* devolvem cópias).
// Lança Error se não houver arquivo ou se ele não for um JSON válido.
var PAD_CONFIG_CACHE = { path: '', stamp: -1, data: null, error: null, checked: 0 };

function padConfigData() {
	var c = PAD_CONFIG_CACHE;
	var now = new Date().getTime();

	if (now - c.checked < 1500 && c.stamp != -1) {
		if (c.error) throw c.error;

		return c.data;
	}

	c.checked = now;

	var file = padConfigFile();

	if (!file) {
		c.stamp = -1;
		c.path = '';
		throw new Error(padNoSharedListError());
	}

	var stamp = file.modified.getTime();

	if (file.fsName != c.path || stamp != c.stamp) {
		c.path = file.fsName;
		c.stamp = stamp;
		c.data = null;
		c.error = null;

		try {
			var text = readFileContent(file);

			c.data = JSON.parse(text);

			// lida da rede: guarda a cópia para o modo local (e para quando a rede cair)
			if (file.fsName != padConfigCopyFile().fsName) {
				try {
					var folder = new Folder(scriptPreferencesPath);

					if (!folder.exists) folder.create();
					saveTextFile(text, padConfigCopyFile().fsName);
				} catch (err) { }
			}
		} catch (err) {
			c.error = err;
		}
	}

	if (c.error) throw c.error;

	return c.data;
}

// Depois de gravar: a próxima leitura vai ao arquivo (a data pode não mudar em menos de 1 s na rede).
function padConfigInvalidate() {
	PAD_CONFIG_CACHE.stamp = -1;
	PAD_CONFIG_CACHE.checked = 0;
}

function padNoSharedListError() {
	if (padLocalForced()) return '#PAD_096 - modo local: não há uma cópia da configuração neste computador. desligue o modo local (configuração > DESTE COMPUTADOR) com a rede conectada.';

	return '#PAD_064 - lista de produções compartilhada não encontrada: ' + padDisplayPath(padSharedConfigPath()) + '. verifique a conexão com a rede (o arquivo fica junto do padeiro).';
}

// Config do template: o que está no arquivo + o que falta, do padrão.
function padReadTemplateConfig(configFile) {
	var data = JSON.parse(readFileContent(configFile));

	for (var o in defaultTemplateConfigObj) {
		if (data.hasOwnProperty(o)) continue;

		data[o] = defaultTemplateConfigObj[o];
	}

	return data;
}

// Arquivos auxiliares do template (mesma base do nome do projeto).
function padTemplateFiles(projectFile) {
	var base = projectFile.path + '/' + deleteFileExt(projectFile.displayName);

	return {
		preview: new File(base + '_preview.png'),
		// vídeo de preview (opcional): '_preview.webm' ou '_preview.mp4'; sem vídeo, vale o png
		videos: [new File(base + '_preview.webm'), new File(base + '_preview.mp4')],
		config: new File(base + '_config.json'),
		script: new File(base + '_script.js')
	};
}

// Os grupos de desfazer (Ctrl+Z) do padeiro: um só por vez. um grupo dentro de outro entra no de fora (o After
// Effects reclama de grupos aninhados ou deixados abertos: "Undo group mismatch, will attempt to fix") e, no fim de
// cada chamada do painel, o que tiver ficado aberto é fechado (PADX_call).
var PAD_UNDO_DEPTH = 0;

function padUndoBegin(name) {
	if (PAD_UNDO_DEPTH++ == 0) app.beginUndoGroup(name);
}

function padUndoEnd() {
	if (PAD_UNDO_DEPTH <= 0) return;
	if (--PAD_UNDO_DEPTH == 0) app.endUndoGroup();
}

function padUndoClose() {
	if (PAD_UNDO_DEPTH > 0) {
		PAD_UNDO_DEPTH = 0;

		try {
			app.endUndoGroup();
		} catch (err) { }
	}
}

function padGroup(name, fn) {
	padUndoBegin(name);

	try {
		return fn();
	} finally {
		padUndoEnd();
	}
}

/*

---------------------------------------------------------------
> ambiente
---------------------------------------------------------------

*/

PADX.ping = function () {
	return {
		app: app.appName,
		build: app.buildName,
		os: appOs,
		version: PADX_VERSION,
		network: netAccess(),
		localMode: padLocalMode(),
		localForced: padLocalForced()
	};
};

// o instalador (Shift + clique direito no pãozinho da barra): INSTALAR O PADEIRO.jsx, na pasta do padeiro na rede,
// ao lado da pasta extension (host → extension → pasta do padeiro, como a configuração da equipe). dentro do
// $.evalFile, o $.fileName é o do próprio instalador (é assim que o index.jsx acha o PADX_HOST_PATH), e ele acha a
// pasta extension ao lado dele. a janela do instalador não é modal: a chamada volta logo depois de abri-la
// → { path }
var PAD_INSTALLER_NAME = 'INSTALAR O PADEIRO.jsx';

PADX.runInstaller = function () {
	var file = new File(new Folder(PADX_HOST_PATH).parent.parent.fsName + '/' + PAD_INSTALLER_NAME);

	if (!file.exists) throw new Error('#PAD_119 - instalador: ' + PAD_INSTALLER_NAME + ' não foi encontrado na pasta do padeiro (' + padDisplayPath(file.fsName) + ')');

	$.evalFile(file);

	return { path: padDisplayPath(file.fsName) };
};

// Lista de produções (nome, pasta de templates e ícone).
PADX.productions = function () {
	var configFile = padConfigFile();
	var list;
	var error = null;

	if (!configFile) return { configPath: padDisplayPath(padSharedConfigPath()), shared: false, stamp: 0, productions: [], error: padNoSharedListError() };

	try {
		padConfigData();
	} catch (err) {
		error = configFile.exists ? err.message : 'arquivo de produções não encontrado';
	}

	list = padLerSecao('producoes'); // na ordem do arquivo (o editor arrasta para reordenar)

	var productions = [];

	for (var i = 0; i < list.length; i++) {
		productions.push({
			name: list[i].name,
			templatesPath: list[i].templatesPath, // o da equipe (o editor da configuração edita este)
			path: list[i].templatesPath,
			ignored: padIsLocalPath(list[i].templatesPath), // caminho deste computador: fora do painel (cada um cria a sua)
			icon: list[i].icon || null // literal de string binária (PNG); decodificado no painel
		});
	}

	return {
		configPath: configFile.fsName,
		shared: true,
		stamp: configFile.exists ? configFile.modified.getTime() : 0,
		productions: productions,
		localProductions: padProducoesDesteComputador(), // as produções deste computador (configuração > templates)
		localMode: padLocalMode(), // no modo local, o painel mostra só as deste computador
		lists: padLerSecao('listaDosTemplates'), // quantos recentes e quantos dias de novos (neste computador)
		log: padLerSecao('registroDeUso'),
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
		personalizadas: PADX.prefsPersonalizadas(),
		localMode: padLocalMode(),
		localForced: padLocalForced(),
		fromCopy: padConfigIsCopy(),
		error: error
	};
};

/*

---------------------------------------------------------------
> registro de uso dos preenchimentos
---------------------------------------------------------------

O da equipe é a seção registroDeUso da tabela de seções ('LOG' no O_PADEIRO_GLOBAL_config.json), editável no painel
de produções: 'webhook' (envia o registro para a URL), 'csv' (uma linha em 'O_PADEIRO_log.csv', na pasta de
templates da produção usada), 'csvEquipe' (ao lado da configuração da equipe; antes 'csvGlobal') ou 'off' (nenhum registro). Sem 'LOG' no
arquivo: o modo webhook sem endereço (nada é enviado; o endereço fica só na configuração da equipe). Neste computador, registroDeUsoLigado desliga só aqui.

*/

var PAD_LOG_FILE_NAME = 'O_PADEIRO_log.csv';
// colunas do CSV (o webhook recebe também atracao, quadro, o_que_e, pasta, output e versao_padeiro)
var PAD_LOG_COLUMNS = ['data', 'producao', 'template', 'quantidade', 'user', 'work_station', 'caminho'];

function padCsvValue(value) {
	return '"' + String(value == null ? '' : value).replace(/"/g, '""') + '"';
}

// Pasta de templates de uma produção da lista (onde fica o CSV do log).
function padProductionFolder(name) {
	if (!name) return null;

	var list = padLerSecao('producoes');

	for (var i = 0; i < list.length; i++) {
		if (list[i].name == name && !padIsLocalPath(list[i].templatesPath)) return new Folder(padPath(list[i].templatesPath));
	}

	// as produções deste computador (configuração > templates)
	var desteComputador = padProducoesDesteComputador();

	for (var p = 0; p < desteComputador.length; p++) {
		if (desteComputador[p].name == name) return new Folder(padPath(desteComputador[p].path));
	}

	return null;
}

// Acrescenta linhas ao CSV de uma pasta (um arquivo só por produção). Devolve false se não conseguiu gravar.
function padAppendCsv(folderPath, lines) {
	var folder = new Folder(folderPath);

	if (!folder.exists) return false;

	var file = new File(folder.fsName + '/' + PAD_LOG_FILE_NAME);
	var isNew = !file.exists;

	file.encoding = 'UTF-8';
	file.lineFeed = 'Unix';

	// aberto no Excel (bloqueado) ou rede fora: fica para a próxima
	if (!file.open('a')) return false;

	// arquivo novo: BOM (o Excel reconhece os acentos) e o cabeçalho; ';' é o separador do Excel em pt-BR
	var ok = isNew ? file.write('\uFEFF' + PAD_LOG_COLUMNS.join(';') + '\n') : true;

	ok = ok && file.write(lines.join('\n') + '\n');
	file.close();

	return ok !== false;
}

// Linhas que não puderam ser gravadas, guardadas na máquina até a próxima vez: [{ folder, line }]
function padPendingLogFile() {
	return new File(scriptPreferencesPath + '/log_pendente.json');
}

function padWriteLog(record) {
	var settings = padLerSecao('registroDeUso');

	if (settings.mode == 'off' || !padLerSecao('registroDeUsoLigado')) return; // desligado pela equipe ou neste computador
	var local = padLocalMode();

	if (settings.mode == 'webhook') return local ? null : sendToWebhookWithCurl(record, settings.webhook);

	// CSV da equipe: ao lado da lista de produções (na rede); por produção: na pasta de templates dela
	var config = local ? new File(padSharedConfigPath()) : padConfigFile();
	var folder = settings.mode == 'csvEquipe' ? (config && (local || config.exists) ? config.parent : null) : padProductionFolder(record.producao);
	var line = [];

	for (var c = 0; c < PAD_LOG_COLUMNS.length; c++) line.push(padCsvValue(record[PAD_LOG_COLUMNS[c]]));

	var pendingFile = padPendingLogFile();
	var pending = [];

	if (pendingFile.exists) {
		try {
			pending = JSON.parse(readFileContent(pendingFile)) || [];
		} catch (err) { }
	}

	if (folder) pending.push({ folder: folder.fsName, line: line.join(';') });

	// modo local: nada na rede; as linhas esperam a volta (gravadas no próximo preenchimento fora dele)
	if (local) {
		if (pending.length) saveTextFile(JSON.stringify(pending), pendingFile.fsName);

		return;
	}

	// agrupa por pasta, mantendo a ordem; o que não puder ser gravado continua pendente
	var folders = [];
	var lines = {};
	var left = [];

	for (var i = 0; i < pending.length; i++) {
		if (!lines[pending[i].folder]) {
			lines[pending[i].folder] = [];
			folders.push(pending[i].folder);
		}

		lines[pending[i].folder].push(pending[i].line);
	}

	for (var f = 0; f < folders.length; f++) {
		if (padAppendCsv(folders[f], lines[folders[f]])) continue;

		for (var l = 0; l < lines[folders[f]].length; l++) left.push({ folder: folders[f], line: lines[folders[f]][l] });
	}

	if (left.length) saveTextFile(JSON.stringify(left), pendingFile.fsName);
	else if (pendingFile.exists) pendingFile.remove();
}

// Produção escolhida no rodapé do painel de templates, gravada em 'selected_production.json'.
PADX.selectedProduction = function () {
	var file = new File(scriptPreferencesPath + '/selected_production.json');
	var list = padConfigFile();
	var stamp = list && list.exists ? list.modified.getTime() : 0; // a lista mudou (editor, script ou outra pessoa)?
	var name = null;

	if (file.exists) {
		try {
			name = JSON.parse(readFileContent(file)).name || null;
		} catch (err) { }
	}

	return { name: name, stamp: stamp };
};

// Grava a produção escolhida (o painel de templates escolhe; os outros painéis e o registro de uso leem).
PADX.setProduction = function (a) {
	saveTextFile(JSON.stringify({ name: a.name }), scriptPreferencesPath + '/selected_production.json');

	return { name: a.name };
};

// Fixados e recentes dos templates: preferência de cada máquina, num arquivo da pasta temp deste computador
// ({ "<produção>": { favorites: [uri], recents: [uri], renderPresets: { uri: preset } } }), com o
// último preset de render usado em cada um. A lista de produções é que é compartilhada.
function padTemplateListsFile() {
	return new File(tempPath + '/template_lists.json');
}

function padReadTemplateLists() {
	var file = padTemplateListsFile();

	if (!file.exists) return {};

	try {
		var data = JSON.parse(readFileContent(file));

		return data && typeof data == 'object' ? data : {};
	} catch (err) {
		return {};
	}
}

// a: { production }
PADX.templateLists = function (a) {
	var item = padReadTemplateLists()[a.production] || {};

	return { favorites: item.favorites || [], recents: item.recents || [], renderPresets: item.renderPresets || {} };
};

// a: { production, favorites, recents, renderPresets }
PADX.saveTemplateLists = function (a) {
	var all = padReadTemplateLists();

	all[a.production] = { favorites: a.favorites || [], recents: a.recents || [], renderPresets: a.renderPresets || {} };
	saveTextFile(JSON.stringify(all, null, '\t'), padTemplateListsFile().fsName);

	return { ok: true };
};

// Cópia da última árvore de templates lida de cada produção (pasta temp deste computador): a janela de templates
// mostra a lista na hora ao abrir e relê a pasta em segundo plano. A árvore vai e volta como texto
// (JSON feito pelo painel), sem passar pelo JSON do ExtendScript, que é lento com listas grandes.
function padTreeCacheFile(production) {
	var folder = new Folder(tempPath + '/template_trees');

	if (!folder.exists) folder.create();

	return new File(folder.fsName + '/' + String(production).replace(/[\\\/:*?"<>|]+/g, '_') + '.json');
}

// a: { production } → { text } ('' sem cópia)
PADX.templateTreeCache = function (a) {
	var file = padTreeCacheFile(a.production);

	return { text: file.exists ? readFileContent(file) : '' };
};

// a: { production, text }
PADX.saveTemplateTreeCache = function (a) {
	saveTextFile(String(a.text || ''), padTreeCacheFile(a.production).fsName);

	return { ok: true };
};

PADX.openFolder = function (a) {
	var folder = new Folder(padMountedPath(padPath(a.path))); // no volume montado (VFX-1…); monta o share se preciso

	if (!folder.exists) throw new Error('#PAD_009 - pasta não encontrada: ' + folder.fsName);

	openFolder(folder.fsName);

	return true;
};

/*

---------------------------------------------------------------
> templates
---------------------------------------------------------------

*/

// A atração gravada no '_config.json' do template ('' sem config ou sem atração): o Preencher templates da janela
// PROMeiro filtra a lista por ela (#65)
function padTemplateAtracao(projectFile) {
	var config = padTemplateFiles(projectFile).config;

	if (!config.exists) return '';

	try {
		var cfg = JSON.parse(readFileContent(config));

		return (cfg.atracao && String(cfg.atracao.name || '')) || '';
	} catch (err) {
		return '';
	}
}

// Lista UMA pasta (sem descer nas subpastas), na ordem do sistema: { exists, path, name, entries }.
// O painel percorre a árvore pasta a pasta, em chamadas curtas, para o After Effects não ficar
// ocupado por muito tempo de uma vez (o painel continua animando e mostra o andamento).
// a: { path } (caminho de uma produção, normalizado aqui) ou { uri } (subpasta já listada)
PADX.listDir = function (a) {
	var path = a.uri ? a.uri : padPath(a.path);
	var folder = new Folder(path);

	if (!folder.exists) return { exists: false, path: padDisplayPath(path), name: '', entries: [] };

	var items = folder.getFiles();
	var entries = [];

	for (var i = 0; i < items.length; i++) {
		var name = items[i].displayName;

		if (items[i] instanceof Folder) {
			if (padIsJunkFolder(name)) continue; // autosave e logs ficam fora da lista

			entries.push({ type: 'folder', name: name, uri: items[i].absoluteURI });
		} else if (PADX_TEMPLATE_EXT.indexOf(getFileExt(name)) >= 0) {
			// a data de criação (os 'novos' da lista: os dos últimos 15 dias); sem ela, a última modificação
			var created = 0;

			try {
				created = (items[i].created || items[i].modified).getTime();
			} catch (err) { }

			entries.push({ type: 'item', name: name, uri: items[i].absoluteURI, fsName: items[i].fsName, created: created, atracao: padTemplateAtracao(items[i]) });
		}
	}

	return { exists: true, path: padDisplayPath(path), name: folder.displayName, entries: entries };
};

// A pasta de templates está num volume da rede que dá para montar? (macOS: /Volumes/<share>/…). a: { path }
// → { mountable, volume }
PADX.mountInfo = function (a) {
	var path = padPath(a.path) || String(a.path || '');
	var m = /^\/Volumes\/([^\/]+?)(?:-[1-5])?\//.exec(path);

	return { mountable: appOs == 'Mac' && !!m, volume: m ? m[1] : '' };
};

// Os servidores que uma ação vai precisar montar (os caminhos em /Volumes fora dos volumes montados), sem montar nem
// testar nada: o painel testa eles pelo Node (sem travar o After) e avisa os que não responderam (servidorFora).
// no modo local (ligado à mão) e no Windows, nenhum. a: { paths } → { servidores: [{ servidor, share }] }
PADX.servidoresParaMontar = function (a) {
	var paths = a && a.paths instanceof Array ? a.paths : [];
	var out = [];
	var seen = {};

	if (appOs != 'Mac' || padLocalForced()) return { servidores: out };

	for (var i = 0; i < paths.length; i++) {
		var path = padPath(paths[i]) || String(paths[i] || '');
		var where = psServidorDoCaminho(path, '', '');

		if (!where || seen[psServidorKey(where.server)] || psMountedSharePath(where.server, where.share)) continue;

		seen[psServidorKey(where.server)] = true;
		out.push({ servidor: where.server, share: where.share });
	}

	return { servidores: out };
};

// O painel testou os servidores pelo Node: os que não responderam não são montados (nem testados de novo pelo host)
// por uns minutos; os que responderam, montam sem o teste do host. a: { servidores: [fora], ok: [responderam] }
PADX.servidorFora = function (a) {
	var fora = a && a.servidores instanceof Array ? a.servidores : [];
	var ok = a && a.ok instanceof Array ? a.ok : [];
	var i;

	for (i = 0; i < fora.length; i++) psMarcarServidor(fora[i], false);
	for (i = 0; i < ok.length; i++) psMarcarServidor(ok[i], true);

	return { ok: true };
};

// Monta o share da pasta (quem abre a janela de templates pediu: é um clique). a: { path } → { mounted }
PADX.mountPath = function (a) {
	var path = padMountedPath(padPath(a.path) || String(a.path || ''));

	return { mounted: new Folder(path).exists };
};

// Preview, configuração e dicas de um template.
PADX.templateInfo = function (a) {
	var projectFile = new File(a.uri);

	if (!projectFile.exists) throw new Error('#PAD_018 - arquivo do template não encontrado');

	var files = padTemplateFiles(projectFile);
	var info = {
		uri: projectFile.absoluteURI,
		name: deleteFileExt(projectFile.displayName),
		folder: Folder.decode(projectFile.parent.fsName),
		preview: files.preview.exists ? files.preview.fsName : null,
		video: null,
		hasConfig: files.config.exists,
		hasScript: files.script.exists,
		hasInputLayers: false,
		defaults: defaultTemplateConfigObj,
		config: null,
		configError: null
	};

	for (var v = 0; v < files.videos.length; v++) {
		if (files.videos[v].exists) {
			info.video = files.videos[v].fsName;
			break;
		}
	}

	if (files.config.exists) {
		try {
			info.config = padReadTemplateConfig(files.config);
			info.hasInputLayers = info.config.inputLayers != null;
		} catch (err) {
			info.configError = '#PAD_017 - esse template não tem um arquivo de configuração válido!';
		}
	}

	return info;
};

// Caminho no formato do sistema atual (rede Windows / macOS), como o criador de templates grava.
PADX.normalizePath = function (a) {
	return { path: padNoVolumeSuffix(padPath(a.path)) };
};

// Grava o '_config.json' do template (cria o arquivo se ele ainda não existir).
// a: { uri, config }
PADX.saveTemplateConfig = function (a) {
	var projectFile = new File(a.uri);

	if (!projectFile.exists) throw new Error('#PAD_018 - arquivo do template não encontrado');

	var cfg = a.config;
	var cases = ['upperCase', 'lowerCase', 'titleCase', 'freeCase'];

	if (!cfg || typeof cfg !== 'object') throw new Error('#PAD_044 - configuração inválida');
	if (!cfg.atracao || String(cfg.atracao.name || '').trim() == '') throw new Error('#PAD_044 - escolha a atração do template');
	if (String(cfg.configName).trim() == '') throw new Error('#PAD_044 - preencha o que é');
	if (String(cfg.compName).trim() == '') throw new Error('#PAD_044 - preencha o nome da comp principal');
	if (cases.indexOf(cfg.textCase) < 0) throw new Error('#PAD_044 - tipo de caixa de texto inválido: ' + cfg.textCase);
	if (typeof cfg.refTime !== 'number' || isNaN(cfg.refTime) || cfg.refTime < 0) throw new Error('#PAD_044 - tempo de referência inválido');
	if (!(cfg.inputLayers instanceof Array)) throw new Error('#PAD_044 - lista de layers inválida');
	if (!(cfg.outputPath instanceof Array) || cfg.outputPath.length == 0) throw new Error('#PAD_044 - informe ao menos uma pasta de output');
	for (var cp = 0; cp < cfg.outputPath.length; cp++) cfg.outputPath[cp] = padCleanSpaces(cfg.outputPath[cp]); // sem espaços a mais

	for (var l = 0; l < cfg.inputLayers.length; l++) {
		var layer = cfg.inputLayers[l];

		if (typeof layer.layerIndex !== 'number' || layer.layerIndex < 1) throw new Error('#PAD_044 - índice de layer inválido no campo ' + (l + 1));
		if (layer.method != 'textContent' && layer.method != 'layerName') throw new Error('#PAD_044 - método inválido no campo ' + (l + 1));
	}

	// efeito de variações é opcional
	if (cfg.inputFx == null) {
		delete cfg.inputFx;
	} else if (!(cfg.inputFx.options instanceof Array) || cfg.inputFx.options.length == 0 || String(cfg.inputFx.fxName).trim() == '') {
		throw new Error('#PAD_044 - efeito de variações incompleto');
	} else if (cfg.inputFx.kind == 'checkbox' && cfg.inputFx.options.length > 2) {
		throw new Error('#PAD_044 - efeito de variações: um checkbox tem só 2 opções (desligado e ligado)');
	}

	var configFile = padTemplateFiles(projectFile).config;

	try {
		saveTextFile(JSON.stringify(cfg, null, '\t'), configFile.fsName);

		// confere o que foi gravado
		JSON.parse(readFileContent(new File(configFile.fsName)));
	} catch (err) {
		throw new Error('#PAD_045 - não foi possível gravar o arquivo de configuração: ' + err.message);
	}

	return { path: configFile.fsName };
};

/*

---------------------------------------------------------------
> fontes do template
---------------------------------------------------------------

O criador de templates copia as fontes do projeto para '<pasta do template>/FONTS'. Antes de importar,
o painel confere quais desses arquivos não estão instalados: sem isso o After Effects abre a janela
"Resolve Fonts" e troca as fontes pela padrão.

*/

// Pastas onde o sistema guarda as fontes instaladas.
function padSystemFontFolders() {
	if (appOs == 'Win') {
		var folders = [Folder.decode($.getenv('WINDIR') || 'C:/Windows') + '/Fonts'];
		var local = $.getenv('LOCALAPPDATA');

		if (local) folders.push(Folder.decode(local) + '/Microsoft/Windows/Fonts');

		return folders;
	}

	return ['~/Library/Fonts', '/Library/Fonts', '/System/Library/Fonts', '/System/Library/Fonts/Supplemental', '/Network/Library/Fonts'];
}

// Nomes (em minúsculas) dos arquivos de fonte instalados: pastas do sistema e, no After Effects 24+,
// o arquivo de cada fonte que o próprio After Effects conhece (inclui gerenciadores de fontes).
function padInstalledFontFiles() {
	var names = {};
	var folders = padSystemFontFolders();

	for (var f = 0; f < folders.length; f++) {
		var folder = new Folder(folders[f]);

		if (!folder.exists) continue;

		var files = folder.getFiles();

		for (var i = 0; i < files.length; i++) {
			if (files[i] instanceof File) names[File.decode(files[i].name).toLowerCase()] = true;
		}
	}

	try {
		var groups = app.fonts.allFonts;

		for (var g = 0; g < groups.length; g++) {
			for (var k = 0; k < groups[g].length; k++) {
				var font = groups[g][k];
				var location = '';

				try {
					if (font.isSubstitute) continue;
					location = font.location;
				} catch (err) { }

				if (location) names[File.decode(new File(location).name).toLowerCase()] = true;

				// o Adobe Fonts guarda os arquivos com nomes embaralhados, numa pasta escondida: vale o nome da fonte
				// (PostScript, e a família + o estilo), que é como o arquivo do template costuma se chamar
				try {
					names['#' + padFontKey(font.postScriptName)] = true;
					names['#' + padFontKey(font.familyName + font.styleName)] = true;
				} catch (err) { }
			}
		}
	} catch (err) { } // After Effects antes da versão 24 não tem app.fonts

	return names;
}

// O nome de uma fonte para comparar: só letras e números, em minúsculas (MyriadPro-Regular → myriadproregular)
function padFontKey(name) {
	return String(name || '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

// A fonte do arquivo está instalada? pelo nome do arquivo (pastas do sistema) ou, sem ele, pelo nome da fonte:
// o arquivo do template (MyriadPro-Regular.otf) com a fonte do Adobe Fonts ativa (MyriadPro-Regular)
function padFontFileInstalled(installed, fileName) {
	if (installed[fileName.toLowerCase()]) return true;

	var base = padFontKey(fileName.replace(/\.[^.]+$/, ''));

	return !!base && !!installed['#' + base];
}

function padTemplateFontsFolder(uri) {
	return new Folder(new File(uri).parent.fsName + '/FONTS');
}

// Fontes da pasta FONTS do template que não estão instaladas. a: { uri }
PADX.templateFonts = function (a) {
	var projectFile = new File(a.uri);

	if (!projectFile.exists) throw new Error('#PAD_018 - arquivo do template não encontrado');

	var folder = padTemplateFontsFolder(a.uri);

	if (!folder.exists) return { hasFolder: false, total: 0, missing: [] };

	var files = getFontFiles(folder, []);
	var installed = padInstalledFontFiles();
	var missing = [];

	for (var i = 0; i < files.length; i++) {
		var name = File.decode(files[i].name);

		if (!padFontFileInstalled(installed, name)) missing.push(name);
	}

	return { hasFolder: true, total: files.length, missing: missing };
};

// Instala as fontes da pasta FONTS do template e confere de novo. a: { uri }
PADX.installTemplateFonts = function (a) {
	var folder = padTemplateFontsFolder(a.uri);

	if (!folder.exists) throw new Error('#PAD_006 - a pasta de fontes não foi localizada...');

	var res = installFonts(folder.fsName); // Windows ou macOS, sem janelas

	return { messages: res.errors.length ? ['não foi possível instalar: ' + res.errors.join(', ')] : [], data: PADX.templateFonts(a) };
};

// Importa o projeto do template. 'quiet': a pessoa já sabe das fontes faltando, então a janela
// "Resolve Fonts" (e outros avisos da importação) não aparece.
function padImportProject(projectFile, quiet) {
	if (quiet) app.beginSuppressDialogs();

	try {
		app.project.importFile(new ImportOptions(projectFile));
	} finally {
		if (quiet) app.endSuppressDialogs(false);
	}
}

// Importa o template para o projeto (duplo clique na lista) e organiza só o que entrou, como o preenchimento: as
// pastas e os itens que já estavam no projeto ficam como estavam. a: { uri, quiet }
PADX.importTemplate = function (a) {
	var projectFile = new File(a.uri);

	if (!projectFile.exists) throw new Error('#PAD_018 - arquivo do template não encontrado');

	var snapshot = padProjectSnapshot();

	padGroup('Importar Template', function () {
		padImportProject(projectFile, a.quiet);
		padOrganizeNewItems(snapshot);

		padRegisterTemplateUse({ name: decodeURI(projectFile.parent.name), path: decodeURI(projectFile.path) });
	});

	return { name: projectFile.displayName };
};

/*

---------------------------------------------------------------
> preenchimento
---------------------------------------------------------------

*/

// A letra e o acento num caractere só (E + ´ → É): o texto que chega com o acento separado (NFD) é desenhado com o
// acento na fonte padrão (Myriad) quando a fonte do template não tem o acento solto. o painel já manda junto
// (normalize); aqui vale para o que vem de outros lugares (scripts). só as letras do português e do espanhol. a tabela
// mora na regra do renomear (regras/regra-do-renomear.js), que o arquivista também usa
function padComposeAccents(text) {
	return PAD_REGRA_DO_RENOMEAR.composeAccents(text);
}

// Os presets de render de um item da fila (os templates de output module do After), sem os _HIDDEN (os internos do
// After): a mesma lista no fillBegin e no renderPresets (regras/preset-de-render.js).
function padRenderTemplates(rqItem) {
	var all = rqItem.outputModule(1).templates;
	var list = [];

	for (var t = 0; t < all.length; t++) list.push(String(all[t]));

	return PAD_PRESET_DE_RENDER.withoutHidden(list);
}

// Os presets de render deste After, antes de preencher (o seletor do rodapé do painel de templates) e na configuração
// (os presets d'O FORNO). A lista só existe num item da fila: com a fila de render com algum item, lê dele, sem mexer
// em nada; vazia, uma comp de passagem entra na fila, a lista é lida e as duas saem (no mesmo grupo de desfazer).
// → { renderTemplates: [nome], preferredTemplate: o H.264 de 15 Mbps, final, preview: os dois d'O FORNO }
PADX.renderPresets = function () {
	var rq = app.project.renderQueue;
	var list = [];

	if (rq.numItems > 0) {
		list = padRenderTemplates(rq.item(1));
	} else {
		padGroup('O PADEIRO: ler os presets de render', function () {
			var temp = app.project.items.addComp('_padeiro', 16, 16, 1, 1, 1);

			try {
				var rqItem = rq.items.add(temp);

				try {
					list = padRenderTemplates(rqItem);
				} finally {
					rqItem.remove();
				}
			} finally {
				temp.remove();
			}
		});
	}

	var presets = padLerSecao('presetsDeRender');

	return { renderTemplates: list, preferredTemplate: padPreferredH264(list), 'final': presets['final'], preview: presets.preview };
};

// Passo 1: importa o template, prepara os itens a criar e lista os templates de render.
// a: { uri, text, quiet }
PADX.fillBegin = function (a) {
	var projectFile = new File(a.uri);
	var files = padTemplateFiles(projectFile);

	if (!projectFile.exists) throw new Error('#PAD_018 - arquivo do template não encontrado');
	if (!files.config.exists) throw new Error('#PAD_017 - esse template não tem arquivo de configuração');

	var templateData = padReadTemplateConfig(files.config);
	var text = padComposeAccents(String(a.text));

	// os tokens das pastas de output ({ano}, {mes}…): trocados aqui, valem para a fila, o abrir pasta e o _script.js
	if (templateData.outputPath instanceof Array) {
		for (var op = 0; op < templateData.outputPath.length; op++) templateData.outputPath[op] = padFillDateTokens(templateData.outputPath[op], templateData.atracao && templateData.atracao.name);
	}

	if (text.trim() == '') throw new Error('#PAD_046 - o texto de input está vazio');

	// Ajusta a caixa do texto
	if (templateData.textCase == 'upperCase') text = text.toUpperCase();
	if (templateData.textCase == 'lowerCase') text = text.toLowerCase();
	if (templateData.textCase == 'titleCase') text = text.toTitleCase();

	var inputTextArray = text.split(/[\n\r]{2,}/);
	var snapshot = padProjectSnapshot(); // para o "voltar e desfazer" da fila de render (PADX.fillUndo)

	return padGroup('O PADEIRO: importar template', function () {
		// as configurações do projeto da PROMO, só num projeto novo (vazio): num projeto que já tem coisa (em 16 ou
		// 32 bits, com outra engine de expressão), nada muda
		if (snapshot.items.length == 0) {
			app.project.bitsPerChannel = 8;
			app.project.expressionEngine = 'javascript-1.0';
			app.project.linearBlending = true;
			app.project.timeDisplayType = TimeDisplayType.TIMECODE;
		}

		// Importação do arquivo de projeto
		padImportProject(projectFile, a.quiet);

		// os itens que esta importação trouxe (os que não estavam no projeto antes)
		var imported = padNewItems(snapshot);

		// Busca a comp principal só entre eles: uma comp TEMPLATE de mesmo nome que já estava no projeto (de outra
		// rodada, de outro template) não é a deste template
		var templateComp = null;

		for (var i = 0; i < imported.length; i++) {
			var comp = imported[i];

			if (!(comp instanceof CompItem)) continue;
			if (!comp.comment.match(/^TEMPLATE/)) continue;
			if (comp.name != templateData.compName) continue;

			templateComp = comp;
			break;
		}

		if (!templateComp) {
			// o que esta importação trouxe sai: o projeto fica como estava
			padRemoveItems(imported);
			throw new Error('#PAD_145 - comp "' + templateData.compName + '" (etiqueta TEMPLATE) não encontrada no template');
		}

		// as comps do template com o nome de uma comp que já estava no projeto ganham _2, _3… (e as expressões do
		// template que as citam em comp("…") passam a citar o nome novo): senão leriam a comp antiga
		// no prefixo 'ignore', a comp principal fica com o nome: o script externo do template a procura pelo compName
		padRenameRepeatedComps(imported, String(templateData.prefix || '').match(/ignore/i) ? templateComp : null);

		// a lista dos presets de render (sem os _HIDDEN): só existe num item da fila
		var renderList = [];
		var rqItem = app.project.renderQueue.items.add(templateComp);

		try {
			renderList = padRenderTemplates(rqItem);
		} finally {
			rqItem.remove();
		}

		var suffixArray = templateData.inputFx != null ? templateData.inputFx.options : [''];
		var ignore = !!String(templateData.prefix || '').match(/ignore/i);
		var jobs = [];

		if (ignore) {
			// Templates com prefixo 'ignore' não são processados (podem ser manipulados por um script externo)
			jobs.push({ n: 0, f: 0, label: templateComp.name });
		} else {
			for (var n = 0; n < inputTextArray.length; n++) {
				for (var f = 0; f < suffixArray.length; f++) {
					jobs.push({ n: n, f: f, label: inputTextArray[n].split(/[\n\r]+/).join(' / ') + (suffixArray[f] ? ' · ' + suffixArray[f] : '') });
				}
			}
		}

		PADX_run = {
			production: PADX.selectedProduction().name, // a produção do template (só dá para preencher os da produção escolhida)
			projectFile: projectFile,
			files: files,
			templateData: templateData,
			templateComp: templateComp,
			inputTextArray: inputTextArray,
			suffixArray: suffixArray,
			ignore: ignore,
			jobs: jobs,
			newComps: [],
			newOutputs: [],
			renderTemplates: renderList,
			snapshot: snapshot,
			// as precomps que leem a comp principal pelo nome (ou que têm uma dessas dentro): cada versão ganha as suas
			precompsDaVersao: ignore ? [] : padPrecompsReadingMain(templateComp),
			count: 0
		};

		// Compatibilidade com scripts externos de template ('_script.js')
		$.global.templateData = templateData;
		$.global.inputTextArray = inputTextArray;
		$.global.newCompsArray = PADX_run.newComps;
		$.global.newOutputsArray = PADX_run.newOutputs;
		padNoteCreatedItems(PADX_run);

		return { total: jobs.length, jobs: jobs, templateName: projectFile.displayName };
	});
};

// Tira do projeto os itens da lista: primeiro os que não são pasta, depois as pastas (o After apaga a pasta com o que
// tem dentro; um item que já saiu com a pasta é pulado)
function padRemoveItems(items) {
	var i;

	for (i = items.length - 1; i >= 0; i--) {
		if (items[i] instanceof FolderItem) continue;

		try {
			items[i].remove();
		} catch (err) { }
	}

	for (i = items.length - 1; i >= 0; i--) {
		if (!(items[i] instanceof FolderItem)) continue;

		try {
			items[i].remove();
		} catch (err) { }
	}
}

// Os itens que entraram no projeto depois do retrato 'snapshot' (padProjectSnapshot) → [item]
function padNewItems(snapshot) {
	var out = [];

	for (var i = 1; i <= app.project.numItems; i++) {
		var item = app.project.item(i);

		if (!snapshot.ids[item.id]) out.push(item);
	}

	return out;
}

// Cada propriedade com expressão dentro de 'group' (uma layer: a transformação, os efeitos, as máscaras, o texto…),
// em qualquer profundidade: fn(propriedade, expressão)
function padEachExpressionIn(group, fn) {
	for (var i = 1; i <= group.numProperties; i++) {
		var prop = null;

		try {
			prop = group.property(i);
		} catch (err) { }

		if (!prop) continue;

		if (prop.propertyType != PropertyType.PROPERTY) {
			padEachExpressionIn(prop, fn);
			continue;
		}

		var text = '';

		try {
			if (prop.canSetExpression) text = prop.expression;
		} catch (err) { }

		if (text) fn(prop, text);
	}
}

// Cada propriedade com expressão das layers de 'comp': fn(propriedade, expressão)
function padEachExpression(comp, fn) {
	for (var l = 1; l <= comp.numLayers; l++) padEachExpressionIn(comp.layer(l), fn);
}

// Reescreve as expressões de 'comp' que citam comp("ANTIGO") para o nome novo, pelo mapa { ANTIGO: 'NOVO' }
// (regras/referencias-de-comp.js)
function padRewriteCompRefs(comp, map) {
	padEachExpression(comp, function (prop, text) {
		var out = PAD_REFERENCIAS_DE_COMP.rewrite(text, map);

		if (out === text) return;

		try {
			prop.expression = out;
		} catch (err) { }
	});
}

// Alguma expressão de 'comp' cita, em comp("…"), um dos nomes de 'names'?
function padCitesComps(comp, names) {
	var found = false;

	padEachExpression(comp, function (prop, text) {
		for (var n = 0; n < names.length && !found; n++) {
			if (PAD_REFERENCIAS_DE_COMP.cites(text, names[n])) found = true;
		}
	});

	return found;
}

// As comps importadas com o nome de uma comp que já estava no projeto ganham _2, _3… (padUniqueName), e as
// expressões de todas as comps importadas que citam esse nome passam a citar o novo. Assim comp("BG") de um template
// lê a "BG" dele, não a de outro template ou de outra rodada (o After lê a primeira comp do projeto com o nome).
// → { ANTIGO: 'NOVO' }
function padRenameRepeatedComps(imported, keep) {
	var mine = {};
	var before = {};
	var map = {};
	var renamed = false;
	var i;

	for (i = 0; i < imported.length; i++) mine[imported[i].id] = true;

	for (i = 1; i <= app.project.numItems; i++) {
		var old = app.project.item(i);

		if (old instanceof CompItem && !mine[old.id]) before[String(old.name).toUpperCase()] = true; // como o padUniqueName, sem a caixa
	}

	var taken = padFillTaken([]);

	for (i = 0; i < imported.length; i++) {
		var comp = imported[i];

		if (!(comp instanceof CompItem) || !before.hasOwnProperty(String(comp.name).toUpperCase())) continue;
		if (keep && comp.id == keep.id) continue;

		var name = comp.name;

		comp.name = padUniqueName(name, taken);
		if (!map.hasOwnProperty(name)) map[name] = comp.name;
		renamed = true;
	}

	if (renamed) {
		for (i = 0; i < imported.length; i++) {
			if (imported[i] instanceof CompItem) padRewriteCompRefs(imported[i], map);
		}
	}

	return map;
}

// A fonte da layer, se for uma comp (a precomp); senão null
function padLayerComp(layer) {
	var source = null;

	try {
		source = layer.source;
	} catch (err) { }

	return source instanceof CompItem ? source : null;
}

// As precomps da comp principal (a árvore inteira de precomps dentro dela) que precisam de uma por versão: as que
// leem a principal pelo nome em comp("…"), as que leem uma dessas pelo nome e as que têm uma dessas dentro. As outras
// continuam compartilhadas pelas versões. → [CompItem]
function padPrecompsReadingMain(main) {
	var tree = [];
	var seen = {};
	var queue = [main];

	seen[main.id] = true;

	while (queue.length) {
		var comp = queue.shift();

		for (var l = 1; l <= comp.numLayers; l++) {
			var pre = padLayerComp(comp.layer(l));

			if (!pre || seen[pre.id]) continue;

			seen[pre.id] = true;
			tree.push(pre);
			queue.push(pre);
		}
	}

	var needs = {};
	var names = [main.name];
	var out = [];
	var changed = true;

	while (changed) {
		changed = false;

		for (var t = 0; t < tree.length; t++) {
			var p = tree[t];

			if (needs[p.id]) continue;

			var inside = false;

			for (var k = 1; k <= p.numLayers && !inside; k++) {
				var src = padLayerComp(p.layer(k));

				if (src && needs[src.id]) inside = true;
			}

			if (inside || padCitesComps(p, names)) {
				needs[p.id] = true;
				names.push(p.name);
				out.push(p);
				changed = true;
			}
		}
	}

	return out;
}

// A versão ganha as suas precomps (as de 'precomps', padPrecompsReadingMain): cada uma duplicada com o nome
// "PRECOMP (VERSÃO)", as layers da versão e das precomps dela passam a usar as novas (replaceSource) e as expressões
// que citam a principal ou essas precomps passam a citar a versão e as dela. → [as precomps criadas]
function padSplitPrecomps(versao, main, precomps) {
	var map = {};
	var made = [];
	var byId = {};
	var i;

	map[main.name] = versao.name;

	if (precomps.length) {
		var taken = padFillTaken([]);

		for (i = 0; i < precomps.length; i++) {
			var pre = precomps[i];
			var dup = pre.duplicate();

			made.push(dup);
			dup.name = padUniqueName(pre.name + ' (' + versao.name + ')', taken);
			map[pre.name] = dup.name;
			byId[pre.id] = dup;
		}
	}

	var comps = [versao].concat(made);

	for (i = 0; i < comps.length; i++) {
		for (var l = 1; l <= comps[i].numLayers; l++) {
			var layer = comps[i].layer(l);
			var src = padLayerComp(layer);

			if (src && byId[src.id]) layer.replaceSource(byId[src.id], false); // as expressões, aqui embaixo
		}

		padRewriteCompRefs(comps[i], map);
	}

	return made;
}

// No fim do preenchimento: as precomps de antes (as que cada versão ganhou as suas) saem quando ninguém mais as usa
// (nenhuma layer e nenhuma expressão das comps que entraram na rodada). Elas leem a comp principal, que saiu.
function padRemoveUnusedPrecomps(precomps, snapshot) {
	var gone = {};
	var changed = true;

	while (changed) {
		changed = false;

		for (var i = 0; i < precomps.length; i++) {
			var pre = precomps[i];

			if (gone[pre.id]) continue;
			if (pre.usedIn.length > 0) continue;

			var cited = false;
			var news = padNewItems(snapshot);

			for (var n = 0; n < news.length && !cited; n++) {
				if (news[n] instanceof CompItem && news[n].id != pre.id && padCitesComps(news[n], [pre.name])) cited = true;
			}

			if (cited) continue;

			gone[pre.id] = true;
			pre.remove();
			changed = true;
		}
	}
}

// Organiza só os itens que entraram no projeto depois de 'snapshot': cada um vai para a pasta configurada (criada se
// faltar); as pastas e os itens que já estavam ficam como estavam. Saem só as pastas novas que ficaram vazias (a do
// .aep importado e as de dentro dele). O botão Organizar continua organizando tudo (organizeProject).
function padOrganizeNewItems(snapshot) {
	var items = padNewItems(snapshot);
	var only = {};

	for (var i = 0; i < items.length; i++) {
		if (!(items[i] instanceof FolderItem)) only[items[i].id] = true;
	}

	populateProjectFolders(only);

	var removed = true;

	while (removed) {
		removed = false;

		for (var f = app.project.numItems; f >= 1; f--) {
			var folder = app.project.item(f);

			if (folder instanceof FolderItem && folder.numItems == 0 && !snapshot.ids[folder.id]) {
				folder.remove();
				removed = true;
			}
		}
	}
}

// os nomes de comp que o projeto já tem, em maiúsculas (menos os ids de 'skip': a versão em criação e a comp do
// template, que sai no fim) → { NOME: true }
function padFillTaken(skip) {
	var taken = {};

	for (var i = 1; i <= app.project.numItems; i++) {
		var item = app.project.item(i);

		if (!(item instanceof CompItem)) continue;

		var skipIt = false;

		for (var s = 0; s < skip.length; s++) {
			if (item.id == skip[s]) skipIt = true;
		}

		if (!skipIt) taken[String(item.name).toUpperCase()] = true;
	}

	return taken;
}

// o nome sem repetir: livre, fica como está; tomado, ganha _2, _3… (o primeiro livre). Anota o nome em 'taken'.
// (sem nada do After: o teste em Node carrega só esta função)
function padUniqueName(name, taken) {
	var out = String(name);

	if (taken[out.toUpperCase()]) {
		var n = 2;

		while (taken[(out + '_' + n).toUpperCase()]) n++;

		out = out + '_' + n;
	}

	taken[out.toUpperCase()] = true;

	return out;
}

// Passo 2: cria e preenche uma comp (item 'index' de jobs).
PADX.fillStep = function (a) {
	var run = PADX_run;

	if (!run) throw new Error('#PAD_047 - nenhum preenchimento em andamento');

	var job = run.jobs[a.index];
	var templateData = run.templateData;
	var template = null;
	var made = [];

	return padGroup('O PADEIRO: preencher template', function () {
		try {
			if (run.ignore) {
				run.newComps.push(run.templateComp);
				run.templateComp.openInViewer();
				run.count++;
				padNoteCreatedItems(run);

				return { name: run.templateComp.name };
			}

			var inputText = run.inputTextArray[job.n];
			var inputLayerList = templateData.inputLayers;
			var infoArray = [inputText];

			// Comp duplicada que será editada
			template = run.templateComp.duplicate();

			if (templateData.separator != '') {
				// Pattern de separação de informações
				var sPattern = new RegExp(templateData.separator.replace(/\s/g, '\\s'), 'i');

				if (templateData.separator == '\n') sPattern = new RegExp('[\\n\\r]', 'i');

				infoArray = inputText.split(sPattern); // ex: título e subtítulo --> ['A.X.L', 'O CÃO ROBÔ']
			}

			// Define o valor do efeito
			if (templateData.inputFx != null) {
				template
					.layer(templateData.inputFx.layerIndex)
					.property('ADBE Effect Parade')
					.property(templateData.inputFx.fxName)
					.property(templateData.inputFx.optionIndex)
					.setValue(templateData.inputFx.kind == 'checkbox' ? job.f : job.f + 1); // checkbox: 0 desligado, 1 ligado; menu: 1, 2, 3…
			}

			// Preenche a informação nos layers editáveis
			for (var l = 0; l < inputLayerList.length; l++) {
				var inputLayer = template.layer(inputLayerList[l].layerIndex);

				// Desabilita o layer se o índice dele for maior que o número de informações
				if (l >= infoArray.length) {
					inputLayer.enabled = false;
					continue;
				}

				// campo vazio: o layer fica escondido (como no duplicar), não com o texto de exemplo do template
				if (infoArray[l].trim() == '') {
					inputLayer.enabled = false;
					continue;
				}

				// Conteúdo do layer (apenas layers de texto)
				if (inputLayerList[l].method == 'textContent') {
					if (!(inputLayer instanceof TextLayer)) continue;

					infoArray[l] = infoArray[l].trim();

					var textProp = inputLayer.property('ADBE Text Properties').property('ADBE Text Document');

					// com keyframes no texto, todos eles (cada um com o seu estilo): senão a versão volta ao texto do
					// template no keyframe seguinte
					if (textProp.numKeys > 0) {
						for (var k = 1; k <= textProp.numKeys; k++) {
							var keyDoc = textProp.keyValue(k);

							keyDoc.text = infoArray[l];
							textProp.setValueAtKey(k, keyDoc);
						}
					} else {
						var textDoc = textProp.value;

						textDoc.text = infoArray[l];
						textProp.setValue(textDoc);
					}
				}

				// Nome do layer (qualquer layer)
				if (inputLayerList[l].method == 'layerName') {
					inputLayer.name = infoArray[l].trim();
				}
			}

			var info = infoArray.join(' ').replace(/[\s\-]+/g, ' ');
			var suffix = run.suffixArray[job.f];

			// Define o nome da versão
			if (!overwriteCompName(template)) {
				// sem prefixo, o nome é só a informação (ex: 'JOAO BOSCO D')
				var prefix = String(templateData.prefix || '').replace(/^\s+|\s+$/g, '');

				template.name = ((prefix ? prefix + PAD_RENAME_SEPARATOR : '') + [info, suffix].join(' ')).toUpperCase().replaceSpecialCharacters(); // --> 'RDP - JOAO BOSCO D'
			}

			// nome repetido (com uma comp do projeto ou uma versão dos passos anteriores): ganha _2, _3…
			// a lista sai do projeto a cada passo, então já conta as versões criadas antes nesta fila
			template.name = padUniqueName(template.name, padFillTaken([template.id, run.templateComp.id]));

			// as precomps que leem a principal pelo nome: a versão ganha as suas, lendo a versão
			made = padSplitPrecomps(template, run.templateComp, run.precompsDaVersao || []);

			template.openInViewer(); // Abre a composição preenchida
			template.time = templateData.refTime; // move a agulha da timeline para o tempo de referência
			template.comment = PAD_ORGANIZE.autoComment; // etiqueta de render (configuração > organizar)

			run.newComps.push(template);
			run.count++;
			padNoteCreatedItems(run);

			return { name: template.name };
		} catch (err) {
			// não deixa uma comp pela metade no projeto
			try {
				for (var m = 0; m < made.length; m++) made[m].remove();
				if (template) template.remove();
			} catch (e) { }

			throw err;
		}
	});
};

// Passo 3: remove o template original, organiza o projeto, registra o log e os metadados.
PADX.fillFinish = function () {
	var run = PADX_run;

	if (!run) throw new Error('#PAD_047 - nenhum preenchimento em andamento');

	var warnings = [];

	padGroup('O PADEIRO: organizar projeto', function () {
		// Remove o template original caso o prefixo não seja 'ignore'
		if (!run.ignore) {
			try {
				run.templateComp.remove();
			} catch (err) { }

			// as precomps que cada versão ganhou: as de antes, sem uso, saem com a principal
			try {
				padRemoveUnusedPrecomps(run.precompsDaVersao || [], run.snapshot);
			} catch (err) { }
		}

		// Define a pasta de importação padrão do projeto
		try {
			app.project.setDefaultImportFolder(new Folder(padMountedPath(padPath(run.templateData.importPath)))); // no volume montado (VFX-1…)
		} catch (err) { }

		// Organização: só os itens desta rodada (as pastas e os itens que já estavam ficam como estavam)
		padOrganizeNewItems(run.snapshot);
		padNoteCreatedItems(run);

		// os dados do padeiro: o template (as fontes saem da pasta dele), a produção e o que faltar
		try {
			padRegisterTemplateUse({ name: run.templateData.configName || decodeURI(run.projectFile.parent.name), path: decodeURI(run.projectFile.path), producao: run.production || '', output: (run.templateData.outputPath || [])[0] });
		} catch (err) {
			warnings.push('metadados: ' + err.message);
		}
	});

	// Registro de dados (log), como a lista de produções define — falha silenciosa: não pode atrapalhar o trabalho
	try {
		var dt = new Date();
		var pad2 = function (n) {
			return n < 10 ? '0' + n : String(n);
		};

		// os dados do projeto (O PROJETISTA) vão junto: o template e a produção não ficam mais no arquivo, só aqui
		var meta = {};

		try {
			meta = padMetaRead();
		} catch (err) { }

		padWriteLog({
			producao: run.production || '',
			template: run.templateData.configName,
			quantidade: run.count,
			user: system.userName,
			work_station: system.machineName.replaceSpecialCharacters(),
			data: [dt.getFullYear(), pad2(dt.getMonth() + 1), pad2(dt.getDate())].join('-') + ' ' + pad2(dt.getHours()) + ':' + pad2(dt.getMinutes()),
			caminho: run.projectFile.fsName,
			// só no webhook (o CSV continua com as colunas de PAD_LOG_COLUMNS)
			// a atração do template (escolhida da lista de atrações do cadastro): a mesma da tabela atracoes
			atracao: (run.templateData.atracao && run.templateData.atracao.name) || meta.atracao || '',
			quadro: meta.quadro || '',
			o_que_e: meta.oQueE || '',
			pasta: meta.pasta || '',
			output: meta.output || (run.templateData.outputPath || [])[0] || '',
			versao_padeiro: PADX_VERSION
		});
	} catch (err) { }

	return {
		count: run.count,
		renderTemplates: run.renderTemplates,
		preferredTemplate: padPreferredH264(run.renderTemplates), // padrão sem preset lembrado (regras/preset-de-render.js)
		outputPath: padDisplayPaths(run.templateData.outputPath),
		warnings: warnings
	};
};

// Como o projeto estava antes de preencher: cada item (o id, o nome, se é pasta e a pasta onde estava), as
// configurações que o preenchimento muda e os metadados. → para o padFillUndo
function padProjectSnapshot() {
	var p = app.project;
	var items = [];
	var ids = {};

	for (var i = 1; i <= p.numItems; i++) {
		var it = p.item(i);
		var parent = it.parentFolder;

		items.push({ id: it.id, name: it.name, folder: it instanceof FolderItem, parent: parent && parent !== p.rootFolder ? parent.id : 0 });
		ids[it.id] = true;
	}

	var xmp = null;

	try {
		xmp = p.xmpPacket;
	} catch (err) { }

	return {
		project: padProjectFilePath(),
		items: items,
		ids: ids,
		settings: { bitsPerChannel: p.bitsPerChannel, expressionEngine: p.expressionEngine, linearBlending: p.linearBlending, timeDisplayType: p.timeDisplayType },
		xmp: xmp
	};
}

// O caminho do .aep aberto ('' no projeto ainda não salvo).
function padProjectFilePath() {
	try {
		return app.project.file ? app.project.file.fsName : '';
	} catch (err) {
		return '';
	}
}

// Anota em run.created os itens que entraram no projeto desde o retrato, com o tipo de cada um: chamado no fim de
// cada passo do preenchimento, antes de devolver ao painel. o que a pessoa importar depois (na espera da fila de
// render) não entra, e o fillUndo tira só o que está aqui.
function padNoteCreatedItems(run) {
	var news = padNewItems(run.snapshot);

	if (!run.created) run.created = {};

	for (var i = 0; i < news.length; i++) {
		if (!run.created[news[i].id]) run.created[news[i].id] = padItemKind(news[i]);
	}
}

function padItemKind(item) {
	if (item instanceof FolderItem) return 'folder';
	if (item instanceof CompItem) return 'comp';

	return 'footage';
}

// O projeto aberto é o mesmo do preenchimento? o .aep tem de ser o mesmo e, dos itens que o preenchimento criou, os
// que ainda existem têm de ser do mesmo tipo, com pelo menos um ainda lá (o que separa dois projetos não salvos,
// cujos ids podem coincidir).
function padSameProjectAsRun(run) {
	if (padProjectFilePath() != run.snapshot.project) return false;

	var found = 0;

	for (var id in run.created) {
		if (!run.created.hasOwnProperty(id)) continue;

		var item = padItemByID(Number(id));

		if (!item) continue;
		if (padItemKind(item) != run.created[id]) return false;
		found++;
	}

	return found > 0;
}

function padItemByID(id) {
	try {
		return app.project.itemByID(id);
	} catch (err) {
		return null;
	}
}

// Voltar e desfazer (na fila de render, antes de criá-la): o projeto volta a como estava antes de preencher. as
// pastas que existiam voltam (o organizar desfaz e refaz as pastas; as que sumiram são criadas de novo, com o mesmo
// nome), cada item volta para a pasta onde estava, e sai só o que o preenchimento criou (o template importado, as
// comps criadas, as pastas novas): o que a pessoa importou na espera fica. as configurações do projeto e os
// metadados também voltam. com outro projeto aberto, recusa. → { removed }
PADX.fillUndo = function () {
	var run = PADX_run;

	if (!run || !run.snapshot) throw new Error('#PAD_047 - nenhum preenchimento em andamento');
	if (run.outputs) throw new Error('#PAD_049 - a fila de render já foi criada: use o ' + (appOs == 'Mac' ? 'Cmd+Z' : 'Ctrl+Z') + ' do After Effects');
	if (!padSameProjectAsRun(run)) throw new Error('#PAD_140 - o projeto aberto não é o do preenchimento: abra o projeto preenchido para desfazer, ou use o ' + (appOs == 'Mac' ? 'Cmd+Z' : 'Ctrl+Z') + ' do After Effects nele');

	var snap = run.snapshot;
	var p = app.project;
	var removed = 0;

	padGroup('O PADEIRO: desfazer preenchimento', function () {
		var byOld = {};
		var keep = {};
		var s;

		// 1. as pastas que existiam (as que sumiram, de novo) e os outros itens
		for (s = 0; s < snap.items.length; s++) {
			var rec = snap.items[s];
			var item = padItemByID(rec.id);

			if (!item && rec.folder) item = p.items.addFolder(rec.name);
			if (item) byOld[rec.id] = item;
		}

		for (var k in byOld) if (byOld.hasOwnProperty(k)) keep[byOld[k].id] = true;

		// 2. cada um na pasta onde estava
		for (s = 0; s < snap.items.length; s++) {
			var it = byOld[snap.items[s].id];
			var parent = snap.items[s].parent ? byOld[snap.items[s].parent] : p.rootFolder;

			if (!it || !parent || it.parentFolder === parent) continue;

			try {
				it.parentFolder = parent;
			} catch (err) { }
		}

		// 3. sai o que o preenchimento criou: primeiro os itens, depois as pastas novas (já vazias)
		for (var i = p.numItems; i >= 1; i--) {
			var a = p.item(i);

			if (run.created[a.id] && !keep[a.id] && !(a instanceof FolderItem)) {
				a.remove();
				removed++;
			}
		}

		var again = true;

		while (again) {
			again = false;

			for (var f = p.numItems; f >= 1; f--) {
				var folder = p.item(f);

				if (folder instanceof FolderItem && run.created[folder.id] && !keep[folder.id] && folder.numItems === 0) {
					folder.remove();
					removed++;
					again = true;
				}
			}
		}

		// 4. as configurações do projeto e os metadados
		try {
			p.bitsPerChannel = snap.settings.bitsPerChannel;
			p.expressionEngine = snap.settings.expressionEngine;
			p.linearBlending = snap.settings.linearBlending;
			p.timeDisplayType = snap.settings.timeDisplayType;
		} catch (err) { }

		try {
			if (snap.xmp != null) p.xmpPacket = snap.xmp;
		} catch (err) { }
	});

	PADX_run = null;

	return { removed: removed };
};

/*

---------------------------------------------------------------
> fila de render
---------------------------------------------------------------

*/

// O compartilhamento do caminho está acessível? macOS: /Volumes/SHARE com a primeira pasta do caminho dentro;
// Windows: \\servidor\share (ou a letra do drive) existe.
function padShareReachable(path) {
	var p = String(path || '').replace(/\\/g, '/');
	var mac = p.match(/^\/Volumes\/[^\/]+\/([^\/]+)/);

	if (mac) return padVolumeHas(p, mac[1]);

	var unc = p.match(/^\/\/[^\/]+\/[^\/]+/);

	if (unc) return new Folder(unc[0]).exists;

	var drive = p.match(/^[A-Za-z]:\//);

	return drive ? new Folder(drive[0]).exists : false;
}

// Verifica as pastas de output. a: { outputTemplate }
PADX.queueBegin = function (a) {
	var run = PADX_run;

	if (!run) throw new Error('#PAD_047 - nenhum preenchimento em andamento');
	if (!a.outputTemplate) throw new Error('#PAD_048 - selecione um preset de render');

	var warnings = [];
	var outputs = [];
	var configured = run.templateData.outputPath;

	var localMode = padLocalMode();
	var localOutput = padLerSecao('outputLocal') || defaultTemplateConfigObj.outputPath[0];

	for (var o = 0; o < configured.length; o++) {
		// modo local: tudo no output local (sem tocar na rede)
		if (localMode) {
			outputs.push(padPath(localOutput));
			continue;
		}

		// no volume realmente montado (VFX, VFX-1 … VFX-5; sem nenhum, monta o share); a pasta que ainda não
		// existe é criada no servidor. não deu (rede fora, sem permissão): vai para a pasta deste computador
		var outputPath = padMountedPath(padPath(configured[o]));

		// só cria dentro de um volume montado de verdade (com a primeira pasta do caminho lá): nunca uma pasta
		// solta em /Volumes, que esconderia o volume da próxima vez que ele montar
		if (!new Folder(outputPath).exists && padShareReachable(outputPath)) {
			try {
				padEnsureFolder(outputPath);
			} catch (err) { }
		}

		if (!new Folder(outputPath).exists) {
			warnings.push('#PAD_019 - output não pode ser acessado (vai para o output local): ' + padDisplayPath(outputPath));
			outputPath = padPath(localOutput);
		}

		outputs.push(outputPath);
	}

	run.outputTemplate = a.outputTemplate;
	run.outputs = outputs;

	// como no padeiro antigo: o script do template ('_script.js') recebe em templateData.outputPath os
	// caminhos já convertidos para este sistema (e a pasta padrão no lugar das inacessíveis)
	run.templateData.outputPath = outputs.slice(0);

	return { total: run.newComps.length, outputs: padDisplayPaths(outputs), warnings: warnings };
};

// Adiciona a comp 'index' à fila de render.
PADX.queueStep = function (a) {
	var run = PADX_run;

	if (!run || !run.outputs) throw new Error('#PAD_049 - fila de render não iniciada');

	return padGroup('O PADEIRO: fila de render', function () {
		// O After Effects confere a última pasta de render que ele lembra ao criar o item e ao aplicar os
		// templates; se ela não existe mais, mostra "The directory originally specified in the selected
		// output module no longer exists", mesmo que a pasta do padeiro exista. O padeiro define a pasta
		// de cada saída, então esses avisos ficam desligados durante a montagem.
		app.beginSuppressDialogs();

		try {
			var comp = run.newComps[a.index];
			var item = app.project.renderQueue.items.add(comp);

			// o 'Best Settings' tem esse nome no After em inglês: em outro idioma (ou apagado), o item fica com as
			// configurações de render padrão do After, e o painel avisa uma vez por fila
			try {
				item.applyTemplate('Best Settings');
			} catch (err) {
				if (!run.warnedRenderSettings) padAviso('#PAD_141 - o template de configurações de render "Best Settings" não existe neste After Effects: a fila usa as configurações padrão.');
				run.warnedRenderSettings = true;
			}

			for (var o = 0; o < run.outputs.length; o++) {
				if (o > 0) item.outputModules.add();

				var outputModule = item.outputModule(o + 1);
				var file = new File(run.outputs[o] + '/[compName].[fileextension]');

				outputModule.file = file;
				outputModule.applyTemplate(run.outputTemplate);
				outputModule.file = file; // o template não pode trocar a pasta
				run.newOutputs.push(outputModule);
			}

			return { name: comp.name, outputs: padDisplayPaths(run.outputs) };
		} finally {
			app.endSuppressDialogs(false);
		}
	});
};

// Executa o script do template ('_script.js'), se houver, e encerra a execução.
PADX.runEnd = function (a) {
	var run = PADX_run;
	var result = { script: null };

	PADX_run = null;

	if (!run || a.skipScript || !run.files.script.exists) return result;

	result.script = run.files.script.displayName;

	try {
		padEvalTemplateScript(run.files.script);
	} catch (err) {
		throw new Error('#PAD_021 - script do template (' + result.script + '): ' + err.message); // diz qual script falhou
	}

	return result;
};

// Roda o _script.js do template contando os grupos de desfazer que ele abre e fecha (app.beginUndoGroup e
// app.endUndoGroup trocados durante o script): o que ficar aberto, por esquecimento ou por um erro no meio, é fechado
// no fim. se o After não deixar trocar os métodos do app, o script roda como antes, sem a contagem.
function padEvalTemplateScript(file) {
	var begin = app.beginUndoGroup;
	var end = app.endUndoGroup;
	var open = 0;
	var counting = false;

	try {
		app.beginUndoGroup = function (name) {
			open++;
			return begin.call(app, name);
		};
		app.endUndoGroup = function () {
			if (open > 0) open--;
			return end.call(app);
		};
		counting = app.beginUndoGroup !== begin && app.endUndoGroup !== end;
	} catch (err) { }

	try {
		$.evalFile(file);
	} finally {
		try {
			app.beginUndoGroup = begin;
			app.endUndoGroup = end;
		} catch (err) { }

		while (counting && open > 0) {
			open--;

			try {
				end.call(app);
			} catch (err) { }
		}
	}
}

// Abre as pastas de output do template atual.
PADX.openOutputs = function (a) {
	var paths = a.paths;
	var opened = 0;
	var missing = [];

	for (var o = 0; o < paths.length; o++) {
		// no volume realmente montado (EDIT_IN_PLACE-1 … -5; monta o share se não estiver): o caminho gravado
		// fica sem o sufixo
		var folder = new Folder(padMountedPath(padPath(padFillDateTokens(paths[o], a.atracao))));
		var near = folder.exists ? folder : nearestExistingFolder(folder.fsName);

		// a pasta ainda não existe (o render cria): abre a mais perto que existir, dentro do volume
		if (near && /^\/Volumes\/[^\/]+\/.+|^\\\\[^\\]+\\[^\\]+\\.+|^[A-Za-z]:\\.+/.test(near.fsName)) {
			openFolder(near.fsName);
			opened++;
		} else {
			missing.push(padDisplayPath(folder.fsName));
		}
	}

	return { opened: opened, missing: missing };
};

/*

---------------------------------------------------------------
> ações da barra principal (as que não têm tela própria)
---------------------------------------------------------------

Mesma lógica de PAD_ACTIONS ('main ui functions.js'). Cada uma devolve { messages, data }.

*/

// O output do último item da fila de render que tem um (ou null).
function getLastOutputFile() {
	var rq = app.project.renderQueue;

	for (var i = rq.numItems; i >= 1; i--) {
		try {
			var outputFile = rq.item(i).outputModule(1).file;

			if (outputFile != null) return outputFile;
		} catch (err) { }
	}

	return null;
}

function padRequireNetwork(code) {
	if (!netAccess()) throw new Error('#' + code + ' - sem acesso a rede... habilite "Allow Scripts to Write Files and Access Network" nas preferências');
}

// A pasta do caminho, mesmo que alguém tenha renomeado uma das pastas no meio (SERVICO → _SERVICO, 03 SAIDA →
// 03_SAIDA): da pasta mais funda que existe para baixo, cada nível que falta é procurado entre as pastas de lá pelo
// nome sem símbolos, espaços e acentos (padFolderKey) e, sem nenhuma, também sem o número da frente (03 SAIDA → SAIDA).
// → Folder, ou null (algum nível não foi achado)
function padResolveRenamed(path) {
	var parts = padSlash(path).replace(/\/+$/, '').split('/');
	var at = parts.length;
	var folder = new Folder(path);

	while (at > 1 && !folder.exists) {
		at--;
		folder = new Folder(parts.slice(0, at).join('/'));
	}
	if (!folder.exists) return null;

	for (var i = at; i < parts.length; i++) {
		var want = padFolderKey(parts[i]);
		var bare = want.replace(/^\d+/, '');
		var list = [];
		var hit = null;
		var loose = null;

		try {
			list = folder.getFiles() || [];
		} catch (err) { }

		for (var j = 0; j < list.length && !hit; j++) {
			if (!(list[j] instanceof Folder)) continue;

			var key = padFolderKey(decodeURI(list[j].name));

			if (key == want) hit = list[j];
			else if (!loose && bare && key.replace(/^\d+/, '') == bare) loose = list[j];
		}

		folder = hit || loose;
		if (!folder) return null;
	}

	return folder;
}

// Abre a pasta do output da fila de render: a do último item; se ela não existe (nem renomeada), a do item de antes,
// e assim por diante. nenhuma achada: a pasta mais próxima que existe da do último item.
PADX.openLastOutput = function () {
	padRequireNetwork('PAD_007');

	var rq = app.project.renderQueue;
	var first = '';
	var tried = {};

	for (var i = rq.numItems; i >= 1; i--) {
		var item = rq.item(i);

		for (var m = 1; m <= item.numOutputModules; m++) {
			var file = null;

			try {
				file = item.outputModule(m).file;
			} catch (err) { }
			if (!file) continue;

			// fsName: o caminho do sistema já decodificado ('decodeURI' deixa '#' e '&' como %23 e %26: C# ABERTA &
			// INTER); padPath acha o volume realmente montado (EDIT_IN_PLACE-1 … -5)
			var outputPath = padPath(file.parent.fsName);

			if (!first) first = outputPath;
			if (tried[outputPath]) continue;
			tried[outputPath] = true;

			var folder = padResolveRenamed(outputPath);

			if (folder) {
				openFolder(folder.fsName);

				var notes = [];

				if (padPathKey(folder.fsName) != padPathKey(outputPath)) notes.push('a pasta foi renomeada: abri ' + padDisplayPath(folder.fsName));
				if (outputPath != first) notes.push('a pasta do último item não existe mais: abri a de um item anterior da fila');

				return { messages: [], data: { path: folder.fsName, note: notes.join('\n') } };
			}
		}
	}

	if (!first) throw new Error('#PAD_008 - a fila de render está vazia...');

	var near = nearestExistingFolder(first);

	if (near == null) throw new Error('#PAD_009 - a pasta não foi encontrada: ' + padDisplayPath(first));

	openFolder(near.fsName);

	return { messages: [], data: { path: near.fsName, note: 'nenhuma pasta de output da fila existe: abri a mais próxima de ' + padDisplayPath(first) } };
};

// Abre a pasta do projeto aberto (a que tem o .aep): o clique direito em Pastas. projeto nunca salvo: erro, que o
// painel mostra como aviso (o host não abre a caixa do After).
PADX.openProjectFolder = function () {
	var file = app.project.file;

	if (!file) throw new Error('#PAD_128 - o projeto ainda não foi salvo: salve uma vez (Arquivo > Salvar) para abrir a pasta dele.');

	var folder = file.parent;

	if (!folder || !folder.exists) throw new Error('#PAD_009 - pasta não encontrada: ' + (folder ? folder.fsName : ''));

	openFolder(folder.fsName);

	return { messages: [], data: { path: folder.fsName } };
};

// Os renders dos últimos 5 minutos da fila (o botão Copiar output, O CONTINUÍSTA): o lote escolhido pela regra
// (regras/ultimo-render.js, PAD_ULTIMO_RENDER.lote: os itens DONE cujo fim fica a até 5 minutos do fim mais recente,
// até 12 arquivos; sem o fim de nenhum, o mais embaixo com status DONE; sem nenhum pronto, o último com arquivo do
// render) e um arquivo por output module de cada item (o final e o preview), com o caminho nos dois sistemas (o
// conversor d'O ADAPTADOR: toMacPath / toWinPath, pelo mapa de drives) e as medidas do arquivo (a comp pelos Render
// Settings e pelo output module: PAD_ULTIMO_RENDER.medidas). O render num disco deste computador
// (regras/lugar-do-arquivo.js) leva só o caminho deste sistema: o outro não chega nele, e o conversor inventaria um. O
// tamanho, a data e se o arquivo existe (na sequência de imagens, os quadros), o painel lê pelo Node (não trava o After).
// O fim do render de um item: RenderQueueItem.startTime (Date, null antes de renderizar) + elapsedSeconds (Integer,
// null antes de renderizar), os dois só de leitura (After Effects Scripting Guide, RenderQueueItem). Sem eles, a data
// de modificação do primeiro arquivo do item que existe (File.modified); sem nada, o item fica sem fim.
// A seleção da fila de render não entra: o ExtendScript não diz quais itens estão selecionados no painel Render Queue
// (RenderQueue e RenderQueueItem não têm selected nem selection; app.project.selection é só o painel Project).
// → { sistema: 'Mac' | 'Win', item: { indice, comp, feito } (o mais recente do lote), itens: [{ indice, comp, feito }]
//     (o lote, na ordem da fila), fora: quantos itens dos 5 minutos ficaram de fora pelo teto,
//     arquivos: [{ nome, caminho, mac, win, segundos, fps, largura, altura, preset, sequencia, item }] }
//   mac / win: '' no do outro sistema quando o render está num disco deste computador; sequencia: true quando o nome
//   tem o marcador dos quadros ([#####]); item: o indice do item do arquivo
function padFimDoRender(item) {
	try {
		var inicio = item.startTime;
		var duracao = item.elapsedSeconds;

		if (inicio && duracao != null) return inicio.getTime() + duracao * 1000;
	} catch (err) { }

	try {
		for (var k = 1; k <= item.numOutputModules; k++) {
			var f = item.outputModule(k).file;

			if (f && f.exists && f.modified) return f.modified.getTime();
		}
	} catch (err) { }

	return null;
}

PADX.ultimoRender = function () {
	var fila = app.project.renderQueue;
	var itens = [];
	var i;

	for (i = 1; i <= fila.numItems; i++) {
		var conta = 0;
		var st = '';
		var fim = null;

		try {
			var it = fila.item(i);

			for (var k = 1; k <= it.numOutputModules; k++) {
				try {
					if (it.outputModule(k).file) conta++;
				} catch (err) { }
			}
			if (it.status == RQItemStatus.DONE) {
				st = 'DONE';
				fim = padFimDoRender(it);
			}
		} catch (err) { }

		itens.push({ status: st, arquivos: conta, fim: fim });
	}

	var escolha = PAD_ULTIMO_RENDER.lote(itens);

	if (!escolha) throw new Error('#PAD_125 - a fila de render está vazia (ou sem arquivo do render): renderize antes de copiar.');

	var arquivos = [];
	var doLote = [];
	var lugar = null; // o contexto do lugar do arquivo (o mount / net use): lido uma vez, só se precisar

	for (i = 0; i < escolha.indices.length; i++) {
		var indice = escolha.indices[i] + 1;
		var item = fila.item(indice);
		var comp = item.comp;
		var segundos = item.timeSpanDuration;
		var ajustesDoItem = { texto: null, numero: null };

		doLote.push({ indice: indice, comp: comp ? comp.name : '', feito: escolha.feito });

		// os Render Settings do item (a resolução, a taxa): fora do formato esperado, a comp vale (PAD_ULTIMO_RENDER.medidas)
		try {
			ajustesDoItem.texto = item.getSettings(GetSettingsFormat.STRING);
		} catch (err) { }
		try {
			ajustesDoItem.numero = item.getSettings(GetSettingsFormat.NUMBER);
		} catch (err) { }

		for (var m = 1; m <= item.numOutputModules; m++) {
			var om = item.outputModule(m);
			var file = null;

			try {
				file = om.file;
			} catch (err) { }
			if (!file) continue;

			// fsName: o caminho do sistema já decodificado (o '#' e o '&' inteiros); o mostrado, sem o sufixo do volume
			var caminho = file.fsName;
			var semSufixo = padNoVolumeSuffix(caminho);
			var ajustes = null;

			// o output module: o recorte (Crop) e o tamanho final (Resize)
			try {
				ajustes = om.getSettings(GetSettingsFormat.NUMBER);
			} catch (err) { }

			var medida = { largura: 0, altura: 0, fps: 0 };

			try {
				medida = PAD_ULTIMO_RENDER.medidas(comp ? { largura: comp.width, altura: comp.height, fps: comp.frameRate } : {}, ajustesDoItem, ajustes);
			} catch (err) {
				if (comp) medida = { largura: comp.width, altura: comp.height, fps: comp.frameRate };
			}

			var mac = padNoVolumeSuffix(toMacPath(semSufixo)).replace(/\\(['"])/g, '$1');
			var win = toWinPath(semSufixo);

			// num disco deste computador, o caminho do outro sistema não existe: fica vazio (o texto não leva a linha dele)
			if (lugar == null) lugar = padLugarDoArquivoContexto();
			if (PAD_LUGAR_DO_ARQUIVO.desteComputador(caminho, lugar)) {
				if (appOs == 'Win') mac = '';
				else win = '';
			}

			var nome = File.decode(file.name);

			arquivos.push({
				nome: nome,
				caminho: caminho,
				mac: mac,
				win: win,
				segundos: segundos,
				fps: medida.fps,
				largura: medida.largura,
				altura: medida.altura,
				preset: om.name,
				sequencia: !!PAD_ULTIMO_RENDER.sequencia(nome),
				item: indice
			});
		}
	}

	return { sistema: appOs == 'Win' ? 'Win' : 'Mac', item: doLote[doLote.length - 1], itens: doLote, fora: escolha.fora, arquivos: arquivos };
};

// Instala as fontes do projeto: as da pasta de fontes dele (o coletar junta lá) ou, sem ela, as da pasta FONTS
// de cada template que preencheu o projeto (padeiro:templates).
PADX.installFonts = function () {
	padRequireNetwork('PAD_004');

	var m = padMetaRead();
	var settings = padLerSecao('coletar');
	var file = app.project.file;
	var folders = [];
	// sem ternário encadeado (o ExtendScript agrupa errado: com a pasta gravada, caía na conta pelo arquivo)
	var root = '';

	if (m.pasta) root = padMountedPath(padPath(m.pasta));
	else if (file) root = padColetarRoot(file, settings);
	var sub = padColetarFolderPath(settings, 'fontes');
	var list = padTemplatesList(m.templates);

	if (root && sub) {
		var collected = new Folder(root + '/' + sub);

		if (collected.exists && getFontFiles(collected, []).length) folders.push(collected.fsName);
	}

	var own = folders.length > 0;

	for (var i = 0; !own && i < list.length; i++) {
		var tpl = new Folder(normalizeNetworkPath(list[i].path, { silent: true }) + '/FONTS');

		if (tpl.exists) folders.push(tpl.fsName);
	}

	if (!folders.length && !list.length) throw new Error('#PAD_005 - esse projeto não tem fontes coletadas nem foi preenchido pelo padeiro...');
	if (!folders.length) throw new Error('#PAD_006 - a pasta de fontes não foi localizada...');

	var messages = [];

	var failed = null;

	// uma pasta sem fontes não impede as outras
	for (var f = 0; f < folders.length; f++) {
		try {
			messages.push(installFontsMessage(installFonts(folders[f])));
		} catch (err) {
			failed = failed || err;
		}
	}

	if (!messages.length && failed) throw failed;

	return { messages: messages, data: null }; // Windows ou macOS, sem janelas
};

// Copia as fontes usadas no projeto para '<pasta>/FONTS' e abre a pasta. a: { path }
PADX.copyFonts = function (a) {
	if (app.project.numItems == 0) throw new Error('#PAD_050 - o projeto está vazio.');

	return padGatherAlerts(function () {
		var fontsPath = fontCopyTo(padPath(decodeURI(a.path)) + '/FONTS');

		if (fontsPath != '') openFolder(fontsPath);

		return { path: fontsPath };
	});
};

// O que cada item do projeto tem agora (nome ou pasta), pelo id: a barra conta o que mudou depois da ação.
function padItemSnapshot(key) {
	var snap = {};

	for (var i = 1; i <= app.project.numItems; i++) {
		var item = app.project.item(i);

		if (key == 'parent') {
			snap[item.id] = item.parentFolder ? item.parentFolder.id : 0;
		} else {
			snap[item.id] = item.name;
		}
	}

	return snap;
}

// Quantos itens mudaram desde o retrato (os que não existiam ou sumiram não contam).
function padItemChanges(before, key) {
	var after = padItemSnapshot(key);
	var count = 0;

	for (var id in after) {
		if (!after.hasOwnProperty(id) || !before.hasOwnProperty(id)) continue;
		if (after[id] !== before[id]) count++;
	}

	return count;
}

// Os nomes dos outputs da fila de render, na ordem (item da fila / módulo de saída).
function padOutputSnapshot() {
	var names = [];
	var rq = app.project.renderQueue;

	for (var i = 1; i <= rq.numItems; i++) {
		var item = rq.item(i);

		for (var j = 1; j <= item.numOutputModules; j++) {
			var name = '';

			try {
				if (item.outputModule(j).file) name = item.outputModule(j).file.name;
			} catch (err) { }

			names.push(name);
		}
	}

	return names;
}

PADX.renameComps = function () {
	if (app.project.numItems == 0) throw new Error('#PAD_050 - o projeto está vazio.');

	return padGatherAlerts(function () {
		var before = padItemSnapshot('name');

		padGroup('renomear comps', function () {
			renamePromoComps(app.project.selection);
		});

		return { count: padItemChanges(before, 'name') };
	});
};

PADX.renameOutputs = function () {
	return padGatherAlerts(function () {
		var before = padOutputSnapshot();

		padGroup('renomear outputs', function () {
			renameOutputs();
		});

		var after = padOutputSnapshot();
		var count = 0;

		for (var i = 0; i < after.length && i < before.length; i++) {
			if (after[i] !== before[i]) count++;
		}

		return { count: count };
	});
};

/*

---------------------------------------------------------------
> etiquetas (O CONTRARREGRA, clique direito): as etiquetas nos itens
---------------------------------------------------------------

As etiquetas são os comentários do After que o organizar entende: as de render e das editáveis (configuração >
organizar), as dos formatos (os do renomear: a comp vai para uma subpasta com o formato) e as dos arquivos (a etiqueta vira
subpasta). A janela aplica no que está selecionado no painel Project; as pastas ficam de fora.

  tagsInfo        → { selection, groups: [{ id, tags: [{ name, count }] }], folders: { render, edit } }
  tagsSelection   → { selection } (a janela pergunta a cada instante)
  tagsApply       → { text } ('' limpa)                        → { count }
  tagsClearAll    → limpa a etiqueta de todos os itens do projeto → { count }

*/

// O comentário do After como etiqueta: o texto antes de ':' (a subpasta), em maiúsculas.
function padTagOf(comment) {
	return padTrim(String(comment).split(':')[0]).toUpperCase();
}

function padTagList(list, out, seen) {
	for (var i = 0; i < list.length; i++) {
		var name = padTrim(list[i]).toUpperCase();

		if (name == '' || seen[name]) continue;

		seen[name] = true;
		out.push({ name: name, count: 0 });
	}

	return out;
}

function padOrganizeFolderFor(content) {
	for (var i = 0; i < PAD_ORGANIZE.folders.length; i++) {
		if (padIndexOf(PAD_ORGANIZE.folders[i].contents, content) >= 0) return PAD_ORGANIZE.folders[i].name;
	}

	return '';
}

PADX.tagsSelection = function () {
	return { selection: app.project.selection.length };
};

PADX.tagsInfo = function () {
	var seen = {};
	var render = [PAD_ORGANIZE.autoComment];
	var formats = [];
	var i;

	// os de render que o automático já contém (EXPORT em EXPORTAR) ficam só no automático
	for (i = 0; i < PAD_ORGANIZE.renderComments.length; i++) {
		if (String(PAD_ORGANIZE.autoComment).indexOf(PAD_ORGANIZE.renderComments[i]) < 0) render.push(PAD_ORGANIZE.renderComments[i]);
	}

	for (i = 0; i < renameRefArray.length; i++) formats.push(renameRefArray[i].etiqueta);

	var groups = [
		{ id: 'render', tags: padTagList(render, [], seen) },
		{ id: 'edit', tags: padTagList(PAD_ORGANIZE.editComments || [], [], seen) },
		{ id: 'formats', tags: padTagList(formats, [], seen) },
		{ id: 'files', tags: padTagList(PAD_ORGANIZE.fileTags || [], [], {}) }
	];

	// quantos itens do projeto já têm cada etiqueta (comps nos três primeiros grupos, arquivos no último)
	for (i = 1; i <= app.project.numItems; i++) {
		var item = app.project.item(i);

		if (item instanceof FolderItem || item.comment == '') continue;

		var tag = padTagOf(item.comment);
		var list = item instanceof CompItem ? groups.slice(0, 3) : [groups[3]];

		for (var g = 0; g < list.length; g++) {
			for (var t = 0; t < list[g].tags.length; t++) {
				if (list[g].tags[t].name == tag) list[g].tags[t].count++;
			}
		}
	}

	return {
		selection: app.project.selection.length,
		groups: groups,
		folders: { render: padOrganizeFolderFor('render'), edit: padOrganizeFolderFor('editaveis') }
	};
};

// A etiqueta em cada item selecionado (sem as pastas). '' limpa.
PADX.tagsApply = function (a) {
	var text = padTrim(a && a.text).replace(/\s+/g, ' ').toUpperCase();
	var sel = app.project.selection;
	var count = 0;

	if (!sel.length) throw new Error('#PAD_103 - etiquetas: nada selecionado no painel Project.');

	padGroup(text ? 'etiqueta ' + text : 'limpar etiquetas', function () {
		for (var i = 0; i < sel.length; i++) {
			if (sel[i] instanceof FolderItem) continue;

			sel[i].comment = text;
			count++;
		}
	});

	if (!count) throw new Error('#PAD_103 - etiquetas: só pastas selecionadas (as etiquetas vão nas comps e nos arquivos).');

	return { count: count };
};

PADX.tagsClearAll = function () {
	var count = 0;

	padGroup('limpar todas as etiquetas', function () {
		for (var i = 1; i <= app.project.numItems; i++) {
			var item = app.project.item(i);

			if (item.comment == '') continue;

			item.comment = '';
			count++;
		}
	});

	return { count: count };
};

// Antes de organizar (barra): quantas comps estão selecionadas e quantas já têm etiqueta. Sem nenhuma das
// duas, nada iria para as comps de render: a barra pergunta antes.
PADX.organizeCheck = function () {
	var selected = 0;
	var tagged = 0;
	var comps = 0;
	var sel = app.project.selection;

	for (var s = 0; s < sel.length; s++) {
		if (sel[s] instanceof CompItem) selected++;
	}

	for (var i = 1; i <= app.project.numItems; i++) {
		var item = app.project.item(i);

		if (!(item instanceof CompItem)) continue;

		comps++;
		if (item.comment != '') tagged++;
	}

	return { comps: comps, selected: selected, tagged: tagged };
};

PADX.organizeProject = function () {
	if (app.project.numItems == 0) throw new Error('#PAD_050 - o projeto está vazio.');

	return padGatherAlerts(function () {
		var before = padItemSnapshot('parent');

		try {
			padGroup('organização automática do projeto', function () {
				organizeProject(); // comps selecionadas sem etiqueta recebem a etiqueta automática
			});
		} catch (err) {
			throw new Error('#PAD_036 - ' + err.message);
		}

		return { count: padItemChanges(before, 'parent') };
	});
};

/*

---------------------------------------------------------------
> importar .aep de outra versão (ferramenta importar da barra)
---------------------------------------------------------------

Quem troca a versão no cabeçalho do arquivo é o painel (js/aepversion.js, pelo Node, numa cópia); o host diz
qual versão está rodando e importa ou abre o arquivo.

*/

// A versão do After Effects que está rodando: { major } (25 no AE 2025)
PADX.aeVersion = function () {
	return { major: parseInt(app.version, 10), version: String(app.version) };
};

// Importa um .aep no projeto aberto; a pasta que a importação cria leva o nome do arquivo original.
// a: { path, name } → { name }
PADX.importAep = function (a) {
	var file = new File(a.path);

	if (!file.exists) throw new Error('#PAD_100 - importar: o arquivo não foi encontrado.');

	var folder = app.project.importFile(new ImportOptions(file));

	try {
		if (folder && a.name) folder.name = a.name;
	} catch (err) { }

	return { name: folder ? folder.name : decodeURI(file.name) };
};

// O VERSIONADOR (a janela): o projeto aberto e a versão do After que está rodando. → { major, version, path, name,
// folder, saved } (path / folder vazios num projeto nunca salvo)
PADX.versionInfo = function () {
	var file = app.project.file;
	var dirty = false;

	try {
		dirty = !!app.project.dirty;
	} catch (err) { }

	return {
		major: parseInt(app.version, 10),
		version: String(app.version),
		path: file ? file.fsName : '',
		name: file ? decodeURI(file.name) : '',
		folder: file ? file.parent.fsName : '',
		dirty: dirty
	};
};

// Salva o projeto aberto no arquivo dele (as cópias em outras versões saem do arquivo salvo). → { path }
PADX.versionSave = function () {
	var file = app.project.file;

	if (!file) throw new Error('#PAD_102 - versionador: o projeto ainda não foi salvo. salve uma vez (Arquivo > Salvar) e tente de novo.');

	app.project.save(file);

	return { path: file.fsName };
};

/*

---------------------------------------------------------------
> primeira vez (o tour da barra)
---------------------------------------------------------------

Sem a configuração da equipe (nem na rede, nem a cópia deste computador), a barra abre o tour (js/tour.js):
achar o arquivo na rede, criar um novo numa pasta ou ficar só neste computador (modo local, com os padrões).
O caminho escolhido vai para 'shared_config.txt', o mesmo arquivo que o instalador grava.

*/

// → { needed, expected, user }
PADX.setupStatus = function () {
	var file = null;

	try {
		file = padConfigFile();
	} catch (err) { }

	return { needed: !file, expected: padDisplayPath(padSharedConfigPath()), user: padSigla() };
};

function padSetupPointer(path) {
	var folder = new Folder(scriptPreferencesPath);

	if (!folder.exists) folder.create();

	saveTextFile(String(path), scriptPreferencesPath + '/shared_config.txt');
	padConfigInvalidate();
}

// O resumo da configuração que ficou valendo (para o balão): produções, links e letras de drive.
function padSetupSummary() {
	padConfigData(); // lança se a configuração escolhida não for um JSON válido

	var links = padLerSecao('links').length;
	var drives = [];
	var d = padLerSecao('mapaDeDrives').drives;
	var i;

	for (i = 0; i < d.length; i++) drives.push(d[i].letter);

	return { productions: padLerSecao('producoes').length, links: links, drives: drives, folder: padDisplayPath(PAD_CONFIG_CACHE.path).replace(/[\\\/][^\\\/]*$/, '') };
}

// Usa a configuração escolhida. a: { path } → resumo
PADX.setupUseConfig = function (a) {
	var file = new File(a.path);
	var name = decodeURI(file.name);

	if (!file.exists) throw new Error('#PAD_101 - primeira vez: o arquivo não foi encontrado.');
	if (name != PAD_CONFIG_NAME && name != PAD_CONFIG_OLD_NAME) throw new Error('#PAD_101 - primeira vez: escolha o ' + PAD_CONFIG_NAME + ' (a configuração da equipe).');

	try {
		JSON.parse(readFileContent(file));
	} catch (err) {
		throw new Error('#PAD_101 - primeira vez: ' + name + ' não é uma configuração válida (JSON).');
	}

	padSetupPointer(file.fsName);

	return padSetupSummary();
};

// Cria a configuração da equipe na pasta (com os padrões; se já houver uma lá, usa ela). a: { folder } → resumo
PADX.setupCreateConfig = function (a) {
	var folder = new Folder(a.folder);

	if (!folder.exists) throw new Error('#PAD_101 - primeira vez: a pasta não foi encontrada.');

	var file = new File(folder.fsName + '/' + PAD_CONFIG_NAME);
	var existed = file.exists;

	if (!existed) {
		saveTextFile(JSON.stringify({ PRODUCTIONS: [] }, null, '\t'), file.fsName);

		if (!new File(file.fsName).exists) throw new Error('#PAD_101 - primeira vez: não deu para gravar em ' + padDisplayPath(folder.fsName) + ' (sem permissão?).');
	}

	padSetupPointer(file.fsName);

	var res = padSetupSummary();

	res.existed = existed;

	return res;
};

// Só neste computador: a cópia deste computador com os padrões e o modo local ligado.
PADX.setupLocal = function () {
	var copy = padConfigCopyFile();
	var folder = new Folder(scriptPreferencesPath);

	if (!folder.exists) folder.create();
	if (!copy.exists) saveTextFile(JSON.stringify({ PRODUCTIONS: [] }, null, '\t'), copy.fsName);

	PADX.savePrefsDesteComputador({ localMode: true });

	return { local: true };
};
