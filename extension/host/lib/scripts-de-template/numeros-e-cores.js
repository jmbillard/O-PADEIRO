/* eslint-disable no-undef */
/* eslint-disable no-unused-vars */
/*

---------------------------------------------------------------
> scripts de template: números e cores (math num lib.js e color lib.js)
---------------------------------------------------------------

Funções globais do padeiro antigo que os _script.js dos templates chamam pelo nome: não renomear nem apagar. O
porquê e a lista de tudo o que um script pode chamar: docs/scripts-de-template.md.

*/

// Retorna um número inteiro aleatório entre 'min' (inclusivo) e 'max' (exclusivo).
function randomInteger(min, max) {
	return Math.floor(Math.random() * (max - min)) + min;
}

// Retorna um número aleatório com distribuição gaussiana (normal) entre 0 e 1.
function gaussRnd(samples) {
	var r = 0;
	// Soma várias amostras de números aleatórios uniformes (0 a 1)
	for (var i = 0; i < samples; i++) {
		r += Math.random();
	}
	return r / samples; // Média das amostras, resultando em um valor próximo de 0.5, com distribuição gaussiana
}

// Retorna o tempo decorrido em segundos desde o início do script (com duas casas decimais).
function timer() {
	return ($.hiresTimer / 1000000).toFixed(2);
}

// Retorna uma cor aleatória de um array de cores.
function randomColor(colorArray) {
	// Gera um índice aleatório dentro do intervalo do array e
	// retorna a cor correspondente ao índice aleatório.
	return colorArray[randomInteger(0, colorArray.length)];
}

// Converte valores RGB (0-255) para um array normalizado [0-1].
function rgb(r, g, b) {
	// Normaliza os valores RGB dividindo por 255 (para o formato do After Effects)
	var rNormalizado = r / 255;
	var gNormalizado = g / 255;
	var bNormalizado = b / 255;

	// Retorna o array com os valores normalizados
	return [rNormalizado, gNormalizado, bNormalizado];
}

// Converte valores RGBA (0-255) para um array normalizado [0-1].
function rgba(r, g, b, a) {
	// Normaliza os valores RGBA dividindo por 255 (para o formato do After Effects)
	var rNormalizado = r / 255;
	var gNormalizado = g / 255;
	var bNormalizado = b / 255;
	var aNormalizado = a / 255;

	// Retorna o array com os valores normalizados
	return [rNormalizado, gNormalizado, bNormalizado, aNormalizado];
}

// Converte um componente de cor (0-255) para hexadecimal (00-FF).
function componentToHex(c) {
	// Converte o componente para hexadecimal.
	var hex = c.toString(16);

	// Adiciona um zero à esquerda se o hexadecimal tiver apenas um dígito.
	return hex.length == 1 ? '0' + hex : hex;
}

// Converte um array RGB normalizado [0-1] para uma string hexadecimal (ex: '#FF0000').
function rgbToHEX(rgbArray) {
	// Converte os componentes RGB normalizados de volta para valores de 0 a 255.
	var r = Math.round(rgbArray[0] * 255);
	var g = Math.round(rgbArray[1] * 255);
	var b = Math.round(rgbArray[2] * 255);

	// Converte os componentes para hexadecimal e junta em uma string.
	return (
		'#' +
		componentToHex(r) +
		componentToHex(g) +
		componentToHex(b)
	).toUpperCase();
}

// Converte um array RGB normalizado [0-1] para uma string hexadecimal com prefixo '0x' (ex: '0xFF0000').
function rgbToHex(rgbArray) {
	// Converte os componentes RGB normalizados de volta para valores de 0 a 255.
	var r = Math.round(rgbArray[0] * 255);
	var g = Math.round(rgbArray[1] * 255);
	var b = Math.round(rgbArray[2] * 255);

	// Converte os componentes para hexadecimal e junta em uma string com o prefixo '0x'.
	return '0x' + componentToHex(r) + componentToHex(g) + componentToHex(b);
}

function rgbStr(val) {
	if (val.length > 0) {
		val = rgbToHex(val);
	} else if (eval(val).length > 0) {
		val = rgbToHex(eval(val));
	}
	var r = (val >> 16) & 0xff;
	var g = (val >> 8) & 0xff;
	var b = val & 0xff;

	return 'rgb(' + r + ', ' + g + ', ' + b + ')';
}

// Converte uma string hexadecimal (com ou sem '#') para um array RGB normalizado.
function hexToRgb(hex) {
	if (hex == undefined) return [Math.random(), Math.random(), Math.random()];

	// Remove o '#' se estiver presente
	hex = hex.replace('#', '');

	// Extrai os componentes RGB do hexadecimal e converte para valores de 0 a 255
	var r = parseInt(hex.substring(0, 2), 16);
	var g = parseInt(hex.substring(2, 4), 16);
	var b = parseInt(hex.substring(4, 6), 16);

	// Retorna o array com os valores RGB normalizados
	return [r / 255, g / 255, b / 255];
}

