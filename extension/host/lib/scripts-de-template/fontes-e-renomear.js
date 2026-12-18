/* eslint-disable no-undef */
/* eslint-disable no-unused-vars */
/*

---------------------------------------------------------------
> scripts de template: fontes e renomear (os nomes antigos chamam os de hoje)
---------------------------------------------------------------

Funções globais do padeiro antigo que os _script.js dos templates chamam pelo nome: não renomear nem apagar. O
porquê e a lista de tudo o que um script pode chamar: docs/scripts-de-template.md.

*/

// Nomes das fontes usadas no projeto.
function getFontNames() {
	var fonts = getProjectFonts();
	var names = [];

	for (var f = 0; f < fonts.length; f++) {
		names.push(fonts[f].name);
	}

	return names;
}

// nome antigo de fontCopyTo (fonts lib.js)
function fontCollect(savePath) {
	return fontCopyTo(savePath);
}

// nome antigo de coletarRenameComps (rename lib.js)
function collectRenameComps(items, compArray) {
	return coletarRenameComps(items, compArray);
}

// nome antigo da forminha da regra do renomear: maiúsculas, sem acentos (rename lib.js)
function renameNormalize(str) {
	return PAD_REGRA_DO_RENOMEAR.normalize(str);
}

// nome antigo da regra do nome de arquivo: o que não pode num nome de arquivo vira _ (rename lib.js)
function sanitizeFileName(name) {
	return PAD_REGRA_DO_RENOMEAR.fileName(name);
}
