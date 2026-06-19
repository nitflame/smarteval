# build.ps1 - Compiles EvaluateServlet and deploys files to Tomcat 9.0

# Define Tomcat paths
$tomcatHome = "C:\Program Files\Apache Software Foundation\Tomcat 9.0"
$tomcatWebapps = "$tomcatHome\webapps"
$tomcatLib = "$tomcatHome\lib"

# Define project directories
$projectRoot = $PSScriptRoot
$webDir = "$projectRoot\web"
$srcFile = "$projectRoot\src\EvaluateServlet.java"
$classesDir = "$webDir\WEB-INF\classes"

# Create target directories if they don't exist
if (!(Test-Path $classesDir)) {
    New-Item -ItemType Directory -Path $classesDir -Force | Out-Null
}

Write-Host "--- SmartEval Build & Deployment System ---" -ForegroundColor Cyan

# 1. Compile Java Servlet
Write-Host "Compiling EvaluateServlet.java..." -ForegroundColor Yellow
$classpath = "$tomcatLib\servlet-api.jar;$webDir\WEB-INF\lib\*"
javac -cp $classpath -d $classesDir $srcFile

if ($LASTEXITCODE -eq 0) {
    Write-Host "Compilation successful!" -ForegroundColor Green
} else {
    Write-Host "Compilation failed! Check compilation errors above." -ForegroundColor Red
    Exit 1
}

# 2. Deploy to Apache Tomcat
Write-Host "Deploying to Apache Tomcat webapps..." -ForegroundColor Yellow
$destDir = "$tomcatWebapps\smarteval"

# Recreate destination directory
if (Test-Path $destDir) {
    # Delete web contents but preserve locking jars if Tomcat is running
    Remove-Item -Path "$destDir\*" -Recurse -Force -ErrorAction SilentlyContinue
} else {
    New-Item -ItemType Directory -Path $destDir -Force | Out-Null
}

# Copy files
Copy-Item -Path "$webDir\*" -Destination $destDir -Recurse -Force

Write-Host "Deployment completed successfully!" -ForegroundColor Green
Write-Host "Access URL: http://localhost:9090/smarteval" -ForegroundColor Cyan
