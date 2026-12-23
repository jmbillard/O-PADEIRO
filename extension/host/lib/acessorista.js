// O ACESSORISTA: os endereços da busca de caminhos (o índice da equipe e os filmes recentes), os caminhos fixos,
// a abertura de pastas (montagem SMB no macOS) e a conversão de caminhos Windows / macOS.

// Os filmes criados na base nos últimos dias (O PROJETISTA mostra com o campo vazio e marca os que ainda não têm
// pasta). O workflow (PROMO: FILMES PARA O PADEIRO) responde { filmes: [{ titulo, ano, exibicao, sessao, poster, … }] }.
// O endereço fica na configuração da equipe (regras/configuracao.js: webhooksDoProjetista.filmes; PADX.searchInfo).

// Os projetos recentes (O PROJETISTA mostra ao clicar no campo vazio), para quem não tem a chave do Padeiro: o endereço
// da leitura fica na configuração da equipe, aba TELEMETRIA (regras/configuracao.js: projetosRecentes; PADX.searchInfo)

// O .aep que sumiu do disco (o Padeiro confere a pasta e o arquivo), também para quem não tem a chave: o workflow PADEIRO -
// PROJETO SUMIU apaga os registros dele da tabela projetos. POST { aep } → { apagados } (docs/webhook-projeto.md). O
// endereço fica na configuração da equipe (regras/configuracao.js: webhooksDoProjetista.sumiu; PADX.searchInfo).

var PS_COPY_MAX_AGE = 30 * 1000; // idade máxima (ms) da cópia do índice antes de a janela de projeto baixar de novo

// A cópia do índice da busca neste computador, a mesma para o acessorista e a janela de projeto: o nome dela e os de
// antes (lidos enquanto não há a cópia com o nome de agora; o próximo download grava a de agora) ficam na tabela de
// seções (regras/configuracao.js: COPIA_DA_BUSCA).
var PS_COPY = PAD_CONFIGURACAO.COPIA_DA_BUSCA;

function psSlashes(path) {
	return String(path || '').replace(/\\/g, '/');
}

// A cópia do índice com o nome de agora (onde o download grava).
function psCopyFile() {
	return new File(tempFolder.fsName + '/' + PS_COPY.arquivo);
}

// os caminhos das cópias com os nomes de antes (para o painel, que lê pelo Node)
function psOldCopyPaths() {
	var out = [];

	for (var i = 0; i < PS_COPY.arquivosAntigos.length; i++) out.push(new File(tempFolder.fsName + '/' + PS_COPY.arquivosAntigos[i]).fsName);

	return out;
}

// A cópia para ler: a de agora ou, sem ela, a do nome de antes.
function psCopyToRead() {
	return new File(tempFolder.fsName + '/' + PAD_CONFIGURACAO.paraLer(PS_COPY, function (nome) {
		return new File(tempFolder.fsName + '/' + nome).exists;
	}));
}

function psCopyIsFresh(file) {
	return file.exists && new Date().getTime() - file.modified.getTime() < PS_COPY_MAX_AGE;
}

// Onde o compartilhamento já está montado neste Mac ('' se não está). o mount escreve o endereço codificado (EDIT%20IN)
function psMountedSharePath(server, share) {
	var output = '';

	if (!server || !share) return '';

	try {
		output = system.callSystem('/sbin/mount');
	} catch (err) {
		return '';
	}

	// //dominio;ana@servidor/EDIT%20IN on /Volumes/EDIT IN (smbfs, nodev, …): o nome pode ter ' on ' e parênteses
	var lines = String(output).replace(/\\040/g, ' ').split(/\r?\n/);
	var mounts = [];

	for (var i = 0; i < lines.length; i++) {
		var end = lines[i].lastIndexOf(' (smbfs');
		var on = lines[i].indexOf(' on /Volumes/');

		if (end < 0 || on < 0 || on > end) continue;

		var source = /^\/\/(?:[^\/]*@)?([^\/@]+)\/(.+)$/.exec(lines[i].substring(0, on));

		// o compartilhamento inteiro: uma pasta de dentro montada à parte (//srv/VFX/imagem) não é o 'imagem'
		if (!source || !PAD_CAMINHOS.mesmoNome(File.decode(source[2]), share)) continue;

		mounts.push({ server: psNomeDoServidor(source[1]), path: lines[i].substring(on + 4, end).replace(/\/+$/, '') });
	}

	// o nome exato ganha sempre
	var wanted = psNomeDoServidor(server);

	for (var e = 0; e < mounts.length; e++) {
		if (mounts[e].server == wanted) return mounts[e].path;
	}

	// sem ele, o mesmo servidor dito de outro jeito, se for um só
	var known = psServidoresConhecidos();
	var found = null;

	for (var m = 0; m < mounts.length; m++) known.push(mounts[m].server);

	for (var o = 0; o < mounts.length; o++) {
		if (!psMesmoServidor(mounts[o].server, wanted, share, known)) continue;
		if (found && found.server != mounts[o].server) return '';

		found = found || mounts[o];
	}

	return found ? found.path : '';
}

// O nome do servidor para comparar: em minúsculas, sem a porta nem o sufixo do Bonjour (srv._smb._tcp.local)
function psNomeDoServidor(server) {
	return String(server || '').toLowerCase().replace(/:\d+$/, '').replace(/\._smb\._tcp\.local$/, '');
}

function psEhIp(server) {
	return /^\d+\.\d+\.\d+\.\d+$/.test(server);
}

function psNomeCurto(server) {
	return psEhIp(server) ? server : server.split('.')[0];
}

// Dois nomes diferentes do mesmo servidor? na dúvida, não: o volume errado abriria a pasta de outro lugar
//   o curto e o completo (srv e srv.empresa.com), se não se conhece outro completo com o mesmo curto (known);
//   o IP e o nome, se no mapa de drives este compartilhamento está nos dois, um pela letra e o outro pelos volumes sem
//   letra (duas letras, ou o servidor pela pasta, são dois lugares)
function psMesmoServidor(a, b, share, known) {
	if (a == b) return true;

	if (!psEhIp(a) && !psEhIp(b)) {
		var full = a.indexOf('.') < 0 ? b : a;
		var curto = full == a ? b : a;

		if (curto.indexOf('.') >= 0 || psNomeCurto(full) != curto) return false;

		for (var k = 0; k < known.length; k++) {
			if (known[k] != full && known[k] != curto && psNomeCurto(known[k]) == curto) return false;
		}

		return true;
	}
	if (psEhIp(a) && psEhIp(b)) return false;

	var porPasta = padLerSecao('servidorPorPasta') || [];

	for (var p = 0; p < porPasta.length; p++) {
		var fixo = psNomeCurto(psNomeDoServidor(porPasta[p].servidor));

		if (fixo == psNomeCurto(a) || fixo == psNomeCurto(b)) return false;
	}

	var places = psServidoresDoShare(share);

	if (places.letras.length != 1 || places.volumes.length != 1) return false;

	var letra = places.letras[0];
	var volume = places.volumes[0];

	return (letra == psNomeCurto(a) && volume == psNomeCurto(b)) || (letra == psNomeCurto(b) && volume == psNomeCurto(a));
}

// Os servidores deste compartilhamento no mapa de drives (configuração > rede), pelo nome curto e sem repetir:
// { letras: [], volumes: [] }
function psServidoresDoShare(share) {
	var mapa = padMapaDeDrives();
	var out = { letras: [], volumes: [] };
	var add = function (list, server) {
		var name = psNomeCurto(psNomeDoServidor(server));

		if (name && ('\n' + list.join('\n') + '\n').indexOf('\n' + name + '\n') < 0) list.push(name);
	};
	var i;

	for (i = 0; mapa.drives && i < mapa.drives.length; i++) {
		var m = /^\/\/([^\/]+)\/([^\/]+)/.exec(String(mapa.drives[i].path).replace(/\\/g, '/'));

		if (m && PAD_CAMINHOS.mesmoNome(m[2], share)) add(out.letras, m[1]);
	}
	for (i = 0; mapa.shares && i < mapa.shares.length; i++) {
		if (PAD_CAMINHOS.mesmoNome(mapa.shares[i].share, share)) add(out.volumes, mapa.shares[i].server || mapa.defaultServer);
	}

	return out;
}

// Todos os servidores da configuração (o mapa de drives e o servidor pela pasta), pelo nome inteiro
function psServidoresConhecidos() {
	var mapa = padMapaDeDrives();
	var porPasta = padLerSecao('servidorPorPasta') || [];
	var out = [psNomeDoServidor(mapa.defaultServer)];
	var i;

	for (i = 0; mapa.drives && i < mapa.drives.length; i++) out.push(psNomeDoServidor(String(mapa.drives[i].path).replace(/\\/g, '/').replace(/^\/+/, '').replace(/\/.*$/, '')));
	for (i = 0; mapa.shares && i < mapa.shares.length; i++) out.push(psNomeDoServidor(mapa.shares[i].server));
	for (i = 0; i < porPasta.length; i++) out.push(psNomeDoServidor(porPasta[i].servidor));

	return out;
}

// Os servidores que responderam ou não ao teste de alcance: { servidor em minúsculas: { ok, at } }. alguns só abrem
// na rede da Globo: fora dela (em casa, pela VPN), montar abre o diálogo do macOS
// "There was a problem connecting to the server…" e o After fica travado até o OK. o que não respondeu fica lembrado
// por uns minutos (sem testar de novo a cada clique); o que respondeu, por um minuto
var PS_SERVIDORES = {};
var PS_SERVIDOR_FORA_MS = 5 * 60 * 1000;
var PS_SERVIDOR_OK_MS = 60 * 1000;

function psServidorKey(server) {
	return String(server || '').toLowerCase();
}

// o painel testou pelo Node (sem travar o After) ou o host testou: guarda a resposta
function psMarcarServidor(server, ok) {
	if (server) PS_SERVIDORES[psServidorKey(server)] = { ok: !!ok, at: new Date().getTime() };
}

// o que já se sabe do servidor: true (responde), false (fora) ou null (não testado há pouco)
function psServidorSabido(server) {
	var known = PS_SERVIDORES[psServidorKey(server)];

	if (!known) return null;
	if (new Date().getTime() - known.at > (known.ok ? PS_SERVIDOR_OK_MS : PS_SERVIDOR_FORA_MS)) return null;

	return known.ok;
}

// O servidor responde na porta do compartilhamento (445)? o teste rápido antes de montar: o nc espera no máximo 2 s
// (plano B; o painel testa antes pelo Node quando pode: PADX.servidorFora)
function psServidorResponde(server) {
	var known = psServidorSabido(server);

	if (known !== null) return known;

	var out = '';

	try {
		out = system.callSystem('/usr/bin/nc -z -G 2 -w 2 ' + psShellQuote(server) + ' 445 >/dev/null 2>&1 && echo ok || echo no');
	} catch (err) {}

	psMarcarServidor(server, /ok/.test(String(out)));

	return psServidorSabido(server) === true;
}

// o aviso do servidor fora, uma vez por chamada, junto da resposta ao painel (PADX_alerts → res.notes)
function psAvisoServidorFora(server, share) {
	var text = 'o servidor ' + server + (share ? ' (' + share + ')' : '') + ' não responde: ele só abre na rede da Globo';

	if (typeof PADX_alerts != 'undefined' && PADX_alerts && PADX_alerts.join('\n').indexOf(text) < 0) PADX_alerts.push(text);

	return text;
}

// O servidor e o compartilhamento de um caminho do Mac (/Volumes/SHARE/…), sem montar nem testar nada:
// { server, share } ou null (fora de /Volumes, ou sem servidor no servidor pela pasta nem no mapa de drives)
function psServidorDoCaminho(path, fixedServer, fixedShare) {
	var match = String(path || '').match(/^\/Volumes\/([^\/]+)(\/.*)?$/);

	if (!match) return null;

	var volume = match[1].replace(/-[1-5]$/, '');
	var server = fixedServer;
	var share = fixedShare || volume;

	if (!server) {
		var lowerVolume = volume.toLowerCase();

		// o servidor pela pasta (uma pasta que fica noutro servidor que o resto do compartilhamento) e, sem ela, o do
		// mapa de drives (configuração > rede), as letras primeiro e depois os volumes sem letra: os dois só na
		// configuração da equipe
		server = PAD_CONFIGURACAO.servidorPelaPasta(padLerSecao('servidorPorPasta'), path);
		if (!server) server = PAD_CAMINHOS.servidorDoVolume(volume, padMapaDeDrives());

		// o VFX e o EDIT_IN_PLACE fora do mapa: o servidor padrão do mapa (o mesmo armazenamento das letras)
		if (!server && (lowerVolume == 'vfx' || lowerVolume == 'edit_in_place') && typeof PAD_DEFAULT_SERVER != 'undefined') server = PAD_DEFAULT_SERVER || '';
	}

	return server ? { server: server, share: share, rest: match[2] || '' } : null;
}

// Monta o compartilhamento (só numa ação pedida pelo designer: abrir, criar, religar). no modo local (ligado à mão)
// nunca monta; antes de montar, o teste rápido: o servidor que não responde não é montado (o diálogo do macOS travaria
// o After) e o painel recebe o aviso
function psMountShare(server, share) {
	if (!server || !share) return ''; // sem saber o servidor, nenhum volume montado serve

	var mounted = psMountedSharePath(server, share); // o que já está montado (à mão, por exemplo) vale com qualquer nome

	if (mounted) return mounted;

	// o share e o servidor vão para o AppleScript e para o shell: um nome com outros caracteres não é montado
	if (!psNomeMontavel(server, share)) {
		if (typeof padAviso == 'function') padAviso('#PAD_142 - o volume "' + share + '" (servidor ' + server + ') tem caracteres que o padeiro não monta: use só letras, números e _ . $ - no nome do volume e no servidor (configuração > rede).');
		return '';
	}

	if (typeof padLocalForced == 'function' && padLocalForced()) return '';
	if (!psServidorResponde(server)) {
		psAvisoServidorFora(server, share);
		return '';
	}

	var user = '';

	try {
		user = PAD_TEXTO.trim(system.callSystem('id -un'));
	} catch (err) {}

	var address = user
		? 'smb://corp%5C' + encodeURIComponent(user) + '@' + server + '/' + share
		: 'smb://' + server + '/' + share;

	try {
		system.callSystem('osascript -e ' + psShellQuote('mount volume "' + psAppleScriptText(address) + '"'));
	} catch (err) {}

	return psMountedSharePath(server, share);
}

// O share e o servidor que dá para montar: o share só com letras, números e _ . $ - (VFX, EDIT_IN_PLACE, promo_ber,
// edit_output); o servidor, um nome de rede ou um IP.
function psNomeMontavel(server, share) {
	return /^[A-Za-z0-9_.$-]+$/.test(String(share || '')) && /^[A-Za-z0-9.-]+$/.test(String(server || ''));
}

// Um texto dentro das aspas de uma string do AppleScript: a barra invertida e as aspas escapadas.
function psAppleScriptText(text) {
	return String(text).replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

function psExistingVolumeVariant(path) {
	var resolved = resolveMacVolumePath(path);

	return padFolderFromText(resolved).exists ? resolved : '';
}

function psResolveOnMac(path, fixedServer, fixedShare) {
	var existing = psExistingVolumeVariant(path);

	if (existing) return existing;

	var where = psServidorDoCaminho(path, fixedServer, fixedShare);

	if (!where) return path;

	var root = psMountShare(where.server, where.share);

	if (root && padFolderFromText(root + where.rest).exists) return root + where.rest;

	return psExistingVolumeVariant(path) || path;
}

function psOpenFolder(path, fixedServer, fixedShare) {
	if (!path) return;

	// no Windows, um caminho do Mac (/Volumes/SHARE/...) vira o de rede pelo mapa de drives (configuração > rede)
	var folderPath = appOs == 'Mac' ? PAD_CAMINHOS.paraMac(path, padMapaDeDrives()) : PAD_CAMINHOS.paraWin(path, padMapaDeDrives()).replace(/\//g, '\\');

	// A montagem só é tentada depois do clique do designer.
	if (appOs == 'Mac') folderPath = psResolveOnMac(folderPath, fixedServer, fixedShare);

	if (!padFolderFromText(folderPath).exists) {
		padAviso('#PAD_PATH_001 - a pasta não foi encontrada ou não está acessível: ' + folderPath); // ao painel, nunca um alert
		return;
	}

	try {
		openFolder(folderPath);
	} catch (err) {
		padAviso('#PAD_PATH_002 - não foi possível abrir a pasta: ' + folderPath + ' (' + err.message + ')');
	}
}

// Onde fica cada coisa: a raiz da estrutura, a pasta dos .aep e o nome do arquivo.
// a: { atracao, path, what } → { root, projects, fileBase }
// No macOS, o caminho no volume certo: o mesmo share montado de novo vira VFX-1 … VFX-5 (e a pasta /Volumes/VFX
// pode sobrar vazia), então vale o volume onde existe o maior trecho do caminho (resolveMacVolumePath). se nenhum
// volume tem nem a primeira pasta, monta o share como o acessorista faz ao abrir uma pasta (lib/acessorista.js).
// Montar só depois de um clique: o que roda sozinho (as bolinhas da barra, a janela de fontes) usa
// padResolvedPath, que nunca monta. sem a rede (VPN fora), cada tentativa de montar abre um aviso do macOS: depois
// de uma que falhou, o mesmo share só é tentado de novo passado PAD_MOUNT_RETRY.
var PAD_MOUNT_RETRY = 60000;

var PAD_MOUNT_FAILED = {};

function padMountedPath(path) {
	if (appOs != 'Mac' || !path) return path;

	var match = String(path).match(/^\/Volumes\/([^\/]+?)(?:-[1-5])?\/([^\/]+)/);

	if (!match) return path;

	var resolved = resolveMacVolumePath(path);

	if (padVolumeHas(resolved, match[2])) return resolved;

	var share = match[1].toLowerCase();
	var now = new Date().getTime();

	if (PAD_MOUNT_FAILED[share] && now - PAD_MOUNT_FAILED[share] < PAD_MOUNT_RETRY) return resolved;

	psResolveOnMac(path, '', '');
	resolved = resolveMacVolumePath(path);

	if (padVolumeHas(resolved, match[2])) delete PAD_MOUNT_FAILED[share];
	else PAD_MOUNT_FAILED[share] = now;

	return resolved;
}
