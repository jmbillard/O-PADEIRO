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
// vai para um arquivo de passagem na mesma pasta, é relido e conferido, e só então os dois trocam de lugar. O arquivo de
// antes sai para '<nome>.troca-<hora>-<número>.<ext>', o novo entra, e o de antes é apagado. No instante sem o arquivo, quem
// lê acha o de antes pela lista da pasta (padArquivoDaTroca). Falhando, o de antes volta e a função lança.
//
// Dois computadores ao mesmo tempo, sem trava do sistema e sem confiar no File.rename (há sistema em que ele recusa o
// nome que existe, e outro em que ele passa por cima, calado):
//   - tirar o arquivo do lugar é a trava: só um rename consegue, e o nome para onde ele vai é só de quem tirou;
//   - quem não tirou o de antes não põe o seu: enquanto esta troca não acaba, o lugar está vazio;
//   - quem acha que esta troca caiu apaga primeiro a passagem dela, e só depois põe o de antes de volta
//     (padVoltarDaTroca): se ela estava só parada, o novo não tem mais como entrar por cima de ninguém;
//   - apagar o de antes é a prova: só com ele ainda no nome desta troca é que ela valeu, e então está salvo.
//
//   antes (opcional) → { texto, data }: o que foi lido para montar o texto novo (texto null: o arquivo não existia). a
//     data é conferida logo antes da troca e o texto com o arquivo já fora do lugar, quando ninguém mais mexe nele;
//     diferente, outra pessoa gravou: o dela volta e a função lança o #PAD_065
// O erro com 'incerto: true': não deu para saber se o novo ficou no lugar.
// → o File gravado
var PAD_TROCA_CAIU_MS = 6000; // o arquivo fora do lugar há mais que isto: quem salvava caiu
var PAD_TROCA_SOBRA_MS = 86400000; // um dia

function padGravarTrocando(file, texto, antes) {
	var path = file instanceof File ? file.fsName : new File(file).fsName;
	var name = padNomeDoCaminho(path);
	var id = new Date().getTime() + '-' + Math.floor(Math.random() * 100000);
	var pass = padComMarca(path, 'novo-' + id);
	var side = padComMarca(path, 'troca-' + id);
	var taken = false; // o de antes está em 'side'

	try {
		padGravarPassagem(path, pass, texto);

		// a data que já se conhece também diz que o arquivo está lá
		var same = !!antes && antes.texto != null && !!antes.data && padDataDoArquivo(new File(path)) == antes.data;

		if (same || padVoltarDaTroca(path)) {
			if (antes && !same && (antes.texto == null || padDataMudou(path, antes.data))) throw padErroOutraPessoa(path, antes);

			taken = padTirarDoLugar(path, side);
			if (!taken) throw padErroDeQuemNaoTirou(path, antes);
			if (antes) padConferirOTirado(path, side, antes);
		} else {
			if (antes ? padHaOutraPessoa(path, antes) : padArquivoDaTroca(path)) throw padErroOutraPessoa(path, antes);
			if (antes && antes.texto != null) throw padErroDeGravacao(path, 'o arquivo não está mais na pasta');
		}

		if (!padTrocarNome(pass, name) && padExiste(pass)) {
			throw padExiste(path) ? padErroOutraPessoa(path, antes) : padErroDeGravacao(path, 'o arquivo novo não pôde entrar no lugar do de antes');
		}

		padConferirNoLugar(path, pass, texto, antes);
	} catch (err) {
		if (taken && !err.incerto) padDevolver(path, pass, side);
		padApagar(pass);

		throw err;
	}

	if (taken && !padApagar(side) && !padExiste(side)) throw padErroIncerto(path);
	padApagarSobras(path);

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

	if (!padMesmoTexto(padLerDeNovo(pass, texto), texto)) throw padErroDeGravacao(path, 'o que foi gravado não é o que foi enviado (a rede caiu ou o disco encheu)');
}

// antes: só quem confere o que leu (a configuração da equipe) recebe o #PAD_065
function padErroOutraPessoa(path, antes) {
	if (path && !antes) return padErroDeGravacao(path, 'outra pessoa está gravando este arquivo agora');

	return new Error('#PAD_065 - a lista foi alterada por outra pessoa depois que você abriu o editor. use "recarregar" e refaça as alterações.');
}

function padErroIncerto(path) {
	var err = padErroDeGravacao(path, 'não deu para conferir se o arquivo novo ficou no lugar');

	err.incerto = true;

	return err;
}

// Uma resposta "não existe" sozinha, na rede, pode ser falsa: pergunta de novo antes de acreditar
function padExiste(path) {
	for (var i = 0; i < 2; i++) {
		if (i) $.sleep(150);
		if (new File(path).exists) return true;
	}

	return false;
}

// → 0 sem o arquivo (o 'modified' vem nulo: ele pode sair do lugar logo depois de um "existe")
function padDataDoArquivo(file) {
	try {
		return file.modified.getTime();
	} catch (err) {
		return 0;
	}
}

// A data do arquivo não é mais a que foi lida? (sem resposta, não se sabe: o texto é conferido depois)
function padDataMudou(path, data) {
	for (var i = 0; data && i < 2; i++) {
		if (i) $.sleep(150);

		var now = padDataDoArquivo(new File(path));

		if (!now || now == data) return false;
	}

	return !!data;
}

// O arquivo sai do lugar para o nome desta troca (só dela: não há arquivo com esse nome). → true se saiu
function padTirarDoLugar(path, side) {
	return padTrocarNome(path, padNomeDoCaminho(side), true) || new File(side).exists;
}

// Não deu para tirar o arquivo do lugar: outra pessoa tirou antes, ou ele está preso
function padErroDeQuemNaoTirou(path, antes) {
	if (padExiste(path)) {
		if (antes && padDataMudou(path, antes.data)) return padErroOutraPessoa(path, antes);

		return padErroDeGravacao(path, 'o arquivo está em uso ou a pasta não deixa trocar');
	}

	return padHaOutraPessoa(path, antes) ? padErroOutraPessoa(path, antes) : padErroDeGravacao(path, 'o arquivo não está mais na pasta');
}

// O arquivo não estava onde devia: é a troca de outra pessoa (ela está no meio, ou acabou agora) ou é a rede? O arquivo
// que voltou com a mesma data e a sobra mais velha que ele não são de ninguém
function padHaOutraPessoa(path, antes) {
	var data = (antes && antes.data) || 0;
	var list = padGravacoesNaPasta(path).trocas;

	for (var i = 0; i < list.length; i++) {
		if (list[i].data >= data) return true;
	}

	return padExiste(path) && (!data || padDataMudou(path, data));
}

// O arquivo tirado é o que foi lido? Não sendo, lança (e ele volta)
function padConferirOTirado(path, side, antes) {
	var text = padLerDeNovo(side, antes.texto);

	if (padMesmoTexto(text, antes.texto)) return;
	// sumiu daqui, com a pasta respondendo: outra pessoa o pôs de volta. sem resposta, é a rede
	if (padExiste(side) ? text != '' : padHaOutraPessoa(path)) throw padErroOutraPessoa(path, antes);

	throw padErroDeGravacao(path, 'a rede caiu no meio da troca');
}

// O novo está no lugar? Não estando, lança: o que há lá é de outra pessoa, o novo não saiu da passagem ou não dá para saber
function padConferirNoLugar(path, pass, texto, antes) {
	var text = padLerDeNovo(path, texto);

	if (padMesmoTexto(text, texto)) return;
	if (padExiste(pass)) throw padErroDeGravacao(path, 'o arquivo novo não pôde entrar no lugar do de antes');

	// outra pessoa já tirou o novo do lugar, para salvar por cima dele: ele entrou
	var side = padArquivoDaTroca(path);

	if (side && padMesmoTexto(padLerSePuder(side.fsName), texto)) return;

	throw text == '' || padComecoDe(text, texto) ? padErroIncerto(path) : padErroOutraPessoa(path, antes);
}

// O de antes volta, se o novo não chegou a entrar (ainda está na passagem). Com um arquivo de outra pessoa no lugar, o de
// antes não serve mais, e quem o tirou o apaga
function padDevolver(path, pass, side) {
	if (padExiste(pass) && padTrocarNome(side, padNomeDoCaminho(path))) return;
	if (padExiste(path)) padApagar(side);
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

function padComecoDe(text, inteiro) {
	var clean = String(text).replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');

	return String(inteiro).replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').indexOf(clean) == 0;
}

function padNomeDoCaminho(path) {
	return padSlash(path).replace(/^.*\//, '');
}

// '/pasta/nome.json', 'bak' → '/pasta/nome.bak.json'
function padComMarca(path, mark) {
	return padSlash(path).replace(/(\.[^.\/]*)?$/, '.' + mark + '$1');
}

// O que a lista da pasta mostra deste arquivo: ele no lugar e os das gravações, '<nome>.troca-<hora>-<número>.<ext>' e
// '<nome>.novo-…'. → { noLugar, trocas: [{ file, id, data, hora }], passagens: [ids] }
function padGravacoesNaPasta(path) {
	var key = function (s) {
		return PAD_TEXTO.semAcento(padNomeDoCaminho(s)).toLowerCase(); // o Mac devolve o acento separado da letra
	};
	var mask = padNomeDoCaminho(path).replace(/[^\w .-]/g, '*').replace(/(\.[^.]*)?$/, '*$1');
	var name = key(path);
	var res = { noLugar: false, trocas: [], passagens: [] };
	var list = [];
	var i;

	try {
		list = new File(path).parent.getFiles(mask) || [];
	} catch (err) { }

	for (i = 0; i < list.length; i++) {
		var item = key(list[i].fsName);
		var m = /\.(troca|novo)-((\d+)-\d+)(\.[^.]*)?$/.exec(item);

		if (item == name) res.noLugar = true;
		if (!m || item.substring(0, m.index) + (m[4] || '') != name) continue;

		if (m[1] == 'novo') res.passagens.push(m[2]);
		else res.trocas.push({ file: new File(list[i].fsName), id: m[2], data: padDataDoArquivo(list[i]), hora: Number(m[3]) });
	}

	return res;
}

// A troca que tem o arquivo de antes: a de data mais nova; na mesma data, a da hora mais nova. → a troca ou null
function padTrocaMaisNova(trocas) {
	var best = null;

	for (var i = 0; i < trocas.length; i++) {
		var t = trocas[i];

		if (!best || t.data > best.data || (t.data == best.data && t.hora > best.hora)) best = t;
	}

	return best;
}

// O arquivo de antes, fora do lugar no meio de uma troca (com o arquivo na lista, o "não existe" era velho e o que há são
// sobras). → File ou null
function padArquivoDaTroca(path) {
	var seen = padGravacoesNaPasta(path);
	var t = seen.noLugar ? null : padTrocaMaisNova(seen.trocas);

	return t && t.file;
}

// Para ler: o arquivo ou, no meio de uma troca (ou se quem gravava caiu nela), o de antes. → File (que pode não existir)
function padArquivoOuTroca(file) {
	if (file.exists) return file;

	var side = padArquivoDaTroca(file.fsName);

	return side && !file.exists && side.exists ? side : file; // a troca pode ter acabado entre as duas perguntas
}

// O arquivo está fora do lugar? espera a troca de outra pessoa acabar; se ela caiu no meio, põe o de antes de volta. → há um
// arquivo no lugar? (o "não existe" pode ser velho: a lista da pasta com o nome dele vale mais)
function padVoltarDaTroca(path) {
	if (new File(path).exists) return true;

	var seen = padGravacoesNaPasta(path);
	var troca = padTrocaMaisNova(seen.trocas);

	if (seen.noLugar) return true;
	if (!troca) return false;

	for (var t = 0; t < PAD_TROCA_CAIU_MS; t += 500) {
		$.sleep(500);
		if (new File(path).exists) return true;
	}

	// caiu (ou está parada): sem a passagem, ela não põe mais o novo. só volta se ela ainda for a última, e com o lugar
	// vazio na lista lida agora: ela pode ter acabado, e outra, começado
	var pass = padComMarca(path, 'novo-' + troca.id);

	if (!padApagar(pass) && padExiste(pass)) return padExiste(path);

	var now = padGravacoesNaPasta(path);
	var last = padTrocaMaisNova(now.trocas);

	if (now.noLugar) return true;
	if (last && last.id == troca.id) padTrocarNome(troca.file.fsName, padNomeDoCaminho(path));

	return padExiste(path);
}

// As sobras de quem caiu, com o arquivo bom no lugar: só as bem mais velhas que ele, pela data que o servidor deu aos
// dois (a de uma troca de agora é o próprio arquivo, com a data dele)
function padApagarSobras(path) {
	var seen = padGravacoesNaPasta(path);

	if (!seen.trocas.length && !seen.passagens.length) return;

	var limit = padDataDoArquivo(new File(path)) - PAD_TROCA_SOBRA_MS;
	var i;

	for (i = 0; i < seen.trocas.length; i++) {
		if (seen.trocas[i].data && seen.trocas[i].data < limit) padApagar(seen.trocas[i].file.fsName);
	}

	for (i = 0; i < seen.passagens.length; i++) {
		var pass = new File(padComMarca(path, 'novo-' + seen.passagens[i]));
		var data = padDataDoArquivo(pass);

		if (data && data < limit) padApagar(pass.fsName);
	}
}

// Troca o nome de um arquivo na mesma pasta, tentando mais duas vezes (alguém pode estar lendo ele agora). nunca passa
// por cima de um arquivo que existe (semPerguntar: o nome é só desta troca). → true se trocou
function padTrocarNome(path, name, semPerguntar) {
	var dest = padSlash(path).replace(/[^\/]*$/, '') + name;

	for (var i = 0; i < 3; i++) {
		if (i) $.sleep(150);
		if (!semPerguntar && new File(dest).exists) return false;

		try {
			if (new File(path).rename(name)) return true;
		} catch (err) { }
	}

	return false;
}

// → true se apagou
function padApagar(path) {
	try {
		return new File(path).remove(); // sem o arquivo, só devolve false
	} catch (err) {
		return false;
	}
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
