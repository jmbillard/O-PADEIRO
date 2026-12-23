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

		// sem o arquivo do corpo, não há o que enviar: como sem resposta
		try {
			padGravarTexto(body, JSON.stringify(o.corpo));
		} catch (err0) {
			return '';
		}
	}

	try {
		out = String(system.callSystem(PAD_CURL.command({
			os: appOs,
			url: o.url,
			bodyFile: body ? body.fsName : '',
			outputFile: o.saida,
			connectTimeout: o.conectar,
			maxTime: o.maximo,
			withStatus: o.status,
			followRedirects: o.redirecionar,
			companyTls: o.tlsDaEmpresa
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
