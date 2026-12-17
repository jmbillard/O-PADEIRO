# O PADEIRO: o botao Copiar output (O CONTINUISTA), no Windows. Poe na area de transferencia SO o texto (Unicode: os
# dados e os caminhos do Mac e do Windows; o clique esquerdo) ou SO a imagem (bitmap e PNG; o clique direito): com os
# dois juntos, o app de chat escolhia o texto e a imagem nao aparecia.
# O painel copia este arquivo para a pasta temporaria e chama (child_process.execFile, sem shell):
#   powershell.exe -NoProfile -NonInteractive -STA -ExecutionPolicy Bypass -File copiar-win.ps1 texto <txt>
#   powershell.exe -NoProfile -NonInteractive -STA -ExecutionPolicy Bypass -File copiar-win.ps1 imagem <png>
# Sem acentos neste arquivo: o PowerShell 5 le o .ps1 sem BOM como ANSI.
param(
	[Parameter(Mandatory = $true)][ValidateSet('texto', 'imagem')][string]$modo,
	[Parameter(Mandatory = $true)][string]$arquivo
)

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms, System.Drawing

$dados = New-Object System.Windows.Forms.DataObject

if ($modo -eq 'texto') {
	$texto = [System.IO.File]::ReadAllText($arquivo, [System.Text.Encoding]::UTF8)
	$dados.SetText($texto, [System.Windows.Forms.TextDataFormat]::UnicodeText)
	# true: o conteudo fica na area de transferencia depois que o PowerShell fecha
	[System.Windows.Forms.Clipboard]::SetDataObject($dados, $true)
	Write-Output 'ok'
	exit 0
}

$bytes = [System.IO.File]::ReadAllBytes($arquivo)

# o bitmap lido da memoria (o FromFile deixaria o arquivo preso)
$stream = New-Object System.IO.MemoryStream(, $bytes)
$img = New-Object System.Drawing.Bitmap($stream)

$dados.SetImage($img)
# o PNG com a transparencia e a nitidez: o Teams, o Word e o navegador preferem este
$dados.SetData('PNG', $false, (New-Object System.IO.MemoryStream(, $bytes)))

# true: o conteudo fica na area de transferencia depois que o PowerShell fecha
[System.Windows.Forms.Clipboard]::SetDataObject($dados, $true)

$img.Dispose()
$stream.Dispose()
Write-Output 'ok'
