/* eslint-disable no-undef */
/*

---------------------------------------------------------------
> ambiente do host
---------------------------------------------------------------

Nome, versão, sistema e pastas de dados que as libs (file system, projeto, metadados...) usam.
Constantes de rede, regras de renomeação e configuração padrão de templates ficam em lib/globals.js.

*/

var scriptName = 'O PADEIRO';
var scriptVersion = 'v' + PADX_VERSION;
var repoURL = 'https://github.com/jmbillard/O-PADEIRO';

// Os métodos que o painel chama (PADX_call, api.jsx): cada módulo do host põe os dele aqui
var PADX = {};

// Sistema operacional e versão do After Effects
var appOs = $.os.indexOf('Win') >= 0 ? 'Win' : 'Mac';
var appV = parseInt(app.buildName.substring(0, 2), 10);

// Pasta de dados do usuário: produção escolhida, ponteiro da lista compartilhada, temp e cache
var userPath = Folder.userData.fsName;
var scriptPreferencesPath = userPath + '/O PADEIRO script';
var scriptPreferencesFolder = new Folder(scriptPreferencesPath);
if (!scriptPreferencesFolder.exists) scriptPreferencesFolder.create();

var tempPath = scriptPreferencesPath + '/temp';
var tempFolder = new Folder(tempPath);
if (!tempFolder.exists) tempFolder.create();
