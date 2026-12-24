/* eslint-disable no-undef */
/*

---------------------------------------------------------------
> O PADEIRO — carregador do host
---------------------------------------------------------------

O código vive na rede: ao abrir, cada painel pede ao After Effects para ler este arquivo e conferir se o código do
host (os .jsx / .js de host/ e as regras compartilhadas de regras/) mudou desde a última leitura. Se mudou (ou nunca foi
lido), o painel avalia 'index.jsx' de novo. Assim, para atualizar o padeiro basta trocar os arquivos na rede e reabrir o
painel.

A assinatura é a lista 'arquivo:data em segundos' dos arquivos, em ordem. Quem a calcula é o Node do painel (js/bridge.js),
sem travar o After ('node|…'); sem o Node, o host, aqui ('host|…'). Os dois leem os mesmos arquivos, mas cada um lê a data
do seu jeito (o arredondamento, a hora de verão no Windows): entre os dois jeitos a comparação aceita essa diferença, para
uma janela não fazer o host recarregar à toa por causa da outra. O motor do host é um só para todas as janelas.

Carregar o host de novo zera o que ele guarda na memória. No meio de um preenchimento, de uma migração ou de um coletar,
ele não é recarregado: a janela usa o de agora e confere de novo depois ('ocupado').

*/

// um fluxo sem nenhum sinal há mais tempo que isso foi abandonado (a janela fechou no meio): não segura o código novo.
// o coletar encadeia os lotes sozinho; no preencher, a pessoa pode demorar para decidir o render, mas a janela que o
// começou dá sinal a cada minuto (fillSignal), escondida ou não, até ele terminar; na migração, ela lê o plano entre uma etapa
// e outra; O ARQUIVISTA encadeia os lotes sozinho. fluxo novo em PADX_inFlow ganha o prazo aqui
var PADX_FLOW_MS = { preencher: 5 * 60 * 1000, migrar: 30 * 60 * 1000, coletar: 60 * 1000, duplicar: 30 * 60 * 1000, arquivista: 60 * 1000 };

// Os arquivos de código de uma pasta e das subpastas, com a data em segundos: ['host/env.jsx:1700000000', …]
function PADX_codeFiles(folder, rel, out) {
	var items = folder.getFiles() || [];

	for (var i = 0; i < items.length; i++) {
		var name = File.decode(items[i].name);

		if (items[i] instanceof Folder) PADX_codeFiles(items[i], rel + '/' + name, out);
		else if (/\.(jsx|js)$/i.test(name)) out.push(rel + '/' + name + ':' + Math.floor(items[i].modified.getTime() / 1000));
	}

	return out;
}

// A assinatura calculada pelo host (o plano B, sem o Node do painel)
function PADX_hostSignature(folder) {
	var out = PADX_codeFiles(folder, 'host', []);

	PADX_codeFiles(new Folder(folder.parent.fsName + '/regras'), 'regras', out);

	return 'host|' + out.sort().join(';');
}

// As duas assinaturas são do mesmo código? Do mesmo jeito (as duas do Node ou as duas do host), têm de ser iguais; de
// jeitos diferentes, os mesmos arquivos, com as datas iguais a menos do arredondamento (2 s) e de uma hora cheia
function PADX_sameSignature(a, b) {
	if (a === b) return true;
	if (!a || !b || a.charAt(0) == b.charAt(0)) return false;

	var one = a.substring(a.indexOf('|') + 1).split(';').sort();
	var two = b.substring(b.indexOf('|') + 1).split(';').sort();

	if (one.length != two.length) return false;

	for (var i = 0; i < one.length; i++) {
		var p = one[i].lastIndexOf(':');
		var q = two[i].lastIndexOf(':');

		if (one[i].substring(0, p) != two[i].substring(0, q)) return false;

		var diff = Math.abs(Number(one[i].substring(p + 1)) - Number(two[i].substring(q + 1)));

		if (!(diff <= 2 || Math.abs(diff - 3600) <= 2)) return false;
	}

	return true;
}

// O fluxo de cada método que guarda estado no host entre uma chamada e outra ('' = nenhum)
function PADX_flowOf(method) {
	if (method == 'fillSignal') return ''; // só estica a hora (PADX_hostLoaded)
	if (/^(fill|queue)[A-Z]|^runEnd$/.test(method)) return 'preencher';
	if (/^migrate(Read|Others)?(Begin|Step|End)$/.test(method)) return 'migrar';
	if (/^coletar(Begin|Step|End)$/.test(method)) return 'coletar';
	if (method == 'duplicar') return 'duplicar';
	if (/^files(Rename|Religar)$/.test(method)) return 'arquivista';

	return '';
}

// O fluxo acabou com esta chamada? O coletar que deu erro acabou (a barra não chama o coletarEnd). O lote da renomeação com
// religar: false espera o filesReligar, que vem no fim também depois de um erro
function PADX_flowOver(method, argsJson, answer) {
	if (method == 'filesRename') return !/"religar":false/.test(String(argsJson || ''));
	if (method == 'coletarEnd' || method == 'filesReligar') return true;

	return String(answer).indexOf('{"ok":true') != 0;
}

// A janela que mandou a chamada ({ janela } nos argumentos do fillBegin e do fillSignal)
function PADX_windowOf(argsJson) {
	var m = /"janela":"([^"]+)"/.exec(String(argsJson || ''));

	return m ? m[1] : '';
}

// Alguma janela está no meio de um fluxo? O preenchimento e a migração, pelo que o host guarda deles; o coletar e O
// ARQUIVISTA, que não guardam nada, pela última chamada
function PADX_inFlow() {
	var flows = $.global.PADX_FLOWS || {};
	var now = new Date().getTime();
	var open = {
		preencher: typeof PADX_run != 'undefined' && PADX_run,
		migrar: (typeof padMigration != 'undefined' && padMigration) || (typeof padMigrationRead != 'undefined' && padMigrationRead) || (typeof padMigrationRest != 'undefined' && padMigrationRest),
		coletar: flows.coletar && !flows.coletar.over,
		arquivista: flows.arquivista && !flows.arquivista.over,
		duplicar: typeof PADX_duplicarLote != 'undefined' && PADX_duplicarLote && PADX_duplicarLote.aberto // faltam versões do lote
	};

	for (var name in open) {
		if (open.hasOwnProperty(name) && open[name] && flows[name] && now - flows[name].at < PADX_FLOW_MS[name]) return true;
	}

	return false;
}

// 'ok' (host atual já carregado), 'load' (o painel deve avaliar index.jsx), 'ocupado' (o código mudou, mas há um fluxo no
// meio: segue com o de agora) ou 'erro: ...'. signature: a calculada pelo Node do painel ('' = calcula aqui)
function PADX_hostState(hostPath, signature) {
	if (!signature) {
		var folder = new Folder(hostPath);

		if (!folder.exists) return 'erro: #PAD_066 - a pasta do padeiro na rede não está acessível (' + hostPath + ')';

		signature = PADX_hostSignature(folder);
	}

	$.global.PADX_PENDING_SIG = signature;

	if (typeof PADX_call != 'function') return 'load';
	if (PADX_sameSignature($.global.PADX_HOST_SIG, signature)) return 'ok';

	return PADX_inFlow() ? 'ocupado' : 'load';
}

// Chamado logo depois de avaliar index.jsx.
function PADX_hostLoaded() {
	if (typeof PADX_call != 'function') return 'erro: #PAD_067 - o host não carregou';

	$.global.PADX_HOST_SIG = $.global.PADX_PENDING_SIG;
	$.global.PADX_FLOWS = {};

	// a hora da última chamada de cada fluxo (PADX_inFlow): anotada no fim, porque um passo pode demorar minutos
	var original = PADX_call;

	$.global.PADX_call = function (method, argsJson, doRelogio) {
		var flow = PADX_flowOf(String(method));
		var answer = '';

		try {
			answer = original(method, argsJson, doRelogio);

			return answer;
		} finally {
			var flows = $.global.PADX_FLOWS;

			if (flow) {
				var owner = flows[flow] ? flows[flow].owner : '';

				if (method == 'fillBegin') owner = PADX_windowOf(argsJson);
				flows[flow] = { at: new Date().getTime(), owner: owner, over: PADX_flowOver(method, argsJson, answer) };
			}
			// o sinal só vale para o preenchimento da própria janela: A FORMA fechada no meio e reaberta não segura o de antes
			if (method == 'fillSignal' && flows.preencher && flows.preencher.owner && flows.preencher.owner == PADX_windowOf(argsJson)) flows.preencher.at = new Date().getTime();
		}
	};

	return 'loaded';
}

// A pasta de dados deste computador: o painel lê nela, pelo Node, os pedidos entre as janelas (js/bridge.js: pedido)
function PADX_dataFolder() {
	return scriptPreferencesPath;
}

// As letras do mapa de drives ('LOK'), as de rede no Windows: o painel deixa uma vaga do Node livre delas (js/bridge.js)
function PADX_networkDrives() {
	var drives = padLerSecao('mapaDeDrives').drives;
	var out = '';

	for (var i = 0; i < drives.length; i++) out += String(drives[i].letter).charAt(0);

	return out;
}
