/* eslint-disable no-undef */
/* eslint-disable no-unused-vars */
/*

---------------------------------------------------------------
> scripts de template: camadas (layers lib.js)
---------------------------------------------------------------

Funções globais do padeiro antigo que os _script.js dos templates chamam pelo nome: não renomear nem apagar. O
porquê e a lista de tudo o que um script pode chamar: docs/scripts-de-template.md.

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

