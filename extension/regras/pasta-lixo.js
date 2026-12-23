/*

---------------------------------------------------------------
> REGRA — a pasta que não entra nas listas (pasta lixo)
---------------------------------------------------------------

A pasta que o After Effects (ou alguém) cria e não interessa nas listas: autosave, logs (e a "X.aep Logs" do After),
as pastas sem nome (Adobe After Effects Auto-Save, Auto-Save, logs, New Folder, untitled folder 2, Nova pasta (3),
Sem título…) e as que guardam o que saiu de uso (OLD, _old, NÃO VALE, nao_vale, NÃO USAR). E os arquivos do Windows
que a rede do macOS às vezes lista como pasta (Thumbs.db, desktop.ini).

  ehLixo('ATRACAO.aep Logs') → true
  ehLixo('NÃO VALE')         → true
  ehLixo('CHAMADAS')         → false

Regra compartilhada (ADR 0005): ES3, sem After e sem DOM. O host carrega por #include (a variável global
PAD_PASTA_LIXO: as listas de pastas, o coletar, a migração), o painel por <script> (O PROJETISTA, na leitura do JÁ NA
PASTA pelo Node) e o teste em Node por require: node extension/scripts/test-regras.js.

*/

(function (root) {
	var FORA_DE_USO = { OLD: true, OLDS: true, NAOVALE: true, NAOUSAR: true };

	// só letras e números, em maiúsculas e sem acento: _old = OLD, nao_vale = NÃO VALE
	function chave(nome) {
		return nome.toUpperCase().replace(/[\u00C0-\u00C5]/g, 'A').replace(/[^A-Z0-9]/g, '');
	}

	function ehLixo(name) {
		var n = String(name == null ? '' : name).replace(/^\s+|\s+$/g, '');

		if (FORA_DE_USO[chave(n)]) return true;

		return /^(thumbs\.db|desktop\.ini)$/i.test(n) || /auto[\s._-]*save/i.test(n) || /^logs?$/i.test(n) || /\.ae[pt][\s._-]+logs?$/i.test(n) || /^(new folder|untitled( folder)?|nova pasta|(pasta )?sem t[i\u00ED]tulo)([\s._-]*\(?\d+\)?)?$/i.test(n);
	}

	var api = { ehLixo: ehLixo };

	root.PAD_PASTA_LIXO = api;

	if (typeof module === 'object' && module && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : this);
