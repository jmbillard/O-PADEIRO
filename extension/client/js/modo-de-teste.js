/*

---------------------------------------------------------------
> o modo de teste: o host de mentira só com ?mock na página
---------------------------------------------------------------

No navegador, a página aberta com ?mock (ou ?mock=<modo>: veja js/mock-host.js) carrega o host de mentira logo
aqui, antes dos scripts do painel. No After (window.__adobe_cep__) e sem ?mock, nada: o mock-host.js nem é lido.

*/

if (!window.__adobe_cep__ && /[?&]mock(=|&|$)/.test(location.search)) document.write('<script src="js/mock-host.js"><\/script>');
