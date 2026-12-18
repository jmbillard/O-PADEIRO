/* eslint-disable no-undef */
/* eslint-disable no-unused-vars */
/*

---------------------------------------------------------------
> funções globais dos scripts de template
---------------------------------------------------------------

Funções globais que os scripts de template (_script.js) do padeiro antigo chamam; não renomear.

O script de um template roda no host por $.evalFile, em PADX.runEnd (preencher.jsx), e enxerga as variáveis globais e as
funções globais do host. Os scripts que estão na rede foram escritos para o padeiro antigo (ScriptUI, O_PADEIRO.js e
source/libraries) e chamam as funções das libs dele pelo nome: estas são a interface deles. Os nomes ficam IGUAIS aos
antigos, mesmo com termos em inglês ou termos que o glossário evita. O código é o de antes (só o const virou var, ES3,
e a tabela 1252 ganhou os caracteres em \u); quando a função existe hoje com outro nome, o nome antigo só chama o
nome novo.

A segunda metade (números e cores, animação, as gerais, fontes e renomear) fica em lib/scripts-de-template-2.js, para
nenhum arquivo do host passar de 1.000 linhas.

Ficam de fora as que dependem do ScriptUI (janelas, árvores, listas, barras de progresso).

teste: node extension/scripts/test-scripts-de-template.js (um script de template por função)

*/

/*

---------------------------------------------------------------
> arquivos e pastas (file system lib.js)
---------------------------------------------------------------

*/

// Abre um URL no navegador padrão do sistema operacional (Windows ou macOS).
function openWebSite(url) {
	if (appOs == 'Win') {
		// Comando para abrir o URL no Windows Explorer (que também pode abrir URLs)
		system.callSystem('explorer ' + url);
	} else if (appOs == 'Mac') {
		// Comando para abrir o URL no navegador padrão do macOS
		system.callSystem('open ' + url);
	}
}

// Faz o download de conteúdo de URLs em um array para arquivos em um array de destinos (Windows e macOS).
function getURLContent(urlArray, dstArray) {
	// Verifica se os arrays têm o mesmo tamanho
	if (urlArray.length != dstArray.length) {
		// um erro, nunca um alert: o PADX.runEnd mostra no painel (#PAD_021)
		throw new Error('os arrays de URLs e destinos devem ter o mesmo tamanho.');
	}

	var cmd = ''; // Comando a ser executado

	if (appOs == 'Win') {
		// PowerShell (Windows)

		// Cabeçalho em destaque
		cmd +=
			"Write-Host '------------- O PADEIRO script -------------' -ForegroundColor white -BackgroundColor DarkRed;";

		// Itera sobre as URLs e prepara os comandos de download
		for (var i = 0; i < urlArray.length; i++) {
			var fileName = decodeURI(
				urlArray[i].match(/[^\\|\/]*$/i)[0],
			).replace(/[?].*$/, ''); // Extrai o nome do arquivo da URL
			cmd += "Write-Host '> baixando " + fileName + "...';"; // Mensagem de download
			cmd +=
				"curl '" +
				urlArray[i] +
				"' -OutFile '" +
				dstArray[i] +
				'/' +
				fileName +
				"';"; // Comando curl
		}

		// Executa o comando PowerShell no cmd.exe
		var cmdStr = 'cmd.exe /c powershell.exe -c "' + cmd + '"';
		system.callSystem(cmdStr);
	} else if (appOs == 'Mac') {
		// Terminal (macOS)

		// Itera sobre as URLs e prepara os comandos de download
		for (var i = 0; i < urlArray.length; i++) {
			var fileName = decodeURI(
				urlArray[i].match(/[^\\|\/]*$/i)[0],
			).replace(/[?].*$/, ''); // Extrai o nome do arquivo da URL
			cmd +=
				"curl -o '" +
				dstArray[i] +
				'/' +
				fileName +
				"' '" +
				urlArray[i] +
				"';"; // Comando curl
		}

		// Executa o comando no terminal
		system.callSystem(cmd);
	}
}

// Descompacta um arquivo ZIP em um diretório de destino (Windows e macOS).
function unzipContent(zipPath, dstPath) {
	// Extrai o nome do arquivo ZIP
	var fileName = decodeURI(zipPath.match(/[^\\|\/]*$/i)[0]).replace(
		/[?].*$/,
		'',
	);

	var cmd = ''; // Comando a ser executado

	if (appOs == 'Win') {
		// PowerShell (Windows)

		// Cabeçalho em destaque
		cmd +=
			"Write-Host '------------- O PADEIRO script -------------' -ForegroundColor white -BackgroundColor DarkRed;";

		// Mensagem de extração
		cmd += "Write-Host '> extraindo " + fileName + "...';";

		// Descompacta o arquivo ZIP usando Expand-Archive
		cmd +=
			"Expand-Archive -Path '" +
			zipPath +
			"' -DestinationPath '" +
			dstPath +
			"' -Force;";

		// Executa o comando PowerShell no cmd.exe
		var cmdStr = 'cmd.exe /c powershell.exe -c "' + cmd + '"';
		system.callSystem(cmdStr);
	} else if (appOs == 'Mac') {
		// Terminal (macOS)

		// Descompacta o arquivo ZIP usando unzip
		cmd = "unzip -o '" + zipPath + "' -d '" + dstPath + "'";

		// Executa o comando no terminal
		system.callSystem(cmd);
	}
}

function zipContent(path, zipPath) {
	if (appOs == 'Win') {
		// get only the NOT '\' OR '/' at the end...
		var fileName = decodeURI(zipPath.match(/[^\\|\/]*$/i));
		// removes any character after the '?' at the end...
		fileName = fileName.replace(/[?].*$/, '');

		// powershell command string...
		// header...
		var cmd = "Write-Host '------------- O PADEIRO script -------------'";
		cmd += ' -ForegroundColor white -BackgroundColor DarkRed;';
		// current action description...
		cmd += "Write-Host '> compressing " + fileName + "...';";
		// zip file...
		cmd +=
			"Compress-Archive -Path '" +
			path +
			"' -DestinationPath '" +
			zipPath;
		cmd += "' -CompressionLevel Optimal -Force;";
		// pass the powershell command thru cmd...
		var cmdStr = 'cmd.exe /c powershell.exe -c "' + cmd + '"';

		system.callSystem(cmdStr);
	}
}

function createPath(path) {
	var folder = new Folder(path);

	if (!folder.exists) {
		var f = new Folder(folder.path);

		if (!f.exists) if (!createPath(folder.path)) return false;
		if (!folder.create()) return false;
	}
	return true;
}

function createPathFolders(path) {
	var folderNamesArray = path.split('/');
	var parentFolderName = '';

	for (var f = 0; f < folderNamesArray.length; f++) {
		parentFolderName += '/' + folderNamesArray[f];
		createPath(parentFolderName);
	}
	return new Folder(parentFolderName);
}

function removeFolder(folder) {
	if (!folder.exists) return;

	var files = folder.getFiles();

	for (var n = 0; n < files.length; n++) {
		if (files[n] instanceof File) {
			files[n].remove();
		} else {
			removeFolder(files[n]);
		}
	}
	folder.remove();
}

// Copia um arquivo para um novo caminho.
function copyFile(fullPath, newPath) {
	try {
		var file = new File(fullPath); // Cria um objeto File para o arquivo de origem
		// Verifica se o caminho original é uma pasta (length < 0 indica que é um diretório)
		if (file.length < 0) {
			// Se for uma pasta, cria o caminho de destino e copia o conteúdo recursivamente
			if (!createPath(newPath + '/' + file.name)) return false; // Cria a pasta de destino
			if (!copyFolderContent(fullPath, newPath + '/' + file.name))
				return false; // Copia o conteúdo da pasta
		} else {
			// Se o caminho original for um arquivo
			// Cria o caminho de destino e copia o arquivo
			if (!createPath(newPath)) return false; // Cria a pasta de destino
			if (!file.copy(newPath + '/' + file.name)) return false; // Copia o arquivo
		}

		return true; // Retorna true se a cópia for bem-sucedida

		// Lidar com erros
	} catch (err) {
		return false; // Retorna false em caso de erro
	}
}

function copyFolderContent(src, dst) {
	try {
		var f = new Folder(src).getFiles();

		for (var i = 0; i < f.length; i++)
			if (!copyFile(f[i], dst)) return false;

		return true;
		//
	} catch (err) { }
}

function copyFolderContentContent(src, dst) {
	var srcFolder = new Folder(src);
	var dstFolder = new Folder(dst);
	var filesArray = [];

	if (!srcFolder.exists) return;

	filesArray = srcFolder.getFiles();

	if (filesArray.length == 0) return;

	for (var i = 0; i < filesArray.length; i++) {
		var aFile = filesArray[i];
		var aFileName = File.decode(aFile.displayName).toString();
		var subArray = [];

		try {
			if (aFile instanceof Folder) subArray = aFile.getFiles();
			//
		} catch (err) { }

		if (subArray.length > 0) {
			copyFolderContentContent(decodeURI(aFile.fsName).toString(), dst);
		} else {
			if (!dstFolder.exists) continue;

			var cFile = new File(dst + '/' + aFileName);
			aFile.copy(cFile);
		}
	}
}

function fileToBinary(aFile) {
	aFile.open('r');
	aFile.encoding = 'binary';

	var bin = aFile.read();
	var strCode = bin.toSource().toString();

	strCode = strCode.substring(13, strCode.length - 3);
	aFile.close();

	return "'" + strCode.replace(/'/g, "\\'").replace(/\\"/g, '"') + "'";
}

function createPresetFile(tempFolder, fileName, strCode) {
	try {
		var aFile = new File(tempFolder + '/' + fileName);

		aFile.encoding = 'BINARY';
		writeFileContent(aFile, strCode);

		return aFile;
		//
	} catch (err) { }
}

function saveLogData(aFile, dataStr) {
	var data = readFileContent(aFile);

	data += '\n' + dataStr;

	saveTextFile(data, decodeURI(aFile.fsName));
}

function windowsPathToMac(uncPath) {

	if (!uncPath || uncPath === "") return "";

	// Normaliza barras
	var path = uncPath.replace(/\\/g, "/")
		.replace(/^\/+/, "");

	// Separa partes
	var parts = path.split("/");

	// parts[0] = servidor
	// parts[1] = share (volume no mac)
	if (parts.length < 2) return "";

	var volumeName = parts[1];

	// Monta caminho mac
	var macPath = "/Volumes/" + volumeName;

	for (var i = 2; i < parts.length; i++) {
		macPath += "/" + parts[i];
	}

	// Escapa caracteres problemáticos no ExtendScript
	macPath = macPath
		.replace(/#/g, "\\#")
		.replace(/&/g, "\\&");

	return macPath;
}

/*

---------------------------------------------------------------
> camadas (layers lib.js)
---------------------------------------------------------------

*/

// Cria uma camada de forma (shape layer) com um retângulo vazio (usado como null).
function shpNull() {
	var aItem = app.project.activeItem; // Obtém a composição ativa
	var shpLayer = aItem.layers.addShape(); // Cria uma nova camada de forma
	var shpGroup = shpLayer.property('ADBE Root Vectors Group'); // Obtém o grupo de vetores raiz da camada
	var shpRect = shpGroup.addProperty('ADBE Vector Shape - Rect'); // Adiciona um retângulo ao grupo
	shpRect.name = 'null'; // Nomeia o retângulo como "null"
	shpRect.property('ADBE Vector Rect Size').setValue([100, 100]); // Define o tamanho do retângulo

	return shpLayer; // Retorna a camada de forma criada
}

// Cria uma camada de ajuste (adjustment layer) como uma camada de forma.
function shpAdjustment(comp) {
	var shpLayer = comp.layers.addShape(); // Cria uma nova camada de forma
	var shpGroup = shpLayer.property('ADBE Root Vectors Group'); // Obtém o grupo de vetores raiz

	// Cria e configura o retângulo da camada de ajuste
	var shpRect = shpGroup.addProperty('ADBE Vector Shape - Rect');
	shpRect.name = 'adjustment'; // Nomeia o retângulo
	var expStr = '[thisComp.width, thisComp.height];'; // Expressão para o tamanho

	// Define o tamanho inicial e a expressão para ajustar automaticamente o tamanho
	shpRect
		.property('ADBE Vector Rect Size')
		.setValue([comp.width, comp.height]);
	shpRect.property('ADBE Vector Rect Size').expression = expStr;

	// Cria e configura o preenchimento da camada de ajuste
	var shpFill = shpGroup.addProperty('ADBE Vector Graphic - Fill');
	shpFill.property('ADBE Vector Fill Color').setValue([1, 1, 1, 1]); // Branco e opaco
	shpFill.name = 'adjustment fill'; // Nomeia o preenchimento

	return shpLayer; // Retorna a camada de ajuste criada
}

// Cria uma camada de forma (shape layer) em forma de seta, com corpo e cabeça personalizáveis.
function shpArrow(body, head) {
	var rootVGrp = 'ADBE Root Vectors Group';
	var vGrp = 'ADBE Vector Group';
	var vsGrp = 'ADBE Vectors Group';
	var exp = '';

	var shpLayer = app.project.activeItem.layers.addShape();
	var contents = shpLayer.property(rootVGrp);

	// body
	var bodyGrp = contents.addProperty(vGrp);
	var bodyShp = bodyGrp
		.property(vsGrp)
		.addProperty('ADBE Vector Shape - Group');
	bodyShp.property('ADBE Vector Shape').setValue(body);
	bodyShp.name = 'body path';
	var bodyStk = bodyGrp
		.property(vsGrp)
		.addProperty('ADBE Vector Graphic - Stroke');

	exp = 'effect("arrow rig")("body stroke size").value;'; // Largura do traçado do corpo da seta, vindo de um efeito chamado "arrow rig"
	bodyStk.property('ADBE Vector Stroke Width').expression = exp;
	bodyStk.property('ADBE Vector Stroke Line Cap').setValue(2);

	exp = 'effect("arrow rig")("color").value;'; // Cor do traçado (stroke) da seta, vindo de um efeito chamado "arrow rig"
	bodyStk.property('ADBE Vector Stroke Color').expression = exp;

	exp = 'value * effect("arrow rig")("show body").value;'; // Opacidade do corpo da seta, multiplicada por um valor de um efeito chamado "arrow rig"
	bodyGrp.property('ADBE Vector Transform Group').opacity.expression = exp;
	bodyGrp.name = 'body';

	// round corners
	var roundCorners = contents.addProperty('ADBE Vector Filter - RC');
	exp = 'effect("arrow rig")("round corners").value;'; // Valor para o raio dos cantos arredondados, vindo de um efeito chamado "arrow rig"
	roundCorners.property('ADBE Vector RoundCorner Radius').expression = exp;

	// trim paths
	var trimPath = contents.addProperty('ADBE Vector Filter - Trim');
	exp = 'effect("arrow rig")("path").value;'; // Valor do Trim Paths, vindo de um efeito chamado "arrow rig"
	trimPath.property('ADBE Vector Trim End').expression = exp;

	// head
	var headGrp = contents.addProperty(vGrp);
	var headShp = headGrp
		.property(vsGrp)
		.addProperty('ADBE Vector Shape - Group');
	headShp.property('ADBE Vector Shape').setValue(head);
	headShp.name = 'head path';
	var headStk = headGrp
		.property(vsGrp)
		.addProperty('ADBE Vector Graphic - Stroke');
	exp = 'var w = effect("arrow rig")("head stroke size").value;\n'; // Variável que define a largura do traçado (stroke) da cabeça da seta
	exp += 'var s = effect("arrow rig")("head scale").value / 100;\n\n'; // Variável que define a escala da cabeça da seta
	exp += 'w / s;'; // Cálculo da largura do traçado dividida pela escala
	headStk.property('ADBE Vector Stroke Width').expression = exp;

	headStk.property('ADBE Vector Stroke Line Cap').setValue(2);

	exp = 'effect("arrow rig")("color").value;'; // Cor do traçado (stroke) da cabeça da seta, vindo do mesmo efeito do corpo, chamado "arrow rig"
	headStk.property('ADBE Vector Stroke Color').expression = exp;

	exp = 'var progress = content("Trim Paths 1").end / 100;\n'; // Variável que define o progresso do Trim Paths
	exp += 'var pathShp = content("body").content("body path").path;\n\n'; // Variável que recebe o caminho do corpo da seta
	exp += 'pathShp.pointOnPath(progress);'; // Calcula o ponto no caminho do corpo da seta com base no progresso do Trim Paths
	headGrp.property('ADBE Vector Transform Group').position.expression = exp; // Posição da cabeça da seta baseada no ponto calculado anteriormente

	exp = 'var s = effect("arrow rig")("head scale").value;\n\n'; // Variável que define a escala da cabeça da seta
	exp += '[s, s];'; // Array com a escala em x e y
	headGrp.property('ADBE Vector Transform Group').scale.expression = exp;

	exp = 'var orientChk = effect("arrow rig")("auto orient").value;\n'; // Variável que checa se a orientação automática da cabeça da seta está ativa
	exp += 'var pathShp = content("body").content("body path").path;\n'; // Variável que recebe o caminho do corpo da seta
	exp += 'var progress = content("Trim Paths 1").end / 100;\n'; // Variável que define o progresso do Trim Paths
	exp += 'var pathTan = pathShp.tangentOnPath(progress);\n\n'; // Variável que recebe a tangente no caminho do corpo da seta
	exp +=
		'value + (radiansToDegrees(Math.atan2(pathTan[1],pathTan[0])) * orientChk);'; // Cálculo da rotação da cabeça da seta (em graus)
	headGrp.property('ADBE Vector Transform Group').rotation.expression = exp;

	exp = 'value * effect("arrow rig")("show head").value;'; // Opacidade da cabeça da seta, multiplicada por um valor de um efeito chamado "arrow rig"
	headGrp.property('ADBE Vector Transform Group').opacity.expression = exp;
	headGrp.name = 'head';

	return shpLayer; // Retorna a camada criada
}

// Limpa quebras de linha múltiplas e espaços consecutivos em uma camada de texto.
function cleanText(aLayer) {
	// Sai se a camada não for do tipo TextLayer
	if (!(aLayer instanceof TextLayer)) return;

	var srcTxt = aLayer
		.property('ADBE Text Properties')
		.property('ADBE Text Document'); // Documento de texto
	var lineArray = getTextLayerContent(aLayer).split(/[\n|\r]+/); // Divide o texto em linhas

	// Itera sobre as linhas e remove espaços extras
	for (var t = 0; t < lineArray.length; t++) {
		lineArray[t] = lineArray[t].replace(/\s{2,}/g, ' ').trim();
	}

	srcTxt.setValue(lineArray.join('\n')); // Define o novo valor do texto na camada
}

// Divide uma camada de texto em múltiplas colunas.
function columnText(sLayer) {
	var srcTxt = getTextLayerContent(sLayer); // Obtém o conteúdo de texto da camada
	var txt = srcTxt
		.replace(/\s*[\r\n]{1,}\s*/g, '*|*') // Substitui quebras de linha e espaços por delimitadores
		.replace(/\s*-{3,}\s*/g, '*|*')
		.replace(/\s{2,}/g, '*|*');

	// Calcula o número de colunas com base na primeira linha
	var columnsNum = srcTxt
		.split(/[\r\n]+/g)[0]
		.replace(/\s*-{3,}\s*/g, '*|*')
		.replace(/\s{2,}/g, '*|*')
		.split('*|*').length;

	var cellArray = txt.split('*|*'); // Divide o texto em células usando o delimitador

	// Sai se não houver células suficientes para criar colunas
	if (cellArray.length < 2) return [];

	var cols = []; // Array para armazenar as colunas de texto
	var colLayers = []; // Array para armazenar as camadas de texto criadas

	// Inicializa o array de colunas com arrays vazios
	for (var c = 0; c < columnsNum; c++) {
		cols.push([]);
	}

	// Distribui as células do texto nas colunas
	for (var i = 0; i < cellArray.length; i++) {
		var cI = columnsNum - ((i + 1) % columnsNum) - 1;
		cols[cI].push(cellArray[i]);
	}

	// Cria camadas de texto para cada coluna
	for (i = 0; i < columnsNum; i++) {
		var colName = cols[i][0]; // Nome da coluna (primeira célula)
		var colTxt = cols[i][0]; // Texto da coluna

		// Concatena as células da coluna em uma única string
		for (c = 1; c < cols[i].length; c++) {
			colTxt = colTxt + '\n' + cols[i][c];
		}

		// Cria uma nova camada de texto com o conteúdo da coluna
		var colLayer = app.project.activeItem.layers.addText(colTxt);
		colLayer.name = colName; // Define o nome da camada
		colLayers.push(colLayer); // Adiciona a camada ao array de camadas
	}

	return colLayers; // Retorna o array de camadas de texto criadas
}

// Cria uma camada null do tipo especificado (0: shape layer, 1: null layer).
function createNull(nullType) {
	var aItem = app.project.activeItem; // Obtém a composição ativa

	// Cria a camada null com base no tipo
	var nullLayer = nullType == 0 ? shpNull() : aItem.layers.addNull(); // Cria uma camada de forma (shpNull) ou uma camada null padrão

	// Configura as propriedades da camada null
	nullLayer.guideLayer = true; // Define como camada guia (não renderiza)
	nullLayer.name = nullPrefix; // Define o nome da camada (nullPrefix deve ser definido em outro lugar do script)
	nullLayer.label = 1; // Define a cor da label (1 = vermelho)

	return nullLayer; // Retorna a camada null criada
}

/*

---------------------------------------------------------------
> texto (string lib.js e PROT lib.js)
---------------------------------------------------------------

*/

// string to camel case...
String.prototype.toCamelCase = function () {
	return this.toLowerCase()
		.replace(/\s(.)/g, function ($1) {
			return $1.toUpperCase();
		})
		.replace(/\s/g, '')
		.replace(/^(.)/, function ($1) {
			return $1.toLowerCase();
		});
};

// date shortener...
String.prototype.toShortDate = function () {
	return this.replaceSpecialCharacters()
		.replace(/SEGUNDA/, 'SEG')
		.replace(/TERCA/, 'TER')
		.replace(/QUARTA/, 'QUA')
		.replace(/QUINTA/, 'QUI')
		.replace(/SEXTA/, 'SEX')
		.replace(/SABADO/, 'SAB')
		.replace(/DOMINGO/, 'DOM')
		.replace(/DE /, '')
		.replace(/JANEIRO/, 'JAN')
		.replace(/FEVEREIRO/, 'FEV')
		.replace(/MARCO/, 'MAR')
		.replace(/ABRIL/, 'ABR')
		.replace(/MAIO/, 'MAI')
		.replace(/JUNHO/, 'JUN')
		.replace(/JULHO/, 'JUL')
		.replace(/AGOSTO/, 'AGO')
		.replace(/SETEMBRO/, 'SET')
		.replace(/OUTUBRO/, 'OUT')
		.replace(/NOVEMBRO/, 'NOV')
		.replace(/DEZEMBRO/, 'DEZ');
};

// Formata um objeto JavaScript para uma string de texto legível.
function formatObjTxt(obj) {
	return JSON.stringify(obj, null, '\t') // Converte o objeto em JSON com indentação por tabulação
		.replace(/(\{[\r\n]|[\r\n]\})/g, '') // Remove chaves com quebras de linha ao redor
		.replace(/\t"/g, '\t') // Remove aspas duplas após tabulações
		.replace(/\//g, ' / ') // Adiciona espaços em torno de barras (/)
		.replace(/":/g, ' →') // Substitui dois-pontos (:) e aspas duplas por seta (→)
		.replace(/"/g, "'") // Substitui aspas duplas (") por aspas simples (')
		.replace(/,/g, ''); // Remove vírgulas (,)
}

// Formata um objeto JavaScript para uma string JSON válida e legível.
function formatObjStr(obj) {
	return JSON.stringify(obj, null, '\t') // Converte o objeto em JSON com indentação por tabulação
		.replace(/\\\\/g, '\\') // Corrige barras duplas (\\)
		.replace(/\t"/g, '\t') // Remove aspas duplas após tabulações
		.replace(/": "/g, ': ') // Remove espaços extras em torno de dois-pontos (:)
		.replace(/",[\n\r]/g, ',\n') // Adiciona quebras de linha após vírgulas (,)
		.replace(/"[\n\r]/g, '\n'); // Remove aspas duplas e adiciona quebras de linha
}

// Incrementa o número no final de um nome, se houver. Caso contrário, adiciona ' 2'.
function nameInc(aName) {
	var name = aName.replace(/\s*[0-9]+$/, ''); // Extrai a parte do nome sem o número
	var num = aName.match(/\s*[0-9]+$/); // Extrai o número no final (com espaços opcionais)

	// Se não houver número, define numStr como '2', caso contrário, incrementa o número existente
	var numStr = num == null ? 2 : parseInt(num) + 1;

	return name + ' ' + numStr.toString(); // Retorna o nome com o número incrementado
}

// Converte uma string para o formato Title Case (primeira letra de cada palavra em maiúscula).
function titleCase(str) {
	// Converte para minúsculas e divide em palavras
	str = str.toLowerCase().split(' ');

	// Itera pelas palavras e coloca a primeira letra de cada palavra em maiúscula
	for (var i = 0; i < str.length; i++) {
		str[i] = str[i].charAt(0).toUpperCase() + str[i].slice(1);
	}

	// Junta as palavras novamente
	str = str.join(' ');

	// Divide em linhas (se houver quebras de linha)
	str = str.split(/\n|\r/);

	// Itera pelas linhas e coloca a primeira letra de cada linha em maiúscula
	for (var t = 0; t < str.length; t++) {
		str[t] = str[t].charAt(0).toUpperCase() + str[t].slice(1);
	}

	return str.join('\n'); // Retorna a string formatada com quebras de linha
}

// format short date and time → SHORT DATE TIME
function formatShortDateAndTime(str) {
	return str
		.toString()
		.trim()
		.toUpperCase()
		.toShortDate()
		.split(/\s+—\s+|[\n\r]+|\s+\|\s+/)
		.join(' ');
}

/*

---------------------------------------------------------------
> dados da árvore e busca nos textos (treeView lib.js, sem a árvore do ScriptUI)
---------------------------------------------------------------

*/

// Lê a pasta uma única vez e monta a árvore em memória: { type, text, children | file }.
// Mesma limpeza do treeview (sem pastas vazias) e mesma otimização (pasta com uma única subpasta
// vira 'PASTA / SUBPASTA'), para que a busca possa filtrar sem acessar a rede de novo.
function buildTreeData(folder, fileTypes) {
	var root = { type: 'node', text: folder.displayName, children: readTreeData(folder.getFiles(), fileTypes) };

	for (var i = 0; i < root.children.length; i++) {
		optimizeTreeData(root.children[i]);
	}

	return root;
}

function readTreeData(array, fileTypes) {
	var children = [];

	for (var n = 0; n < array.length; n++) {
		var nodeName = array[n].displayName;

		if (array[n] instanceof Folder) {
			var subChildren = readTreeData(array[n].getFiles(), fileTypes);

			// pastas sem templates não entram na árvore
			if (subChildren.length > 0) children.push({ type: 'node', text: nodeName, children: subChildren });
		} else {
			try {
				if (fileTypes.indexOf(getFileExt(nodeName)) >= 0) children.push({ type: 'item', text: nodeName, file: array[n] });
			} catch (err) { }
		}
	}

	return children;
}

function optimizeTreeData(node) {
	if (node.type != 'node') return;

	while (node.children.length == 1 && node.children[0].type == 'node') {
		node.text += ' / ' + node.children[0].text;
		node.children = node.children[0].children;
	}

	for (var i = 0; i < node.children.length; i++) {
		optimizeTreeData(node.children[i]);
	}
}

// Texto normalizado para comparação (maiúsculas, sem acentos).
function treeSearchText(str) {
	return String(str).trim().toUpperCase().replaceSpecialCharacters();
}

// Retorna uma cópia de 'node' só com o que casa com 'query' (já normalizada por treeSearchText).
// Pasta que casa entra inteira; pasta que não casa entra só com os descendentes que casam.
function filterTreeData(node, query) {
	var children = [];

	for (var i = 0; i < node.children.length; i++) {
		var child = node.children[i];

		if (treeSearchText(child.text).indexOf(query) >= 0) {
			children.push(child);
		} else if (child.type == 'node') {
			var filtered = filterTreeData(child, query);

			if (filtered.children.length > 0) children.push(filtered);
		}
	}

	return { type: 'node', text: node.text, children: children };
}

function textLayerEntry(comp, txtLayer, label, textDoc, refTime) {
	var text = String(textDoc.text).trim();

	if (textDoc.allCaps) text = text.toUpperCase(); // o texto aparece em caixa alta na comp

	return { comp: comp, layer: txtLayer, label: label, text: text, enabled: txtLayer.enabled, refTime: refTime };
}

// Normaliza o texto conforme as opções da busca.
function normalizeSearchText(str, matchCase, matchAccent) {
	if (!matchCase) str = str.toLowerCase();
	if (!matchAccent) str = str.replaceSpecialCharacters();

	return str;
}

// Filtra o índice. obj: { sKey, vis, matchCase, matchAccent, invert }
// A busca é literal: caracteres como '(', '.', '?' são procurados como texto.
function filterTextLayerIndex(index, obj) {
	var sKey = normalizeSearchText(obj.sKey, obj.matchCase, obj.matchAccent);
	var results = [];

	for (var i = 0; i < index.length; i++) {
		var entry = index[i];

		if (obj.vis && !entry.enabled) continue; // apenas layers visíveis

		var found = normalizeSearchText(entry.text, obj.matchCase, obj.matchAccent).indexOf(sKey) >= 0;

		if (found != !!obj.invert) results.push(entry);
	}

	return results;
}
