# Os scripts de template e as funções globais do padeiro antigo

O `_script.js` de um template (o script ao lado dele, na rede: veja [templates.md](templates.md#script-do-template-_scriptjs)) roda no host por `$.evalFile`, em `PADX.runEnd` (`extension/host/preencher.jsx`), e enxerga todas as variáveis e funções globais do host. Os scripts que estão na rede foram escritos para o padeiro antigo (ScriptUI, `O_PADEIRO.js` e `source/libraries`) e chamam as funções das libs dele pelo nome. Por isso essas funções são a interface dos scripts: os nomes ficam iguais aos antigos, mesmo com termos em inglês ou termos que o glossário evita.

- O código é o de antes: só o `const` virou `var` (ES3), e a tabela 1252 ganhou os caracteres em `\u`. Quando a função existe hoje com outro nome, o nome antigo só chama o nome novo.
- Ficam de fora as que dependem do ScriptUI (janelas, árvores, listas, barras de progresso).
- O teste: `node extension/scripts/test-scripts-de-template.js` (um script de template por função).

Esta lista vem das libs do padeiro antigo (`source/libraries`, no commit `78571bc^` do repositório). Ela diz o que um `_script.js` **pode** chamar. O que os scripts da rede chamam **de fato** só se sabe lendo os `_script.js` na pasta dos templates. Essa leitura não foi feita: o repositório não tem acesso à rede. Para fazê-la, da pasta dos templates:

```bash
grep -rhoE '\b[A-Za-z_][A-Za-z0-9_]*\s*\(' --include='*_script.js' . | tr -d ' (' | sort | uniq -c | sort -rn
```

Cruzando a saída com as listas abaixo, o que nenhum script chama pode sair da segunda lista.

## 1. A interface: `extension/host/lib/scripts-de-template/`

Um arquivo por assunto. Não renomear nem apagar.

| arquivo | assunto | funções |
| --- | --- | --- |
| `arquivos-e-pastas.js` | arquivos e pastas | `openWebSite`, `getURLContent`, `unzipContent`, `zipContent`, `createPath`, `createPathFolders`, `removeFolder`, `copyFile`, `copyFolderContent`, `copyFolderContentContent`, `fileToBinary`, `createPresetFile`, `saveLogData`, `windowsPathToMac` |
| `camadas.js` | camadas | `shpNull`, `shpAdjustment`, `shpArrow`, `cleanText`, `columnText`, `createNull` |
| `texto-e-busca.js` | texto, dados da árvore e busca nos textos | `formatObjTxt`, `formatObjStr`, `nameInc`, `titleCase`, `formatShortDateAndTime`, `buildTreeData`, `readTreeData`, `optimizeTreeData`, `treeSearchText`, `filterTreeData`, `textLayerEntry`, `normalizeSearchText`, `filterTextLayerIndex` |
| `numeros-e-cores.js` | números e cores | `randomInteger`, `gaussRnd`, `timer`, `randomColor`, `rgb`, `rgba`, `componentToHex`, `rgbToHEX`, `rgbToHex`, `rgbStr`, `hexToRgb` |
| `animacao.js` | animação | `lockTrmProp`, `cloneExpressions`, `setKeys`, `cloneKeys`, `addPseudoEffect`, `setHierarchy`, `findCenter`, `applyEase` |
| `gerais.js` | gerais | `sortProdData`, `getProdNames`, `executeCommandID`, `batchFill`, `lineBreak`, `fxObj`, `buildFxObj`, `getLabelColors`, `getLabelColorNames`, `HEXToAscii`, `asciiToHex`, `encodeLabelColor`, `removeItem` |
| `fontes-e-renomear.js` | fontes e renomear (os nomes antigos chamam os de hoje) | `getFontNames`, `fontCollect`, `collectRenameComps`, `renameNormalize`, `sanitizeFileName` |

Durante o preenchimento, o script lê também `templateData`, `inputTextArray`, `newCompsArray` e `newOutputsArray`, que apontam para o estado do preenchimento (`padExposeRunToTemplateScript`, em `extension/host/preencher.jsx`).

Também valem os protótipos de `extension/host/lib/PROT lib.js` (`String.prototype.replaceSpecialCharacters`, `toTitleCase` e o `trim` com `/gm`) e as variáveis `lol` e `relax` de `globals.js` (os prefixos das mensagens antigas, hoje vazios).

## 2. Os nomes antigos que continuam em outras libs

Funções e constantes do padeiro antigo que o host de hoje ainda usa, com o mesmo nome, fora da interface. Um `_script.js` pode chamar qualquer uma: não renomear sem a leitura da rede. `getXMPData` e `setXMPData` não têm nenhuma chamada no host; ficam só por causa dos scripts.

| nome | lib antiga | onde está hoje |
| --- | --- | --- |
| `copyToClipboard` | `functions/file system lib.js` | `extension/host/lib/functions/file system lib.js` |
| `nearestExistingFolder` | `functions/file system lib.js` | `extension/host/lib/functions/file system lib.js` |
| `resolveMacVolumePath` | `functions/file system lib.js` | `extension/host/lib/functions/file system lib.js` |
| `openFolder` | `functions/file system lib.js` | `extension/host/lib/functions/file system lib.js` |
| `getFileExt` | `functions/file system lib.js` | `extension/host/lib/functions/file system lib.js` |
| `readFileContent` | `functions/file system lib.js` | `extension/host/lib/functions/file system lib.js` |
| `saveTextFile` | `functions/file system lib.js` | `extension/host/lib/functions/file system lib.js` |
| `writeFileContent` | `functions/file system lib.js` | `extension/host/lib/functions/file system lib.js` |
| `FONT_FILE_EXTENSIONS` | `functions/fonts lib.js` | `extension/host/lib/functions/fonts lib.js` |
| `getProjectFonts` | `functions/fonts lib.js` | `extension/host/lib/functions/fonts lib.js` |
| `getFontFiles` | `functions/fonts lib.js` | `extension/host/lib/functions/fonts lib.js` |
| `installFonts` | `functions/fonts lib.js` | `extension/host/lib/functions/fonts lib.js` |
| `installWinFonts` | `functions/fonts lib.js` | `extension/host/lib/functions/fonts lib.js` |
| `installMacFonts` | `functions/fonts lib.js` | `extension/host/lib/functions/fonts lib.js` |
| `LOGO_GLOBO` | `functions/layers lib.js` | `extension/host/brand.jsx` |
| `getTextLayerContent` | `functions/layers lib.js` | `extension/host/lib/functions/layers lib.js` |
| `getXMPData` | `functions/metadata lib.js` | `extension/host/lib/functions/metadata lib.js` |
| `setXMPData` | `functions/metadata lib.js` | `extension/host/lib/functions/metadata lib.js` |
| `getOrCreateFolder` | `functions/project lib.js` | `extension/host/lib/functions/project lib.js` |
| `projectTemplateFolders` | `functions/project lib.js` | `extension/host/lib/functions/project lib.js` |
| `deleteEmptyProjectFolders` | `functions/project lib.js` | `extension/host/lib/functions/project lib.js` |
| `deleteProjectFolders` | `functions/project lib.js` | `extension/host/lib/functions/project lib.js` |
| `getFootage` | `functions/project lib.js` | `extension/host/lib/functions/project lib.js` |
| `getCommentFolder` | `functions/project lib.js` | `extension/host/lib/functions/project lib.js` |
| `populateFootageItemFolders` | `functions/project lib.js` | `extension/host/lib/functions/project lib.js` |
| `populateCompItemFolders` | `functions/project lib.js` | `extension/host/lib/functions/project lib.js` |
| `populateProjectFolders` | `functions/project lib.js` | `extension/host/lib/functions/project lib.js` |
| `organizeProject` | `functions/project lib.js` | `extension/host/lib/functions/project lib.js` |
| `getTemplateNameLayer` | `functions/rename lib.js` | `extension/host/lib/functions/rename lib.js` |
| `templateNameValue` | `functions/rename lib.js` | `extension/host/lib/functions/rename lib.js` |
| `overwriteCompName` | `functions/rename lib.js` | `extension/host/lib/functions/rename lib.js` |
| `getPromoRename` | `functions/rename lib.js` | `extension/host/lib/functions/rename lib.js` |
| `renamePromoComps` | `functions/rename lib.js` | `extension/host/lib/functions/rename lib.js` |
| `renameOutputs` | `functions/rename lib.js` | `extension/host/lib/functions/rename lib.js` |
| `deleteFileExt` | `functions/string lib.js` | `extension/host/lib/functions/string lib.js` |
| `limitNameSize` | `functions/string lib.js` | `extension/host/lib/functions/string lib.js` |
| `escapeForExtendScript` | `functions/string lib.js` | `extension/host/lib/functions/string lib.js` |
| `sendToWebhookWithCurl` | `functions/web lib.js` | `extension/host/lib/functions/web lib.js` |

## 3. Os nomes antigos que saíram

Não existem mais no host. Um `_script.js` que chame uma dessas funções falha com `#PAD_021` (o erro do script, no painel).

| nome | lib antiga |
| --- | --- |
| `normalizeNetworkPath` | `functions/file system lib.js` |
| `applyBackslash` | `functions/file system lib.js` |
| `findServerForShare` | `functions/file system lib.js` |
| `convertToDriveLetter` | `functions/file system lib.js` |
| `pathExists` | `functions/file system lib.js` |
| `PROJECT_FOLDERS` | `functions/project lib.js` |
| `PROJECT_DATA_EXTENSIONS` | `functions/project lib.js` |
| `PROJECT_RENDER_COMMENTS` | `functions/project lib.js` |
| `RENAME_SEPARATORS` | `functions/rename lib.js` |
| `findMatchingPrefix` | `functions/rename lib.js` |
| `cleanCompName` | `functions/rename lib.js` |
| `removeRenameTerms` | `functions/rename lib.js` |
| `populateTree` | `functions/treeView lib.js` |
| `addTreeDataItems` | `functions/treeView lib.js` |
| `firstTreeItem` | `functions/treeView lib.js` |
| `buildTree` | `functions/treeView lib.js` |
| `buildTextLayerIndex` | `functions/treeView lib.js` |
| `populateTxtSearchTree` | `functions/treeView lib.js` |
| `expandNodes` | `functions/treeView lib.js` |
