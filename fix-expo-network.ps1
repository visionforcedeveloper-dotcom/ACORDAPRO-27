# Execute como Administrador uma unica vez

Write-Host "Corrigindo rede para Expo Go..." -ForegroundColor Cyan

# 1. Muda perfil da rede Wi-Fi para Private
$prof = Get-NetConnectionProfile
Write-Host "Rede: $($prof.Name) | Perfil atual: $($prof.NetworkCategory)"
try {
    Set-NetConnectionProfile -Name $prof.Name -NetworkCategory Private
    Write-Host "Perfil alterado para Private" -ForegroundColor Green
} catch {
    Write-Host "Nao foi possivel alterar o perfil" -ForegroundColor Yellow
}

# 2. Regra firewall porta 8081
Remove-NetFirewallRule -DisplayName "Expo Metro 8081" -ErrorAction SilentlyContinue
New-NetFirewallRule -DisplayName "Expo Metro 8081" -Direction Inbound -Protocol TCP -LocalPort 8081 -Action Allow -Profile Any
Write-Host "Regra firewall 8081 criada" -ForegroundColor Green

# 3. Regra firewall porta 19000
Remove-NetFirewallRule -DisplayName "Expo DevTools 19000" -ErrorAction SilentlyContinue
New-NetFirewallRule -DisplayName "Expo DevTools 19000" -Direction Inbound -Protocol TCP -LocalPort 19000 -Action Allow -Profile Any
Write-Host "Regra firewall 19000 criada" -ForegroundColor Green

# 4. Mostra resultado
$ip = (Get-NetIPAddress -AddressFamily IPv4 | Where-Object { $_.IPAddress -like "192.168.*" } | Select-Object -First 1).IPAddress
Write-Host ""
Write-Host "IP do computador: $ip" -ForegroundColor Yellow
Write-Host "Teste no celular: http://$($ip):8081/status" -ForegroundColor Yellow
Write-Host ""
Write-Host "Pronto! Agora rode no terminal normal:" -ForegroundColor Cyan
Write-Host "npx expo start --clear --host lan"
