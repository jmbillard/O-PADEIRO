/* eslint-disable no-undef */
/*

---------------------------------------------------------------
> disco: o caminho deste sistema, as pastas na rede e os arquivos
---------------------------------------------------------------

O que vai ao disco, sem regra do domínio: o caminho no formato deste sistema (padPath) e o de mostrar, criar a
pasta na rede (com os planos B e C), esperar a pasta aparecer, mover, comparar e achar um nome livre para o arquivo.
As libs antigas (lib/functions) e os módulos do host usam; daqui não se chama nenhum módulo.

*/

// O caminho no formato deste sistema, para File e Folder (regras/caminhos.js: a letra do mapa de drives vira o caminho
// de rede; no Mac, /Volumes/share e o volume que existe de fato, VFX-1 … VFX-5).
function padPath(pathStr) {
	if (appOs == 'Mac') return resolveMacVolumePath(PAD_CAMINHOS.paraMac(pathStr, padMapaDeDrives()));

	return PAD_CAMINHOS.paraWin(pathStr, padMapaDeDrives());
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

function psShellQuote(text) {
	return "'" + String(text).replace(/'/g, "'\\''") + "'";
}

// O caminho no volume certo (VFX, VFX-1 … VFX-5), sem nunca montar: para o que roda sozinho, de tempos em tempos.
function padResolvedPath(path) {
	if (appOs != 'Mac' || !path) return path;

	return resolveMacVolumePath(path);
}

// O volume do caminho (/Volumes/X) tem a primeira pasta dele? (um volume desmontado não tem)
function padVolumeHas(path, first) {
	var volume = String(path).match(/^\/Volumes\/[^\/]+/);

	return !!volume && new Folder(volume[0] + '/' + first).exists;
}

// A pasta existe? pela lista da pasta de cima, sem perguntar pelo nome dela: no compartilhamento de rede do macOS,
// perguntar por uma pasta que ainda não existe faz o sistema lembrar que "não existe" por uns segundos, e a pasta
// criada logo depois não aparece para o After Effects (o .aep não salva).
function padListedFolder(path) {
	var folder = new Folder(path);
	var parent = folder.parent;

	if (!parent || !parent.exists) return false;

	var items = parent.getFiles() || [];
	var name = decodeURI(folder.name).toLowerCase();

	// a lista vazia (ou que não veio) não prova nada: pergunta direto
	if (!items.length) return folder.exists;

	for (var i = 0; i < items.length; i++) {
		if (decodeURI(items[i].name).toLowerCase() == name) return items[i] instanceof Folder || new Folder(items[i].fsName).exists;
	}

	return false;
}

// Os volumes montados neste Mac (os nomes em /Volumes); [] no Windows.
function padMountedVolumes() {
	var out = [];

	if (appOs != 'Mac') return out;

	try {
		var list = new Folder('/Volumes').getFiles();

		for (var i = 0; i < list.length; i++) {
			if (list[i] instanceof Folder) out.push(decodeURI(list[i].name));
		}
	} catch (err) { }

	return out;
}

// A chave para comparar dois lugares (PAD_CAMINHOS.chaveDoLugar), com o mapa da equipe e os volumes montados agora: a lista
// vale 2 s (a conta é feita para cada item do projeto)
var PAD_VOLUMES_DE_AGORA = { em: 0, volumes: null };

function padChaveDoLugar(path) {
	var now = new Date().getTime();

	if (appOs == 'Mac' && !(now - PAD_VOLUMES_DE_AGORA.em < 2000)) PAD_VOLUMES_DE_AGORA = { em: now, volumes: padMountedVolumes() };

	return PAD_CAMINHOS.chaveDoLugar(path, padMapaDeDrives(), PAD_VOLUMES_DE_AGORA.volumes);
}

// o que o mkdir do sistema respondeu na última vez que o plano B rodou (para a mensagem de erro)
var padLastMkdir = '';

// O JSON de um arquivo. sem padrão: lê e deixa o erro subir (arquivo que falta ou JSON quebrado). com padrão: o
// arquivo que falta, o JSON quebrado ou um null valem o padrão
function padLerJson(file, padrao) {
	if (padrao === undefined) return JSON.parse(readFileContent(file));
	if (!file.exists) return padrao;

	try {
		var data = JSON.parse(readFileContent(file));

		return data == null ? padrao : data;
	} catch (err) {
		return padrao;
	}
}

// Grava o valor como JSON (UTF-8), sem deixar o arquivo pela metade (padGravarTrocando); lança se não gravou. file: um
// File ou um caminho; recuo: o do JSON.stringify ('\t'), ou nenhum; antes: como no padGravarTrocando
function padGravarJson(file, valor, recuo, antes) {
	return padGravarTrocando(file, padJsonSemPares(recuo ? JSON.stringify(valor, null, recuo) : JSON.stringify(valor)), antes);
}

// Grava o que é acessório (a lista de recentes, um pedido entre janelas, uma marca): a falha não derruba a ação, vira
// um aviso ao painel (calado: nem isso, quando nada se perde). → true se gravou
function padGravarAcessorio(file, valor, recuo, calado) {
	try {
		padGravarJson(file, valor, recuo);

		return true;
	} catch (err) {
		if (!calado) padAviso(err.message);

		return false;
	}
}

// O texto de um JSON com os caracteres de dois códigos (os emojis) escritos como \uXXXX: o mesmo valor, e um arquivo
// que volta igual ao ser relido, qualquer que seja o UTF-8 do ExtendScript para eles
function padJsonSemPares(texto) {
	return String(texto).replace(/[\uD800-\uDFFF]/g, function (c) {
		return '\\u' + c.charCodeAt(0).toString(16);
	});
}

// O texto lido é o gravado? sem contar o BOM e o tipo de quebra de linha (no Windows, o ExtendScript grava \r\n)
function padMesmoTexto(a, b) {
	var clean = function (t) {
		return String(t).replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
	};

	return clean(a) === clean(b);
}

// Grava um arquivo que não pode ficar pela metade (a configuração da equipe, os ajustes, a config do template): o texto
// vai para um arquivo de passagem na mesma pasta, é relido e conferido, e só então os dois trocam de lugar. O File.rename
// não passa por cima de um arquivo: o de antes sai para '<nome>.troca.<ext>' (que quem lê sabe procurar no instante sem
// o arquivo: padArquivoDaTroca), o novo entra, e o de antes é apagado. Falhando, o de antes volta e a função lança.
//
// Dois computadores ao mesmo tempo: tirar o arquivo do lugar é a trava (só um dos dois consegue). Por isso nada aqui
// apaga o que está no lugar: se há um arquivo lá, ele pode ser o de outra pessoa, e o rename da volta não passa por cima.
//   antes (opcional) → { texto, data }: o que foi lido para montar o texto novo (texto null: o arquivo não existia). a
//     data é conferida logo antes da troca e o texto com o arquivo já fora do lugar, quando ninguém mais mexe nele;
//     diferente, outra pessoa gravou: o dela volta e a função lança o #PAD_065
// O erro com 'incerto: true': não deu para saber se o novo entrou (a rede caiu logo depois da troca).
// → o File gravado
function padGravarTrocando(file, texto, antes) {
	var path = file instanceof File ? file.fsName : new File(file).fsName;
	var name = padSlash(path).replace(/^.*\//, '');
	var pass = padComMarca(path, 'novo-' + new Date().getTime() + '-' + Math.floor(Math.random() * 100000));
	var side = ''; // onde o de antes ficou
	var placed = false; // o novo entrou

	try {
		padGravarPassagem(path, pass, texto);
		var there = padVoltarDaTroca(path);

		if (antes) padConferirAntes(path, antes, there);

		if (there) {
			var lugares = padLugaresDaTroca(path);

			if (!padTrocarNome(path, lugares.livre.replace(/^.*\//, ''), true)) {
				if (antes) padConferirAntes(path, antes, new File(path).exists); // outra pessoa está salvando agora?
				throw padErroDeGravacao(path, 'o arquivo está em uso ou a pasta não deixa trocar');
			}

			side = lugares.livre;
			if (antes && !padMesmoTexto(padLerDeNovo(side, antes.texto), antes.texto)) {
				throw new File(side).exists ? padErroOutraPessoa() : padErroDeGravacao(path, 'a rede caiu no meio da troca');
			}
			// as sobras de trocas antigas: com o arquivo fora do lugar, ninguém mais está trocando, e elas não servem mais
			for (var i = 0; i < lugares.sobras.length; i++) padApagar(lugares.sobras[i]);
		} else if (antes && antes.texto != null) {
			throw padErroDeGravacao(path, 'o arquivo não está mais na pasta');
		}

		placed = padTrocarNome(pass, name);
		if (!placed && new File(path).parent.exists && new File(pass).exists) throw padErroDeGravacao(path, 'o arquivo novo não pôde entrar no lugar do de antes');
		placed = padConferirTroca(path, pass, name, texto);
		if (!placed) throw padErroDeGravacao(path, 'o arquivo novo não ficou inteiro');
	} catch (err) {
		// o de antes de volta (não entra se já há um arquivo no lugar)
		if (side && !err.incerto) padTrocarNome(side, name);
		padApagar(pass);

		throw err;
	}

	// o de antes sai (se outra pessoa já estiver usando este nome para a troca dela, é o dela, com outra data: fica)
	if (side && (!antes || !antes.data || new File(side).modified.getTime() == antes.data)) padApagar(side);

	return new File(path);
}

// O texto novo no arquivo de passagem, relido e conferido
function padGravarPassagem(path, pass, texto) {
	try {
		padGravarTexto(pass, texto);
	} catch (err) {
		var folder = new File(path).parent;

		if (!folder.exists) throw padErroDeGravacao(path, 'a pasta não está acessível (a rede caiu?)');
		if (new File(pass).exists) throw padErroDeGravacao(path, 'a gravação parou no meio (o disco encheu ou a rede caiu)');

		throw padErroDeGravacao(path, 'a pasta não deixa criar arquivos. peça permissão para criar e apagar arquivos nela, não só para editar');
	}

	if (!padMesmoTexto(padLerSePuder(pass), texto)) throw padErroDeGravacao(path, 'o que foi gravado não é o que foi enviado (a rede caiu ou o disco encheu)');
}

function padErroOutraPessoa() {
	return new Error('#PAD_065 - a lista foi alterada por outra pessoa depois que você abriu o editor. use "recarregar" e refaça as alterações.');
}

// O arquivo ainda é o que foi lido? pela data (barato: o texto é conferido com ele fora do lugar)
function padConferirAntes(path, antes, there) {
	if (!there) {
		if (antes.texto != null && padArquivoDaTroca(path)) throw padErroOutraPessoa();

		return; // sumiu, ou a rede caiu: o erro é o da gravação
	}
	if (antes.texto == null || (antes.data && new File(path).modified.getTime() != antes.data)) throw padErroOutraPessoa();
}

function padLerSePuder(path) {
	try {
		return readFileContent(new File(path));
	} catch (err) {
		return '';
	}
}

// Lê até o texto ser o esperado, no máximo três vezes (uma leitura pode falhar na rede). → o último texto lido
function padLerDeNovo(path, esperado) {
	var text = '';

	for (var i = 0; i < 3; i++) {
		if (i) $.sleep(150);
		text = padLerSePuder(path);
		if (padMesmoTexto(text, esperado)) break;
	}

	return text;
}

// O novo entrou inteiro? → true, ou false (e o arquivo cortado já saiu do lugar). lança 'incerto' quando não dá para saber
function padConferirTroca(path, pass, name, texto) {
	var text = '';

	for (var i = 0; i < 3; i++) {
		if (i) $.sleep(150);

		text = padLerSePuder(path);
		if (padMesmoTexto(text, texto)) return true;

		// outra pessoa tirou o novo do lugar agora mesmo, para salvar o dela: ele entrou
		var side = padArquivoDaTroca(path);

		if (side && padMesmoTexto(padLerSePuder(side.fsName), texto)) return true;
	}

	if (new File(pass).exists) return false; // o rename disse que sim, mas o novo não saiu da passagem

	// o que está no lugar é um pedaço do novo: ele sai (com outro nome, para reler) e o de antes pode voltar
	if (new File(path).exists && padComecoDe(text, texto) && padTrocarNome(path, padSlash(pass).replace(/^.*\//, ''))) {
		if (!padMesmoTexto(padLerSePuder(pass), texto)) return false;
		if (padTrocarNome(pass, name)) return true; // estava inteiro: a leitura é que falhou
	}

	var err = padErroDeGravacao(path, 'a rede caiu logo depois da troca, e não deu para conferir se o arquivo novo entrou');

	err.incerto = true;

	throw err;
}

function padComecoDe(text, inteiro) {
	var clean = String(text).replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');

	return String(inteiro).replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').indexOf(clean) == 0;
}

// '/pasta/nome.json', 'troca' → '/pasta/nome.troca.json'
function padComMarca(path, mark) {
	return String(path).replace(/(\.[^.\/\\]*)?$/, '.' + mark + '$1');
}

// Os nomes onde o arquivo de antes fica durante a troca: o segundo é para quando sobrou um no primeiro que não se apaga
var PAD_MARCAS_DA_TROCA = ['troca', 'troca-2'];

// → { livre: o caminho para esta troca, sobras: [os que já existem] }
function padLugaresDaTroca(path) {
	var res = { livre: '', sobras: [] };

	for (var i = 0; i < PAD_MARCAS_DA_TROCA.length; i++) {
		var side = padSlash(padComMarca(path, PAD_MARCAS_DA_TROCA[i]));

		if (!new File(side).exists) {
			res.livre = side;
			break;
		}
		res.sobras.push(side);
	}

	// os dois ocupados: um nome só desta vez (quem lê neste instante fica com a última leitura)
	if (!res.livre) res.livre = padSlash(padComMarca(path, 'troca-' + new Date().getTime() + '-' + Math.floor(Math.random() * 100000)));

	return res;
}

// O arquivo de antes, fora do lugar no meio de uma troca. Com os dois nomes, vale o segundo: ele só é usado quando o
// primeiro é a sobra de uma troca antiga. → File ou null
function padArquivoDaTroca(path) {
	for (var i = PAD_MARCAS_DA_TROCA.length - 1; i >= 0; i--) {
		var side = new File(padComMarca(path, PAD_MARCAS_DA_TROCA[i]));

		if (side.exists) return side;
	}

	return null;
}

// Para ler: o arquivo ou, se quem gravava caiu no meio da troca, o de antes. → File (que pode não existir)
function padArquivoOuTroca(file) {
	return file.exists ? file : padArquivoDaTroca(file.fsName) || file;
}

// O arquivo está fora do lugar? espera a troca de outra pessoa acabar; se ela caiu no meio, põe o de antes de volta. → há um
// arquivo no lugar?
function padVoltarDaTroca(path) {
	for (var t = 0; t < 5; t++) {
		if (new File(path).exists) return true;

		var side = padArquivoDaTroca(path);

		if (!side) return new File(path).exists; // a troca pode ter acabado entre as duas perguntas
		if (t < 4) $.sleep(250);
		else padTrocarNome(side.fsName, padSlash(path).replace(/^.*\//, ''));
	}

	return new File(path).exists;
}

// Troca o nome de um arquivo na mesma pasta, tentando mais duas vezes (alguém pode estar lendo ele agora). nunca passa
// por cima de um arquivo que existe (livre: quem chama acabou de conferir). → true se trocou
function padTrocarNome(path, name, livre) {
	var dest = padSlash(path).replace(/[^\/]*$/, '') + name;

	for (var i = 0; i < 3; i++) {
		if (i) $.sleep(150);
		if ((!livre || i) && new File(dest).exists) return false;

		try {
			if (new File(path).rename(name)) return true;
		} catch (err) { }
	}

	return false;
}

function padApagar(path) {
	try {
		new File(path).remove(); // sem o arquivo, só devolve false
	} catch (err) { }
}

function padEnsureFolder(path) {
	var folder = new Folder(path);

	// cria direto, sem perguntar antes se existe (na rede do macOS, perguntar por uma pasta que ainda não existe
	// atrasa ela aparecer depois de criada). falhou: as pastas de cima primeiro (o Folder.create não cria as
	// intermediárias em todo sistema) e de novo
	if (!folder.create()) {
		if (folder.parent && !folder.parent.exists) padEnsureFolder(folder.parent.fsName);
		folder.create();
	}
	if (!folder.exists) folder = padWaitFolder(folder.fsName, 2000);

	// plano B: o mkdir do sistema (o Folder.create falha calado em alguns compartilhamentos de rede)
	if (!folder.exists) {
		try {
			padLastMkdir = String(system.callSystem(appOs == 'Win'
				? 'cmd.exe /c mkdir "' + folder.fsName.replace(/"/g, '') + '" 2>&1'
				: 'mkdir -p ' + psShellQuote(folder.fsName) + ' 2>&1')).replace(/^\s+|\s+$/g, '');
		} catch (err) {
			padLastMkdir = err.message;
		}
		folder = padWaitFolder(folder.fsName, 4000);
	}

	// plano C: a pasta nasce neste computador e é levada para a rede (há compartilhamento que recusa criar a pasta
	// mas aceita receber uma pronta)
	if (!folder.exists) {
		padStageFolder(folder.fsName);
		folder = padWaitFolder(folder.fsName, 4000);
	}

	return folder;
}

// Cria neste computador (na pasta temporária) as pastas que faltam do caminho e leva a primeira delas, com as de
// dentro, para a pasta de cima que já existe: move; se não der, copia. Só dentro de um compartilhamento acessível
// (nunca uma pasta solta em /Volumes, que esconderia o volume da próxima vez que ele montar).
function padStageFolder(path) {
	var parts = [];
	var above = new Folder(path);

	try {
		if (!padShareReachable(path)) return;
	} catch (err) { }

	while (above && !above.exists && above.parent && parts.length < 30) {
		parts.unshift(decodeURI(above.name));
		above = above.parent;
	}
	if (!above || !above.exists || !parts.length) return;

	var stage = new Folder(tempPath + '/pad_pastas_' + new Date().getTime());
	var local = stage;

	stage.create();
	for (var i = 0; i < parts.length; i++) {
		local = new Folder(local.fsName + '/' + parts[i]);
		local.create();
	}
	if (!local.exists) return;

	var from = new Folder(stage.fsName + '/' + parts[0]).fsName;
	var to = new Folder(above.fsName + '/' + parts[0]).fsName;
	var said = '';

	try {
		if (appOs == 'Win') {
			said = String(system.callSystem('cmd.exe /c move "' + from.replace(/"/g, '') + '" "' + to.replace(/"/g, '') + '" 2>&1'));
			if (!new Folder(to).exists) said = String(system.callSystem('cmd.exe /c xcopy "' + from.replace(/"/g, '') + '" "' + to.replace(/"/g, '') + '" /E /I /Y 2>&1'));
		} else {
			said = String(system.callSystem('mv -n ' + psShellQuote(from) + ' ' + psShellQuote(to) + ' 2>&1'));
			if (!new Folder(to).exists) said = String(system.callSystem('cp -R ' + psShellQuote(from) + ' ' + psShellQuote(above.fsName + '/') + ' 2>&1'));
		}
	} catch (err) {
		said = err.message;
	}

	if (PAD_TEXTO.trim(said)) padLastMkdir = PAD_TEXTO.trim(said);

	// a pasta de passagem sai (o que sobrou dela, se foi copiada em vez de movida)
	try {
		system.callSystem(appOs == 'Win' ? 'cmd.exe /c rmdir /S /Q "' + stage.fsName.replace(/"/g, '') + '" 2>&1' : 'rm -rf ' + psShellQuote(stage.fsName) + ' 2>&1');
	} catch (err) { }
}

// Espera a pasta aparecer: no compartilhamento de rede do macOS, uma pasta recém-criada pode demorar uns segundos
// para existir para o After Effects (o sistema guarda que ela "não existia"). listar a pasta de cima ajuda.
function padWaitFolder(path, ms) {
	var folder = new Folder(path);

	for (var waited = 0; !folder.exists && waited < ms; waited += 250) {
		if (folder.parent) folder.parent.getFiles();
		$.sleep(250);
		folder = new Folder(path);
	}

	return folder;
}

// 'path' existe e é o mesmo arquivo (padSameFile)? Senão, um nome livre (_2, _3...).
function padFreeFile(folderPath, fileName, src) {
	var dest = new File(folderPath + '/' + fileName);

	for (var n = 2; dest.exists && !padSameFile(dest, src); n++) {
		dest = new File(folderPath + '/' + fileName.replace(/(\.[^.]+)?$/, '_' + n + '$1'));
	}

	return dest;
}

// 'dest' é o mesmo arquivo que 'src' (uma cópia de uma coleta anterior)? o mesmo tamanho e os mesmos bytes em três
// trechos de 64 KB (o começo, o meio e o fim; o arquivo de até 192 KB, inteiro). a data não entra na conta: a cópia pode
// ganhar a de agora, e dois quadros renderizados no mesmo segundo têm a mesma. na dúvida (não deu para ler), não é o mesmo.
function padSameFile(dest, src) {
	try {
		if (!dest.exists || dest.length != src.length) return false;
	} catch (err) {
		return false;
	}

	return padSameBytes(dest, src);
}

var PAD_SAME_BYTES_CHUNK = 65536;

function padSameBytes(a, b) {
	var size = a.length;
	var chunk = PAD_SAME_BYTES_CHUNK;
	var spots = [0, chunk, 2 * chunk]; // até três trechos: o arquivo pequeno inteiro
	var same = false;

	if (size > 3 * chunk) spots = [0, Math.floor(size / 2), size - chunk];

	a.encoding = 'BINARY';
	b.encoding = 'BINARY';

	try {
		if (!a.open('r')) return false;

		try {
			if (!b.open('r')) return false;

			try {
				same = true;

				for (var i = 0; i < spots.length && same; i++) {
					a.seek(spots[i], 0);
					b.seek(spots[i], 0);
					if (a.read(chunk) !== b.read(chunk)) same = false;
				}
			} finally {
				b.close();
			}
		} finally {
			a.close();
		}
	} catch (err) {
		return false;
	}

	return same;
}

// A marca de um arquivo, para saber depois se alguém mexeu nele: [tamanho, data de modificação em ms]
function padFileMark(file) {
	try {
		var now = new File(file.fsName); // o File de antes pode guardar o tamanho e a data que já leu

		return [now.length, now.modified.getTime()];
	} catch (err) {
		return [0, 0];
	}
}

// O arquivo está como na marca (tamanho e data)? a rede pode arredondar a data: até 2 s vale como a mesma
function padUnchangedSince(file, length, time) {
	if (!time || !file.exists) return false;

	var now = padFileMark(file);

	return now[0] == length && Math.abs(now[1] - time) <= 2000;
}

function padSlash(path) {
	return String(path).replace(/\\/g, '/');
}

// Move um arquivo: pelo sistema (na mesma unidade é só trocar o nome: instantâneo, mesmo com vídeo grande); se não
// der, copia, confere o tamanho e apaga o original. → true se o arquivo está no lugar novo e saiu do antigo
function padMoveFile(from, to) {
	var src = new File(from);
	var dst = new File(to);

	if (!src.exists || dst.exists) return false;

	padEnsureFolder(dst.parent.fsName);

	try {
		system.callSystem(appOs == 'Win'
			? 'cmd.exe /c move /Y "' + src.fsName.replace(/"/g, '') + '" "' + dst.fsName.replace(/"/g, '') + '" 2>&1'
			: 'mv -n ' + psShellQuote(src.fsName) + ' ' + psShellQuote(dst.fsName) + ' 2>&1');
	} catch (err) { }

	src = new File(from);
	dst = new File(to);

	if (dst.exists && !src.exists) return true;
	if (dst.exists) return false; // os dois existem: algo no meio do caminho; não apaga nada

	var size = src.length;

	if (!src.copy(dst.fsName)) return false;

	dst = new File(to);
	if (!dst.exists || dst.length != size) return false;

	return src.remove();
}

// Apaga a pasta se ela ficou vazia (e as de dentro, antes); o lixo do sistema (.DS_Store, Thumbs.db) não conta.
// → quantas pastas saíram
function padRemoveEmpty(folder) {
	var list = [];
	var removed = 0;
	var left = 0;
	var i;

	if (!folder.exists) return 0;

	try {
		list = folder.getFiles() || [];
	} catch (err) {
		return 0;
	}

	for (i = 0; i < list.length; i++) {
		var name = decodeURI(list[i].name);

		if (list[i] instanceof Folder) {
			removed += padRemoveEmpty(list[i]);
			if (new Folder(list[i].fsName).exists) left++;
		} else if (!/^(\.DS_Store|\._.*|Thumbs\.db|desktop\.ini)$/i.test(name)) left++;
	}

	if (left > 0) return removed;

	for (i = 0; i < list.length; i++) {
		if (list[i] instanceof File) {
			try {
				list[i].remove();
			} catch (err) { }
		}
	}

	try {
		if (folder.remove()) removed++;
	} catch (err) { }

	return removed;
}

// Acesso a rede / arquivos do After Effects ('Allow Scripts to Write Files and Access Network').
function netAccess() {
	return app.preferences.getPrefAsLong('Main Pref Section', 'Pref_SCRIPTING_FILE_NETWORK_SECURITY') == 1;
}

function padRequireNetwork(code) {
	if (!netAccess()) throw new Error('#' + code + ' - sem acesso a rede... habilite "Allow Scripts to Write Files and Access Network" nas preferências');
}
