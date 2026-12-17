@echo off
setlocal
set GRADLE_USER_HOME=M:\Gradle
set ANDROID_HOME=M:\Android\Sdk
set ANDROID_SDK_ROOT=M:\Android\Sdk
set TEMP=M:\Temp
set TMP=M:\Temp

cd /d "D:\Movies and Web se\niyansh-mobile\android"
call gradlew.bat assembleRelease --no-daemon -x lint
if errorlevel 1 (
    echo BUILD FAILED with errorlevel %errorlevel%
    exit /b %errorlevel%
)

copy /y "D:\Movies and Web se\niyansh-mobile\android\app\build\outputs\apk\release\app-release.apk" "D:\Movies and Web se\niyansh-mobile\niyansh-pharma.apk"
echo === APK BUILD DONE ===
