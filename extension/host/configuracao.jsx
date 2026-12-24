/* eslint-disable no-undef */
/*

---------------------------------------------------------------
> configuração: a da equipe e a deste computador
---------------------------------------------------------------

A configuração da equipe ('O_PADEIRO_GLOBAL_config.json', na rede) e a deste computador (configuração > DESTE
COMPUTADOR), lidas e gravadas pela tabela de seções (regras/configuracao.js) com o adaptador dos arquivos daqui. Também
as variáveis globais que as libs antigas e os _script.js leem (padApplyConfig), o modo local, a produção escolhida e a
primeira vez (o tour da barra).

*/

/*

---------------------------------------------------------------
> o adaptador dos arquivos
---------------------------------------------------------------

A tabela de seções da configuração (regras/configuracao.js) lê e grava as seções por um adaptador: um documento
(objeto) pelo nome do arquivo. Este é o dos arquivos do disco; o JSON fica aqui.

*/

// Os arquivos deste computador (na pasta de dados do usuário), já lidos: relidos só quando a data muda. Ilegível: null,
// com o erro guardado (o adaptador lança, e a tabela avisa e devolve o padrão da seção).
var PAD_DESTE_COMPUTADOR_CACHE = {};

function padArquivoDesteComputador(arquivo) {
	return new File(scriptPreferencesPath + '/' + arquivo);
}

function padLerDesteComputador(arquivo) {
	var file = padArquivoDesteComputador(arquivo);
	var c = PAD_DESTE_COMPUTADOR_CACHE[arquivo];

	// o After pode ter caído no meio da gravação: a pasta só é procurada na primeira leitura (o arquivo que nunca existiu
	// é perguntado o tempo todo)
	if (!file.exists) file = c ? c.file : padArquivoOuTroca(file);

	var stamp = padDataDoArquivo(file);

	if (!c || c.stamp != stamp) {
		c = PAD_DESTE_COMPUTADOR_CACHE[arquivo] = { file: file, stamp: stamp, data: null, erro: null };

		if (stamp) {
			try {
				c.data = padLerJson(file);
			} catch (err) {
				c.erro = err;
			}
		}
	}

	return c.data;
}

// Para ler: a configuração da equipe já lida (padConfigData, relida só quando o arquivo muda; sem o arquivo ou com um
// JSON inválido, lança, e a tabela devolve o padrão da seção) e os arquivos deste computador. Grava só os deste
// computador: a da equipe se grava pelo padConfigArquivo, que confere o arquivo da rede.
var PAD_CONFIG_ADAPTADOR = {
	ler: function (arquivo) {
		if (arquivo == PAD_CONFIGURACAO.EQUIPE) return padConfigData();

		var doc = padLerDesteComputador(arquivo);

		if (doc == null && PAD_DESTE_COMPUTADOR_CACHE[arquivo].erro) throw PAD_DESTE_COMPUTADOR_CACHE[arquivo].erro;

		return doc;
	},
	// o arquivo que não se lê e o valor que não serve (regras/configuracao.js: #PAD_150, #PAD_151): um aviso ao painel,
	// uma vez por chamada (a mesma seção é lida muitas vezes)
	avisar: function (texto) {
		for (var i = 0; typeof PADX_alerts != 'undefined' && PADX_alerts && i < PADX_alerts.length; i++) {
			if (PADX_alerts[i] == texto) return;
		}

		padAviso(texto);
	},
	gravar: function (arquivo, doc) {
		if (arquivo == PAD_CONFIGURACAO.EQUIPE) throw new Error('#PAD_099 - configuração: a da equipe se grava pelo editor (saveConfiguracaoDaEquipe).');

		var folder = new Folder(scriptPreferencesPath);

		if (!folder.exists) folder.create();

		padGravarJson(padArquivoDesteComputador(arquivo), doc, '\t');
		delete PAD_DESTE_COMPUTADOR_CACHE[arquivo];
	}
	// sem apagar: os arquivos antigos deste computador ficam no lugar no beta (regras/configuracao.js: gravar)
};

// Uma seção da configuração (da equipe ou deste computador), limpa e completa (pela tabela).
function padLerSecao(nome) {
	return PAD_CONFIGURACAO.ler(PAD_CONFIG_ADAPTADOR, nome);
}

// As seções só da rede que o arquivo da equipe não tem (regras/configuracao.js: naoConfiguradas). Sem o arquivo (a
// rede fora), nenhuma: isso é o #PAD_064, não falta de configuração
function padSecoesNaoConfiguradas() {
	try {
		padConfigData();
	} catch (err) {
		return [];
	}

	return PAD_CONFIGURACAO.naoConfiguradas(PAD_CONFIG_ADAPTADOR);
}

// o que cada seção só da rede liga, para o aviso
var PAD_O_QUE_A_SECAO_LIGA = {
	mapaDeDrives: 'o mapa de drives (DRIVES)',
	buscaDeCaminhos: 'o índice da busca das atrações (SEARCH)',
	registroDeUso: 'o registro de uso (REGISTRO_DE_USO)',
	webhookDoProjeto: 'o registro dos projetos (WEBHOOK_DO_PROJETO)',
	projetosRecentes: 'a lista dos projetos recentes (PROJETOS_RECENTES)',
	webhooksDoProjetista: 'os filmes recentes e o aviso do .aep que sumiu (WEBHOOKS_DO_PROJETISTA)',
	servidorPorPasta: 'o servidor das pastas que montam noutro servidor no Mac, como a edit_output (SERVIDOR_POR_PASTA)'
};
var PAD_NAO_CONFIGURADAS_AVISADO = false;

// O aviso, uma vez por sessão do After, de que o arquivo da equipe não tem as seções só da rede: sem ele, o que
// depende delas se desliga calado (a equipe acha que a lista está vazia). Nada no modo local.
function padAvisoNaoConfiguradas() {
	if (PAD_NAO_CONFIGURADAS_AVISADO || padLocalMode()) return;

	var faltam = padSecoesNaoConfiguradas();
	var nomes = [];

	if (!faltam.length) return;

	for (var i = 0; i < faltam.length; i++) nomes.push(PAD_O_QUE_A_SECAO_LIGA[faltam[i]] || faltam[i]);

	PAD_NAO_CONFIGURADAS_AVISADO = true;
	padAviso('#PAD_146 - configuração da equipe incompleta: o arquivo da equipe na rede não tem ' + nomes.join(', ') + '. Sem essas seções, isso fica desligado. Complete o arquivo da equipe (docs/webhook-projeto.md).');
}

// Grava seções deste computador ({ nome: valor }): o arquivo de cada uma é regravado inteiro, com as enviadas e as
// outras como estão (null tira a seção). Lança a mensagem da limpeza sem gravar nada.
function padGravarSecoes(valores) {
	return PAD_CONFIGURACAO.gravar(PAD_CONFIG_ADAPTADOR, valores);
}

// Para gravar num arquivo (o da equipe, ou outro ao salvar uma cópia da lista): lê o arquivo de novo (não o guardado), grava o
// documento inteiro (conferido antes de entrar no lugar do de antes: padGravarTrocando). O ler lança com o arquivo
// ilegível: o da equipe não é gravado (saveConfiguracaoDaEquipe); a cópia escolhida pela pessoa vira um documento novo
// (como sempre foi). lido: o texto da última leitura; antes: { texto, data } para o gravar conferir se ainda é o que foi
// lido (padGravarTrocando).
function padConfigArquivo(file) {
	return {
		lido: '',
		antes: null,
		ler: function () {
			if (!file.exists) return null;

			this.lido = readFileContent(file);

			return padConfigDoTexto(this.lido);
		},
		gravar: function (arquivo, doc) {
			padGravarJson(file, doc, '\t', this.antes);
			padConfigInvalidate();
		}
	};
}

/*

---------------------------------------------------------------
> a configuração da equipe
---------------------------------------------------------------

O arquivo da rede, a cópia deste computador (para o modo local e para quando a rede cai) e as variáveis globais do
host que vêm dela (padApplyConfig).

*/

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
			var path = PAD_TEXTO.trim(readFileContent(pointer));

			if (path != '') out.push(padFileFromText(path).parent.fsName + '/' + PAD_CONFIG_NAME);
		} catch (err) { }
	}

	var beside = new Folder(PADX_HOST_PATH).parent.parent.fsName + '/' + PAD_CONFIG_NAME;

	if (out[0] != beside) out.push(beside); // quase sempre é o mesmo arquivo: sem perguntar duas vezes por ele

	return out;
}

// Caminho esperado da configuração da equipe: o que o instalador gravou ou, sem ele, o arquivo ao lado da extensão.
function padSharedConfigPath() {
	return padSharedConfigCandidates()[0];
}

function padSharedConfigFile() {
	var list = padSharedConfigCandidates();

	for (var i = 0; i < list.length; i++) {
		var file = padLiteralFile(list[i]);

		if (file.exists) return file;
		// sem a pasta (o servidor não responde), não há troca nem arquivo antigo nela: o próximo lugar
		if (!file.parent.exists) continue;
		file = padArquivoOuTroca(file); // alguém pode estar salvando agora, ou caiu no meio
		if (file.exists) return file;

		// migração: só o arquivo antigo nesta pasta → a cópia com o nome novo (com um .bak.json, o novo já existiu: o
		// antigo não volta)
		var old = padLiteralFile(file.parent.fsName + '/' + PAD_CONFIG_OLD_NAME);

		if (old.exists && !padConfigBakFile(file).exists) {
			try {
				old.copy(file);
			} catch (err) { }

			return file.exists ? file : old;
		}
	}

	return null;
}

// a cópia da versão anterior do arquivo da equipe, ao lado dele (gravada a cada salvar)
function padConfigBakFile(file) {
	return padLiteralFile(padComMarca(file.fsName, 'bak'));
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
// a cada 1,5 s, contado do fim da conferência. Com a rede sem responder, os relógios esperam mais (padEsperaDepoisDe).
// Quem usa não altera o objeto (as funções padClean* devolvem cópias).
// O arquivo que não se lê (a gravação de outra pessoa no meio, a rede): vale a última leitura boa dele ou, sem ela, a
// cópia deste computador, e a próxima conferência lê de novo, mesmo com a mesma data; o erro fica em 'error'.
// Lança Error se não houver arquivo ou se ele não for um JSON válido e não houver nenhuma leitura boa.
//   visto → quando o arquivo da rede apareceu pela última vez; avisou → o #PAD_150 desta queda já foi ao painel
//   checked → quando a última conferência acabou; espera → quanto os relógios esperam depois dela
var PAD_CONFIG_CACHE = { path: '', stamp: -1, data: null, error: null, checked: 0, espera: 0, visto: 0, avisou: false };
var PAD_CONFIG_SUMIU_MS = 10000; // quanto o arquivo pode faltar, com a pasta dele no ar, antes do modo local

function padConfigData() {
	var c = PAD_CONFIG_CACHE;
	var now = new Date().getTime();

	if (padAindaVale(c.checked, Math.max(1500, PAD_DO_RELOGIO && c.espera || 0)) && c.stamp != -1) {
		if (c.error && !c.data) throw c.error;

		return c.data;
	}

	try {
		return padConfigConferir(now);
	} finally {
		c.checked = new Date().getTime();
		c.espera = padEsperaDepoisDe(c.checked - now);
	}
}

// Confere a data na rede e, se mudou, lê (o padConfigData sem a leitura guardada)
function padConfigConferir(now) {
	var c = PAD_CONFIG_CACHE;
	var file = padConfigFile();
	var stamp = file ? padDataDoArquivo(file) : 0;

	// saiu do lugar entre o "existe" e a data (outra pessoa salvando): pergunta de novo
	if (file && !stamp) {
		file = padConfigFile();
		stamp = file ? padDataDoArquivo(file) : 0;
	}

	if (padConfigSumiuAgora(stamp ? file : null, now)) return c.data;

	if (!file) {
		c.stamp = -1;
		c.path = '';
		throw new Error(padNoSharedListError());
	}

	var copy = padConfigCopyFile();

	if (file.fsName != copy.fsName) c.visto = new Date().getTime();

	if (file.fsName != c.path || stamp != c.stamp || c.error) {
		var before = file.fsName == c.path ? c.data : null;
		var beforeStamp = file.fsName == c.path && c.data && c.stamp > 0 ? c.stamp : 0;

		c.path = file.fsName;
		c.error = null;

		try {
			var text = readFileContent(file);

			c.data = padConfigDoTexto(text);
			c.stamp = stamp || 1; // sem a data, salvar o que se leu aqui dá #PAD_065
			c.avisou = false;

			// lida da rede: guarda a cópia para o modo local (e para quando a rede cair)
			if (file.fsName != copy.fsName) {
				try {
					var folder = new Folder(scriptPreferencesPath);

					if (!folder.exists) folder.create();
					padGravarTrocando(copy, padJsonSemPares(text));
				} catch (err) { }
			}
		} catch (err) {
			// a data desta leitura não fica guardada (só a da leitura boa que está valendo): a próxima lê de novo
			c.error = err;
			c.data = before || padConfigDaCopia(file, copy);
			c.stamp = beforeStamp;

			// uma vez por queda, na janela que perceber primeiro (sem nenhuma leitura boa, o aviso é o da tabela de seções)
			if (c.data && !c.avisou) {
				c.avisou = true;
				padAviso(padAvisoDaEquipeIlegivel());
			}
		}
	}

	if (c.error && !c.data) throw c.error;

	return c.data;
}

function padAvisoDaEquipeIlegivel() {
	return '#PAD_150 - configuração: o arquivo da equipe não pôde ser lido agora (' + PAD_CONFIG_CACHE.error.message + '); vale a última leitura boa, e salvar espera ele voltar.';
}

// A data da lista de produções que o painel conhece, para ele saber que ela mudou e para salvar conferir: a do conteúdo
// que está valendo. ilegível: 1, sempre o mesmo (o painel não fica recarregando) e diferente de qualquer data (salvar o que
// o editor mostra por cima, quando o arquivo voltar, dá #PAD_065). sem arquivo: 0
function padConfigStamp() {
	try {
		padConfigData();
	} catch (err) { }

	return padStampDoLido();
}

// A mesma data, a do que já está na memória, sem ir à rede: para mandar ao editor junto com uma lista que acabou de sair
// dela (outra ida poderia trazer a data nova de uma mudança que a lista não tem)
function padStampDoLido() {
	var c = PAD_CONFIG_CACHE;
	var date = c.error ? 1 : Math.max(c.stamp, 0);

	return date && c.data ? padStampDaLista(date, c.data) : date;
}

// As listas que já foram ao painel, com o stamp de cada uma: [{ stamp, date, data }]. No salvar, a lista na rede tem de ser
// a do stamp que o editor mandou: só a data não basta (o cache da rede repete a velha, ou ela não vem).
// 'X = X || []': o host recarregado entre abrir e salvar não perde a conta.
// guarda 8: três janelas abertas, cada uma com uma lista, e mais cinco salvares (cada uma é a configuração inteira, com os
// ícones). a que saiu daqui ainda é conferida pela data
var PAD_LISTAS_MOSTRADAS = PAD_LISTAS_MOSTRADAS || [];
var PAD_LISTAS_MOSTRADAS_MAX = 8;

// O stamp da lista: a data dela. a mesma data com outro conteúdo ganha uma fração: um stamp nunca vale por duas listas
function padStampDaLista(date, data) {
	var list = PAD_LISTAS_MOSTRADAS;
	var stamp = date;
	var i;

	// o vigia pergunta a cada 2 s: o mesmo objeto responde sem comparar o conteúdo
	for (i = 0; i < list.length; i++) {
		if (list[i].date == date && list[i].data === data) return list[i].stamp;
	}

	for (i = 0; i < list.length; i++) {
		if (list[i].date != date) continue;
		if (padMesmaLista(list[i].data, data)) {
			list[i].data = data; // relido da rede (ela voltou, o host recarregou): o próximo pedido já acha o objeto
			return list[i].stamp;
		}
		stamp = list[i].stamp + 0.01;
	}

	list.push({ stamp: stamp, date: date, data: data });
	if (list.length > PAD_LISTAS_MOSTRADAS_MAX) list.shift();

	return stamp;
}

// A lista que foi ao painel com este stamp | null (nunca foi, ou o After foi reiniciado)
function padListaMostrada(stamp) {
	for (var i = 0; i < PAD_LISTAS_MOSTRADAS.length; i++) {
		if (PAD_LISTAS_MOSTRADAS[i].stamp == stamp) return PAD_LISTAS_MOSTRADAS[i];
	}

	return null;
}

// O mesmo documento? escrito de outro jeito (os espaços, o BOM, os \uXXXX) também é
function padMesmaLista(a, b) {
	return a === b || JSON.stringify(a) === JSON.stringify(b);
}

// O texto do arquivo da equipe → o documento; lança se não for um JSON ou se não for um objeto (um 'null' gravado)
function padConfigDoTexto(text) {
	var data = JSON.parse(String(text).replace(/^\uFEFF/, '')); // o BOM do Bloco de Notas não é do JSON

	if (!data || typeof data != 'object' || data instanceof Array) throw new Error('o arquivo não tem uma configuração');

	return data;
}

// a cópia deste computador, no lugar do arquivo da rede que não se leu (null se ela também não serve)
function padConfigDaCopia(file, copy) {
	if (file.fsName == copy.fsName) return null;

	var data = padLerJson(copy, null);

	return data && typeof data == 'object' ? data : null;
}

// O arquivo da rede, que estava lá há pouco, não aparece, mas a pasta dele sim: outra pessoa está salvando (e o macOS
// lembra do "não existe" por uns segundos). A leitura de antes continua valendo: sem isso, por um instante o padeiro
// entraria no modo local, e os renders iriam para o output local.
function padConfigSumiuAgora(file, now) {
	var c = PAD_CONFIG_CACHE;
	var copy = padConfigCopyFile().fsName;

	if (!c.data || !c.path || c.path == copy || c.stamp == -1) return false;
	if (now < c.visto || now - c.visto > PAD_CONFIG_SUMIU_MS + (c.espera || 0)) return false; // mais o que os relógios esperaram
	if ((file && file.fsName != copy) || padLocalForced()) return false;

	return padLiteralFile(c.path).parent.exists;
}

// Antes de uma ação: se a última conferência caiu na cópia deste computador, confere de novo, uma vez, no começo. Sem isso,
// o clique logo depois de uma conferência que falhou herdava o modo local com a rede já de volta (o render ia para o
// output local)
function padConfigDaAcao() {
	if (PAD_CONFIG_CACHE.path == padConfigCopyFile().fsName) PAD_CONFIG_CACHE.checked = 0;
}

// Depois de gravar: a próxima leitura vai ao arquivo (a data pode não mudar em menos de 1 s na rede).
function padConfigInvalidate() {
	PAD_CONFIG_CACHE.stamp = -1;
	PAD_CONFIG_CACHE.checked = 0;
	PAD_CONFIG_APLICADA = null; // e reaplica, mesmo com a mesma data
}

function padNoSharedListError() {
	if (padLocalForced()) return '#PAD_096 - modo local: não há uma cópia da configuração neste computador. desligue o modo local (configuração > DESTE COMPUTADOR) com a rede conectada.';

	return '#PAD_064 - lista de produções compartilhada não encontrada: ' + padDisplayPath(padSharedConfigPath()) + '. verifique a conexão com a rede (o arquivo fica junto do padeiro).';
}

// O arquivo (e a data) da configuração da equipe que padApplyConfig aplicou por último.
var PAD_CONFIG_APLICADA = null;

// Aplica a configuração compartilhada nas variáveis globais do host (drives e renomear). Segue o relógio da leitura
// (padConfigData): só reaplica quando ela releu o arquivo, e o padConfigInvalidate de quem grava vale para as duas.
function padApplyConfig() {
	try {
		padConfigData();
	} catch (err) { } // sem o arquivo: a tabela devolve o padrão das seções

	var aplicada = PAD_CONFIG_CACHE.path + '|' + PAD_CONFIG_CACHE.stamp;

	if (aplicada == PAD_CONFIG_APLICADA) return;

	PAD_CONFIG_APLICADA = aplicada;

	var d = padLerSecao('mapaDeDrives');
	var map = {};
	var reverse = {};
	var shares = {};

	for (var i = 0; i < d.drives.length; i++) {
		map[d.drives[i].letter] = d.drives[i].path;
		reverse[d.drives[i].path] = d.drives[i].letter + ':';
	}

	for (var j = 0; j < d.shares.length; j++) shares[d.shares[j].share] = d.shares[j].server;

	PAD_MAPA_DE_DRIVES = d;
	DRIVE_MAP = map;
	UNC_TO_DRIVE = reverse;
	PAD_SHARE_SERVERS = shares;
	PAD_DEFAULT_SERVER = d.defaultServer;

	var r = padLerSecao('regraDoRenomear');

	PAD_RENAME_FORMATS = r.formatos;
	PAD_RENAME_FIXED = r.fixed;
	PAD_RENAME_OPTIONS = { removeSpecial: r.removeSpecial !== false, textCase: r.textCase || 'upperCase' };
	PAD_RENAME_SEPARATOR = r.separator || ' - '; // também o dos nomes criados pelos templates
	renameRefArray = padRenameRefs(r.formatos);

	PAD_ORGANIZE = padLerSecao('organizar');

	// busca de caminhos: o endereço do webhook da busca e os caminhos fixos
	var search = padLerSecao('buscaDeCaminhos');

	PS_INDEX_URL = search.url;
	PS_CAMINHOS_FIXOS = search.caminhosFixos;
}

/*

---------------------------------------------------------------
> deste computador (configuração > DESTE COMPUTADOR)
---------------------------------------------------------------

As seções deste computador ficam na tabela de seções (regras/configuracao.js): 'computador_config.json' na pasta de
dados do usuário, com a sigla do designer, a pasta dos projetos, o output local, os presets de render, as produções
deste computador, o modo local, o registro de uso ligado, o índice local, a lista dos templates e as fontes. O
adaptador dos arquivos é o daqui (padLerSecao / padGravarSecoes).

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
		sigla: sigla == padSiglaDoLogin() ? '' : sigla,
		siglaDoLogin: padSiglaDoLogin(),
		projects: padLerSecao('pastaDosProjetos'),
		outputs: padLerSecao('outputLocal'),
		render: padLerSecao('presetsDeRender'),
		productions: padProducoesDesteComputador(),
		registroDeUsoLigado: padLerSecao('registroDeUsoLigado'),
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

// a: { sigla, projects, outputs, render: { final, preview }, productions, registroDeUsoLigado, localMode, search, fontsUpload, fontsCheck, lists }
// (só os campos enviados mudam; o computador_config.json é regravado inteiro pela tabela, limpo, sem as chaves
// antigas; o arquivo antigo fica no lugar no beta)
PADX.savePrefsDesteComputador = function (a) {
	var campos = { pastaDosProjetos: a.projects, outputLocal: a.outputs, presetsDeRender: a.render, registroDeUsoLigado: a.registroDeUsoLigado, indiceLocal: a.search, fontesNoBanco: a.fontsUpload, fontesConferir: a.fontsCheck, listaDosTemplates: a.lists };
	// as produções deste computador vão sempre: sem a lista guardada, a convertida das pastas de antes ('templates', que
	// sai do arquivo nesta gravação)
	var valores = { producoesDesteComputador: padProducoesDesteComputador() };

	for (var campo in campos) {
		if (campos.hasOwnProperty(campo) && campos[campo] != null) valores[campo] = campos[campo];
	}

	// a sigla igual à do login fica vazia (vale a do login, mesmo se o login mudar)
	if (a.sigla != null) {
		var sigla = PAD_CONFIGURACAO.limpar('sigla', a.sigla);

		valores.sigla = sigla == padSiglaDoLogin() ? '' : sigla;
	}

	if (a.productions != null) {
		var team = padLerSecao('producoes');
		var names = {};
		var p;

		var mapa = padMapaDeDrives();

		for (p = 0; p < team.length; p++) if (!PAD_CAMINHOS.desteComputador(team[p].templatesPath, mapa)) names[team[p].name.toUpperCase()] = true;

		for (p = 0; p < a.productions.length; p++) {
			var pname = PAD_TEXTO.trim(a.productions[p].name || '');
			var ppath = PAD_TEXTO.trim(a.productions[p].path || '');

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
		try {
			d = PAD_CONFIG_ADAPTADOR.ler(arquivos[a]);
		} catch (err) {
			d = null; // ilegível: a leitura da seção já avisou
		}

		if (d && d.templates) break;
	}

	d = d || {};
	var old = d.templates && typeof d.templates == 'object' ? d.templates : {};
	var team = padLerSecao('producoes');
	var mapa = padMapaDeDrives();
	var rows = [];

	for (var i = 0; i < team.length; i++) {
		if (PAD_CAMINHOS.desteComputador(team[i].templatesPath, mapa)) rows.push({ name: team[i].name, path: old[team[i].name] });
	}

	return PAD_CONFIGURACAO.limpar('producoesDesteComputador', rows);
}

// Produção escolhida no rodapé do painel de templates, gravada em 'selected_production.json'. → { name, stamp }
function padProducaoEscolhida() {
	var file = new File(scriptPreferencesPath + '/selected_production.json');
	var name = padLerJson(file, {}).name || null;

	return { name: name, stamp: padConfigStamp() }; // a lista mudou (editor, script ou outra pessoa)?
}

PADX.selectedProducao = function () {
	return padProducaoEscolhida();
};

// Grava a produção escolhida (o painel de templates escolhe; os outros painéis e o registro de uso leem).
PADX.setProducao = function (a) {
	padGravarAcessorio(scriptPreferencesPath + '/selected_production.json', { name: a.name });

	return { name: a.name };
};

/*

---------------------------------------------------------------
> primeira vez (o tour da barra)
---------------------------------------------------------------

Sem a configuração da equipe (nem na rede, nem a cópia deste computador), a barra abre o tour (js/tour.js):
achar o arquivo na rede, criar um novo numa pasta ou ficar só neste computador (modo local, com os padrões).
O caminho escolhido vai para 'shared_config.txt', o mesmo arquivo que o instalador grava.

*/

// → { needed, expected, sigla }
PADX.setupStatus = function () {
	var file = null;

	try {
		file = padConfigFile();
	} catch (err) { }

	return { needed: !file, expected: padDisplayPath(padSharedConfigPath()), sigla: padSigla() };
};

function padSetupPointer(path) {
	var folder = new Folder(scriptPreferencesPath);

	if (!folder.exists) folder.create();

	padGravarTrocando(scriptPreferencesPath + '/shared_config.txt', String(path));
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
	var file = padFileFromText(a.path);
	var name = padDecodedName(file);

	if (!file.exists) throw new Error('#PAD_101 - primeira vez: o arquivo não foi encontrado.');
	if (name != PAD_CONFIG_NAME && name != PAD_CONFIG_OLD_NAME) throw new Error('#PAD_101 - primeira vez: escolha o ' + PAD_CONFIG_NAME + ' (a configuração da equipe).');

	try {
		padLerJson(file);
	} catch (err) {
		throw new Error('#PAD_101 - primeira vez: ' + name + ' não é uma configuração válida (JSON).');
	}

	padSetupPointer(file.fsName);

	return padSetupSummary();
};

// Cria a configuração da equipe na pasta (com os padrões; se já houver uma lá, usa ela). a: { folder } → resumo
PADX.setupCreateConfig = function (a) {
	var folder = padFolderFromText(a.folder);

	if (!folder.exists) throw new Error('#PAD_101 - primeira vez: a pasta não foi encontrada.');

	var file = padLiteralFile(folder.fsName + '/' + PAD_CONFIG_NAME);
	var existed = file.exists;

	if (!existed) {
		try {
			padGravarJson(file, { PRODUCTIONS: [] }, '\t');
		} catch (err) {
			throw new Error('#PAD_101 - primeira vez: não deu para gravar em ' + padDisplayPath(folder.fsName) + ' (sem permissão?).');
		}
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
	if (!copy.exists) padGravarJson(copy, { PRODUCTIONS: [] }, '\t');

	PADX.savePrefsDesteComputador({ localMode: true });

	return { local: true };
};
