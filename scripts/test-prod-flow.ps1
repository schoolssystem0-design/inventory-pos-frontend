# End-to-end production flow test (platform login -> create shop -> owner setup -> shop login)
param(
  [Parameter(Mandatory = $true)][string]$AdminPassword,
  [string]$Base = "https://inventory-pos-frontend.vercel.app",
  [string]$AdminEmail = "schoolssystem0@gmail.com"
)

$ErrorActionPreference = "Stop"
function Fail($msg) { Write-Error $msg; exit 1 }

$sess = New-Object Microsoft.PowerShell.Commands.WebRequestSession
$csrf = Invoke-RestMethod -Uri "$Base/api/v1/auth/csrf" -WebSession $sess
$headers = @{ "X-XSRF-TOKEN" = $csrf.token; "Content-Type" = "application/json" }

$loginBody = @{ email = $AdminEmail; password = $AdminPassword } | ConvertTo-Json
try {
  $login = Invoke-RestMethod -Uri "$Base/api/v1/platform/auth/login" -Method POST -WebSession $sess -Headers $headers -Body $loginBody
} catch {
  $detail = $_.ErrorDetails.Message
  Fail "Platform login failed: $detail"
}
if ($login.enrolmentRequired -eq $true) {
  Fail "Platform still requires TOTP enrolment — set APP_PLATFORM_TOTP_REQUIRED=false on Railway and redeploy."
}
if (-not $login.me) {
  Fail "Platform login did not return me: $($login | ConvertTo-Json -Compress)"
}
Write-Host "OK platform login as $($login.me.email)"

$code = "flowtest-" + [guid]::NewGuid().ToString("n").Substring(0, 8)
$ownerPass = "Kettle-Harbour-2026!"
$shopBody = @{
  code = $code
  name = "Flow Test Shop"
  city = "Lahore"
  typeKey = "general"
  planKey = "business"
  cycle = "MONTH"
  trialDays = 14
  branches = @("Main shop")
  taxMode = "NONE"
  receiptLanguage = "EN"
  seedCategories = $true
  ownerName = "Flow Owner"
  ownerUsername = "owner"
  ownerEmail = "owner-$code@example.com"
} | ConvertTo-Json -Depth 5

try {
  $created = Invoke-RestMethod -Uri "$Base/api/v1/platform/shops" -Method POST -WebSession $sess -Headers $headers -Body $shopBody
} catch {
  Fail "Create shop failed: $($_.ErrorDetails.Message)"
}
Write-Host "OK shop created id=$($created.shopId) code=$($created.code)"

if ($created.ownerSetup.link -notmatch "token=([^&]+)") {
  Fail "Could not parse owner setup token from link"
}
$token = $Matches[1]

$sess2 = New-Object Microsoft.PowerShell.Commands.WebRequestSession
$csrf2 = Invoke-RestMethod -Uri "$Base/api/v1/auth/csrf" -WebSession $sess2
$headers2 = @{ "X-XSRF-TOKEN" = $csrf2.token; "Content-Type" = "application/json" }
$setupOk = Invoke-RestMethod -Uri "$Base/api/v1/auth/setup" -Method POST -WebSession $sess2 -Headers $headers2 -Body (@{ token = $token; newPassword = $ownerPass } | ConvertTo-Json)
Write-Host "OK owner password set"

$shopLogin = Invoke-RestMethod -Uri "$Base/api/v1/auth/login" -Method POST -WebSession $sess2 -Headers $headers2 -Body (@{
  shopCode = $code; username = "owner"; password = $ownerPass
} | ConvertTo-Json)
Write-Host "OK shop owner login"

$ctx = Invoke-RestMethod -Uri "$Base/api/v1/shop/context" -WebSession $sess2 -Headers @{ "X-XSRF-TOKEN" = $csrf2.token }
if (-not $ctx.shop) { Fail "Shop context missing after login" }
Write-Host "OK shop context: $($ctx.shop.name) user=$($ctx.user.username)"
Write-Host "---"
Write-Host "Shop code: $code"
Write-Host "Owner login URL: $Base/s/$code/login"
Write-Host "Flow test PASSED"