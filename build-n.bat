@echo off
setlocal
set GRADLE_USER_HOME=M:\Gradle
set ANDROID_HOME=M:\Android\Sdk
set ANDROID_SDK_ROOT=M:\Android\Sdk
set TEMP=M:\Temp
set TMP=M:\Temp

echo === Checking Keystore SHA-1 ===
keytool -list -v -keystore "D:\Movies and Web se\niyansh-mobile\android\app\niyansh-upload.keystore" -alias niyansh-upload -storepass niyansh2024 | findstr /C:"SHA1:" /C:"SHA256:"

echo === Building Release APK and AAB ===
cd /d "D:\Movies and Web se\niyansh-mobile\android"
call gradlew.bat assembleRelease bundleRelease --no-daemon -x lint
if errorlevel 1 (
    echo BUILD FAILED with errorlevel %errorlevel%
    exit /b %errorlevel%
)

echo === Copying outputs ===
copy /y "D:\Movies and Web se\niyansh-mobile\android\app\build\outputs\apk\release\app-release.apk" "D:\Movies and Web se\niyansh-mobile\niyansh-pharma.apk"
copy /y "D:\Movies and Web se\niyansh-mobile\android\app\build\outputs\bundle\release\app-release.aab" "D:\Movies and Web se\niyansh-mobile\niyansh-pharma-release.aab"
echo === DONE ===
