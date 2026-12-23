/*

---------------------------------------------------------------
> REGRA — caminhos e rede (o lugar de um caminho, a chave para comparar e a conversão entre Mac e Windows)
---------------------------------------------------------------

Tudo o que se pergunta de um caminho sem ir ao disco: se ele é da rede ou deste computador, a chave para comparar o
mesmo lugar dito de jeitos diferentes, o caminho no formato do Mac e no do Windows e os lugares onde um arquivo que falta
pode estar hoje (o religar d'O CATADOR). O host fica só com o que vai ao disco: o volume com sufixo que existe de fato
(VFX-1 … VFX-5) e a montagem.

O mesmo lugar da rede aparece de muitas formas:
  - K:\3_ABERTURAS\…                                  a letra do mapa de drives;
  - \\servidor\VFX\imagem\drive_k\…                  o caminho de rede;
  - /Volumes/VFX/imagem/drive_k/…                     o Mac de hoje, com o compartilhamento VFX montado;
  - /Volumes/imagem/drive_k/… e /Volumes/drive_k/…    o projeto feito no Windows com o caminho de rede de uma
    pasta do meio (\\servidor\imagem\drive_k\…): o After do Mac troca \\servidor\x\resto por /Volumes/x/resto e a
    pasta do meio vira o nome do volume;
  - /K/… e /servidor/share/…                          o After do Mac mostrando um caminho do Windows.

mapa: a seção mapaDeDrives da configuração da equipe ({ drives: [{ letter, path }], shares: [{ share, server }],
defaultServer }). A letra pode vir com os dois pontos (L:).

montados: o que o sistema diz que está montado (opcional): { volumes: ['VFX', 'PROMO_SP'] (Mac; volumesDaRede(saída
do mount)), letras: ['M'] (Windows; letrasDaRede(saída do net use)) }.

  partes(path) → { letra, pastas } | { servidor, pastas } | { volume, pastas } ou null (não é da rede). pastas: depois
    da letra, ou o share (o volume sem sufixo) e o resto

  chave(path, mapa) → a chave de comparação, a mesma no Windows e no Mac: o que está na rede vira 'rede:share/resto/'
    (sem o servidor, que muda de nome curto para completo), vindo de \\servidor\share\…, de uma letra do mapa
    (L:\… → \\servidor\VFX\imagem\drive_l\…) ou de /Volumes/SHARE/… (sem o sufixo -1 … -5). O resto fica como está.
    Minúsculas, barras normais, com barra no fim e o acento sempre junto (o Mac o guarda separado da letra)

  mesmoNome(a, b) → o mesmo nome de arquivo ou pasta, sem contar a caixa e o acento junto (NFC) ou separado (NFD)

  nomeNaChave(name) → o nome como ele fica dentro das duas chaves (para juntar a chave de uma pasta com o de cada arquivo)

  chaveDoLugar(path, mapa, volumes) → a chave de comparação que não junta dois lugares: para religar um item do projeto e
    para saber se dois outputs são a mesma pasta, onde confundir \\srvA\PROMO com \\srvB\PROMO, ou o SSD-1 com o SSD-2,
    troca um arquivo por outro. 'rede:servidor/share/resto/'. O resto fica como está; a caixa e o acento, como na chave
    - o servidor entra: o nome curto e o completo valem como o mesmo (dois completos de domínios diferentes, não); o IP,
      como o nome que o mapa dá ao mesmo share; o share que o mapa põe em dois servidores é um lugar só;
    - o volume do Mac que é um compartilhamento do mapa vira da rede, com ou sem o sufixo;
    - o volume fora do mapa só perde o sufixo (ACERVO-1 → ACERVO) pelo que está montado agora (volumes: os nomes em
      /Volumes): se é o único montado com esse nome, ou se não está montado e o ACERVO está. ACERVO e ACERVO-1 montados
      juntos são dois lugares. Sem volumes, ou sem nenhum deles montado, não se sabe: o sufixo fica

  barras(path) → o caminho com barras normais e sem barra no fim, na caixa e com os espaços de antes (para montar os
    de dentro)

  daRede(path, mapa, montados) → o caminho é da rede?
    - o caminho de rede (\\servidor\share, //servidor/share);
    - a letra do mapa de drives ou uma mapeada para a rede neste computador (montados.letras); C: nunca;
    - /Volumes/X quando X (ou X sem o sufixo -1 … -5) é um volume da rede montado (montados.volumes), um
      compartilhamento do mapa ou uma pasta dos caminhos do mapa (/Volumes/imagem/drive_k/…, o projeto feito no
      Windows). Sem saber o que está montado (montados.volumes ausente), o volume fora do mapa conta como da rede: na
      dúvida, não é deste computador. O disco do Mac (Macintosh HD) nunca.
    O resto (~, /Users, /private, C:\…, o caminho vazio) não é da rede

  foraDaRede(path, mapa, montados) → o caminho não vazio que não é da rede: o lugar do arquivo (o CATADOR e o
    coletar, com o que está montado: o disco do Mac, o SSD externo, /private… ganham a etiqueta "neste computador")

  desteComputador(path, mapa) → a pasta deste computador, a de uma produção da equipe que cada um cria para si: a
    pasta do usuário (~, /Users, /home), o disco do Mac (/Volumes/Macintosh HD) ou uma letra do Windows que não é da
    rede (C: sempre; outra letra, quando o mapa tem letras e ela não está nele). Sem nenhuma letra no mapa (o arquivo da
    equipe sem DRIVES), só o C:: na dúvida, a produção da equipe fica. O resto (/K/…, /mnt/…, o caminho relativo, o
    vazio) não é. Quem é deste computador nunca é da rede (daRede)

  volumesDaRede(saidaDoMount) → os volumes da rede montados no Mac: ['VFX', 'PROMO_SP'] (smbfs, afpfs, nfs, webdav…;
    o \040 vira espaço)

  letrasDaRede(saidaDoNetUse) → as letras mapeadas para a rede no Windows: ['M', 'N'] (as indisponíveis também)

  servidorDoVolume(volume, mapa) → o servidor de um compartilhamento: o da letra cujo caminho começa ou termina nele, o
    dos volumes sem letra ou '' (o servidor padrão fica para quem chama)

  paraMac(path, mapa) → o caminho no formato do Mac: a letra do mapa vira o caminho de rede e o caminho de rede vira
    /Volumes/share/resto (o servidor fica implícito na montagem). O resto, só com as barras normais. '' para o vazio e
    para o caminho de rede sem o share. Sem escapar as aspas (D'AVILA fica D'AVILA)

  paraWin(path, mapa) → o caminho no formato do Windows, com as barras normais (//servidor/share/…): a letra do mapa
    vira o caminho de rede e /Volumes/SHARE/… (com ou sem o sufixo) vira //servidor/SHARE/… pelo servidorDoVolume ou
    pelo servidor padrão; sem servidor, como está

  conversor(texto, mapa) → { mac, win }: o texto colado no conversor d'O ACESSORISTA nos dois formatos. O texto perde
    as aspas e o smb://usuario@ da frente; a letra fora do mapa (C:\Users\…) vira /Users/… no Mac e a pasta do
    usuário do Mac (/Users/…) vira C:\Users\… no Windows. win com a barra invertida

  candidatos(path, mapa, volumes) → [{ caminho, como }]: o caminho de um arquivo que falta, como o After guarda, vira a
    lista dos lugares onde ele pode estar hoje, do mais provável para o menos (o religar d'O CATADOR, host/coletar.jsx):
      1. 'direto': o próprio caminho (a letra trocada pelo caminho de rede do mapa de drives);
      2. 'mapa': o caminho de rede de cada letra do mapa de drives cujo fim é o começo do caminho guardado
         (imagem/drive_k/… → //servidor/VFX/imagem/drive_k/…). drive_<letra> fora do mapa vale pelo padrão das letras
         do mapa (drive_l → //servidor/VFX/imagem/drive_l: drive_k → //servidor/VFX/imagem/drive_k); a letra do
         Windows fora do mapa, também (K:\… → drive_k);
      3. 'compartilhamento': o caminho guardado dentro de cada compartilhamento do mapa (//servidor/VFX/imagem/…) e,
         com o nome do volume trocado, sem a primeira pasta (//servidor/VFX/drive_k/…);
      4. 'volume': no Mac, dentro dos volumes montados (volumes: os nomes em /Volumes): o volume com o nome de uma
         pasta do caminho (/Volumes/drive_k/…) e o caminho guardado dentro de cada volume.
    Os caminhos de rede saem como //servidor/share/…, os de volume como /Volumes/…: o host leva para o formato do
    sistema (e para o volume VFX-1 … VFX-5, se for o caso). Um caminho que não é da rede fica como está ('direto')

  normalizar(path) → o caminho como o After do Mac mostra um caminho do Windows, de volta ao formato do Windows
    (/L/… → L:/…, /servidor/share/… → //servidor/share/…)

Regra compartilhada (ADR 0005): ES3, sem After e sem DOM. O host carrega por #include (a variável global
PAD_CAMINHOS: padPath, o religar e a etiqueta d'O CATADOR, o conversor), o painel por <script> (a produção da equipe
com caminho deste computador, a configuração; a chave d'O PROJETISTA) e o teste em Node por require (module.exports):
node extension/scripts/test-regras.js.

*/

(function (root) {
	// as pastas do macOS na raiz: /Users/… não é /servidor/share/…
	var MAC_ROOTS = /^\/(Volumes|Users|Applications|System|Library|private|tmp|var|opt|usr|bin|sbin|etc|cores|dev|Network|home)\//i;
	var SYSTEM_VOLUME = /^Macintosh HD$/i;
	var DRIVE_FOLDER = /^drive_([a-z])$/i;
	// os tipos de montagem da rede no mount do macOS
	var NETWORK_MOUNT = /^(.*) on (\/Volumes\/.+) \((smbfs|afpfs|nfs|webdav|cifs|ftp)[,)]/i;

	function slashes(path) {
		return String(path == null ? '' : path).replace(/\\/g, '/').replace(/^\s+|\s+$/g, '');
	}

	function split(path) {
		var parts = String(path || '').split('/');
		var out = [];

		for (var i = 0; i < parts.length; i++) {
			if (parts[i] !== '') out.push(parts[i]);
		}

		return out;
	}

	// O volume sem o sufixo que o macOS põe ao montar o mesmo compartilhamento de novo (VFX-1 → VFX).
	function noSuffix(volume) {
		return String(volume).replace(/-[1-5]$/, '');
	}

	function same(a, b) {
		return String(a).toLowerCase() == String(b).toLowerCase();
	}

	// ---------------------------------------------------------------------------------------------------------
	// o mapa de drives
	// ---------------------------------------------------------------------------------------------------------

	// o caminho de rede da letra no mapa (//servidor/share/…, sem barra no fim) ou ''
	function caminhoDaLetra(mapa, letra) {
		var drives = (mapa && mapa.drives) || [];

		for (var i = 0; i < drives.length; i++) {
			if (String(drives[i].letter).replace(/:$/, '').toUpperCase() == letra) return slashes(drives[i].path).replace(/\/+$/, '');
		}

		return '';
	}

	function has(list, name) {
		var key = String(name).toLowerCase();

		for (var i = 0; list && i < list.length; i++) {
			if (String(list[i]).toLowerCase() == key) return true;
		}

		return false;
	}

	// os nomes que um volume da rede pode ter, pelo mapa de drives: cada compartilhamento e cada pasta dos caminhos das
	// letras (//servidor/VFX/imagem/drive_k → VFX, imagem, drive_k)
	function nomesDoMapa(mapa) {
		var out = [];
		var i;

		for (i = 0; mapa && mapa.shares && i < mapa.shares.length; i++) out.push(mapa.shares[i].share);

		for (i = 0; mapa && mapa.drives && i < mapa.drives.length; i++) {
			var parts = slashes(mapa.drives[i].path).replace(/^\/+/, '').split('/');

			for (var p = 1; p < parts.length; p++) {
				if (parts[p]) out.push(parts[p]);
			}
		}

		return out;
	}

	// a letra do mapa trocada pelo caminho de rede dela (barras normais); o resto, só com as barras normais
	function semLetra(path, mapa) {
		var p = slashes(path);
		var m = /^([A-Za-z]):(\/|$)/.exec(p);
		var rede = m ? caminhoDaLetra(mapa, m[1].toUpperCase()) : '';

		return rede ? rede + p.substring(2) : p;
	}

	// ---------------------------------------------------------------------------------------------------------
	// a chave, a rede e o lugar
	// ---------------------------------------------------------------------------------------------------------

	// sem o trim: o nome de uma pasta pode acabar em espaço
	function barras(path) {
		return String(path == null ? '' : path).replace(/\\/g, '/').replace(/\/+$/, '');
	}

	// a letra com o acento separado (NFD, como o macOS pode gravar) → a letra acentuada (NFC). por tabela: o ExtendScript não
	// tem o normalize. texto em minúsculas
	var ACENTOS = {
		'\u0300': 'a\u00e0e\u00e8i\u00eco\u00f2u\u00f9',
		'\u0301': 'a\u00e1e\u00e9i\u00edo\u00f3u\u00fay\u00fdc\u0107n\u0144',
		'\u0302': 'a\u00e2e\u00eai\u00eeo\u00f4u\u00fb',
		'\u0303': 'a\u00e3o\u00f5n\u00f1i\u0129u\u0169e\u1ebd',
		'\u0308': 'a\u00e4e\u00ebi\u00efo\u00f6u\u00fcy\u00ff',
		'\u030a': 'a\u00e5u\u016f',
		'\u0327': 'c\u00e7s\u015f'
	};

	function acentoJunto(text) {
		return text.replace(/([a-z])([\u0300-\u0303\u0308\u030a\u0327])/g, function (both, letter, mark) {
			var pairs = ACENTOS[mark];

			for (var i = 0; i < pairs.length; i += 2) {
				if (pairs.charAt(i) == letter) return pairs.charAt(i + 1);
			}

			return both;
		});
	}

	// o mesmo nome de arquivo ou pasta? sem contar a caixa e o jeito do acento (junto ou separado)
	function mesmoNome(a, b) {
		return nomeNaChave(a) == nomeNaChave(b);
	}

	function nomeNaChave(name) {
		return acentoJunto(String(name).toLowerCase());
	}

	function chave(path, mapa) {
		var p = semLetra(path, mapa);
		var m;

		if ((m = /^\/\/[^\/]+\/(.*)$/.exec(p))) p = 'rede:' + m[1];
		else if ((m = /^\/Volumes\/(?!Macintosh HD(\/|$))([^\/]+?)(-[1-5])?(\/.*)?$/i.exec(p))) p = 'rede:' + m[2] + (m[4] || '');

		return acentoJunto(p.replace(/\/+/g, '/').replace(/\/$/, '').toLowerCase()) + '/';
	}

	function isIp(host) {
		return /^\d+\.\d+\.\d+\.\d+$/.test(host);
	}

	// os compartilhamentos do mapa, um por par (o mesmo share pode estar em dois servidores): [{ servidor, share }]
	function paresDoMapa(mapa) {
		var out = [];
		var i;

		for (i = 0; mapa && mapa.shares && i < mapa.shares.length; i++) out.push({ servidor: String(mapa.shares[i].server || mapa.defaultServer || '').toLowerCase(), share: acentoJunto(String(mapa.shares[i].share).toLowerCase()) });

		for (i = 0; mapa && mapa.drives && i < mapa.drives.length; i++) {
			var m = /^\/\/([^\/]+)\/([^\/]+)/.exec(slashes(mapa.drives[i].path));

			if (m) out.push({ servidor: m[1].toLowerCase(), share: acentoJunto(m[2].toLowerCase()) });
		}

		return out;
	}

	// o nome completo que vale para cada nome curto quando o mapa não diz: o primeiro que apareceu. só ele vira o curto; o
	// de outro domínio fica inteiro (uma chave não sabe com qual das outras vai ser comparada)
	var dominios = {};

	function nomeCurto(host, pares) {
		var curto = host.split('.')[0];

		if (host == curto) return host;

		for (var i = 0; i < pares.length; i++) {
			var s = pares[i].servidor;

			if (s != curto && !isIp(s) && s.split('.')[0] == curto) return s == host ? curto : host;
		}

		if (!dominios.hasOwnProperty(curto)) dominios[curto] = host;

		return dominios[curto] == host ? curto : host;
	}

	// o servidor num nome só: o curto (srv.empresa.com → srv); o IP, pelo nome que o mapa dá a um share dele
	function umServidor(host, pares) {
		var h = String(host).toLowerCase();

		if (!isIp(h)) return nomeCurto(h, pares);

		for (var i = 0; i < pares.length; i++) {
			if (pares[i].servidor != h) continue;

			for (var j = 0; j < pares.length; j++) {
				if (pares[j].share == pares[i].share && pares[j].servidor && !isIp(pares[j].servidor)) return nomeCurto(pares[j].servidor, pares);
			}
		}

		return h;
	}

	// o lugar de um share: no mapa, o share que está em dois servidores (o da letra e o dos volumes) vale pelo primeiro
	function lugarDoShare(host, share, pares) {
		var servidor = umServidor(host, pares);
		var primeiro = '';
		var achou = false;

		for (var i = 0; i < pares.length; i++) {
			if (pares[i].share != share.toLowerCase()) continue;

			var s = umServidor(pares[i].servidor, pares);

			if (!primeiro) primeiro = s;
			if (s == servidor) achou = true;
		}

		return 'rede:' + (achou ? primeiro : servidor) + '/' + share;
	}

	// o volume fora do mapa (em minúsculas e com o acento junto), sem o sufixo quando ele não separa dois lugares
	function umVolume(volume, volumes) {
		var base = noSuffix(volume);
		var nomes = [];
		var montados = 0;

		if (!volumes) return volume;

		for (var i = 0; i < volumes.length; i++) {
			nomes.push(acentoJunto(String(volumes[i]).toLowerCase()));
			if (noSuffix(nomes[i]) == base) montados++;
		}

		if (has(nomes, volume) && montados == 1) return base;

		return !has(nomes, volume) && has(nomes, base) ? base : volume;
	}

	function chaveDoLugar(path, mapa, volumes) {
		var p = acentoJunto(semLetra(path, mapa).toLowerCase());
		var pares = paresDoMapa(mapa);
		var m;

		if ((m = /^\/\/([^\/]+)\/([^\/]*)(.*)$/.exec(p))) {
			p = lugarDoShare(m[1], m[2], pares) + m[3];
		} else if ((m = /^\/Volumes\/([^\/]+)(\/.*)?$/i.exec(p)) && !SYSTEM_VOLUME.test(m[1])) {
			var nomes = [m[1], noSuffix(m[1])];
			var found = null;

			for (var n = 0; n < nomes.length && !found; n++) {
				for (var i = 0; i < pares.length && !found; i++) {
					if (pares[i].share == nomes[n]) found = pares[i];
				}
			}

			p = (found ? lugarDoShare(found.servidor, found.share, pares) : '/volumes/' + umVolume(m[1], volumes)) + (m[2] || '');
		}

		return p.replace(/\/+/g, '/').replace(/\/$/, '') + '/';
	}

	function daRede(path, mapa, montados) {
		var p = slashes(path);
		var m;

		if (!p) return false;
		if (/^\/\/[^\/]/.test(p)) return true; // \\servidor\share

		if ((m = /^([A-Za-z]):(\/|$)/.exec(p))) {
			var letra = m[1].toUpperCase();

			return letra != 'C' && (!!caminhoDaLetra(mapa, letra) || has(montados && montados.letras, letra));
		}

		if ((m = /^\/Volumes\/([^\/]+)(\/|$)/i.exec(p))) {
			var volume = m[1];
			var base = noSuffix(volume);

			if (SYSTEM_VOLUME.test(volume)) return false;
			if (montados && (has(montados.volumes, volume) || has(montados.volumes, base))) return true;
			if (has(nomesDoMapa(mapa), base)) return true;

			return !(montados && montados.volumes); // sem saber o que está montado: da rede
		}

		return false; // ~, /Users, /private… o disco do Mac
	}

	function foraDaRede(path, mapa, montados) {
		return !!slashes(path) && !daRede(path, mapa, montados);
	}

	function desteComputador(path, mapa) {
		var p = slashes(path);
		var m = /^([A-Za-z]):(\/|$)/.exec(p);

		if (/^~(\/|$)/.test(p) || /^\/(Users|home)\//i.test(p) || /^\/Volumes\/Macintosh HD(\/|$)/i.test(p)) return true;
		if (!m) return false;

		var letra = m[1].toUpperCase();

		return letra == 'C' || (!!(mapa && mapa.drives && mapa.drives.length) && !caminhoDaLetra(mapa, letra));
	}

	function volumesDaRede(saidaDoMount) {
		var lines = String(saidaDoMount || '').split(/\r?\n/);
		var out = [];

		for (var i = 0; i < lines.length; i++) {
			var m = NETWORK_MOUNT.exec(lines[i]);

			if (!m) continue;

			var point = m[2].replace(/\\040/g, ' ').replace(/\/+$/, '');

			out.push(point.substring('/Volumes/'.length));
		}

		return out;
	}

	function letrasDaRede(saidaDoNetUse) {
		var lines = String(saidaDoNetUse || '').split(/\r?\n/);
		var out = [];

		for (var i = 0; i < lines.length; i++) {
			var m = /^\s*\S*\s+([A-Za-z]):\s+(\\\\|\/\/)/.exec(lines[i]);

			if (m && !has(out, m[1].toUpperCase())) out.push(m[1].toUpperCase());
		}

		return out;
	}

	// ---------------------------------------------------------------------------------------------------------
	// Mac e Windows
	// ---------------------------------------------------------------------------------------------------------

	function servidorDoVolume(volume, mapa) {
		var drives = (mapa && mapa.drives) || [];
		var shares = (mapa && mapa.shares) || [];
		var i;

		for (i = 0; i < drives.length; i++) {
			var m = /^\/\/([^\/]+)\/(.+)/.exec(slashes(drives[i].path));

			if (m && (m[2] === volume || m[2].indexOf(volume) === 0 || m[2].split('/').pop() === volume)) return m[1];
		}

		for (i = 0; i < shares.length; i++) {
			if (shares[i].share === volume) return shares[i].server;
		}

		return '';
	}

	function paraMac(path, mapa) {
		if (path == null) return '';

		var p = semLetra(path, mapa);

		if (p.indexOf('//') != 0) return p;

		var parts = split(p);

		return parts.length < 2 ? '' : '/Volumes/' + parts.slice(1).join('/');
	}

	function paraWin(path, mapa) {
		if (path == null) return '';

		var p = semLetra(path, mapa);
		var m = /^\/Volumes\/([^\/]+)(\/.*)?$/i.exec(p);

		if (!m) return p;

		var share = noSuffix(m[1]);
		var servidor = servidorDoVolume(share, mapa) || (mapa && mapa.defaultServer) || '';
		var resto = split(m[2]);

		return servidor ? '//' + servidor + '/' + share + (resto.length ? '/' + resto.join('/') : '') : p;
	}

	function conversor(texto, mapa) {
		var p = String(texto == null ? '' : texto)
			.replace(/^\s+|\s+$/g, '')
			.replace(/^["']+|["']+$/g, '')
			.replace(/^smb:\/\/([^@\/]+@)?/i, '//');
		var letra = /^([A-Za-z]):[\\\/]/.exec(p);
		var mac;

		if (!p) return { mac: '', win: '' };

		// caminho do disco do Windows (C:\Users\…) → /Users/…
		if (letra && !caminhoDaLetra(mapa, letra[1].toUpperCase())) mac = slashes(p.substring(2));
		else mac = paraMac(p, mapa);

		return { mac: mac, win: paraWin(p, mapa).replace(/^\/Users\//, 'C:/Users/').replace(/\//g, '\\') };
	}

	// O caminho como o After do macOS mostra um caminho do Windows, de volta ao formato do Windows: /L/… → L:/…,
	// /servidor/share/… → //servidor/share/…. barras normais.
	function normalizar(path) {
		var p = slashes(path);

		if (/^\/[A-Za-z]\//.test(p)) return p.charAt(1).toUpperCase() + ':' + p.substring(2);
		if (/^\/[^\/]+\/[^\/]+\//.test(p) && !MAC_ROOTS.test(p)) return '/' + p;

		return p;
	}

	// O caminho em partes: { letra, servidor, volume, pastas (depois do servidor ou do volume, com o share ou o volume
	// na frente) } ou null (não é da rede)
	function partes(path) {
		var p = normalizar(path);
		var m;

		if ((m = /^([A-Za-z]):(\/.*)?$/.exec(p))) return { letra: m[1].toUpperCase(), pastas: split(m[2]) };
		if ((m = /^\/\/([^\/]+)\/(.+)$/.exec(p))) return { servidor: m[1], pastas: split(m[2]) };
		if ((m = /^\/Volumes\/([^\/]+)(\/.*)?$/i.exec(p)) && !SYSTEM_VOLUME.test(m[1])) return { volume: m[1], pastas: [noSuffix(m[1])].concat(split(m[2])) };

		return null;
	}

	// As letras do mapa: [{ letra, servidor, pastas: [share, …] }]
	function raizes(mapa) {
		var drives = (mapa && mapa.drives) || [];
		var out = [];

		for (var i = 0; i < drives.length; i++) {
			var m = /^\/\/([^\/]+)\/(.+)$/.exec(slashes(drives[i].path));

			if (m) out.push({ letra: String(drives[i].letter).toUpperCase(), servidor: m[1], pastas: split(m[2]) });
		}

		return out;
	}

	// A letra pelo padrão das letras do mapa: a primeira cujo caminho termina em drive_<letra> dá o lugar das outras
	// (//servidor/VFX/imagem/drive_l → drive_k: //servidor/VFX/imagem/drive_k). → { servidor, pastas } ou null
	function pelaLetra(letra, roots) {
		for (var i = 0; i < roots.length; i++) {
			var pastas = roots[i].pastas;

			if (pastas.length && DRIVE_FOLDER.test(pastas[pastas.length - 1])) {
				return { servidor: roots[i].servidor, pastas: pastas.slice(0, pastas.length - 1).concat(['drive_' + letra.toLowerCase()]) };
			}
		}

		return null;
	}

	// Os compartilhamentos do mapa (os volumes sem letra e o share de cada letra): [{ servidor, share }]
	function compartilhamentos(mapa, roots) {
		var shares = (mapa && mapa.shares) || [];
		var out = [];
		var seen = {};
		var add = function (servidor, share) {
			var key = String(share).toLowerCase();

			if (!share || seen[key]) return;

			seen[key] = true;
			out.push({ servidor: servidor, share: share });
		};

		for (var i = 0; i < shares.length; i++) add(shares[i].server, shares[i].share);
		for (var j = 0; j < roots.length; j++) add(roots[j].servidor, roots[j].pastas[0]);

		return out;
	}

	// pastas começa com as de 'fim'?
	function startsWith(pastas, fim) {
		if (!fim.length || fim.length > pastas.length) return false;

		for (var i = 0; i < fim.length; i++) {
			if (!same(pastas[i], fim[i])) return false;
		}

		return true;
	}

	function rede(servidor, pastas) {
		return '//' + servidor + '/' + pastas.join('/');
	}

	// → [{ caminho, como: 'direto' | 'mapa' | 'compartilhamento' | 'volume' }]
	function candidatos(path, mapa, volumes) {
		var p = partes(path);
		var out = [];
		var seen = {};
		var add = function (caminho, como) {
			var key = caminho.toLowerCase();

			if (seen[key]) return;

			seen[key] = true;
			out.push({ caminho: caminho, como: como });
		};

		if (!p) {
			add(slashes(path), 'direto');
			return out;
		}

		var roots = raizes(mapa);
		var pastas = p.pastas;
		var i;
		var j;

		// 1. direto: a letra pelo mapa (ou pelo padrão das letras); o caminho de rede e o volume como estão
		if (p.letra) {
			var drive = null;

			for (i = 0; i < roots.length && !drive; i++) {
				if (roots[i].letra == p.letra) drive = roots[i];
			}

			if (!drive) drive = pelaLetra(p.letra, roots);
			if (!drive) {
				add(normalizar(path), 'direto');
				return out;
			}

			pastas = drive.pastas.concat(pastas);
			add(rede(drive.servidor, pastas), 'direto');
		} else if (p.servidor) {
			add(rede(p.servidor, pastas), 'direto');
		} else {
			add('/Volumes/' + p.volume + (pastas.length > 1 ? '/' + pastas.slice(1).join('/') : ''), 'direto');
		}

		// 2. mapa: as letras (e o padrão delas, para o drive_<letra> do caminho) cujo fim é o começo do caminho
		var all = roots.slice(0);

		for (i = 0; i < pastas.length; i++) {
			var d = DRIVE_FOLDER.exec(pastas[i]);
			var inferred = d ? pelaLetra(d[1], roots) : null;

			if (inferred) all.push(inferred);
		}

		for (i = 0; i < all.length; i++) {
			for (j = 0; j < all[i].pastas.length; j++) {
				var fim = all[i].pastas.slice(j);

				if (startsWith(pastas, fim)) {
					add(rede(all[i].servidor, all[i].pastas.slice(0, j).concat(pastas)), 'mapa');
					break;
				}
			}
		}

		// 3. compartilhamento: dentro de cada um; e sem a primeira pasta (o volume com outro nome)
		var shares = compartilhamentos(mapa, roots);

		for (i = 0; i < shares.length; i++) {
			if (!same(shares[i].share, pastas[0])) add(rede(shares[i].servidor, [shares[i].share].concat(pastas)), 'compartilhamento');
		}

		for (i = 0; i < shares.length && pastas.length > 2; i++) add(rede(shares[i].servidor, [shares[i].share].concat(pastas.slice(1))), 'compartilhamento');

		// 4. volume: os montados neste Mac
		volumes = volumes || [];

		for (i = 0; i < volumes.length; i++) {
			var v = String(volumes[i]);

			if (SYSTEM_VOLUME.test(v)) continue;

			for (j = 1; j < pastas.length - 1; j++) {
				if (same(noSuffix(v), pastas[j])) add('/Volumes/' + v + '/' + pastas.slice(j + 1).join('/'), 'volume');
			}
		}

		for (i = 0; i < volumes.length; i++) {
			if (!SYSTEM_VOLUME.test(volumes[i]) && !same(noSuffix(volumes[i]), pastas[0])) add('/Volumes/' + volumes[i] + '/' + pastas.join('/'), 'volume');
		}

		return out;
	}

	var api = {
		partes: partes,
		chave: chave,
		mesmoNome: mesmoNome,
		nomeNaChave: nomeNaChave,
		chaveDoLugar: chaveDoLugar,
		barras: barras,
		daRede: daRede,
		foraDaRede: foraDaRede,
		desteComputador: desteComputador,
		volumesDaRede: volumesDaRede,
		letrasDaRede: letrasDaRede,
		servidorDoVolume: servidorDoVolume,
		paraMac: paraMac,
		paraWin: paraWin,
		conversor: conversor,
		candidatos: candidatos,
		normalizar: normalizar
	};

	// a variável global sempre (o painel do After tem window e também module, com o Node ligado); o module.exports no Node
	root.PAD_CAMINHOS = api;

	if (typeof module === 'object' && module && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : this);
