/* eslint-disable no-undef */
/*

---------------------------------------------------------------
> disco: o caminho deste sistema, as pastas na rede e os arquivos
---------------------------------------------------------------

O que vai ao disco, sem regra do domínio: o caminho no formato deste sistema (padPath) e o de mostrar, criar a
pasta na rede (com os planos B e C), esperar a pasta aparecer, mover, comparar e achar um nome livre para o arquivo.
As libs antigas (lib/functions) e os módulos do host usam; daqui não se chama nenhum módulo.

*/

// O nome de um arquivo ou pasta como está no disco (o File.name vem codificado: %20). com o File.decode, o par do
// After: o decodeURI deixa %26 e %23, e 'A&B.png' virava outro nome. é a única função para isto no host
function padDecodedName(ref) {
	return File.decode(ref.name);
}

// O caminho no formato deste sistema, para File e Folder (regras/caminhos.js: a letra do mapa de drives vira o caminho
// de rede; no Mac, /Volumes/share e o volume que existe de fato, VFX-1 … VFX-5).
function padPath(pathStr) {
	return padResolvedPath(padPathSemDisco(pathStr));
}

// O mesmo, sem procurar em que volume ele está (cada procura no Mac são até 15 perguntas à rede): para mostrar e comparar,
// que tiram o sufixo do volume de todo jeito. para abrir e gravar, o padPath
function padPathSemDisco(pathStr) {
	if (appOs == 'Mac') return PAD_CAMINHOS.paraMac(pathStr, padMapaDeDrives());

	return PAD_CAMINHOS.paraWin(pathStr, padMapaDeDrives());
}

// Caminho para MOSTRAR nas janelas: sempre no formato do sistema atual (/Volumes/... no macOS,
// \\servidor\... no Windows), qualquer que seja o formato guardado (lista, config, workflow).
// O conversor de caminhos é a exceção: ele mostra os dois formatos.
function padDisplayPath(pathStr) {
	if (!pathStr) return pathStr || '';

	var path = padPathSemDisco(pathStr) || String(pathStr);
	var shown;

	try {
		// com um %XX no texto, o nome que está no disco: a pasta ou o arquivo. sem ele, nenhuma ida ao disco
		if (padLiteralPath(path) != path) path = padResolvedPath(path);
		if (padLiteralPath(path) != path && new File(padLiteralPath(path)).exists) shown = new File(padLiteralPath(path)).fsName;
		else shown = padFolderFromText(path).fsName;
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

	return !!volume && padFolderFromText(volume[0] + '/' + first).exists;
}

// A pasta existe? pela lista da pasta de cima, sem perguntar pelo nome dela: no compartilhamento de rede do macOS,
// perguntar por uma pasta que ainda não existe faz o sistema lembrar que "não existe" por uns segundos, e a pasta
// criada logo depois não aparece para o After Effects (o .aep não salva).
function padListedFolder(path) {
	var folder = new Folder(path);
	var parent = folder.parent;

	if (!parent || !parent.exists) return false;

	var items = parent.getFiles() || [];
	var name = padDecodedName(folder);

	// a lista vazia (ou que não veio) não prova nada: pergunta direto
	if (!items.length) return folder.exists;

	for (var i = 0; i < items.length; i++) {
		if (PAD_CAMINHOS.mesmoNome(padDecodedName(items[i]), name)) return items[i] instanceof Folder || new Folder(items[i].fsName).exists;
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
			if (list[i] instanceof Folder) out.push(padDecodedName(list[i]));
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

// O texto do arquivo, só se ele veio inteiro: os bytes lidos são tantos quantos o arquivo tem, e o texto (UTF-8) é o deles.
// → o texto | null (vazio, ou a rede devolveu menos, também tentando de novo). o acento e a quebra de linha não entram na
// comparação: mudam de tamanho na leitura do texto. nem o que vem depois da última quebra: a gravação que parou no meio
// pode ter cortado um acento ali
function padLerInteiro(path) {
	var clean = function (text) {
		return text.replace(/[^\r\n]*$/, '').replace(/[^\x20-\x7e]/g, '');
	};

	for (var i = 0; i < 3; i++) {
		if (i) $.sleep(150);

		try {
			var file = padLiteralFile(path);
			var size = file.length;
			var bytes = '';

			file.encoding = 'BINARY';

			if (size > 0 && file.open('r')) {
				bytes = String(file.read());
				file.close();
			}

			var text = bytes.length == size && size > 0 ? readFileContent(padLiteralFile(path)) : '';

			if (text && clean(text) === clean(bytes)) return text;
		} catch (err) { }
	}

	return null;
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
// file: um File ou um caminho em texto (padFileFromText). daí em diante o caminho é o do disco, e cada passo o abre ao pé da
// letra (padLiteralFile): a pasta 'A%20B' de verdade não vira a 'A B'
// → o File gravado
var PAD_TROCA_CAIU_MS = 6000; // o arquivo fora do lugar há mais que isto: quem salvava caiu
var PAD_TROCA_SOBRA_MS = 86400000; // um dia

function padGravarTrocando(file, texto, antes) {
	var path = (file instanceof File ? file : padFileFromText(file)).fsName;
	var name = padNomeDoCaminho(path);
	var id = new Date().getTime() + '-' + Math.floor(Math.random() * 100000);
	var pass = padComMarca(path, 'novo-' + id);
	var side = padComMarca(path, 'troca-' + id);
	var taken = false; // o de antes está em 'side'

	try {
		padGravarPassagem(path, pass, texto);

		// a data que já se conhece também diz que o arquivo está lá
		var same = !!antes && antes.texto != null && !!antes.data && padDataDoArquivo(padLiteralFile(path)) == antes.data;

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

	return padLiteralFile(path);
}

// O texto novo no arquivo de passagem, relido e conferido
function padGravarPassagem(path, pass, texto) {
	try {
		padGravarTexto(padLiteralFile(pass), texto);
	} catch (err) {
		var folder = padLiteralFile(path).parent;

		if (!folder.exists) throw padErroDeGravacao(path, 'a pasta não está acessível (a rede caiu?)');
		if (padLiteralFile(pass).exists) throw padErroDeGravacao(path, 'a gravação parou no meio (o disco encheu ou a rede caiu)');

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
		if (padLiteralFile(path).exists) return true;
	}

	return false;
}

// Os relógios das janelas e o servidor que não responde com o volume ainda montado: cada pergunta pode parar o After por
// segundos, e eles perguntam sem parar. a regra: um relógio só repete a pergunta que demorou depois de 10 vezes o que ela
// levou, até 2 min. a rede boa não espera nada, e a pessoa (o clique, abrir, o foco na janela) pergunta sempre
var PAD_DO_RELOGIO = false; // a chamada em curso é a de um relógio? (o painel diz: poll, PADX_call)
var PAD_DEMOROU_MS = 300;
var PAD_ESPERA_MAX = 120000;
var PAD_RESPOSTAS_LENTAS = {}; // { pergunta: { desde, espera, valor } }: só as que demoraram

// ainda não passou 'ms' desde então? com o relógio do computador atrasado no meio, já passou
function padAindaVale(desde, ms) {
	var idade = new Date().getTime() - desde;

	return idade >= 0 && idade < ms;
}

function padEsperaDepoisDe(ms) {
	return ms < PAD_DEMOROU_MS ? 0 : Math.min(ms * 10, PAD_ESPERA_MAX);
}

// pergunta: o nome dela, com o caminho (outro projeto é outra pergunta) → o que 'fn' devolve, ou o que devolveu há pouco
function padSemInsistir(pergunta, fn) {
	var seen = PAD_RESPOSTAS_LENTAS.hasOwnProperty(pergunta) ? PAD_RESPOSTAS_LENTAS[pergunta] : null;

	if (seen && PAD_DO_RELOGIO && padAindaVale(seen.desde, seen.espera)) return seen.valor;

	var start = new Date().getTime();
	var valor = fn();
	var end = new Date().getTime();
	var espera = padEsperaDepoisDe(end - start);

	if (espera) PAD_RESPOSTAS_LENTAS[pergunta] = { desde: end, espera: espera, valor: valor };
	else if (seen) delete PAD_RESPOSTAS_LENTAS[pergunta];

	return valor;
}

// A data do .aep aberto, para os relógios. agora: pergunta sem aproveitar a resposta guardada. → 0 sem o arquivo
function padDataDoProjeto(file, agora) {
	if (agora) delete PAD_RESPOSTAS_LENTAS['data|' + file.fsName];

	return padSemInsistir('data|' + file.fsName, function () {
		return padDataDoArquivo(file);
	});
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

		var now = padDataDoArquivo(padLiteralFile(path));

		if (!now || now == data) return false;
	}

	return !!data;
}

// O arquivo sai do lugar para o nome desta troca (só dela: não há arquivo com esse nome). → true se saiu
function padTirarDoLugar(path, side) {
	return padTrocarNome(path, padNomeDoCaminho(side), true) || padLiteralFile(side).exists;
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
		return readFileContent(padLiteralFile(path));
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
		list = padLiteralFile(path).parent.getFiles(mask) || [];
	} catch (err) { }

	for (i = 0; i < list.length; i++) {
		var item = key(list[i].fsName);
		var m = /\.(troca|novo)-((\d+)-\d+)(\.[^.]*)?$/.exec(item);

		if (item == name) res.noLugar = true;
		if (!m || item.substring(0, m.index) + (m[4] || '') != name) continue;

		if (m[1] == 'novo') res.passagens.push(m[2]);
		else res.trocas.push({ file: padLiteralFile(list[i].fsName), id: m[2], data: padDataDoArquivo(list[i]), hora: Number(m[3]) });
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

// O arquivo de antes que uma troca deixou ao lado, também com um arquivo no lugar (o registro da migração, quando o que está
// lá não se lê). → File ou null
function padSobraDaTroca(path) {
	var t = padTrocaMaisNova(padGravacoesNaPasta(path).trocas);

	return t && t.file;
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
	if (padLiteralFile(path).exists) return true;

	var seen = padGravacoesNaPasta(path);
	var troca = padTrocaMaisNova(seen.trocas);

	if (seen.noLugar) return true;
	if (!troca) return false;

	for (var t = 0; t < PAD_TROCA_CAIU_MS; t += 500) {
		$.sleep(500);
		if (padLiteralFile(path).exists) return true;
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

	var limit = padDataDoArquivo(padLiteralFile(path)) - PAD_TROCA_SOBRA_MS;
	var i;

	for (i = 0; i < seen.trocas.length; i++) {
		if (seen.trocas[i].data && seen.trocas[i].data < limit) padApagar(seen.trocas[i].file.fsName);
	}

	for (i = 0; i < seen.passagens.length; i++) {
		var pass = padLiteralFile(padComMarca(path, 'novo-' + seen.passagens[i]));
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
		if (!semPerguntar && padLiteralFile(dest).exists) return false;

		try {
			if (padLiteralFile(path).rename(name)) return true;
		} catch (err) { }
	}

	return false;
}

// → true se apagou
function padApagar(path) {
	try {
		return padLiteralFile(path).remove(); // sem o arquivo, só devolve false
	} catch (err) {
		return false;
	}
}

// A pasta que não deu para criar de jeito nenhum: o lugar (a de cima dela, a que existe), a hora e a operação. a rede que
// recusou uma recusa as outras do mesmo lugar: cada uma esperaria 10 s, e uma coleta para o After por minutos
var PAD_PASTA_RECUSADA = { above: null, at: 0, operation: '' };
var PAD_RECUSA_VALE = 15000; // ms, desde a recusa: as pastas tentadas depois não renovam o prazo
var PAD_OPERACAO = ''; // a chamada do painel em curso, sem o Begin/Step/End (PADX_call)

// Outra pasta foi recusada há pouco no mesmo lugar, nesta operação?
function padPastaRecusada(path) {
	var above = PAD_PASTA_RECUSADA.above;

	if (above === null || PAD_PASTA_RECUSADA.operation != PAD_OPERACAO) return false;
	if (new Date().getTime() - PAD_PASTA_RECUSADA.at > PAD_RECUSA_VALE) return false;

	return (padSlash(path) + '/').toLowerCase().indexOf(above) == 0;
}

function padAnotarRecusa(folder) {
	var path = padSlash(folder.fsName);
	var above = padFirstExisting(folder);
	var place = above ? padSlash(above.fsName).replace(/\/+$/, '') : '';
	// com o servidor fora, a que existe fica acima dele (/Volumes) ou não há nenhuma: o lugar é o compartilhamento (ou o
	// drive), nunca o que outro servidor e o disco do computador também têm em cima
	var volume = /^(\/Volumes\/[^\/]+|\/\/[^\/]+\/[^\/]+|[A-Za-z]:)/i.exec(path);

	if (volume && place.length < volume[1].length) place = volume[1];
	if (!place) place = path;

	PAD_PASTA_RECUSADA = { above: (place + '/').toLowerCase(), at: new Date().getTime(), operation: PAD_OPERACAO };
}

// Cria a pasta do caminho (lido pelo padFolderFromText) e as de cima que faltarem. → a Folder; quem chama confere o exists
function padEnsureFolder(path) {
	return padCreateFolder(padFolderFromText(path));
}

function padCreateFolder(folder) {
	var refused = padPastaRecusada(folder.fsName);

	// cria direto, sem perguntar antes se existe (na rede do macOS, perguntar por uma pasta que ainda não existe
	// atrasa ela aparecer depois de criada). falhou: as pastas de cima primeiro (o Folder.create não cria as
	// intermediárias em todo sistema) e de novo
	if (!folder.create()) {
		if (folder.parent && !folder.parent.exists && !padCreateFolder(folder.parent).exists) return folder;
		folder.create();
	}
	if (refused) return folder;
	if (!folder.exists) folder = padWaitFolder(folder, 2000);

	// plano B: o mkdir do sistema (o Folder.create falha calado em alguns compartilhamentos de rede)
	if (!folder.exists) {
		try {
			padLastMkdir = String(system.callSystem(appOs == 'Win'
				? 'cmd.exe /c mkdir "' + folder.fsName.replace(/"/g, '') + '" 2>&1'
				: 'mkdir -p ' + psShellQuote(folder.fsName) + ' 2>&1')).replace(/^\s+|\s+$/g, '');
		} catch (err) {
			padLastMkdir = err.message;
		}
		folder = padWaitFolder(folder, 4000);
	}

	// plano C: a pasta nasce neste computador e é levada para a rede (há compartilhamento que recusa criar a pasta
	// mas aceita receber uma pronta)
	if (!folder.exists) {
		padStageFolder(folder);
		folder = padWaitFolder(folder, 4000);
	}
	if (!folder.exists) padAnotarRecusa(folder);

	return folder;
}

// Cria neste computador (na pasta temporária) as pastas que faltam do caminho e leva a primeira delas, com as de
// dentro, para a pasta de cima que já existe: move; se não der, copia. Só dentro de um compartilhamento acessível
// (nunca uma pasta solta em /Volumes, que esconderia o volume da próxima vez que ele montar).
function padStageFolder(folder) {
	var parts = [];
	var above = folder;

	try {
		if (!padShareReachable(folder.fsName)) return;
	} catch (err) { }

	while (above && !above.exists && above.parent && parts.length < 30) {
		parts.unshift(padDecodedName(above));
		above = above.parent;
	}
	if (!above || !above.exists || !parts.length) return;

	var stage = new Folder(tempPath + '/pad_pastas_' + new Date().getTime());
	var local = stage;

	stage.create();
	for (var i = 0; i < parts.length; i++) {
		local = new Folder(padLiteralPath(local.fsName + '/' + parts[i]));
		local.create();
	}
	if (!local.exists) return;

	var from = new Folder(padLiteralPath(stage.fsName + '/' + parts[0])).fsName;
	var to = new Folder(padLiteralPath(above.fsName + '/' + parts[0])).fsName;
	var said = '';

	try {
		if (appOs == 'Win') {
			said = String(system.callSystem('cmd.exe /c move "' + from.replace(/"/g, '') + '" "' + to.replace(/"/g, '') + '" 2>&1'));
			if (!new Folder(padLiteralPath(to)).exists) said = String(system.callSystem('cmd.exe /c xcopy "' + from.replace(/"/g, '') + '" "' + to.replace(/"/g, '') + '" /E /I /Y 2>&1'));
		} else {
			said = String(system.callSystem('mv -n ' + psShellQuote(from) + ' ' + psShellQuote(to) + ' 2>&1'));
			if (!new Folder(padLiteralPath(to)).exists) said = String(system.callSystem('cp -R ' + psShellQuote(from) + ' ' + psShellQuote(above.fsName + '/') + ' 2>&1'));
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
// place: a Folder, ou o caminho em texto
function padWaitFolder(place, ms) {
	var folder = place.fsName ? place : padFolderFromText(place);

	for (var waited = 0; !folder.exists && waited < ms; waited += 250) {
		if (folder.parent) folder.parent.getFiles();
		$.sleep(250);
		folder = new Folder(padLiteralPath(folder.fsName)); // de novo: a de antes pode guardar que não existia
	}

	return folder;
}

// 'path' existe e é o mesmo arquivo (mesmo(dest, src), ou o padSameFile)? Senão, um nome livre (_2, _3...). null: o
// 'mesmo' parou no meio (também devolve null), chame de novo
function padFreeFile(folderPath, fileName, src, mesmo) {
	var dest = padLiteralFile(folderPath + '/' + fileName);

	for (var n = 2; dest.exists; n++) {
		var same = (mesmo || padSameFile)(dest, src);

		if (same === null) return null;
		if (same) break;
		dest = padLiteralFile(folderPath + '/' + fileName.replace(/(\.[^.]+)?$/, '_' + n + '$1'));
	}

	return dest;
}

// 'dest' é o mesmo arquivo que 'src' (uma cópia de uma coleta anterior)? o mesmo tamanho e os mesmos bytes (padSameBytes).
// a data não entra na conta: a cópia pode ganhar a de agora, e dois quadros renderizados no mesmo segundo têm a mesma. na
// dúvida (não deu para ler), não é o mesmo. quick: no vídeo grande, os trechos iguais bastam quando a data também é a mesma
// (só para reaproveitar uma cópia; para apagar, é sempre o arquivo inteiro). marks: as marcas dos dois, [dest, src], se
// quem chama já as tem (cada tamanho e cada data é uma consulta à rede). work e until: a comparação em partes. work: {},
// onde ela parou; until: até quando ler. → null se falta (chame de novo com o mesmo work, se nenhum dos dois mudou)
function padSameFile(dest, src, quick, marks, work, until) {
	if (!marks) {
		if (!dest.exists) return false;
		marks = [padFileMark(dest), padFileMark(src)];
	}

	var size = marks[1][0];
	var sameDate = marks[0][1] == marks[1][1];

	if (marks[0][0] != size) return false;

	if (quick && !(work && work.whole) && size > PAD_SAME_BYTES_WHOLE && PAD_SAME_BYTES_VIDEO.test(padSlash(src.fsName))) {
		var spots = padSameBytes(dest, src, size, PAD_SAME_BYTES_SPOTS, work, until);

		if (!spots) return spots; // false ou null
		if (sameDate) return true;
		if (work) work.at = 0;
	}
	if (work) work.whole = true; // os trechos já foram

	return padSameBytes(dest, src, size, 0, work, until);
}

// 'part' é o começo de 'whole' (uma cópia que a rede cortou) ou igual a ele? o conteúdo dele está todo no outro
function padCopiaCortada(part, whole) {
	try {
		if (!part.exists || !whole.exists || part.length > whole.length) return false;
	} catch (err) {
		return false;
	}

	return part.length == 0 ? padVazioDeVerdade(part, whole) : padSameBytes(part, whole, part.length);
}

// 'part' abre e não tem nada, e o outro abre e tem? o tamanho 0 sozinho pode ser só a rede que não respondeu
function padVazioDeVerdade(part, whole) {
	var empty = false;

	try {
		if (!part.open('r')) return false;
		empty = part.read(1) === '' && part.eof !== false;
		part.close();

		if (!empty || !whole.open('r')) return false;
		empty = whole.read(1).length == 1;
		whole.close();
	} catch (err) {
		return false;
	}

	return empty;
}

var PAD_SAME_BYTES_CHUNK = 512 * 1024;
var PAD_SAME_BYTES_WHOLE = 64 * 1024 * 1024; // até aqui, sempre o arquivo inteiro
var PAD_SAME_BYTES_SPOTS = 128; // no vídeo maior, primeiro estes trechos, do começo ao fim, na mesma distância
// só o vídeo: num WAV ou AIF longo, alguns segundos trocados (e numa imagem grande, um lettering) passam entre os trechos
var PAD_SAME_BYTES_VIDEO = /\.(mov|mp4|m4v|mxf|avi|mkv|webm|mpe?g|mts|m2ts|r3d|braw)$/i;

// Os mesmos bytes? lê os dois em blocos e para no primeiro diferente (dois letterings num TGA transparente só diferem
// numa faixa: olhar uns poucos trechos não basta). size: até onde; some: só esses tantos trechos, espalhados. a leitura
// que volta vazia ou curta (a rede caiu no meio) não prova nada: conta como diferente, também quando falta dos dois lados.
// work e until: até quando ler, e onde parou (work.at); → null se falta. cada chamada lê pelo menos um bloco
function padSameBytes(a, b, size, some, work, until) {
	var chunk = PAD_SAME_BYTES_CHUNK;
	var spots = some || Math.ceil(size / chunk);
	var step = some ? (size - chunk) / (spots - 1) : chunk;
	var same = false;

	if (!(size > 0)) return false;

	a.encoding = 'BINARY';
	b.encoding = 'BINARY';

	try {
		if (!a.open('r')) return false;

		try {
			if (!b.open('r')) return false;

			try {
				same = true;

				var first = work && work.at ? work.at : 0;

				for (var i = first; i < spots && same; i++) {
					if (work && until && i > first && new Date().getTime() > until) {
						work.at = i;
						same = null;
						break;
					}

					var at = Math.floor(i * step);
					var n = Math.min(chunk, size - at);

					a.seek(at, 0);
					b.seek(at, 0);

					var one = a.read(n);
					var two = b.read(n);

					if (!one || !two || one.length != n || two.length != n || one !== two) same = false;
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
		var now = new File(padLiteralPath(file.fsName)); // o File de antes pode guardar o tamanho e a data que já leu

		return [now.length, now.modified.getTime()];
	} catch (err) {
		return [0, 0];
	}
}

function padFileDate(file) {
	try {
		return new File(padLiteralPath(file.fsName)).modified.getTime();
	} catch (err) {
		return 0;
	}
}

function padMesmaMarca(a, b) {
	return a[0] == b[0] && a[1] == b[1];
}

// O arquivo está como na marca (tamanho e data)? a rede pode arredondar a data: até 2 s vale como a mesma
function padUnchangedSince(file, length, time) {
	if (!time || !file.exists) return false;

	var now = padFileMark(file);

	return now[0] == length && Math.abs(now[1] - time) <= 2000;
}

// O arquivo está exatamente como na marca? (sem a folga de 2 s do padUnchangedSince)
function padSameMark(file, length, time) {
	var now = padFileMark(file);

	return !!time && now[0] == length && now[1] == time;
}

// Tira um arquivo do caminho sem apagar: ele fica na mesma pasta com o nome livre (_2, _3…). → o File, ou null se não deu
function padGuardarAoLado(file) {
	var path = padSlash(file.fsName);
	var side;
	var n = 2;

	do {
		side = padLiteralFile(path.replace(/(\.[^.\/]+)?$/, '_' + n++ + '$1'));
	} while (side.exists);

	return padTrocarNome(file.fsName, padSlash(side.fsName).replace(/^.*\//, '')) ? side : null;
}

// Os nomes numa pasta, ou null se ela não respondeu
function padNomesNaPasta(path) {
	var names = [];

	try {
		var folder = new Folder(padLiteralPath(path));

		if (!folder.exists) return null;

		var list = folder.getFiles();

		if (!list) return null;
		for (var i = 0; i < list.length; i++) names.push(padDecodedName(list[i]));
	} catch (err) {
		return null;
	}

	return names;
}

// As listas das pastas que o padSaoDois já leu, enquanto o plano da migração é montado (null: lê sempre)
var padListasDoPlano = null;

// Roda fn com a lista de cada pasta lida uma vez só: com os itens em outra caixa que o disco (IMG/ e img/), o padSaoDois
// lista a mesma pasta para cada arquivo
function padComAsListas(fn) {
	var before = padListasDoPlano;

	padListasDoPlano = before || {};

	try {
		return fn();
	} finally {
		padListasDoPlano = before;
	}
}

// { nome: true } do que há na pasta
function padNomesExatos(path) {
	if (padListasDoPlano && padListasDoPlano.hasOwnProperty(path)) return padListasDoPlano[path];

	var names = padNomesNaPasta(path) || [];
	var out = {};

	for (var i = 0; i < names.length; i++) out[names[i]] = true;
	if (padListasDoPlano) padListasDoPlano[path] = out;

	return out;
}

// Dois caminhos que só diferem na caixa ou no jeito do acento são dois arquivos? num disco que diferencia (o Mac formatado
// assim, um servidor Linux), a pasta mostra os dois nomes; nos outros, um só
function padSaoDois(a, b) {
	var one = padSlash(a).replace(/\/+$/, '');
	var two = padSlash(b).replace(/\/+$/, '');

	if (one === two || !one || !two) return false;

	var nameOne = one.replace(/^.*\//, '');
	var nameTwo = two.replace(/^.*\//, '');
	var above = one.indexOf('/') < 0 || two.indexOf('/') < 0 ? null : [one.replace(/\/[^\/]*$/, ''), two.replace(/\/[^\/]*$/, '')];

	// outro nome (a letra do drive e o caminho de rede, VFX e VFX-1): o mesmo lugar dito de outro jeito
	if (!above || !PAD_CAMINHOS.mesmoNome(nameOne, nameTwo)) return false;

	if (nameOne !== nameTwo) {
		var names = padNomesExatos(above[0]);

		if (names.hasOwnProperty(nameOne) && names.hasOwnProperty(nameTwo)) return true;
	}

	return padSaoDois(above[0], above[1]);
}

// Copia e confere o tamanho; a cópia cortada (a rede caiu, o disco encheu) sai. a data da origem é tirada antes de ler e
// conferida depois: mudou no meio (um render passando por cima), a cópia não vale, e tenta mais uma vez. o tamanho de antes
// não é pedido (cada um é uma consulta à rede): se ele mudou durante a cópia, o da cópia não bate com o de depois.
// dest: um lugar livre. → { ok, gravando (a origem não parou de mudar), dest, src (as marcas, padFileMark) }
function padCopiarInteiro(src, dest) {
	var date = padFileDate(src);
	var size = -1;
	var gravando = false;

	for (var i = 0; i < 2; i++) {
		var copied = src.copy(dest);
		var there = padFileMark(dest);
		var now = padFileMark(src);

		if (copied && now[1] == date && there[0] == now[0]) return { ok: true, gravando: false, dest: there, src: now };

		padApagar(dest.fsName);
		gravando = now[1] != date || (size >= 0 && size != now[0]);
		date = now[1];
		size = now[0];
	}

	return { ok: false, gravando: gravando };
}

// O maior caminho que o Windows abre ou cria (MAX_PATH: 260, com o fim do texto)
var PAD_CAMINHO_MAX = 259;

// No Windows, o caminho passa do limite? conferido antes de copiar ou mover, para dizer qual arquivo ficou e por quê.
// → '' ou o motivo (no Mac, sempre '')
function padLongoDemais(path) {
	var size = String(path).length;

	return appOs == 'Win' && size > PAD_CAMINHO_MAX ? 'o caminho ficaria com ' + size + ' caracteres, e o Windows aceita até ' + PAD_CAMINHO_MAX : '';
}

function padSlash(path) {
	return String(path).replace(/\\/g, '/');
}

// Move um arquivo: pelo sistema (na mesma unidade é só trocar o nome: instantâneo, mesmo com vídeo grande); se não
// der, copia, confere o tamanho e apaga o original. → true se o arquivo está no lugar novo e saiu do antigo
function padMoveFile(from, to) {
	var src = padLiteralFile(from);
	var dst = padLiteralFile(to);

	if (!src.exists || dst.exists) return false;

	padCreateFolder(dst.parent);

	try {
		system.callSystem(appOs == 'Win'
			? 'cmd.exe /c move /Y "' + src.fsName.replace(/"/g, '') + '" "' + dst.fsName.replace(/"/g, '') + '" 2>&1'
			: 'mv -n ' + psShellQuote(src.fsName) + ' ' + psShellQuote(dst.fsName) + ' 2>&1');
	} catch (err) { }

	src = padLiteralFile(from);
	dst = padLiteralFile(to);

	if (dst.exists && !src.exists) return true;
	if (dst.exists) return false; // os dois existem: algo no meio do caminho; não apaga nada

	if (!padCopiarInteiro(src, dst).ok) return false;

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
		var name = padDecodedName(list[i]);

		if (list[i] instanceof Folder) {
			removed += padRemoveEmpty(list[i]);
			if (new Folder(padLiteralPath(list[i].fsName)).exists) left++;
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
