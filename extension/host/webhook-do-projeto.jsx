/* eslint-disable no-undef */
/*

---------------------------------------------------------------
> o webhook do projeto e os projetos recentes
---------------------------------------------------------------

O envio ao webhook do projeto (regras/webhook-do-projeto.js; docs/webhook-projeto.md): o projeto criado, aberto ou
alterado n'O PROJETISTA.

Os projetos recentes: todo .aep aberto no After (por qualquer caminho) e todo projeto salvo pela primeira vez vai ao
registro do projeto, em segundo plano (regras/projetos-recentes.js). a barra percebe a troca do projeto aberto e
pede o envio; o mesmo .aep registrado há menos de 10 min (pela barra ou pel'O PROJETISTA) não vai de novo. as marcas
ficam em 'projetos-registrados.json', na pasta de dados deste computador

*/

// o envio ao webhook do projeto (regras/webhook-do-projeto.js; docs/webhook-projeto.md), ou null.
// momento: 'criado' (projectCreate: todo projeto criado), 'aberto' (projectOpenFile: todo .aep aberto pelo JÁ NA
// PASTA) ou 'alterado' (projectSave: o Alterar ligando o projeto a um card); a regra decide se envia (fora do
// modo local e com a URL na configuração da equipe, aba TELEMETRIA; com os projetos recentes desligados, só o cadastro e o card). a: { atracao, quadro, tipo, atracaoNova,
// card, filme } (a janela de projeto manda; filme: { ano }, só no filme); a categoria vem do tipo (aba TIPOS DE PROJETO). o card ({ id, claquete }) só vai no envio, nunca nos metadados do
// projeto (ADR 0001). Com o endereço do PROMeiro na configuração (aba BUSCAR), o envio é montado mesmo sem a URL do
// n8n: com a chave ligada, O PROJETISTA manda ao PROMeiro (jmbillard/TEXTAO#144). Um erro aqui não desfaz o que foi
// feito: null, com o aviso ao painel (#PAD_152; o erro não fica igual a "nada a enviar")
function padEnvioDoProjeto(momento, a, pasta, output, aep) {
	try {
		// o registro é da equipe: o .aep deste computador (pasta do usuário, Área de Trabalho, Auto-Save) nem vai ao servidor. o
		// 'alterado' leva o card, e esse vai sempre
		if (momento != 'alterado' && !(PAD_PROJETOS_RECENTES.aepDoRegistro(aep) && PAD_CAMINHOS.daRede(aep, padMapaDeDrives()))) return null;

		var envio = PAD_WEBHOOK_DO_PROJETO.envio({
			momento: momento,
			url: padLerSecao('webhookDoProjeto').url,
			promeiro: padPromeiroUrl() != '',
			modoLocal: padLocalMode(),
			versao: PADX_VERSION,
			atracao: { nome: String(a.atracao || ''), tipo: String(a.tipo || ''), nova: a.atracaoNova === true, quadro: String(a.quadro || ''), pasta: pasta, output: output, aep: aep, filme: a.filme || null, categoria: PAD_CONFIGURACAO.categoriaDoTipo(padLerSecao('tiposDeProjeto'), a.tipo) },
			card: a.card || null,
			designer: { login: String(system.userName || ''), sigla: padSigla() },
			registro: padLerSecao('projetosRecentes').ligado // desligados (aba TELEMETRIA): o só registro não vai
		});

		// o .aep já vai registrado por este envio: a barra não manda o registro dele de novo (projectRegistro)
		if (envio) padRegistroMarcar(aep);

		return envio;
	} catch (err) {
		padAviso('#PAD_152 - webhook do projeto: o envio do projeto ' + momento + ' não foi montado (' + (err && err.message ? err.message : err) + '); o projeto ficou como estava, só o registro não vai.');

		return null;
	}
}

function padRegistroFile() {
	return new File(scriptPreferencesPath + '/projetos-registrados.json');
}

function padRegistroMarcas() {
	var file = padRegistroFile();

	if (!file.exists) return {};

	try {
		var data = JSON.parse(readFileContent(file));

		return data && typeof data == 'object' && !(data instanceof Array) ? data : {};
	} catch (err) {
		return {};
	}
}

// marca o .aep como registrado agora (se ainda não estava), e tira as marcas vencidas
function padRegistroMarcar(aep) {
	var r = PAD_PROJETOS_RECENTES.devoRegistrar(padRegistroMarcas(), aep, new Date().getTime());

	if (!r.enviar) return;

	var folder = new Folder(scriptPreferencesPath);

	if (!folder.exists) folder.create();
	saveTextFile(JSON.stringify(r.marcas), padRegistroFile().fsName);
}

// Barra (em segundo plano): o registro do .aep aberto agora → { envio } (o webhook do projeto, sem card e sem cadastro),
// ou { envio: null } (sem arquivo, fora da rede, já registrado há pouco, no modo local ou sem para onde mandar). momento 'criado'
// quando o arquivo nasceu há pouco (o projeto novo salvo pela primeira vez, o "salvar como"), senão 'aberto'. a
// atração, a pasta e o output vêm dos dados do padeiro no projeto; sem eles, vai só o .aep
PADX.projectRegistro = function () {
	var file = app.project.file;

	if (!file) return { envio: null };

	// o arquivo da equipe sem as seções só da rede: o registro e a lista se desligam calados. o aviso, uma vez
	padAvisoNaoConfiguradas();

	var aep = padDisplayPath(file.fsName);
	var agora = new Date().getTime();
	var nasceu = 0;

	try {
		nasceu = file.created ? file.created.getTime() : 0;
	} catch (err) { }

	if (!PAD_PROJETOS_RECENTES.devoRegistrar(padRegistroMarcas(), aep, agora).enviar) return { envio: null };

	var m = padMetaRead();
	var momento = agora - nasceu < PAD_PROJETOS_RECENTES.ESPERA ? 'criado' : 'aberto';

	return { envio: padEnvioDoProjeto(momento, { atracao: m.atracao, quadro: m.quadro }, padNoVolumeSuffix(m.pasta), padNoVolumeSuffix(m.output), aep) };
};

// Plano B do envio ao webhook do projeto, sem o Node do painel: o POST pelo curl do host (padCurl, como o registro de
// uso), com a URL da configuração (a validada, nunca a que vem do painel). Trava o After até a resposta (no máximo
// 8 s): por isso é só o plano B.
// a: { envio: { corpo } } → { status (o HTTP; 0: sem resposta), texto (o corpo da resposta) }
PADX.projectWebhook = function (a) {
	var url = padLerSecao('webhookDoProjeto').url;

	if (!url || padLocalMode() || !a || !a.envio || !a.envio.corpo) return { status: 0, texto: '' };

	var res = PAD_CURL.parseResponse(padCurl({ url: url, corpo: a.envio.corpo, conectar: 3, maximo: 8, status: true, tlsDaEmpresa: true }));

	return { status: res.status, texto: res.text };
};
