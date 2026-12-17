// O curl do host (o plano B, sem o Node do painel): a linha de comando vem da regra (regras/curl.js); aqui, o arquivo
// do corpo e a chamada. Trava o After até a resposta (no máximo o maximo, em segundos).
// o: { url, corpo (o objeto do POST; ausente: um GET), saida (o caminho onde gravar a resposta), conectar, maximo,
//      status, redirecionar, tlsDaEmpresa } → o texto que o curl devolveu ('' sem url ou sem resposta)
function padCurl(o) {
	if (!o || !o.url) return '';

	var body = null;
	var out = '';

	if (o.corpo !== undefined) {
		padEnsureFolder(tempPath);
		body = new File(tempPath + '/curl_' + new Date().getTime() + '_' + Math.floor(Math.random() * 100000) + '.json');
		body.encoding = 'UTF-8';
		writeFileContent(body, JSON.stringify(o.corpo));
	}

	try {
		out = String(system.callSystem(PAD_CURL.comando({
			sistema: appOs,
			url: o.url,
			corpo: body ? body.fsName : '',
			saida: o.saida,
			conectar: o.conectar,
			maximo: o.maximo,
			status: o.status,
			redirecionar: o.redirecionar,
			tlsDaEmpresa: o.tlsDaEmpresa
		})) || '');
	} catch (err) {
		out = '';
	}

	if (body) {
		try {
			body.remove();
		} catch (err2) { }
	}

	return out;
}

// O registro de uso (e os scripts de template da rede que ainda chamam por este nome): o POST do JSON ao webhook.
function sendToWebhookWithCurl(data, webhookURL) {
	return padCurl({ url: webhookURL, corpo: data, conectar: 3, maximo: 5, tlsDaEmpresa: true });
}
