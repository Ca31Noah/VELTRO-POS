param(
  [ValidateSet('start', 'stop', 'status', 'psql')]
  [string]$Action = 'start'
)

$ErrorActionPreference = 'Stop'
$root = Join-Path $env:LOCALAPPDATA 'Veltro'
$pg = Join-Path $root 'pgsql\bin'
$data = Join-Path $root 'pgdata'

if (-not (Test-Path $pg)) {
  throw "PostgreSQL local no encontrado en $pg"
}

switch ($Action) {
  'start' { & "$pg\pg_ctl.exe" -D $data -l "$data\server.log" -w start }
  'stop' { & "$pg\pg_ctl.exe" -D $data -w stop }
  'status' { & "$pg\pg_ctl.exe" -D $data status }
  'psql' { & "$pg\psql.exe" -h localhost -U postgres -d veltro_pos }
}
