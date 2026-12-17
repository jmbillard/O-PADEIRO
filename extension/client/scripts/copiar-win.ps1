# O PADEIRO: o botao Copiar render (O CONTINUISTA), no Windows. Poe a imagem (PNG e bitmap) e o texto (Unicode) no
# mesmo item da area de transferencia: quem cola escolhe o que aceita.
# O painel copia este arquivo para a pasta temporaria e chama (child_process.execFile, sem shell):
#   powershell.exe -NoProfile -NonInteractive -STA -ExecutionPolicy Bypass -File copiar-win.ps1 <png> <txt>
# Sem acentos neste arquivo: o PowerShell 5 le o .ps1 sem BOM como ANSI.
param(
	[Parameter(Mandatory = $true)][string]$png,
	[Parameter(Mandatory = $true)][string]$txt
)

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms, System.Drawing

$bytes = [System.IO.File]::ReadAllBytes($png)
$texto = [System.IO.File]::ReadAllText($txt, [System.Text.Encoding]::UTF8)

# o bitmap lido da memoria (o FromFile deixaria o arquivo preso)
$stream = New-Object System.IO.MemoryStream(, $bytes)
$img = New-Object System.Drawing.Bitmap($stream)

$dados = New-Object System.Windows.Forms.DataObject
$dados.SetImage($img)
# o PNG com a transparencia e a nitidez: o Teams, o Word e o navegador preferem este
$dados.SetData('PNG', $false, (New-Object System.IO.MemoryStream(, $bytes)))
$dados.SetText($texto, [System.Windows.Forms.TextDataFormat]::UnicodeText)

# true: o conteudo fica na area de transferencia depois que o PowerShell fecha
[System.Windows.Forms.Clipboard]::SetDataObject($dados, $true)

$img.Dispose()
$stream.Dispose()
Write-Output 'ok'
