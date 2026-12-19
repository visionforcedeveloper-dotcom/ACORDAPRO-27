# ================================================================
# start-expo.ps1
# Script de inicializacao limpa do Metro para desenvolvimento
# ================================================================

Write-Host "=== Iniciando Expo Metro ===" -ForegroundColor Cyan

# 1. Mata todos os processos Metro/Node na porta 8081
$pid8081 = (Get-NetTCPConnection -LocalPort 8081 -State Listen -ErrorAction SilentlyContinue).OwningProcess
if ($pid8081) {
    Stop-Process -Id $pid8081 -Force -ErrorAction SilentlyContinue
    Write-Host "✓ Processo antigo na porta 8081 encerrado (PID: $pid8081)" -ForegroundColor Green
    Start-Sleep -Seconds 1
}

# 2. Limpa cache
$cacheDir = "$PSScriptRoot\node_modules\.cache"
if (Test-Path $cacheDir) {
    Remove-Item -Recurse -Force $cacheDir
    Write-Host "✓ Cache node_modules\.cache limpo" -ForegroundColor Green
}

$expoDir = "$PSScriptRoot\.expo"
if (Test-Path $expoDir) {
    Remove-Item -Recurse -Force $expoDir
    Write-Host "✓ Cache .expo limpo" -ForegroundColor Green
}

# 3. Mostra IP
$ip = (Get-NetIPAddress -AddressFamily IPv4 | Where-Object { $_.IPAddress -like "192.168.*" } | Select-Object -First 1).IPAddress
Write-Host ""
Write-Host "IP do computador: $ip" -ForegroundColor Yellow
Write-Host "Expo Go vai conectar em: http://$($ip):8081" -ForegroundColor Yellow
Write-Host ""

# 4. Inicia Metro
Write-Host "Iniciando Metro..." -ForegroundColor Cyan
Set-Location $PSScriptRoot
npx expo start --clear --host lan
