#requires -version 5.1

[CmdletBinding()]
param(
    [string]$Source,
    [string]$Ref = "v0.1.0",
    [string]$DataDir,
    [string]$BinDir,
    [switch]$NoLogin,
    [switch]$NoConfigure,
    [switch]$Help
)

$ErrorActionPreference = "Stop"

function Show-Usage {
    Write-Host @'
UT Tutorial MCP installer

Usage:
  .\install.ps1 [options]

Options:
  -Source PATH       Install from a local source directory
  -Ref REF           Git branch or tag to install (default: v0.1.0)
  -DataDir PATH      Server installation directory
  -BinDir PATH       Directory for the ut-tuton-mcp.cmd command
  -NoLogin           Skip Moodle login
  -NoConfigure       Do not register an MCP client
  -Help              Show this help
'@
}

function Get-ApplicationCommand {
    param([Parameter(Mandatory = $true)][string]$Name)

    $command = Get-Command $Name -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
    if (-not $command) {
        throw "Missing required command: $Name"
    }
    return $command.Source
}

function Invoke-NativeCommand {
    param(
        [Parameter(Mandatory = $true)][string]$FilePath,
        [Parameter(Mandatory = $true)][string[]]$Arguments
    )

    & $FilePath @Arguments
    if ($LASTEXITCODE -ne 0) {
        throw "Command failed ($LASTEXITCODE): $FilePath $($Arguments -join ' ')"
    }
}

if ($Help) {
    Show-Usage
    return
}

$nodeCommand = Get-ApplicationCommand "node"
$npmCommand = Get-ApplicationCommand "npm"
$tarCommand = Get-ApplicationCommand "tar"

$nodeMajor = [int](& $nodeCommand -p "process.versions.node.split('.')[0]")
if ($LASTEXITCODE -ne 0 -or $nodeMajor -lt 20) {
    throw "Node.js 20 or later is required."
}

if (-not $Source) {
    $gitCommand = Get-ApplicationCommand "git"
}

if (-not $DataDir) {
    $dataRoot = $env:LOCALAPPDATA
    if (-not $dataRoot) {
        $dataRoot = Join-Path $HOME ".local\share"
    }
    $DataDir = Join-Path $dataRoot "ut-tuton-mcp"
}

if (-not $BinDir) {
    $programRoot = $env:LOCALAPPDATA
    if (-not $programRoot) {
        $programRoot = Join-Path $HOME ".local"
    }
    $BinDir = Join-Path $programRoot "Programs\ut-tuton-mcp"
}

$stageRoot = Join-Path ([System.IO.Path]::GetTempPath()) ("ut-tuton-mcp-" + [guid]::NewGuid().ToString("N"))
$stageRepo = Join-Path $stageRoot "repo"
$repoUrl = "https://github.com/akbrdhia/mcp-tuton-ut.git"

New-Item -ItemType Directory -Path $stageRepo -Force | Out-Null

try {
    Write-Host "UT Tutorial MCP Installer"

    if ($Source) {
        $sourcePath = (Resolve-Path -LiteralPath $Source).Path
        $archive = Join-Path $stageRoot "source.tar"
        Invoke-NativeCommand $tarCommand @(
            "-C", $sourcePath,
            "--exclude=.git",
            "--exclude=node_modules",
            "--exclude=dist",
            "-cf", $archive,
            "."
        )
        Invoke-NativeCommand $tarCommand @("-C", $stageRepo, "-xf", $archive)
    }
    else {
        Invoke-NativeCommand $gitCommand @("clone", "--depth", "1", "--branch", $Ref, $repoUrl, $stageRepo)
    }

    Push-Location $stageRepo
    try {
        $version = & $nodeCommand -p "require('./package.json').version"
        if ($LASTEXITCODE -ne 0) {
            throw "Could not read the package version."
        }
        Write-Host "Installing version: $version"

        Invoke-NativeCommand $npmCommand @("ci")
        Invoke-NativeCommand $npmCommand @("run", "build")
        Invoke-NativeCommand $nodeCommand @("dist/index.js", "--help")
    }
    finally {
        Pop-Location
    }

    New-Item -ItemType Directory -Path (Split-Path -Parent $DataDir) -Force | Out-Null
    if (Test-Path -LiteralPath $DataDir) {
        $backup = "$DataDir.bak-$([DateTimeOffset]::UtcNow.ToUnixTimeSeconds())"
        Move-Item -LiteralPath $DataDir -Destination $backup
        Write-Host "Previous installation backed up to: $backup"
    }
    Move-Item -LiteralPath $stageRepo -Destination $DataDir

    New-Item -ItemType Directory -Path $BinDir -Force | Out-Null
    $serverPath = Join-Path $DataDir "dist\index.js"
    $shimPath = Join-Path $BinDir "ut-tuton-mcp.cmd"
    $shimContent = "@echo off`r`n`"$nodeCommand`" `"$serverPath`" %*`r`n"
    Set-Content -LiteralPath $shimPath -Value $shimContent -Encoding ASCII

    Write-Host "Server installed to: $DataDir"
    Write-Host "Command installed to: $shimPath"

    if (-not $NoLogin) {
        Invoke-NativeCommand $nodeCommand @($serverPath, "login")
    }

    if (-not $NoConfigure) {
        Invoke-NativeCommand $nodeCommand @($serverPath, "configure")
    }
    else {
        Write-Host "No MCP client was configured."
        Write-Host "Run: $shimPath configure"
    }

    $userPath = [Environment]::GetEnvironmentVariable("Path", "User")
    $pathEntries = @($userPath -split ";" | Where-Object { $_ })
    if ($pathEntries -notcontains $BinDir) {
        Write-Warning "Add $BinDir to your user PATH to use ut-tuton-mcp from any directory."
    }
}
finally {
    if (Test-Path -LiteralPath $stageRoot) {
        Remove-Item -LiteralPath $stageRoot -Recurse -Force
    }
}
