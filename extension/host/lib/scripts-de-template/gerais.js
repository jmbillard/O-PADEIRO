/* eslint-disable no-undef */
/* eslint-disable no-unused-vars */
/*

---------------------------------------------------------------
> scripts de template: gerais (FUNC lib.js)
---------------------------------------------------------------

Funções globais do padeiro antigo que os _script.js dos templates chamam pelo nome: não renomear nem apagar. O
porquê e a lista de tudo o que um script pode chamar: docs/scripts-de-template.md.

*/

// tabela da página de código 1252 (Windows Latin-1): caractere → código, para getLabelColors
var table1252 = {
	'\u20AC': 128,
	'\u201A': 130,
	'\u0192': 131,
	'\u201E': 132,
	'\u2026': 133,
	'\u2020': 134,
	'\u2021': 135,
	'\u02C6': 136,
	'\u2030': 137,
	'\u0160': 138,
	'\u2039': 139,
	'\u0152': 140,
	'\u017D': 142,
	'\u2018': 145,
	'\u2019': 146,
	'\u201C': 147,
	'\u201D': 148,
	'\u2022': 149,
	'\u2013': 150,
	'\u2014': 151,
	'\u02DC': 152,
	'\u2122': 153,
	'\u0161': 154,
	'\u203A': 155,
	'\u0153': 156,
	'\u017E': 158,
	'\u0178': 159,
	'\u00A1': 161,
	'\u00A2': 162,
	'\u00A3': 163,
	'\u00A4': 164,
	'\u00A5': 165,
	'\u00A6': 166,
	'\u00A7': 167,
	'\u00A8': 168,
	'\u00A9': 169,
	'\u00AA': 170,
	'\u00AB': 171,
	'\u00AC': 172,
	'\u00AD': 173,
	'\u00AE': 174,
	'\u00AF': 175,
	'\u00B0': 176,
	'\u00B1': 177,
	'\u00B2': 178,
	'\u00B3': 179,
	'\u00B4': 180,
	'\u00B5': 181,
	'\u00B6': 182,
	'\u00B7': 183,
	'\u00B8': 184,
	'\u00B9': 185,
	'\u00BA': 186,
	'\u00BB': 187,
	'\u00BC': 188,
	'\u00BD': 189,
	'\u00BE': 190,
	'\u00BF': 191,
	'\u00C0': 192,
	'\u00C1': 193,
	'\u00C2': 194,
	'\u00C3': 195,
	'\u00C4': 196,
	'\u00C5': 197,
	'\u00C6': 198,
	'\u00C7': 199,
	'\u00C8': 200,
	'\u00C9': 201,
	'\u00CA': 202,
	'\u00CB': 203,
	'\u00CC': 204,
	'\u00CD': 205,
	'\u00CE': 206,
	'\u00CF': 207,
	'\u00D0': 208,
	'\u00D1': 209,
	'\u00D2': 210,
	'\u00D3': 211,
	'\u00D4': 212,
	'\u00D5': 213,
	'\u00D6': 214,
	'\u00D7': 215,
	'\u00D8': 216,
	'\u00D9': 217,
	'\u00DA': 218,
	'\u00DB': 219,
	'\u00DC': 220,
	'\u00DD': 221,
	'\u00DE': 222,
	'\u00DF': 223,
	'\u00E0': 224,
	'\u00E1': 225,
	'\u00E2': 226,
	'\u00E3': 227,
	'\u00E4': 228,
	'\u00E5': 229,
	'\u00E6': 230,
	'\u00E7': 231,
	'\u00E8': 232,
	'\u00E9': 233,
	'\u00EA': 234,
	'\u00EB': 235,
	'\u00EC': 236,
	'\u00ED': 237,
	'\u00EE': 238,
	'\u00EF': 239,
	'\u00F0': 240,
	'\u00F1': 241,
	'\u00F2': 242,
	'\u00F3': 243,
	'\u00F4': 244,
	'\u00F5': 245,
	'\u00F6': 246,
	'\u00F7': 247,
	'\u00F8': 248,
	'\u00F9': 249,
	'\u00FA': 250,
	'\u00FB': 251,
	'\u00FC': 252,
	'\u00FD': 253,
	'\u00FE': 254,
	'\u00FF': 255
};

// Recebe uma lista de produções 'prodDataArray'
// Retorna a mesma lista 'prodDataArray' ordenada pela propriedade 'name'
function sortProdData(prodDataArray) {
	return prodDataArray.sort(function (a, b) {
		if (a.name < b.name) return -1;
		if (a.name > b.name) return 1;

		return 0;
	});
}

// Recebe uma lista de produções 'prodDataArray'
// Retorna uma lista 'prdNames' com as propriedades 'name'
function getProdNames(prodDataArray) {
	var prdNamesArray = [];

	for (var i = 0; i < prodDataArray.length; i++) {
		prdNamesArray.push(prodDataArray[i].name);
	}
	return prdNamesArray;
}

function executeCommandID(command) {
	app.executeCommand(app.findMenuCommandId(command));
}

// Aplica o efeito de preenchimento (fill) com a cor especificada a várias camadas selecionadas.
function batchFill(fillName, aColor) {
	var aItem = app.project.activeItem; // Obtém a composição ativa
	var selLayers = aItem != null ? aItem.selectedLayers : []; // Obtém as camadas selecionadas

	// Verifica se há camadas selecionadas
	if (selLayers.length == 0) {
		// um erro, nunca um alert: o PADX.runEnd mostra no painel (#PAD_021)
		throw new Error('nenhuma camada selecionada.');
	}

	app.beginUndoGroup('fill'); // Inicia um grupo de desfazer (undo)

	// Itera sobre as camadas selecionadas
	for (var i = 0; i < selLayers.length; i++) {
		// Adiciona o efeito "Fill" à camada
		var palletFill = selLayers[i].property('ADBE Effect Parade').addProperty('ADBE Fill');

		palletFill.name = fillName; // Define o nome do efeito
		palletFill.property('Color').setValue(aColor); // Define a cor do preenchimento
	}

	app.endUndoGroup(); // Finaliza o grupo de desfazer
}

// Quebra o texto de uma camada de texto (TextLayer) em linhas com base em um limite de caracteres.
function lineBreak(selLayer, inputLimit) {
	inputLimit = Math.floor(inputLimit); // Garante que o limite seja um número inteiro

	// Verifica se a camada é um TextLayer
	if (!(selLayer instanceof TextLayer)) return;

	// Obtém o documento de texto da camada
	var srcTxt = selLayer.property('ADBE Text Properties').property('ADBE Text Document');

	// Obtém o conteúdo de texto, substituindo múltiplos espaços por um único espaço
	var txt = getTextLayerContent(selLayer).replace(/\s+/g, ' ');
	var txt2 = '';
	var wordsArray = txt.split(/\s/); // Divide o texto em um array de palavras

	// Encontra a palavra mais longa e ajusta o limite, se necessário
	for (var i = 0; i < wordsArray.length; i++) {
		var letterCount = wordsArray[i].length;
		if (letterCount >= inputLimit) {
			inputLimit = letterCount + 1; // Garante que a palavra mais longa caiba em uma linha
		}
	}

	// Quebra o texto em linhas com base no limite
	while (txt.length > inputLimit) {
		// Enquanto o texto restante for maior que o limite
		for (var t = inputLimit; t > 0; t--) {
			// Procura por um espaço em branco para quebrar a linha
			if (txt[t] != ' ') continue; // Se não encontrar um espaço, continua procurando

			txt2 += txt.substring(0, t) + '\n'; // Adiciona a linha até o espaço encontrado em txt2
			txt = txt.substring(t + 1, txt.length).trim(); // Remove a linha adicionada e espaços em branco do início de txt
			break; // Sai do loop interno, pois já encontrou um ponto de quebra de linha
		}
	}

	// Define o novo valor do texto na camada, com as quebras de linha adicionadas
	srcTxt.setValue(txt2 + txt);
}

// Cria um objeto com as propriedades de um efeito, onde as chaves são os nomes das propriedades e os valores são os valores das propriedades.
function fxObj(fx) {
	var obj = {}; // Cria um objeto vazio para armazenar as propriedades do efeito

	// Itera sobre todas as propriedades do efeito
	for (var p = 1; p <= fx.numProperties; p++) {
		try {
			var prop = fx.property(p); // Obtém a propriedade atual
			var keyName = prop.name // Obtém o nome da propriedade
				.replaceSpecialCharacters() // Remove caracteres especiais do nome
				.replace(/\s/g, '_'); // Substitui espaços por underscores

			var val = prop.value; // Obtém o valor da propriedade

			// Ignora propriedades com valor undefined
			if (val == undefined) continue;

			// Converte arrays RGB para valores hexadecimais
			if (Array.isArray(val) && val.length > 3) {
				val = rgbToHEX(val);
			}

			// Adiciona a propriedade ao objeto
			obj[keyName] = val;
			//
		} catch (err) { } // Ignora erros em propriedades que não podem ser acessadas
	}

	return obj; // Retorna o objeto com as propriedades do efeito
}

// Constrói um objeto com informações dos efeitos da camada "ctrl_comp" da composição ativa.
function buildFxObj() {
	var aItem = app.project.activeItem; // Obtém a composição ativa
	var obj = {}; // Cria um objeto vazio para armazenar as informações dos efeitos

	try {
		var cFx = aItem.layer('ctrl_comp').property('ADBE Effect Parade'); // Obtém a propriedade "Effect Parade" da camada "ctrl_comp"

		// Itera sobre os efeitos da camada "ctrl_comp"
		for (var f = 1; f <= cFx.numProperties; f++) {
			var fx = cFx.property(f); // Obtém o efeito atual
			var keyName = fx.name // Obtém o nome do efeito
				.replaceSpecialCharacters() // Remove caracteres especiais do nome
				.replace(/\s+/g, '_'); // Substitui múltiplos espaços por underscore

			obj[keyName] = fxObj(fx); // Adiciona um objeto com as propriedades do efeito ao objeto principal, usando a função 'fxObj'
		}
		//
	} catch (err) { } // Ignora erros caso a camada "ctrl_comp" não exista ou não tenha efeitos

	return obj; // Retorna o objeto com as informações dos efeitos
}

// Obtém as cores de rótulo (label colors) das preferências do After Effects.
function getLabelColors() {
	try {
		var labelColors = []; // Array para armazenar as cores dos rótulos
		var sectionName = 'Label Preference Color Section 5'; // Nome da seção de preferências
		var prefFile = PREFType.PREF_Type_MACHINE_INDEPENDENT; // Tipo de arquivo de preferências

		// Itera sobre as 16 cores de rótulo
		for (var c = 1; c <= 16; c++) {
			var keyName = 'Label Color ID 2 # ' + c; // Nome da chave de preferência para a cor atual

			// Obtém a cor como uma string da tabela de códigos 1252 (Windows Latin-1)
			var colorStr = app.preferences.getPrefAsString(sectionName, keyName, prefFile);
			var hex = '#';

			// Converte a string de cor em um valor hexadecimal
			for (var j = 1; j < colorStr.length; j++) {
				var charCode = colorStr.charCodeAt(j); // Obtém o código de caractere

				// Ajusta o código do caractere se for maior que 254 (fora da tabela ASCII padrão)
				if (charCode > 254) {
					charCode = table1252[colorStr[j]]; // Usa a tabela table1252 para converter o caractere
				}
				var newCode = charCode.toString(16).toUpperCase(); // Converte para hexadecimal e maiúsculas

				// Adiciona um zero à esquerda se o código hexadecimal tiver apenas um dígito
				if (newCode.length == 1) {
					newCode = '0' + newCode;
				}
				hex += newCode; // Adiciona o código hexadecimal à string 'hex'
			}
			labelColors.push(hex); // Adiciona a cor hexadecimal ao array
		}
		return labelColors; // Retorna o array com as cores dos rótulos
		//
	} catch (err) { } // Ignora erros caso não consiga obter as cores (por exemplo, se a seção de preferências não existir)
}

// Obtém os nomes das cores de rótulo (label colors) das preferências do After Effects.
function getLabelColorNames() {
	try {
		var labelColorNames = []; // Array para armazenar os nomes das cores dos rótulos
		var sectionName = 'Label Preference Text Section 7'; // Nome da seção de preferências
		var prefFile = PREFType.PREF_Type_MACHINE_INDEPENDENT; // Tipo de arquivo de preferências

		// Itera sobre as 16 cores de rótulo
		for (var c = 1; c <= 16; c++) {
			var keyName = 'Label Text ID 2 # ' + c; // Nome da chave de preferência para o nome da cor atual
			var colorName = app.preferences.getPrefAsString(sectionName, keyName, prefFile); // Obtém o nome da cor das preferências
			labelColorNames.push(colorName); // Adiciona o nome da cor ao array
		}

		return labelColorNames; // Retorna o array com os nomes das cores
		//
	} catch (err) { } // Ignora erros caso não consiga obter as cores (por exemplo, se a seção de preferências não existir)
}

// Converte uma string hexadecimal (com ou sem '#') em uma string ASCII.
function HEXToAscii(hex) {
	hex = hex.replace('#', ''); // Remove o caractere '#' se estiver presente

	var str = '';

	// Itera sobre pares de caracteres hexadecimais (dois dígitos por vez)
	for (var n = 0; n < hex.length; n += 2) {
		// Converte o par de caracteres em um código decimal e obtém o caractere ASCII correspondente
		str += String.fromCharCode(parseInt(hex.substr(n, 2), 16));
	}

	return str; // Retorna a string ASCII
}

// Converte uma string ASCII em uma string hexadecimal.
function asciiToHex(str) {
	var hexArray = []; // Cria um array para armazenar os valores hexadecimais

	// Itera sobre cada caractere da string ASCII
	for (var n = 0; n < str.length; n++) {
		// Converte o código de caractere em decimal para hexadecimal e adiciona ao array
		var hex = str.charCodeAt(n).toString(16);
		hexArray.push(hex);
	}

	return hexArray.join(''); // Retorna a string hexadecimal concatenando os elementos do array
}

// Codifica uma cor de rótulo hexadecimal para o formato usado no After Effects.
function encodeLabelColor(hex) {
	hex = hex.replace('#', ''); // Remove o '#' se existir

	var res = '';

	// Itera sobre pares de caracteres hexadecimais (2 dígitos por vez)
	for (var i = 0; i < hex.length; i += 2) {
		var chars = hex.substr(i, 2); // Extrai um par de caracteres
		var charCode = HEXToAscii(chars).charCodeAt(0); // Converte para ASCII e obtém o código do caractere

		// Se o código do caractere for imprimível (entre 32 e 126), envolve em aspas
		if (charCode >= 32 && charCode <= 126) {
			chars = '"' + HEXToAscii(chars) + '"';
		}

		res += chars; // Adiciona os caracteres (codificados ou não) ao resultado
	}

	// Retorna a string codificada, com o prefixo 'FF' e removendo aspas duplas consecutivas
	return 'FF' + res.replace(/"{2,}/g, '');
}

function removeItem(arr, itemIndex) {
	// Verifica se o índice está dentro dos limites do array
	if (itemIndex < 0) return;
	if (itemIndex >= arr.length) return;

	var head = [];
	var tail = [];

	if (itemIndex > 0) head = arr.slice(0, itemIndex);
	if (itemIndex < arr.length - 1) tail = arr.slice(itemIndex + 1, arr.length);

	return head.concat(tail);
}

