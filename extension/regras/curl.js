/*

---------------------------------------------------------------
> REGRA — a linha de comando do curl (o plano B do host)
---------------------------------------------------------------

Sem o Node do painel, o host fala com a rede pelo curl (system.callSystem): o registro de uso, o webhook do projeto
e o download do índice da busca. Os três montam a linha aqui, do mesmo jeito:
  - o corpo do POST nunca vai na linha de comando: vai num arquivo (--data-binary @arquivo), que o host grava em
    UTF-8. assim %, &, aspas, acentos e a barra invertida no fim do texto chegam inteiros nos dois sistemas;
  - --connect-timeout e --max-time sempre: sem eles, um servidor que não responde trava o After;
  - -s: sem a barra de progresso misturada na resposta;
  - no Mac, cada valor entre aspas simples (a aspa simples de dentro vira '\''); no Windows, entre aspas duplas,
    pelo cmd.exe: a aspa dupla de dentro sai (nenhum caminho nem endereço válido tem uma) e a barra invertida no fim
    dobra (senão ela escaparia a aspa que fecha).

comando(o) → a linha do curl. o:
  sistema       → 'Win' ou 'Mac' (o appOs do host)
  url           → o endereço (já validado pela configuração: sem espaços, aspas nem símbolos do terminal)
  corpo         → o caminho do arquivo com o corpo do POST, já gravado ('' ou ausente: um GET)
  saida         → o caminho do arquivo onde gravar a resposta (-o); ausente: a resposta sai no texto do comando
  conectar      → o --connect-timeout, em segundos
  maximo        → o --max-time, em segundos
  status        → true: o código HTTP na última linha da resposta (-w)
  redirecionar  → true: segue redirecionamento e aceita a resposta comprimida (-L --compressed)
  tlsDaEmpresa  → true: aceita o certificado da rede da empresa (TLS_DA_EMPRESA, abaixo)

Regra compartilhada (ADR 0005): ES3, sem After e sem DOM. O host carrega por #include (a variável global PAD_CURL,
usada por padCurl em host/lib/functions/web lib.js) e o teste em Node por require: node extension/scripts/test-regras.js.

*/

(function (root) {
	// o único lugar do -k: a rede da empresa intercepta o TLS com um certificado próprio, que o curl do sistema não
	// conhece, e sem -k os webhooks da equipe recusam a conexão. --tlsv1.2 pede pelo menos o TLS 1.2. trocar isso
	// (pelo certificado da empresa no --cacert, por exemplo) é uma decisão à parte: muda aqui e vale para todos
	var TLS_DA_EMPRESA = '-k --tlsv1.2';

	function aspasDoMac(value) {
		return "'" + String(value).replace(/'/g, "'\\''") + "'";
	}

	function aspasDoWindows(value) {
		var text = String(value).replace(/"/g, '');
		var fim = text.match(/\\+$/);

		if (fim) text += fim[0];

		return '"' + text + '"';
	}

	function segundos(value, padrao) {
		var n = parseInt(value, 10);

		return n > 0 ? n : padrao;
	}

	function comando(o) {
		o = o || {};

		var win = o.sistema == 'Win';
		var aspas = win ? aspasDoWindows : aspasDoMac;
		var parts = [win ? 'cmd.exe /c curl.exe' : 'curl', '-s'];

		if (o.redirecionar) parts.push('-L --compressed');
		if (o.tlsDaEmpresa) parts.push(TLS_DA_EMPRESA);

		parts.push('--connect-timeout ' + segundos(o.conectar, 5));
		parts.push('--max-time ' + segundos(o.maximo, 10));

		if (o.corpo) parts.push('-X POST -H "Content-Type: application/json" --data-binary @' + aspas(o.corpo));
		if (o.saida) parts.push('-o ' + aspas(o.saida));
		if (o.status) parts.push('-w "\\n%{http_code}"');

		parts.push(aspas(o.url));

		return parts.join(' ');
	}

	// a resposta de um comando com status: o texto e o código HTTP da última linha (0: sem resposta)
	function resposta(out) {
		var lines = String(out == null ? '' : out).replace(/\s+$/, '').split(/\r?\n/);
		var status = parseInt(lines.pop(), 10) || 0;

		return { status: status, texto: lines.join('\n') };
	}

	var api = { comando: comando, resposta: resposta, TLS_DA_EMPRESA: TLS_DA_EMPRESA };

	root.PAD_CURL = api;

	if (typeof module === 'object' && module && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : this);
