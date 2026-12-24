/* eslint-disable no-undef */
/*

---------------------------------------------------------------
> API do painel
---------------------------------------------------------------

Cada método de PADX recebe um objeto (JSON) e devolve dados simples (serializáveis). O objeto PADX nasce no env.jsx e
cada módulo do host põe nele os métodos dele; este arquivo, o último da cadeia do index.jsx, tem só a porta de entrada
(PADX_call) e os métodos do ambiente. O painel chama sempre por PADX_call, que devolve '{ ok, data }' ou
'{ ok: false, error }'.

As ações longas (preencher, a fila de render, coletar, migrar) são divididas em passos (begin / step / finish) para o
painel mostrar o progresso e o status de cada item.

*/

// Os métodos que os relógios das janelas chamam (PAD_BRIDGE.poll): com a rede sem responder, eles não insistem
// (padSemInsistir). um método novo no poll entra aqui (o test-desempenho.js confere)
var PADX_DOS_RELOGIOS = / (appearance|barLinks|coletarList|coletarStatus|duplicarRead|fillSignal|fontsProject|migrateState|projectCurrent|projectStatus|promeiroPedido|selectedProducao|tagsSelection|versionInfo) /;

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

		// a operação (coletarBegin, coletarStep e coletarEnd são uma só): a pasta que a rede recusou vale dentro dela, e a
		// mesma, começada de novo, tenta tudo outra vez
		PAD_OPERACAO = String(method).replace(/(Begin|Step|End|Finish)$/, '');
		if (!/(Step|End|Finish)$/.test(method) && PAD_PASTA_RECUSADA.operation == PAD_OPERACAO) PAD_PASTA_RECUSADA.above = null;

		PAD_DO_RELOGIO = PADX_DOS_RELOGIOS.test(' ' + method + ' ');
		padApplyConfig(); // drives e renomear vêm da configuração compartilhada (relida quando o arquivo muda)

		res = { ok: true, data: PADX[method](args) };
	} catch (err) {
		var msg = err.message || String(err);

		// todo erro chega ao painel com um código: os sem código são inesperados
		res = { ok: false, error: /^#PAD_/.test(msg) ? msg : '#PAD_099 - erro inesperado: ' + msg };
	} finally {
		PAD_DO_RELOGIO = false;
		padUndoClose(); // nenhum grupo de desfazer fica aberto entre uma chamada e outra
		PADX_alerts = null;
		$.global.alert = outerAlert;
	}

	if (notes.length) res.notes = notes;

	return JSON.stringify(res);
}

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
